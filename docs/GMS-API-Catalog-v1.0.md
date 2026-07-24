# GMS REST API Catalog (Module-by-Module)

| Attribute | Value |
| --- | --- |
| **Version** | 1.0 |
| **As of** | 2026-07-23 |
| **Base path** | `/api/v1` |
| **Auth** | Bearer Sanctum token + `X-Tenant` (staff/customer) |
| **Branch** | Optional `X-Branch-Id` (uuid or id) |
| **Envelope** | `{ "data": ... }` / `{ "error": { "code", "message", "fields?" } }` |

**Legend:** ✅ Implemented · 🔲 Planned (contract reserved)  
**Related:** [Documentation Package](./GMS-Documentation-v1.0.md) · [Mobile Client Guide](./GMS-Mobile-Client-Guide-v0.1.md)

---

## Platform (`/platform`)

| Status | Method | Path | Notes |
| --- | --- | --- | --- |
| ✅ | POST | `/platform/auth/login` | |
| ✅ | POST | `/platform/auth/logout` | |
| ✅ | GET | `/platform/auth/me` | |
| ✅ | GET | `/platform/plans` | |
| ✅ | GET | `/platform/roles` | Platform Owner / Platform User templates |
| ✅ | GET | `/platform/tenants` | |
| ✅ | POST | `/platform/tenants` | Provision tenant + owner + HQ |
| ✅ | PATCH | `/platform/tenants/{uuid}/status` | |

## Public

| Status | Method | Path |
| --- | --- | --- |
| ✅ | GET | `/health` |
| ✅ | GET | `/public/mobile-readiness` |
| ✅ | GET | `/public/tenant` |

## Mobile readiness (`devices`, tokens)

| Status | Method | Path | Notes |
| --- | --- | --- | --- |
| ✅ | GET/DELETE | `/staff/auth/tokens` | List / revoke Sanctum tokens |
| ✅ | GET/POST/DELETE | `/staff/devices` | Push device registration stub |
| ✅ | GET/DELETE | `/customer/auth/tokens` | List / revoke |
| ✅ | GET/POST/DELETE | `/customer/devices` | Push device registration stub |

Optional headers: `X-Client-Name`, `X-Client-Version`, `X-Client-Platform`.  
See [GMS-Mobile-Client-Guide-v0.1.md](./GMS-Mobile-Client-Guide-v0.1.md).

## IAM / Org / SaaS (`/staff`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | POST | `/staff/auth/login` | — |
| ✅ | POST | `/staff/auth/logout` | auth |
| ✅ | GET | `/staff/auth/me` | auth |
| ✅ | GET | `/staff/auth/tokens` | auth |
| ✅ | DELETE | `/staff/auth/tokens/{id}` | auth |
| ✅ | GET/PUT | `/staff/settings` | `tenants.settings` (write) |
| ✅ | GET/POST | `/staff/branches` | `branches.manage` (write) |
| ✅ | PUT | `/staff/branches/{uuid}` | `branches.manage` |
| ✅ | GET | `/staff/permissions` | `users.manage` \| `roles.manage` |
| ✅ | GET | `/staff/roles` | same |
| ✅ | GET | `/staff/roles/{uuid}` | same |
| ✅ | PUT | `/staff/roles/{uuid}/permissions` | `roles.manage` |
| ✅ | GET/POST | `/staff/users` | `users.manage` |
| ✅ | GET | `/staff/users/{uuid}` | `users.manage` |
| ✅ | PUT | `/staff/users/{uuid}/roles` | `users.manage` |

## MDM — Customers (`/staff/customers`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/customers` | `customers.read` |
| ✅ | POST | `/staff/customers` | `customers.write` |
| ✅ | GET | `/staff/customers/{uuid}` | `customers.read` |
| ✅ | PUT | `/staff/customers/{uuid}` | `customers.write` |
| ✅ | DELETE | `/staff/customers/{uuid}` | `customers.write` |

## MDM — Vehicles (`/staff/vehicles`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/vehicles` | `vehicles.read` |
| ✅ | POST | `/staff/vehicles` | `vehicles.write` |
| ✅ | GET | `/staff/vehicles/{uuid}` | `vehicles.read` |
| ✅ | PUT | `/staff/vehicles/{uuid}` | `vehicles.write` |
| ✅ | DELETE | `/staff/vehicles/{uuid}` | `vehicles.write` |

## MDM — Catalog (`/staff/tax-rates`, `/staff/services`, `/staff/packages`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET/POST | `/staff/tax-rates` | settings / read authenticated |
| ✅ | PUT | `/staff/tax-rates/{uuid}` | `tenants.settings` |
| ✅ | GET/POST | `/staff/services` | `tenants.settings` (write) |
| ✅ | PUT | `/staff/services/{uuid}` | `tenants.settings` |
| ✅ | GET/POST | `/staff/packages` | `tenants.settings` (write) |
| ✅ | PUT | `/staff/packages/{uuid}` | `tenants.settings` |

