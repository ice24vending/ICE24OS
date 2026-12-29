"use client";
import { useState } from "react";
import { Button, Dialog } from "@ice24/ui";

export function DemoActions({ canManage, trial }: { canManage: boolean; trial: boolean }) {
  const [open, setOpen] = useState<"plan" | "billing" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <div className="demo-billing-actions">
        <Button variant="secondary" onClick={() => setOpen("plan")}>
          Ver plan
        </Button>
        {canManage && (
          <>
            <Button variant="secondary" icon="settings" onClick={() => setOpen("billing")}>
              Facturación
            </Button>
            <Button
              variant="tertiary"
              icon="document"
              onClick={() => {
                const history = document.getElementById("payment-history-title");
                history?.focus();
                history?.scrollIntoView({ block: "center" });
              }}
            >
              Ver comprobantes
            </Button>
          </>
        )}
      </div>
      {!canManage && <p>Solo el propietario de la cuenta puede gestionar la facturación.</p>}
      <Dialog
        open={open !== null}
        onClose={close}
        title={open === "plan" ? "Plan Mantenimiento" : "Facturación"}
        footer={<Button onClick={close}>Cerrar</Button>}
      >
        {open === "plan" ? (
          <>
            <p>
              La mensualidad depende de las sucursales activas. Puedes agregar usuarios y máquinas
              sin costo adicional.
            </p>
            {trial ? (
              <p>Durante la prueba de 14 días solo se muestra una estimación al contratar.</p>
            ) : (
              <p>
                Una nueva sucursal paga desde el día del alta hasta el día anterior a la renovación.
                Si la archivas, deja de contar en la siguiente renovación, sin reembolso.
              </p>
            )}
          </>
        ) : (
          <p>
            El propietario gestiona el método de pago y consulta los comprobantes en Stripe. ICE24
            OS no timbra facturas.
          </p>
        )}
        <p>En esta demo no hay cobros reales ni se abre Stripe.</p>
      </Dialog>
    </>
  );
}
