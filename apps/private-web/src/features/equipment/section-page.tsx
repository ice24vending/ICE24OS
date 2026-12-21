import { redirect } from "next/navigation";
import { subscriptionViewSchema } from "@ice24/contracts";
import { readBrowserSession } from "../../server/session/session";
import { guardDestination } from "../../server/account/shell";
import { callPrivateApi } from "../../server/session/supabase-auth";
import { DestinationDenied } from "../navigation/destination-denied";
import { planLabel } from "./account-model";
import { demoStateOf } from "../../server/demo/session";
import { EquipmentWorkspace, type WorkspaceSection } from "./workspace";
import "./equipment.css";
import "../users/users.css";
import "../machines/machines.css";

/** «Mi cuenta» shows the plan only to roles the API lets read the subscription (UXD-08). */
async function readPlan(session: NonNullable<Awaited<ReturnType<typeof readBrowserSession>>>) {
  const response = await callPrivateApi("subscription", session, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!response?.ok) return null;
  const parsed = subscriptionViewSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? planLabel(parsed.data, Boolean(demoStateOf(session))) : null;
}

/** Server body shared by the equipment destinations (F6-D03): one sidebar entry per section. */
export async function EquipmentSectionPage({
  section,
  initialTab,
}: {
  section: WorkspaceSection;
  initialTab?: string | undefined;
}) {
  const session = await readBrowserSession();
  if (!session) redirect("/?error=expired");
  if (!session.contextId) redirect("/access/context");
  const denied = await guardDestination(section);
  if (denied) return <DestinationDenied denied={denied} />;
  return (
    <EquipmentWorkspace
      key={
        section === "machines"
          ? [section, session.contextId, session.focus?.branchId, session.focus?.machineId].join(
              ":",
            )
          : `${section}:${session.contextId}`
      }
      csrfToken={session.csrfToken}
      contextId={session.contextId}
      section={section}
      focus={section === "machines" ? session.focus : undefined}
      initialTab={initialTab}
      plan={section === "account" ? await readPlan(session) : null}
    />
  );
}