## OPS — Appointments (`/staff/appointments`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/appointments` | `appointments.manage` |
| ✅ | POST | `/staff/appointments` | `appointments.manage` |
| ✅ | GET | `/staff/appointments/{uuid}` | `appointments.manage` |
| ✅ | PUT | `/staff/appointments/{uuid}` | `appointments.manage` |
| ✅ | POST | `/staff/appointments/{uuid}/confirm` | `appointments.manage` |
| ✅ | POST | `/staff/appointments/{uuid}/cancel` | `appointments.manage` |
| ✅ | POST | `/staff/appointments/{uuid}/check-in` | `appointments.manage` |

## OPS — Work Orders (`/staff/work-orders`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/work-orders` | `work_orders.manage` |
| ✅ | POST | `/staff/work-orders` | `work_orders.manage` |
| ✅ | GET | `/staff/work-orders/{uuid}` | `work_orders.manage` |
| ✅ | PUT | `/staff/work-orders/{uuid}` | `work_orders.manage` |
| ✅ | POST | `/staff/work-orders/{uuid}/transition` | `work_orders.manage` / QC |
| ✅ | PUT | `/staff/work-orders/{uuid}/lines` | `work_orders.manage` |
| 🔲 | POST | `/staff/work-orders/{uuid}/estimates` | `estimates.send` |
| 🔲 | POST | `/staff/estimates/{uuid}/send` | `estimates.send` |

## Workflow Engine (`/staff/workflow`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/workflow/stages` | WO / appointments |
| ✅ | GET | `/staff/workflow/board` | WO / appointments |
| ✅ | GET | `/staff/workflow/work-orders/{uuid}` | `work_orders.manage` |
| ✅ | POST | `/staff/workflow/work-orders/{uuid}/actions/{action}` | `work_orders.manage` (+ QC for pass) |

See [GMS-Workflow-Engine-v1.0.md](./GMS-Workflow-Engine-v1.0.md).

## INV — Inventory (`/staff/parts`, stock)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET/POST | `/staff/parts` | `inventory.manage` |
| ✅ | GET/PUT | `/staff/parts/{uuid}` | `inventory.manage` |
| ✅ | GET | `/staff/stock` | `inventory.manage` \| `inventory.issue` |
| ✅ | POST | `/staff/stock/receipts` | `inventory.manage` |
| ✅ | POST | `/staff/stock/adjustments` | `inventory.adjust` |
| ✅ | POST | `/staff/stock/issues` | `inventory.issue` |
| 🔲 | POST | `/staff/stock/transfers` | feature flag |

## BIL — Billing (`/staff/invoices`, payments)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/invoices` | `invoices.post` \| `payments.collect` |
| ✅ | POST | `/staff/work-orders/{uuid}/invoice` | `invoices.post` |
| ✅ | GET | `/staff/invoices/{uuid}` | same |
| ✅ | POST | `/staff/invoices/{uuid}/payments` | `payments.collect` |
| 🔲 | POST | `/staff/invoices/{uuid}/credit-notes` | accountant |

## RPT — Reports & Dashboards (`/staff/reports`)

| Status | Method | Path | Permission |
| --- | --- | --- | --- |
| ✅ | GET | `/staff/reports/dashboard` | `reports.view` |
| ✅ | GET | `/staff/reports/work-order-aging` | `reports.view` |
| ✅ | GET | `/staff/reports/sales` | `reports.view` |
| ✅ | GET | `/staff/reports/inventory/valuation` | `reports.view` |
| ✅ | GET | `/staff/reports/inventory/movements` | `reports.view` |
| ✅ | GET | `/staff/reports/export/{type}` | `reports.view` |

See [GMS-Reports-Dashboards-v1.0.md](./GMS-Reports-Dashboards-v1.0.md).

## Customer Portal (`/customer`)

| Status | Method | Path |
| --- | --- | --- |
| ✅ | POST | `/customer/auth/login` |
| ✅ | POST | `/customer/auth/logout` |
| ✅ | GET | `/customer/auth/me` |
| ✅ | GET | `/customer/branches` |
| ✅ | GET | `/customer/vehicles` |
| ✅ | GET/POST | `/customer/appointments` |
| ✅ | GET | `/customer/work-orders` |
| ✅ | GET | `/customer/work-orders/{uuid}` |
| ✅ | GET | `/customer/invoices` |
| ✅ | GET | `/customer/invoices/{uuid}` |
| 🔲 | POST | `/customer/estimates/{uuid}/approve` |

Customer SPA: [`../customer-portal`](../customer-portal) — routes under `/{tenantSlug}/…`

---

*Implementation status reflects backend codebase as of this document revision.*
