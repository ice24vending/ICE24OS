const TYPES: Readonly<Record<string, string>> = {
  "subscription.payment_failed": "Pago de suscripción rechazado",
  "subscription.read_only": "Cuenta en modo de solo lectura",
  "files.security_alert": "Alerta de seguridad de un archivo",
  "file.scan_clean": "Archivo verificado",
  "machine.failure": "Falla de máquina",
  "machine.out_of_service": "Máquina fuera de servicio",
  "maintenance.review": "Revisión de mantenimiento",
  "maintenance.due_soon": "Mantenimiento próximo",
};

/** Unknown event keys remain support data; they never become the user's business heading. */
export const notificationTypeLabel = (type: string): string => TYPES[type] ?? "Aviso de la cuenta";
