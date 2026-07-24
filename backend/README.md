# GMS Backend (Laravel 12)

API for the Garage Management System — auth/SaaS, MDM, ops, workflow, inventory, billing, reports, mobile readiness.

## Stack

- Laravel 12 / PHP 8.2+ (8.3+ recommended)
- MySQL
- Laravel Sanctum (Bearer tokens)
- Local tenant-scoped file storage
- Database queue driver (Redis recommended in production)

## Quick start (XAMPP)

```bash
cd backend
copy .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve --port=8000
```

More: [Getting Started](../docs/Getting-Started.md)

## Demo credentials

| Realm | Email | Password | Tenant header |
| --- | --- | --- | --- |
| Platform | `platform@gms.local` | `password` | — |
| Staff | `owner@demo.local` | `password` | `X-Tenant: demo` |
| Customer | `customer@demo.local` | `password` | `X-Tenant: demo` · portal `/{slug}` |

Send `X-Branch-Id: {branch uuid}` for branch-scoped writes.

## Auth examples

```http
POST /api/v1/staff/auth/login
X-Tenant: demo
Content-Type: application/json

{"email":"owner@demo.local","password":"password"}
```

```http
GET /api/v1/staff/auth/me
X-Tenant: demo
Authorization: Bearer {token}
```

## Implemented modules (staff)

| Area | Paths |
| --- | --- |
| IAM / Org | `/staff/auth/*`, `/settings`, `/branches`, `/permissions`, `/roles`, `/users` |
| MDM | `/customers`, `/vehicles`, `/tax-rates`, `/services`, `/packages` |
| OPS | `/appointments`, `/work-orders` (+ transition, lines, invoice) |
| Workflow | `/workflow/stages`, `/board`, `/work-orders/{uuid}`, `/actions/{action}` |
| INV | `/parts`, `/stock`, receipts / adjustments / issues |
| BIL | `/invoices`, `/invoices/{uuid}/payments` |
| Reports | `/reports/dashboard`, aging, sales, inventory, `/export/{type}` |
| Mobile | `/auth/tokens`, `/devices` · public `/mobile-readiness` |

Full catalog: [GMS-API-Catalog-v1.0.md](../docs/GMS-API-Catalog-v1.0.md)

### RBAC rules (V1)

- System role templates; `tenant_owner` permissions locked
- Cannot remove the last Tenant Owner
- `permission:a,b` = ANY of the listed permissions
- Authenticated staff/customer tokens must match `X-Tenant` (`TENANT_MISMATCH`)

### Platform routes

- `POST /api/v1/platform/auth/login|logout`, `GET .../me`
- `GET /api/v1/platform/plans`
- `GET|POST /api/v1/platform/tenants`
- `PATCH /api/v1/platform/tenants/{uuid}/status`

## Domain layout

```text
app/Domain/
  Tenancy/ Organization/ Identity/ Shared/
  Crm/ Vehicle/ Catalog/ Scheduling/
  WorkOrder/ Workflow/ Inventory/ Billing/
  Reporting/ Mobile/
```

## Tests

See [Testing Strategy](../docs/GMS-Testing-Strategy-v1.0.md).

```bash
composer test                 # Api\V1 Feature suite (CI gate)
php artisan test              # all suites
php artisan test --filter=TenantIsolation
```

## Deferred (catalog 🔲)

Formal estimate send APIs, stock transfers, credit notes.  
(Workflow includes in-shop `approve_estimate`; customer estimate portal flow is still reserved.)
