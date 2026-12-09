// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import { useEffect } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WorkOrderExecutionDetail } from "@ice24/contracts";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { hasUnsavedChanges } from "../context/unsaved-changes";
import { ExecutionScreen } from "./execution-screen";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoWorkOrders } from "../../server/demo/work-orders";

const uploads = vi.hoisted(() => ({ mounts: 0, unmounts: 0, files: [] as File[] }));
// Only the network uploader boundary is doubled: no upload or antivirus success is simulated.
vi.mock("../files/uploader", () => ({
  FileUploader({ selectedFile }: { selectedFile: File }) {
    useEffect(() => {
      uploads.mounts++;
      uploads.files.push(selectedFile);
      return () => {
        uploads.unmounts++;
      };
    }, [selectedFile]);
    return (
      <section aria-label="Subida externa simulada">
        <p>{selectedFile.name}</p>
        <label>
          Estado conservado del doble
          <input defaultValue="Sin enviar" />
        </label>
        <button type="button">Enviar foto (doble externo)</button>
      </section>
    );
  },
}));
const order = demoWorkOrders(new DemoRequest(defaultDemoState(), Date.now()))[3]!;
const detail: WorkOrderExecutionDetail = {
  revisions: [],
  reviews: [],
  missing: [],
  outOfRange: [],
  canExecute: true,
  canReview: true,
  canRequestCorrection: false,
  canReopen: false,
};
function View({
  mode = "execute",
  permitted = true,
}: {
  mode?: "execute" | "review";
  permitted?: boolean;
}) {
  return (
    <AccessProvider
      initialMode="ACTIVE"
      initialNotice={readOnlyNotice(null, false)}
      billingOwner={false}
    >
      <ExecutionScreen
        order={order}
        detail={{ ...detail, canExecute: permitted, canReview: permitted }}
        mode={mode}
        contextId="context"
        csrfToken="fixture"
      />
    </AccessProvider>
  );
}
let online = true;
beforeEach(() => {
  online = true;
  uploads.mounts = uploads.unmounts = 0;
  uploads.files = [];
  vi.stubGlobal("File", NodeFile);
  vi.stubGlobal("Blob", NodeBlob);
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) =>
    callback(new Blob(["derivada-ficticia"], { type: "image/jpeg" })),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function deferredPhoto() {
  const bitmap = { width: 20, height: 20, close: vi.fn() };
  let finish!: () => void;
  vi.stubGlobal(
    "createImageBitmap",
    vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve(bitmap);
          }),
      )
      .mockResolvedValue(bitmap),
  );
  return () =>
    act(async () => {
      finish();
    });
}
function selectPhoto(type = "image/png") {
  const original = new File(["original-ficticio"], "campo-ficticio.png", { type });
  fireEvent.change(screen.getByLabelText("Foto antes · mínimo 1", { selector: "input" }), {
    target: { files: [original] },
  });
  return original;
}
async function connection(value: boolean) {
  await act(async () => {
    online = value;
    window.dispatchEvent(new Event(value ? "online" : "offline"));
  });
}

it("protects preparation immediately and retains the capture and uploader across disconnection and reconnection", async () => {
  const finish = deferredPhoto();
  render(<View />);
  const original = selectPhoto();
  expect(createImageBitmap).toHaveBeenCalledWith(original);
  expect(hasUnsavedChanges()).toBe(true);
  expect(
    (screen.getByRole("button", { name: "Guardar borrador" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(
    (screen.getByRole("button", { name: "Revisar cierre" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  await connection(false);
  expect(screen.getByRole("heading", { name: "Adjuntar fotos" })).toBeDefined();
  expect(
    screen.getByLabelText("Foto antes · mínimo 1", { selector: "input" }).matches(":disabled"),
  ).toBe(true);
  await finish();
  const upload = await screen.findByRole("region", { name: "Subida externa simulada" });
  expect(within(upload).getByRole("button").matches(":disabled")).toBe(true);
  expect(uploads.files[0]?.name).toBe("campo-ficticio.jpg");
  const prepared = uploads.files[0];
  expect(uploads.mounts).toBe(1);
  await connection(true);
  fireEvent.change(within(upload).getByLabelText("Estado conservado del doble"), {
    target: { value: "Captura preparada sin enviar" },
  });
  await connection(false);
  await connection(true);
  expect(screen.getByRole("region", { name: "Subida externa simulada" })).toBe(upload);
  expect(screen.getByDisplayValue("Captura preparada sin enviar")).toBeDefined();
  expect(uploads.mounts).toBe(1);
  expect(uploads.unmounts).toBe(0);
  expect(uploads.files[0]).toBe(prepared);
  expect(await original.text()).toBe("original-ficticio");
  expect(within(upload).getByRole("button").matches(":disabled")).toBe(false);
  expect(hasUnsavedChanges()).toBe(true);
});

it("blocks changing the correction action while a photo prepares and ignores its late result after authorization is revoked", async () => {
  const user = userEvent.setup();
  const finish = deferredPhoto();
  const view = render(<View mode="review" />);
  await user.selectOptions(screen.getByLabelText("Acción"), "correct");
  selectPhoto();
  expect((screen.getByLabelText("Acción") as HTMLSelectElement).disabled).toBe(true);
  await user.selectOptions(screen.getByLabelText("Acción"), "review");
  expect((screen.getByLabelText("Acción") as HTMLSelectElement).value).toBe("correct");
  view.rerender(<View mode="review" permitted={false} />);
  expect(screen.queryByRole("heading", { name: "Adjuntar fotos" })).toBeNull();
  await finish();
  expect(uploads.mounts).toBe(0);
  expect(screen.queryByRole("region", { name: "Subida externa simulada" })).toBeNull();
  await waitFor(() => expect(hasUnsavedChanges()).toBe(false));
});

it("releases the preparation guard when the selected file cannot be processed", async () => {
  render(<View />);
  selectPhoto("text/plain");
  await screen.findByText(/Selecciona JPG, PNG o WebP/);
  await waitFor(() => expect(hasUnsavedChanges()).toBe(false));
  expect(
    (screen.getByRole("button", { name: "Guardar borrador" }) as HTMLButtonElement).disabled,
  ).toBe(false);
  expect(uploads.mounts).toBe(0);
});
