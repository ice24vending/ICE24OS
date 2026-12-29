import type { SubscriptionView } from "@ice24/contracts";
import { DemoRequest, subscriptionView } from "./api";
import { calculateBranchPricing } from "./branch-pricing";
import { demoBillingBranches } from "./branches";
import { equipmentAccount } from "./equipment";
import type { DemoState } from "./state";

export function demoQuote(state: DemoState, subscription?: SubscriptionView, now = Date.now()) {
  const request = new DemoRequest(state, now);
  if (
    !request.can("subscriptions.read") ||
    state.network === "error" ||
    state.network === "offline" ||
    state.scenario === "empty"
  )
    return null;
  const view = subscription ?? subscriptionView(request);
  if (view.accountId !== request.account.id) return null;
  const period =
    view.currentPeriodStart && view.currentPeriodEnd
      ? { start: view.currentPeriodStart, end: view.currentPeriodEnd }
      : null;
  if (!view.isDemo && !period) return null;
  const timeZone = equipmentAccount(request).details.timezone;
  const pricing = calculateBranchPricing(demoBillingBranches(request), timeZone, now, period);
  return pricing && { ...pricing, timeZone, example: state.billing };
}

export type DemoQuote = NonNullable<ReturnType<typeof demoQuote>>;
