# Garage Management System (GMS)

Multi-tenant SaaS for automobile workshops — appointments, work orders, parts, billing, reports, and customer self-service.

| Layer | Path | Dev URL |
| --- | --- | --- |
| API | [`backend/`](./backend) | http://localhost:8000 |
| Admin portal | [`admin-portal/`](./admin-portal) | http://localhost:5173 |
| Customer portal | [`customer-portal/`](./customer-portal) | http://localhost:5174 |

**Docs hub:** [`docs/README.md`](./docs/README.md)

## Quick start

```bash
# 1. API (XAMPP MySQL database `gms`)
cd backend
copy .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve --port=8000

# 2. Staff / platform UI
cd ../admin-portal && npm install && npm run dev

# 3. Customer UI
cd ../customer-portal && npm install && npm run dev
```

Full walkthrough: [Getting Started](./docs/Getting-Started.md)

## Demo credentials

| Realm | Email | Password | How |
| --- | --- | --- | --- |
| Platform | `platform@gms.local` | `password` | Admin login · **empty** slug |
| Staff owner | `owner@demo.local` | `password` | Admin login · slug `demo` |
| Customer | `customer@demo.local` | `password` | http://localhost:5174/demo/login |

## What’s in V1

- Multi-tenant SaaS (shared DB + `tenant_id`), multi-branch ops
- Staff: CRM, appointments, workflow board, work orders, inventory, invoices, reports
- Customer: vehicles, book service, job status, invoices
- Platform: tenants & plans
- API-ready for future mobile ([Mobile Client Guide](./docs/GMS-Mobile-Client-Guide-v0.1.md))

## Tests & CI

```bash
cd backend && composer test
```

- Strategy: [docs/GMS-Testing-Strategy-v1.0.md](./docs/GMS-Testing-Strategy-v1.0.md)
- CI: [`.github/workflows/ci.yml`](./.github/workflows/ci.yml)

## Repository map

```text
garage_management_system/
├── backend/           Laravel 12 API (/api/v1)
├── admin-portal/      Platform + staff React SPA
├── customer-portal/   Customer React SPA (/{slug}/…)
├── docs/              Product, architecture, API, ops
└── .github/workflows  CI (API tests + portal builds)
```

## License

MIT (see package manifests).
