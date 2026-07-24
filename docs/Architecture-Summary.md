# GMS Architecture Summary

Short living overview. Full ADRs: [GMS-Enterprise-Architecture-v1.0.md](./GMS-Enterprise-Architecture-v1.0.md).

## Shape

**Modular monolith** — one Laravel 12 API serves:

| Client | Realm | Auth |
| --- | --- | --- |
| Admin portal | `staff` or `platform` | Bearer Sanctum |
| Customer portal | `customer` | Bearer Sanctum |
| Future mobile | same realms | Bearer (no CSRF) |

Base path: **`/api/v1`**. Envelope: `{ data }` / `{ error: { code, message, fields? } }`.

## Tenancy

- Shared MySQL + row-level `tenant_id`
- Resolve tenant via **`X-Tenant`** (slug) — also URL `/{slug}` on customer portal
- Active-tenant gate; suspended tenants block writes
- Token must belong to the resolved tenant (`TENANT_MISMATCH` otherwise)

## Branch context

- Staff ops scoped by **`X-Branch-Id`**
- Tenant owners: optional header → all branches / consolidated reports
- Other staff: assigned branches only

## Identity & RBAC

- Realms never cross (`REALM_UNAUTHORIZED`)
- Permission codes (e.g. `work_orders.manage`, `reports.view`)
- System roles; `tenant_owner` permissions locked
- Middleware: `permission:a,b` = **any** of the listed codes

## Core domains

```text
Tenancy → Organization (branches) → Identity (RBAC)
     ↓
CRM / Vehicles / Catalog
     ↓
Scheduling (appointments) → WorkOrder (+ Workflow engine)
     ↓
Inventory ←→ Billing (invoices, payments)
     ↓
Reporting (read-only aggregates) · Mobile (devices / readiness)
```

Workflow orchestrates stages; it does **not** replace `WorkOrderStateMachine`.

## Portals

| App | Port | Notes |
| --- | --- | --- |
| Admin | 5173 | Shared login: platform (no slug) vs staff (slug) |
| Customer | 5174 | Slug **required** in path |

## Non-goals (V1)

- Native mobile apps (API readiness only)
- Live push delivery (registration stub)
- Dedicated reporting mart / OLAP
- OpenAPI publish (catalog is the living contract)

## Key code

| Concern | Location |
| --- | --- |
| Routes | `backend/routes/api.php` |
| Domains | `backend/app/Domain/*` |
| Tenant / branch middleware | `ResolveTenant`, `SetBranchContext`, `EnsureUserBelongsToTenant` |
| Workflow | `GarageWorkflowEngine` |
| Reports | `ReportingQueryService` |
