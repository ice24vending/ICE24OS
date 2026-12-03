import { NOTIFICATION_EVENT_RULES } from "@ice24/contracts";
import { expect, it } from "vitest";
import { notificationTypeLabel } from "./notification-labels";

it("labels every produced event and the demo machine event in operational Spanish", () => {
  for (const { type } of Object.values(NOTIFICATION_EVENT_RULES)) {
    expect(notificationTypeLabel(type)).not.toBe("Aviso de la cuenta");
    expect(notificationTypeLabel(type)).not.toContain(type);
  }
  expect(notificationTypeLabel("machine.out_of_service")).toBe("Máquina fuera de servicio");
});

it("uses a readable fallback for an unknown technical key", () => {
  expect(notificationTypeLabel("new.internal_event")).toBe("Aviso de la cuenta");
});
