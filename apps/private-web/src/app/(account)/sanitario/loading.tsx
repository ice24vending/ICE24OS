import { PageHeader, PageWidth } from "@ice24/ui";
import { ServiceState } from "../../../components/system-state/service-state";

export default function Loading() {
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="template-screen template-screen--base"
      aria-busy="true"
      data-page-ready="false"
    >
      <PageHeader title="Control sanitario" description="Datos ficticios" />
      <ServiceState kind="loading" skeleton="cards" title="Cargando registros…" />
    </PageWidth>
  );
}
