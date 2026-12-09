// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import { webcrypto } from "node:crypto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OfflineOrderPackage } from "@ice24/contracts";
import { readProtectedRecord } from "@ice24/offline";
import { LocalPhoto } from "./local-photo";
import { offlineDb, storeLocalOrder } from "./local-orders";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoWorkOrders } from "../../server/demo/work-orders";

const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const packet = (): OfflineOrderPackage => ({
  formatVersion: 1,
  accountId: id(1),
  userId: id(2),
  order: demoWorkOrders(new DemoRequest(defaultDemoState(), Date.now()))[3]!,
  execution: null,
  lease: {
    id: id(3),
    deviceId: id(4),
    userId: id(2),
    downloadedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  },
  policy: "F7-D03-proposal",
});
beforeEach(async () => {
  vi.stubGlobal("Blob", NodeBlob);
  vi.stubGlobal("File", NodeFile);
  vi.stubGlobal("crypto", webcrypto);
  await offlineDb.open();
});
afterEach(async () => {
  cleanup();
  await offlineDb.delete();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("protects a photo during preparation and storage failure, then retries the retained original", async () => {
  const value = packet();
  await storeLocalOrder(value);
  let finishDecode!: (bitmap: { width: number; height: number; close: () => void }) => void;
  const bitmap = { width: 20, height: 20, close: vi.fn() };
  vi.stubGlobal(
    "createImageBitmap",
    vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishDecode = resolve;
          }),
      )
      .mockResolvedValue(bitmap),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) =>
    callback(new Blob(["prepared-fictional-photo"], { type: "image/jpeg" })),
  );
  const estimate = vi.fn().mockResolvedValue({ quota: 10, usage: 10 });
  vi.stubGlobal("navigator", { storage: { estimate } });
  const verified = vi.fn();
  const pending = vi.fn();
  render(
    <LocalPhoto
      packet={value}
      code="PHOTO"
      label="Foto ficticia"
      onVerified={verified}
      onPending={pending}
    />,
  );
  fireEvent.change(screen.getByLabelText("Foto ficticia"), {
    target: {
      files: [new File(["original-fictional-photo"], "fixture.png", { type: "image/png" })],
    },
  });
  expect(pending).toHaveBeenLastCalledWith(true);
  expect(verified).not.toHaveBeenCalled();
  await act(async () => {
    finishDecode(bitmap);
  });
  await screen.findByRole("button", { name: "Reintentar guardar foto" });
  expect(pending).toHaveBeenLastCalledWith(true);
  expect(verified).not.toHaveBeenCalled();
  expect(await offlineDb.evidence.count()).toBe(0);
  estimate.mockResolvedValue({ quota: 10_000_000, usage: 0 });
  fireEvent.click(screen.getByRole("button", { name: "Reintentar guardar foto" }));
  await waitFor(() => expect(verified).toHaveBeenCalledOnce());
  expect(pending).toHaveBeenLastCalledWith(false);
  const evidence = verified.mock.calls[0]![0] as { fileId: string };
  expect(
    await (
      await readProtectedRecord(offlineDb, "evidence", value, `${evidence.fileId}:original`)
    )?.text(),
  ).toBe("original-fictional-photo");
  expect(
    await (await readProtectedRecord(offlineDb, "evidence", value, evidence.fileId))?.text(),
  ).toBe("prepared-fictional-photo");
  expect((await offlineDb.pendingOperations.get(evidence.fileId))?.state).toBe("pending");
});

it("releases the pending guard after rejecting an invalid file without claiming it was saved", async () => {
  const value = packet();
  await storeLocalOrder(value);
  const pending = vi.fn();
  const verified = vi.fn();
  render(
    <LocalPhoto
      packet={value}
      code="PHOTO"
      label="Foto ficticia"
      onVerified={verified}
      onPending={pending}
    />,
  );
  fireEvent.change(screen.getByLabelText("Foto ficticia"), {
    target: { files: [new File(["invalid"], "fixture.txt", { type: "text/plain" })] },
  });
  await screen.findByText(/Selecciona JPG, PNG o WebP/);
  expect(pending).toHaveBeenLastCalledWith(false);
  expect(verified).not.toHaveBeenCalled();
  expect(await offlineDb.evidence.count()).toBe(0);
});
