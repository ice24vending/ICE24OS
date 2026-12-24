import { test } from "@playwright/test";
import { offlineFieldFlow } from "./offline-field-flow";
test.use({ viewport: { width: 375, height: 900 } });
test("F7-19A conserva la firma al recargar sin red y sincroniza el dibujo verificado", async ({
  page,
  baseURL,
}) => {
  await offlineFieldFlow(page, baseURL!, undefined, { drawn: true });
});
test("offline field work survives reload and synchronizes photos before its single closure", async ({
  page,
  baseURL,
}) => {
  await offlineFieldFlow(page, baseURL!);
});
