# Inventario de consumidores de Icon — UXD-27

El cambio compartido sólo agrega ocho entradas a `PATHS`; no cambia la firma, el render ni las formas anteriores. Inventario estático de referencias directas a Icon, IconName, ICON_NAMES y Spinner (incluye pruebas e historias). Los consumidores indirectos de Button, Card, Table y demás componentes conservan sus propiedades y variantes.

Variantes: tamaños 16/20/24/48; decorativo con aria-hidden o semántico con label; currentColor, trazo 2, extremos redondeados, viewBox 24. Las historias Playground, Juego y Matriz de estados ejercitan el catálogo; icon.test.ts recorre ICON_NAMES. Spinner permanece intacto.

- `apps/private-web/src/features/context/context-selector.tsx`
- `apps/private-web/src/features/demo/demo-panel.tsx`
- `apps/private-web/src/features/equipment/catalog-metadata.tsx`
- `apps/private-web/src/features/equipment/configuration-ui.tsx`
- `apps/private-web/src/features/equipment/workspace.tsx`
- `apps/private-web/src/features/jobs/detail.tsx`
- `apps/private-web/src/features/jobs/diagnosis.tsx`
- `apps/private-web/src/features/maintenance/maintenance-calendar.tsx`
- `apps/private-web/src/features/navigation/deep-link-prompt.tsx`
- `apps/private-web/src/features/navigation/destinations.ts`
- `apps/private-web/src/features/navigation/private-shell.tsx`
- `apps/private-web/src/features/navigation/return-focus.tsx`
- `apps/private-web/src/features/notifications/bell.tsx`
- `apps/private-web/src/features/notifications/center.tsx`
- `apps/private-web/src/features/sync/download-route.tsx`
- `apps/private-web/src/features/tickets/list-screen.tsx`
- `apps/private-web/src/features/work-orders/execution-screen.tsx`
- `apps/private-web/src/features/work-orders/work-orders-screen.tsx`
- `packages/ui/src/components/base/badge.stories.tsx`
- `packages/ui/src/components/base/badge.tsx`
- `packages/ui/src/components/base/banner.tsx`
- `packages/ui/src/components/base/button.stories.tsx`
- `packages/ui/src/components/base/button.tsx`
- `packages/ui/src/components/base/card.stories.tsx`
- `packages/ui/src/components/base/card.tsx`
- `packages/ui/src/components/base/choice.tsx`
- `packages/ui/src/components/base/field.tsx`
- `packages/ui/src/components/base/icon.stories.tsx`
- `packages/ui/src/components/base/icon.test.tsx`
- `packages/ui/src/components/base/icon.tsx`
- `packages/ui/src/components/base/navigation.stories.tsx`
- `packages/ui/src/components/base/navigation.tsx`
- `packages/ui/src/components/base/table.tsx`
- `packages/ui/src/components/base/tabs.tsx`
- `packages/ui/src/components/base/toast.tsx`
- `packages/ui/src/components/domain/comparator.tsx`
- `packages/ui/src/components/domain/critical-alert.tsx`
- `packages/ui/src/components/domain/job-status.tsx`
- `packages/ui/src/components/domain/machine-triad.tsx`
- `packages/ui/src/components/domain/sync-status.tsx`
- `packages/ui/src/patterns/layouts/dashboard-layout.tsx`
- `packages/ui/src/patterns/layouts/mobile-operational-layout.tsx`
- `packages/ui/src/patterns/layouts/wizard-layout.tsx`
- `packages/ui/src/patterns/status/system-state.tsx`
