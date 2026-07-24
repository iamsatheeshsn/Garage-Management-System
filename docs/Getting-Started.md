# GMS Getting Started

Get a local demo running on **XAMPP (Windows)** in under 30 minutes.

## Prerequisites

| Tool | Notes |
| --- | --- |
| PHP 8.2+ | XAMPP PHP on `PATH` |
| Composer | 2.x |
| MySQL | Create database `gms` (utf8mb4) |
| Node.js 20+ | For Vite portals |
| npm | Bundled with Node |

## 1. Backend

```bash
cd backend
copy .env.example .env
php artisan key:generate
```

Confirm `.env`:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=gms
DB_USERNAME=root
DB_PASSWORD=
```

```bash
php artisan migrate --seed
php artisan serve --port=8000
```

Check: http://localhost:8000/api/v1/health → `{ "data": { "status": "ok", ... } }`

## 2. Admin portal

```bash
cd admin-portal
npm install
npm run dev
```

Open http://localhost:5173

| Who | Email | Password | Garage slug |
| --- | --- | --- | --- |
| Platform | `platform@gms.local` | `password` | _(leave blank)_ |
| Tenant owner | `owner@demo.local` | `password` | `demo` |

Vite proxies `/api` → `http://127.0.0.1:8000`.

## 3. Customer portal

```bash
cd customer-portal
npm install
npm run dev
```

Open **http://localhost:5174/demo/login**

| Email | Password |
| --- | --- |
| `customer@demo.local` | `password` |

Tenant slug is always in the URL: `/{slug}/…`

## First walkthroughs

### Staff (demo)

1. Login with slug `demo`
2. Open **Workflow** — floor board by stage
3. **Appointments** → confirm → check-in (creates WO)
4. On the WO, run staged actions (inspection → parts → service → QA → invoice)
5. **Reports** — KPIs and CSV export (needs `reports.view`)

### Customer

1. Login at `/demo/login`
2. **Vehicles** → **Book service**
3. See appointment / job / invoice lists

### Platform

1. Admin login with empty slug
2. **Tenants** → provision a trial garage
3. Sign in as the new owner with that slug

## Common issues

| Symptom | Fix |
| --- | --- |
| `TENANT_NOT_FOUND` | Send `X-Tenant` / enter correct slug |
| Portal API 404 | API not on `:8000` or proxy misconfigured |
| Blank dashboard KPIs | Role lacks `reports.view` |
| Migration errors | DB `gms` missing or wrong credentials |
| Auth recursion (Windows) | Use session guards (already set in repo) — don’t set Sanctum as the guard driver |

## Next reading

- [Architecture Summary](./Architecture-Summary.md)
- [API Catalog](./GMS-API-Catalog-v1.0.md)
- [Ops Runbook](./Ops-Runbook.md)
- [Testing Strategy](./GMS-Testing-Strategy-v1.0.md)
