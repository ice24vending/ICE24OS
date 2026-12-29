import { test } from "@playwright/test";
import { offlineFieldFlow } from "../maintenance/offline-field-flow";

test("UXD-25 descarga guiada, recarga sin red y sincronización íntegra", async ({
  page,
  baseURL,
}) => {
  await offlineFieldFlow(page, baseURL!, undefined, { guided: true });
});
test("UXD-25 guía y evidencia conservadas tras respuesta perdida y reintento", async ({
  page,
  baseURL,
}) => {
  await offlineFieldFlow(page, baseURL!, undefined, { guided: true, lostResponse: true });
});
test("UXD-25 conflicto guiado conserva las respuestas y requiere resolución autorizada", async ({
  page,
  baseURL,
}) => {
  await offlineFieldFlow(page, baseURL!, undefined, { guided: true, conflict: true, drawn: true });
});
