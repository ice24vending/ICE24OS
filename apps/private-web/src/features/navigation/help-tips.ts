import type { ContextCapabilities } from "@ice24/contracts";
import type { NavDestination } from "./destinations";
import type { HelpTips } from "./navigation-help";

/** Only send applicable instructions. The two consultation steps also work offline or read-only. */
export function helpTips(
  destinations: readonly NavDestination[],
  capabilities: ContextCapabilities | null,
  preview = false,
): HelpTips {
  if (!capabilities) return {};
  const can = (permission: string) => capabilities.permissions.includes(permission);
  const tips: HelpTips = {};
  for (const { key } of destinations) {
    if (preview && key === "subscription" && can("subscriptions.read"))
      tips.subscription = [
        "Comprueba el importe de la demo",
        "Cada sucursal activa suma una mensualidad. Los usuarios y las máquinas son ilimitados dentro de cada una.",
      ];
    if (key === "orders") {
      if (can("maintenance.orders-execute"))
        tips.orders = [
          "Registra el trabajo",
          "En una orden asignada a ti, completa la ejecución y guarda las evidencias.",
        ];
      else if (can("maintenance.orders-review"))
        tips.orders = [
          "Revisa el cierre",
          "Abre una orden en revisión para consultar el trabajo realizado y su evidencia.",
        ];
    }
    if (key === "tickets" && can("maintenance.tickets-create"))
      tips.tickets = [
        "Reporta una falla",
        "Elige la máquina afectada y describe el problema en un ticket nuevo.",
      ];
    if (key === "activities" && can("maintenance.orders-assign"))
      tips.activities = [
        "Asigna un técnico",
        "En una actividad disponible, elige al responsable para crear la orden.",
      ];
    if (key === "files" && can("files.upload"))
      tips.files = [
        "Sube un archivo",
        "Selecciona el documento y espera la confirmación de la carga.",
      ];
    if (
      key === "users" &&
      can("identity.membership-manage") &&
      can("equipment.manage") &&
      capabilities.mfaVerified
    )
      tips.users = [
        "Invita a una persona",
        "Define su rol y limita el acceso a las sucursales o máquinas necesarias.",
      ];
    if (key === "requests" && can("equipment.manage"))
      tips.requests = [
        "Prepara el alta",
        "Abre Nueva solicitud y completa los datos del equipo antes de enviarlo a revisión.",
      ];
    if (key === "branches" && can("equipment.manage") && capabilities.accountWide)
      tips.branches = [
        "Registra una ubicación",
        "Elige Nueva sucursal y completa los datos de ubicación y contacto.",
      ];
  }
  return tips;
}
