export const MONTHLY_BRANCH_PRICE = 39_900;
export type BillingBranch = { createdAt: string; archivedAt: string | null };
export type BillingPeriod = { start: string; end: string };

/** UXD-40A. Map account calendar dates to consecutive integers even across DST. */
export function accountCalendar(timeZone: string) {
  const calendar = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (instant: string | number) =>
    Date.parse(calendar.format(new Date(instant)) + "T00:00:00Z") / 86_400_000;
}

export function calculateBranchPricing(
  branches: readonly BillingBranch[],
  timeZone: string,
  now: number,
  period: BillingPeriod | null,
) {
  const day = accountCalendar(timeZone);
  const today = day(now);
  const start = period && day(period.start);
  const end = period && day(period.end);
  if (start !== null && end !== null && !(start <= today && today < end)) return null;

  let active = 0;
  let billable = 0;
  let currentMinor = 0;
  const proportional = (added: number) => {
    if (start === null || end === null) return null;
    // One rounding per activation, after multiplying by the number of remaining days.
    return Math.round((MONTHLY_BRANCH_PRICE * (end - Math.max(start, added))) / (end - start));
  };
  for (const branch of branches) {
    const added = day(branch.createdAt);
    if (added > today) continue;
    const archived = branch.archivedAt === null ? null : day(branch.archivedAt);
    if (archived === null || archived > today) active++;
    else if (start === null || archived < start) continue;
    billable++;
    const amount = proportional(added);
    if (amount !== null) currentMinor += amount;
  }
  return {
    active,
    monthlyMinor: active * MONTHLY_BRANCH_PRICE,
    newMonthlyMinor: (active + 1) * MONTHLY_BRANCH_PRICE,
    cycle:
      period && start !== null && end !== null
        ? {
            billable,
            currentMinor,
            renewal: period.end,
            days: end - start,
            remaining: end - today,
            todayMinor: proportional(today),
            prorated: currentMinor < billable * MONTHLY_BRANCH_PRICE,
          }
        : null,
  };
}
