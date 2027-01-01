import { randomUUID } from "node:crypto";
import { cache } from "react";

import {
  accessContextSchema,
  machineAccessSchema,
  contextCapabilitiesSchema,
  contextFocusOptionsSchema,
  subscriptionViewSchema,
  userProfileSchema,
  type ContextCapabilities,
  type SubscriptionView,
} from "@ice24/contracts";
import {
  isBillingOwner,
  readOnlyNotice,
  type AccessMode,
  type ReadOnlyNotice,
} from "../../features/account-shell/access";
import {
  DESTINATIONS,
  TEMPLATES_DESTINATION,
  authorizedDestinations,
  sanitaryDestinations,
  isAuthorized,
  type DestinationKey,
  type NavDestination,
} from "../../features/navigation/destinations";
import {
  contextAccount,
  resolveFocus,
  type ContextSelectorData,
} from "../../features/context/model";
import { readBrowserSession, type BrowserSession } from "../session/session";
import { callPrivateApi } from "../session/supabase-auth";
import { isDemoSession } from "../demo/session";

export interface AccountShell {
  readonly accountName: string | null;
  readonly userName: string | null;
  readonly userId: string | null;
  /** Effective mode from `subscriptions.effective_access`; null if the context is unavailable. */
  readonly mode: AccessMode | null;
  readonly notice: ReadOnlyNotice;
  readonly billingOwner: boolean;
  /** Null when the API could not say what the context may do: nothing is shown nor denied. */
  readonly capabilities: ContextCapabilities | null;
  /** Authorized destinations only (F6-07); empty when `capabilities` is null. */
  readonly destinations: NavDestination[];
  /** The API no longer recognizes the context (membership ended, account suspended, revoked). */
  readonly contextLost: boolean;
  /** Account, role, branch and machine of the topbar selector (F6-08). */
  readonly selector: ContextSelectorData;
}

type ApiSession = Pick<BrowserSession, "accessToken" | "contextId">;

const get = (session: ApiSession, path: string, timeoutMs = 5000) =>
  callPrivateApi(path, session, { signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);

const parse = async <T>(
  response: Response | null,
  schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } },
): Promise<T | null> => {
  if (!response?.ok) return null;
  const parsed = schema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data : null;
};

/**
 * Data of the account shell, read once per request (layout and page share it): the active
 * context (effective access mode, roles), the capabilities that decide the navigation, the
 * viewer's name and — only when the account is read-only — the subscription state that explains
 * why. Failures never block the page: each service still enforces and explains its permissions.
 */
export const loadAccountShell = (session: BrowserSession) =>
  loadShell(
    session.accessToken,
    session.contextId,
    session.focus?.branchId ?? null,
    session.focus?.machineId ?? null,
  );

// Keyed by primitives: layout and page read their own session object for the same request.
const loadShell = cache(
  async (
    accessToken: string,
    contextId: string | undefined,
    branchId: string | null,
    machineId: string | null,
  ): Promise<AccountShell> => {
    const session: ApiSession = { accessToken, contextId };
    const capabilitiesRequest = get(session, "session-contexts/current/capabilities").then((r) =>
      parse(r, contextCapabilitiesSchema),
    );
    const workspaceRequest = capabilitiesRequest.then(async (access) => {
      if (!access?.accountWide || !access.permissions.includes("equipment.read")) return null;
      // Keep this optional link on a short deadline. The demo page simulates its own loading.
      const path = isDemoSession(session) ? "equipment-workspace?limit=1" : "equipment-workspace";
      return parse(await get(session, path, 1000), machineAccessSchema);
    });
    const [currentResponse, capabilities, profile, contexts, options, workspace] =
      await Promise.all([
        get(session, "session-contexts/current"),
        capabilitiesRequest,
        get(session, "me").then((r) => parse(r, userProfileSchema)),
        get(session, "me/contexts").then((r) => parse(r, accessContextSchema.array())),
        // Resolved by the API within the context's reach; 403 means the role cannot pick one.
        get(session, "session-contexts/current/focus-options").then(
          (r): Promise<ContextSelectorData["options"]> | "forbidden" =>
            r?.status === 403 ? "forbidden" : parse(r, contextFocusOptionsSchema),
        ),
        workspaceRequest,
      ]);
    const current = await parse(currentResponse, accessContextSchema);
    const billingOwner = current ? isBillingOwner(current) : false;
    let subscription: SubscriptionView | null = null;
    if (current?.accessMode === "READ_ONLY")
      subscription = await parse(await get(session, "subscription"), subscriptionViewSchema);
    const destinations = capabilities ? authorizedDestinations(capabilities, workspace) : [];
    if (capabilities && isDemoSession(session)) {
      const orders = destinations.findIndex((item) => item.key === "orders");
      // Without Órdenes the group goes last rather than above Resumen.
      const at = orders < 0 ? destinations.length : orders + 1;
      destinations.splice(at, 0, ...sanitaryDestinations(capabilities.permissions));
      destinations.push(TEMPLATES_DESTINATION);
    }
    return {
      accountName: current?.accountName ?? null,
      userName: profile?.displayName ?? null,
      userId: profile?.id ?? null,
      mode: current?.accessMode ?? null,
      notice: readOnlyNotice(subscription, billingOwner),
      billingOwner,
      capabilities,
      destinations,
      // Gone from the identity's valid contexts too (membership ended, context revoked). A
      // suspended account keeps its context listed and shows «sin permiso» instead (F6-07).
      contextLost:
        currentResponse?.status === 404 &&
        contexts !== null &&
        !contexts.some((context) => context.id === contextId),
      selector: {
        current: current ? contextAccount(current) : null,
        accounts: contexts?.map(contextAccount) ?? null,
        options,
        ...resolveFocus({ branchId, machineId }, options),
      },
    };
  },
);

export interface DeniedDestination {
  readonly label: string;
  readonly correlationId: string;
}

/**
 * Check of a page opened by URL (F6-07): when the active context lacks the destination's
 * permission, the API audits the denial (actor, context, correlation, result) and the page shows
 * its "sin permiso" state instead of calling the service. Null means the page may render.
 */
export async function guardDestination(key: DestinationKey): Promise<DeniedDestination | null> {
  const session = await readBrowserSession();
  if (!session?.contextId) return null; // The layout redirects first.
  const { capabilities } = await loadAccountShell(session);
  const destination = DESTINATIONS.find((candidate) => candidate.key === key)!;
  if (!capabilities || isAuthorized(destination, capabilities)) return null;
  const correlationId = randomUUID();
  await callPrivateApi("session-contexts/current/navigation-denials", session, {
    method: "POST",
    headers: { "content-type": "application/json", "x-correlation-id": correlationId },
    body: JSON.stringify({
      destination: destination.key,
      permission: destination.permission,
      requiresMfa: "requiresMfa" in destination && destination.requiresMfa,
    }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null); // The page stays denied even if the audit call fails.
  return { label: destination.label, correlationId };
}
