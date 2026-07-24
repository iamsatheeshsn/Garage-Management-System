# GMS Customer Portal

Customer-facing React SPA. **Tenant slug is required in the URL.**

## Quick start

```bash
# API
cd backend
php artisan serve --port=8000

# Customer UI (port 5174)
cd customer-portal
npm install
npm run dev
```

Open **http://localhost:5174/demo/login**

Vite proxies `/api` → `http://127.0.0.1:8000`.

Docs: [Getting Started](../docs/Getting-Started.md) · [API Catalog](../docs/GMS-API-Catalog-v1.0.md)

## URL rules

| URL | Meaning |
| --- | --- |
| `/` | Prompt to open a garage slug |
| `/{slug}/login` | Customer sign-in for that garage |
| `/{slug}/…` | Authenticated portal for that garage |

Examples: `/demo/login`, `/acme/vehicles`

Tenant is sent as `X-Tenant: {slug}` on every API call.

## Demo login

| Field | Value |
| --- | --- |
| URL | `/demo/login` |
| Email | `customer@demo.local` |
| Password | `password` |

## Screens

- Home
- My vehicles
- Book service (creates `requested` appointment)
- Appointments
- Job status + detail
- Invoices (view only; online pay deferred)

## Seed note

Demo customer data is created by `php artisan db:seed` (or `migrate:fresh --seed`).
