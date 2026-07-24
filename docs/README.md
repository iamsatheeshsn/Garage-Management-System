# GMS Documentation Index

**Product:** Garage Management System (GMS)  
**Package guide:** [GMS-Documentation-v1.0.md](./GMS-Documentation-v1.0.md) · **Repo:** [../README.md](../README.md)

## Start here

| Doc | Use when |
| --- | --- |
| [Getting Started](./Getting-Started.md) | First local run |
| [Architecture Summary](./Architecture-Summary.md) | System shape in 5 minutes |
| [Ops Runbook](./Ops-Runbook.md) | Env, CI, tenants, incidents |
| [API Catalog](./GMS-API-Catalog-v1.0.md) | What endpoints exist |

## Phase status

| Phase | Status | Documents / Code |
| --- | --- | --- |
| 1. Product Discovery & SRS | Baseline | [Product Discovery](./GMS-Product-Discovery-v1.0.md), [SRS](./GMS-SRS-v1.0.md) |
| 2. Enterprise Architecture | Baseline | [Enterprise Architecture](./GMS-Enterprise-Architecture-v1.0.md) · summary: [Architecture Summary](./Architecture-Summary.md) |
| 3. Module Planning | Baseline | [Module Planning](./GMS-Module-Planning-v1.0.md) |
| 4. Database Design | Baseline | [Database Design](./GMS-Database-Design-v1.0.md) |
| 5–6. Backend foundation + Auth/SaaS | Done | [`../backend`](../backend) |
| 7. REST APIs (Waves 2–4) | Done | [API Catalog](./GMS-API-Catalog-v1.0.md) |
| 7b. Workflow Engine | Done | [Workflow Engine](./GMS-Workflow-Engine-v1.0.md) |
| 7c. Reports & Dashboards | Done | [Reports & Dashboards](./GMS-Reports-Dashboards-v1.0.md) |
| 7d. Mobile API Readiness | Done | [Mobile Client Guide](./GMS-Mobile-Client-Guide-v0.1.md) |
| 7e. Testing Strategy | Done | [Testing Strategy](./GMS-Testing-Strategy-v1.0.md) |
| 7f. Documentation package | Done | This index + Getting Started / Ops / Architecture Summary |
| 8–9. Portals | Done (V1 slice) | Admin [`../admin-portal`](../admin-portal) · Customer [`../customer-portal`](../customer-portal) |

## Implemented product (living)

- **API** `/api/v1` — staff, customer, platform realms; tenant + branch headers
- **Staff:** CRM, appointments, workflow board, work orders, parts/stock, invoices, reports, team/RBAC
- **Customer:** vehicles, book appointment, jobs, invoices (`/{slug}/…`)
- **Platform:** tenants & plans
- **Hardening:** tenant isolation tests, `TENANT_MISMATCH`, CI workflow
- **Demo:** tenant `demo` — see [Getting Started](./Getting-Started.md)

## Portals

| App | Port | Notes |
| --- | --- | --- |
| Admin | `:5173` | Platform (empty slug) + staff (slug required) |
| Customer | `:5174` | Slug in URL, e.g. `/demo/login` |

## Doc maintenance

Living docs must track code. Baseline SRS/ESA/Module docs stay as requirements history — see [Documentation Package](./GMS-Documentation-v1.0.md).
