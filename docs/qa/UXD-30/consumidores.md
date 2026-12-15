# Consumidores de UXD-30

Se revisaron los usos directos en JSX de `apps/` y `packages/`. `ListLayout` monta `FilterPanel`, `ViewSwitcher` usa `SegmentedControl` y `BranchStatus` usa `StatusTag`. Se incluyen los consumidores de `MetricLinks` porque ahora admite acentos opcionales. El inventario distingue las pantallas y los componentes de las historias y pruebas de ejemplo.

## Aplicaciones y biblioteca (46)

| Archivo                                                                | Componentes                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/private-web/src/app/(account)/audit/loading.tsx`                 | `ListLayout`                                                                                     |
| `apps/private-web/src/app/(account)/ice24/loading.tsx`                 | `ListLayout`                                                                                     |
| `apps/private-web/src/app/(account)/jobs/loading.tsx`                  | `ListLayout`                                                                                     |
| `apps/private-web/src/features/audit/detail.tsx`                       | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/audit/viewer.tsx`                       | `MoreFilters`, `FilterRange`, `ListLayout`, `Table`, `StatusTag`                                 |
| `apps/private-web/src/features/branches/detail-screen.tsx`             | `Table`, `StatusTag`, `BranchStatus`                                                             |
| `apps/private-web/src/features/branches/list-screen.tsx`               | `MoreFilters`, `ListLayout`, `Table`, `StatusTag`, `ViewSwitcher`, `MetricLinks`, `BranchStatus` |
| `apps/private-web/src/features/equipment/account-summary.tsx`          | `StatusTag`                                                                                      |
| `apps/private-web/src/features/equipment/catalog-panel.tsx`            | `FilterPanel`, `Table`, `SegmentedControl`                                                       |
| `apps/private-web/src/features/equipment/machine-configuration.tsx`    | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/equipment/machine-history.tsx`          | `Table`                                                                                          |
| `apps/private-web/src/features/equipment/transfers-table.tsx`          | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/files/file-card.tsx`                    | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/ice24/screen.tsx`                       | `ListLayout`, `Table`, `StatusTag`                                                               |
| `apps/private-web/src/features/jobs/center.tsx`                        | `ListLayout`, `Table`                                                                            |
| `apps/private-web/src/features/jobs/diagnosis.tsx`                     | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/machines/detail-screen.tsx`             | `StatusTag`                                                                                      |
| `apps/private-web/src/features/machines/list-screen.tsx`               | `ListLayout`, `Table`, `StatusTag`, `ViewSwitcher`, `MetricLinks`                                |
| `apps/private-web/src/features/machines/machine-activity.tsx`          | `SegmentedControl`                                                                               |
| `apps/private-web/src/features/maintenance/maintenance-calendar.tsx`   | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/maintenance/review-screen.tsx`          | `ListLayout`, `StatusTag`                                                                        |
| `apps/private-web/src/features/maintenance/scheduled-screen.tsx`       | `MoreFilters`, `FilterRange`, `ListLayout`, `Table`, `StatusTag`, `MetricLinks`                  |
| `apps/private-web/src/features/notifications/center.tsx`               | `Table`, `StatusTag`, `ViewSwitcher`, `MetricLinks`                                              |
| `apps/private-web/src/features/profile/profile-screen.tsx`             | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/shared/unassigned.tsx`                  | `StatusTag`                                                                                      |
| `apps/private-web/src/features/subscription/payment-history.tsx`       | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/subscription/status.tsx`                | `StatusTag`                                                                                      |
| `apps/private-web/src/features/summary/attention.tsx`                  | `StatusTag`                                                                                      |
| `apps/private-web/src/features/summary/summary-screen.tsx`             | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/sync/download-route.tsx`                | `StatusTag`                                                                                      |
| `apps/private-web/src/features/templates/list-screen.tsx`              | `ListLayout`, `Table`, `StatusTag`, `ViewSwitcher`                                               |
| `apps/private-web/src/features/tickets/detail-screen.tsx`              | `StatusTag`                                                                                      |
| `apps/private-web/src/features/tickets/list-screen.tsx`                | `MoreFilters`, `FilterRange`, `ListLayout`, `Table`, `StatusTag`, `ViewSwitcher`, `MetricLinks`  |
| `apps/private-web/src/features/users/member-screen.tsx`                | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/users/users-table.tsx`                  | `Table`, `StatusTag`                                                                             |
| `apps/private-web/src/features/work-orders/work-orders-collection.tsx` | `Table`, `StatusTag`, `ViewSwitcher`                                                             |
| `apps/private-web/src/features/work-orders/work-orders-screen.tsx`     | `FilterPanel`, `StatusTag`                                                                       |
| `packages/ui/src/components/base/view-switcher.tsx`                    | `SegmentedControl`                                                                               |
| `packages/ui/src/components/domain/critical-alert.tsx`                 | `StatusTag`                                                                                      |
| `packages/ui/src/components/domain/job-status.tsx`                     | `StatusTag`                                                                                      |
| `packages/ui/src/components/domain/machine-triad.tsx`                  | `StatusTag`                                                                                      |
| `packages/ui/src/components/domain/read-only.tsx`                      | `StatusTag`                                                                                      |
| `packages/ui/src/components/domain/sync-status.tsx`                    | `StatusTag`                                                                                      |
| `packages/ui/src/patterns/layouts/dashboard-layout.tsx`                | `StatusTag`                                                                                      |
| `packages/ui/src/patterns/layouts/list-layout.tsx`                     | `FilterPanel`                                                                                    |
| `packages/ui/src/patterns/layouts/stories-kit.tsx`                     | `ListLayout`, `Table`, `StatusTag`                                                               |

## Historias (7)

| Archivo                                                     | Componentes                                 |
| ----------------------------------------------------------- | ------------------------------------------- |
| `packages/ui/src/components/base/badge.stories.tsx`         | `StatusTag`                                 |
| `packages/ui/src/components/base/card.stories.tsx`          | `StatusTag`                                 |
| `packages/ui/src/components/base/table.stories.tsx`         | `Table`, `StatusTag`                        |
| `packages/ui/src/components/base/view-switcher.stories.tsx` | `SegmentedControl`, `ViewSwitcher`          |
| `packages/ui/src/patterns/layouts/list-layout.stories.tsx`  | `FilterPanel`, `MoreFilters`, `FilterRange` |
| `packages/ui/src/stories/machine-file.stories.tsx`          | `StatusTag`                                 |
| `packages/ui/src/stories/patterns.stories.tsx`              | `Table`                                     |

## Pruebas unitarias (4)

| Archivo                                                  | Componentes                                               |
| -------------------------------------------------------- | --------------------------------------------------------- |
| `packages/ui/src/components/base/display.test.tsx`       | `StatusTag`                                               |
| `packages/ui/src/components/base/table.test.tsx`         | `Table`, `StatusTag`                                      |
| `packages/ui/src/components/base/view-switcher.test.tsx` | `SegmentedControl`, `ViewSwitcher`                        |
| `packages/ui/src/patterns/layouts/layouts.test.tsx`      | `FilterPanel`, `MoreFilters`, `FilterRange`, `ListLayout` |
