import { subscriptionPaymentsSchema } from "@ice24/contracts";
import type { DemoRequest } from "./api";
import { demoIds } from "./fixtures";
import { demoBillingBranches, demoBillingPeriod } from "./branches";
import { accountCalendar, calculateBranchPricing } from "./branch-pricing";
import { equipmentAccount } from "./equipment";

export function demoPaymentsResponse(request: DemoRequest): Response {
  const error = (status: number, code: string) =>
    Response.json(
      {
        error: {
          code,
          message: "No fue posible consultar los pagos",
          correlationId: demoIds.correlation(999),
          timestamp: new Date(request.now).toISOString(),
        },
      },
      { status },
    );
  if (request.persona.role !== "OW" || !request.can("subscriptions.read"))
    return error(403, "FORBIDDEN");
  if (request.state.scenario === "conflict") return error(503, "DEPENDENCY_UNAVAILABLE");
  if (request.account.isDemo || request.state.scenario === "empty")
    return Response.json({ items: [] });

  const branches = demoBillingBranches(request);
  const zone = equipmentAccount(request).details.timezone;
  const items = [];
  const day = accountCalendar(zone);
  // Keep each original invoice intact. Later activations have their own simulated payments.
  for (let index = 0; index < 6 && items.length < 12; index++) {
    const period = demoBillingPeriod(request, index);
    for (const branch of [...branches].reverse()) {
      const added = day(branch.createdAt);
      if (added <= day(period.start) || added >= day(period.end) || added > day(request.now))
        continue;
      const charge = calculateBranchPricing(
        [branch],
        zone,
        Date.parse(branch.createdAt),
        period,
      )?.cycle;
      if (!charge) return error(503, "DEPENDENCY_UNAVAILABLE");
      items.push({
        id: `in_demo_add_${items.length}`,
        number: `ALTA-${items.length + 1}`,
        createdAt: branch.createdAt,
        amountMinor: charge.currentMinor,
        currency: "MXN",
        status: "paid",
      });
    }
    const cycle = calculateBranchPricing(branches, zone, Date.parse(period.start), period)?.cycle;
    if (!cycle) return error(503, "DEPENDENCY_UNAVAILABLE");
    items.push({
      id: `in_demo_${request.account.key}_${index}`,
      number: `ICE24-${period.start.slice(0, 10)}`,
      createdAt: period.start,
      amountMinor: cycle.currentMinor,
      currency: "MXN",
      status:
        index === 0 && request.state.mode === "READ_ONLY" ? "open" : index === 3 ? "void" : "paid",
    });
  }
  return Response.json(subscriptionPaymentsSchema.parse({ items: items.slice(0, 12) }));
}
