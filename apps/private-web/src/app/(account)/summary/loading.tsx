import { PageWidth } from "@ice24/ui";
import { ServiceState } from "../../../components/system-state/service-state";

import "../../../features/summary/summary.css";

export default function LoadingSummary() {
  return (
    <PageWidth
      as="main"
      id="main-content"
      data-page-ready="false"
      className="summary-screen"
      aria-busy="true"
    >
      <header className="summary-hero">
        <h1>Resumen</h1>
        <ServiceState kind="loading" skeleton="cards" title="Cargando el resumen…" />
      </header>
    </PageWidth>
  );
}
