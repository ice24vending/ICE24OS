import { EquipmentSectionPage } from "../../../features/equipment/section-page";

export const metadata = { title: "Configuración de cuenta" };

export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pestana?: string | string[] }>;
}) {
  // «Cancelar» and «Volver a Usuarios» of UXD-09 land on the Usuarios tab.
  const { pestana } = await searchParams;
  const tab =
    pestana === "configuracion"
      ? "configuration"
      : pestana === "usuarios"
        ? "users"
        : pestana === "transferencias"
          ? "transfers"
          : undefined;
  return <EquipmentSectionPage section="account" initialTab={tab} />;
}
