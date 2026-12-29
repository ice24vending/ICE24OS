import { redirect } from "next/navigation";
import { readBrowserSession } from "../../server/session/session";
import { guardDestination } from "../../server/account/shell";
import { DestinationDenied } from "../navigation/destination-denied";
import { BranchesScreen } from "./list-screen";
import { demoStateOf } from "../../server/demo/session";
import { demoQuote } from "../../server/demo/quote";
import { BranchImpact } from "../subscription/demo-plan";
import "./branches.css";

export async function BranchesPage({ id, create = false }: { id?: string; create?: boolean }) {
  const session = await readBrowserSession();
  if (!session) redirect("/?error=expired");
  if (!session.contextId) redirect("/access/context");
  const denied = await guardDestination("branches");
  if (denied) return <DestinationDenied denied={denied} />;
  const demo = create && demoStateOf(session);
  const quote = demo && demo.mode === "ACTIVE" ? demoQuote(demo) : null;
  return (
    <BranchesScreen
      key={`${session.contextId}:${id ?? create}`}
      id={id}
      create={create}
      impact={quote && <BranchImpact quote={quote} />}
      contextId={session.contextId}
      csrfToken={session.csrfToken}
    />
  );
}
