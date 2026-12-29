import { NextResponse, type NextRequest } from "next/server";

import { REQUESTED_PATH_HEADER } from "./features/navigation/deep-links";
import { readDemoSession } from "./server/demo/session";
import { DEMO_COOKIE } from "./server/demo/state";

/**
 * Deep links (F6-11): layouts do not receive the URL, so the proxy passes it along. Without a
 * session the account layout sends the viewer to the login with this path as `next`, and a link
 * of another account asks to switch context. It only reads the URL: every check stays in the
 * layout and the API.
 */
export function proxy(request: NextRequest) {
  // Before the account layout redirects anonymous visitors or streams a loading shell.
  if (
    /^\/sanitario(?:\/|$)/u.test(request.nextUrl.pathname) &&
    !readDemoSession(request.cookies.get(DEMO_COOKIE)?.value)
  ) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const headers = new Headers(request.headers);
  headers.set(REQUESTED_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Pages only: not the BFF, Next assets, files with an extension, access pages nor the login.
  matcher: ["/((?!api/|_next/|access/|.*\\.).+)"],
};
