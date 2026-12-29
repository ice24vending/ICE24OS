import { NextResponse } from "next/server";
import { DemoRequest } from "../../../server/demo/api";
import { receiveDemoEvidence } from "../../../server/demo/field-evidence";

import { isDemoModeEnabled } from "../../../server/demo/mode";
import { safePath } from "../../../features/context/model";
import { nextPath } from "../../../features/navigation/deep-links";
import { clearDemoCookie, writeDemoCookie } from "../../../server/demo/session";
import {
  DEMO_COOKIE,
  decodeDemoState,
  defaultDemoState,
  normalizeDemoState,
} from "../../../server/demo/state";

/** Outside the demo mode this route does not exist. */
const notFound = () => new NextResponse(null, { status: 404 });

/** Internal page to return to; anything else (absolute, protocol-relative, API) is ignored. */
const safeReturn = (value: FormDataEntryValue | null) => safePath(value) ?? "/summary";

const cookieOf = (request: Request) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${DEMO_COOKIE}=`))
    ?.slice(DEMO_COOKIE.length + 1);

/** Demo-only stand-in for the direct PUT to storage. No image is retained. */
export async function PUT(request: Request) {
  if (!isDemoModeEnabled()) return notFound();
  const current = decodeDemoState(cookieOf(request));
  if (!current || request.headers.get("origin") !== new URL(request.url).origin) return notFound();
  return receiveDemoEvidence(new DemoRequest(current, Date.now()), request);
}

/** `/?demo=1` lands here: starts the demo as the account owner, on the deep link if any (F6-11). */
export function GET(request: Request): NextResponse {
  if (!isDemoModeEnabled()) return notFound();
  const next = nextPath(new URL(request.url).searchParams.get("next")) ?? "/summary";
  const response = NextResponse.redirect(new URL(next, request.url), 303);
  writeDemoCookie(response, decodeDemoState(cookieOf(request)) ?? defaultDemoState());
  return response;
}

/** The floating "Demo" panel: persona, account, branch, account mode, network and scenario. */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isDemoModeEnabled()) return notFound();
  const current = decodeDemoState(cookieOf(request));
  const form = await request.formData();
  if (
    current === undefined ||
    request.headers.get("origin") !== new URL(request.url).origin ||
    form.get("csrfToken") !== current.csrf
  )
    return NextResponse.json({ message: "Solicitud no autorizada." }, { status: 403 });
  if (form.get("action") === "exit") {
    const response = NextResponse.redirect(new URL("/", request.url), 303);
    clearDemoCookie(response);
    return response;
  }
  const field = (name: string) => form.get(name) ?? undefined;
  const next = normalizeDemoState(
    {
      persona: field("persona"),
      account: field("account"),
      // A new account starts at its first branch; the branch list belongs to the old one.
      branch: field("account") === current.account ? field("branch") : undefined,
      mode: field("mode"),
      network: field("network"),
      scenario: field("scenario"),
      billing: field("billing"),
      maintenance: field("maintenance"),
    },
    current,
  );
  const response = NextResponse.redirect(
    new URL(
      next.persona === "technician" &&
        next.maintenance === "downloaded" &&
        current.maintenance !== "downloaded" &&
        process.env.NEXT_PUBLIC_ICE24_OFFLINE_SHELL === "1"
        ? `/maintenance/work-orders/10000000-0000-4000-8000-${(next.account === "bajio" ? 3003 : 2003).toString(16).padStart(12, "0")}/execute`
        : safeReturn(form.get("returnTo")),
      request.url,
    ),
    303,
  );
  writeDemoCookie(response, next);
  return response;
}
