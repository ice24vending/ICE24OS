import { beforeEach, describe, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({ shell: vi.fn(), session: vi.fn() }));
vi.mock("../../server/session/session", () => ({ readBrowserSession: fixtures.session }));
vi.mock("../../server/account/shell", () => ({ loadAccountShell: fixtures.shell }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
import { TicketsPage } from "./tickets-page";

const machine = "c0000000-0000-4000-8000-000000000001";
const other = "c0000000-0000-4000-8000-000000000002";
const branch = "b0000000-0000-4000-8000-000000000001";
const shell = () => ({
  capabilities: { permissions: ["maintenance.tickets-read", "maintenance.tickets-create"] },
  mode: "ACTIVE",
  selector: {
    branch: { id: branch },
    machine: null,
    options: {
      machines: [
        { id: machine, code: "ICE24-MTY-0001", name: "Centro", branchId: branch },
        { id: other, code: "ICE24-MTY-0002", name: "Norte", branchId: "another-branch" },
      ],
    },
  },
});
beforeEach(() => {
  fixtures.session.mockResolvedValue({ contextId: "context", csrfToken: "csrf" });
  fixtures.shell.mockResolvedValue(shell());
});
describe("report page context", () => {
  it("offers only authorized machines in the selected branch and preserves the origin", async () => {
    const origin = "/maintenance/tickets?priority=high&cuenta=account&sucursal=branch";
    const page = await TicketsPage({ mode: "create", query: { desde: origin } });
    expect(page.props.machines).toEqual([{ id: machine, label: "ICE24-MTY-0001 · Centro" }]);
    expect(page.props.returnHref).toBe(origin);
    expect(page.props.canUpload).toBe(false);
  });
  it("keeps an unavailable selector as an error, not an empty authorized set", async () => {
    const data = shell();
    fixtures.shell.mockResolvedValue({ ...data, selector: { ...data.selector, options: null } });
    const page = await TicketsPage({ mode: "create" });
    expect(page.props.failure).toBe("error");
  });
  it("does not trust an external return URL", async () => {
    const page = await TicketsPage({ mode: "create", query: { desde: "https://evil.invalid" } });
    expect(page.props.returnHref).toBe("/maintenance/tickets");
  });
});
