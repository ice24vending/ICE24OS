import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hadBrowserSession, readBrowserSession } from "../../server/session/session";
import { loadAccountShell } from "../../server/account/shell";
import {
  AccessProvider,
  OfflineBanner,
  ReadOnlyBanner,
} from "../../features/account-shell/access-provider";
import { helpTips } from "../../features/navigation/help-tips";
import { demoStateOf } from "../../server/demo/session";
import { PrivateShell } from "../../features/navigation/private-shell";
import { AccountPage } from "../../features/account-shell/account-page";
import { PendingOperationsBanner } from "../../components/system-state/pending-banner";
import { OfflineScope } from "../../components/offline-scope";
import {
  REQUESTED_PATH_HEADER,
  contextLocation,
  decideLink,
  linkContext,
  loginLocation,
  nextPath,
} from "../../features/navigation/deep-links";
import { DeepLinkPrompt } from "../../features/navigation/deep-link-prompt";
import { UnsavedChangesGuard } from "../../features/navigation/unsaved-guard";
import "../../features/account-shell/account-shell.css";
import "../../features/navigation/navigation.css";
import "../../features/context/context.css";
import "../../features/notifications/notifications.css";
import "../../features/templates/templates.css";

export const dynamic = "force-dynamic";

/** Permissions that let a role change account records; attending a notice or the own profile
 * does not count. */
const WRITE_PERMISSION = /[.-](?:create|edit|manage|upload|execute|assign|review)$/;

/**
 * Shell of every page that works inside an account context: responsive navigation built on the
 * server from the context's capabilities (F6-06, F6-07), the global read-only and offline
 * banners, the local queue indicator (F6-10), the context selector (F6-08) and the access mode
 * shared by write controls (F5-15). Deep links (F6-11) come back here after signing in, and a
 * link of another account or branch asks to switch before showing the page.
 */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const path = nextPath((await headers()).get(REQUESTED_PATH_HEADER));
  const session = await readBrowserSession();
  if (!session) redirect(loginLocation(path, (await hadBrowserSession()) ? "expired" : null));
  if (!session.contextId) redirect(contextLocation(path));
  const shell = await loadAccountShell(session);
  // Access lost since the context was chosen: back to the list of valid contexts, with the reason.
  if (shell.contextLost) redirect("/access/context?error=lost");
  const decision = path === null ? null : decideLink(linkContext(path), shell.selector);
  return (
    <AccessProvider
      initialMode={shell.mode}
      userId={shell.userId}
      initialNotice={shell.notice}
      billingOwner={shell.billingOwner}
    >
      <PrivateShell
        destinations={shell.destinations}
        tips={helpTips(shell.destinations, shell.capabilities, Boolean(demoStateOf(session)))}
        menuAvailable={shell.capabilities !== null}
        userName={shell.userName}
        contextId={session.contextId}
        selector={shell.selector}
        csrfToken={session.csrfToken}
      >
        <ReadOnlyBanner
          consultOnly={
            shell.capabilities !== null &&
            !shell.capabilities.permissions.some((code) => WRITE_PERMISSION.test(code))
          }
        />
        <OfflineScope
          accountId={shell.selector.current?.accountId ?? null}
          userId={shell.userId}
          expiresAt={session.expiresAt}
        />
        <OfflineBanner />
        <PendingOperationsBanner accountId={shell.selector.current?.accountId ?? null} />
        <UnsavedChangesGuard expiresAt={session.expiresAt} />
        {decision && path ? (
          <DeepLinkPrompt decision={decision} path={path} csrfToken={session.csrfToken} />
        ) : (
          <AccountPage>{children}</AccountPage>
        )}
      </PrivateShell>
    </AccessProvider>
  );
}
