import { describe, expect, it, vi } from "vitest";
import { callPrivateApi } from "../session/supabase-auth";
import { loadAccountShell } from "./shell";

vi.mock("../session/supabase-auth", () => ({ callPrivateApi: vi.fn() }));

const session = { accessToken: "test", refreshToken: "", expiresAt: 0, csrfToken: "" };

function setup(accountWide: boolean, permissions: string[]) {
  const workspace = vi.fn(async () =>
    Response.json({
      canManage: true,
      hasMfa: true,
      accessMode: "ACTIVE",
      configuration: { accountCatalog: true, accountFrequencies: "edit", machineBranches: "ALL" },
    }),
  );
  const profile = vi.fn(async () => new Response(null, { status: 503 }));
  vi.mocked(callPrivateApi).mockImplementation(async (path) => {
    if (path === "session-contexts/current/capabilities")
      return Response.json({ accountWide, permissions, mfaVerified: true });
    if (path === "equipment-workspace") return workspace();
    if (path === "me") return profile();
    return new Response(null, { status: 503 });
  });
  return { workspace, profile };
}

describe("account configuration navigation", () => {
  it.each([
    { accountWide: false, permissions: ["equipment.read"] },
    { accountWide: true, permissions: [] },
  ])("skips the workspace for %o", async ({ accountWide, permissions }) => {
    const { workspace } = setup(accountWide, permissions);
    await loadAccountShell(session);
    expect(workspace).not.toHaveBeenCalled();
  });

  it("keeps the rest of the menu when the workspace fails", async () => {
    const { workspace } = setup(true, ["equipment.read"]);
    workspace.mockRejectedValueOnce(new Error("offline"));
    const { destinations } = await loadAccountShell(session);
    expect(workspace).toHaveBeenCalledOnce();
    const keys = destinations.map((item) => item.key);
    expect(keys).toContain("machines");
    expect(keys).not.toContain("configuration");
  });

  it("starts the workspace while the profile is still pending", async () => {
    const { workspace, profile } = setup(true, ["equipment.read"]);
    let finishProfile!: (response: Response) => void;
    profile.mockReturnValueOnce(
      new Promise((resolve) => {
        finishProfile = resolve;
      }),
    );
    const shell = loadAccountShell(session);
    try {
      await vi.waitFor(() => expect(workspace).toHaveBeenCalledOnce());
    } finally {
      finishProfile(new Response(null, { status: 503 }));
    }
    expect((await shell).destinations.map((item) => item.key)).toContain("configuration");
  });
});
