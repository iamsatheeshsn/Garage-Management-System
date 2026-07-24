# GMS Admin Portal

React control center for **Platform Owners** and **Tenant (garage) staff**.

## Stack

- React 19 + TypeScript + Vite 6
- Tailwind CSS v4
- React Router
- Laravel `/api/v1` (Bearer + `X-Tenant` / `X-Branch-Id`)

## Quick start

```bash
# API
cd backend
php artisan serve --port=8000

# UI
cd admin-portal
npm install
npm run dev
```

Open http://localhost:5173 — Vite proxies `/api` → `http://127.0.0.1:8000`.

Docs: [Getting Started](../docs/Getting-Started.md)

## Shared login

| Who | How to sign in |
| --- | --- |
| **Platform Owner** | Email + password · **leave garage slug blank** |
| **Tenant staff / owner** | Email + password · **enter garage slug** (e.g. `demo`) |

### Demo

| Realm | Email | Password | Slug |
| --- | --- | --- | --- |
| Platform | `platform@gms.local` | `password` | _(empty)_ |
| Tenant Owner | `owner@demo.local` | `password` | `demo` |

## Access model

| Actor | Data access |
| --- | --- |
| Platform Owner | All tenants (platform APIs) |
| Tenant Owner | Own tenant · **all branches** (optional filter) |
| Other tenant staff | Own tenant · **assigned branches only** |

## Customer Portal rule

Customer apps **must** include the tenant slug in the path:

- Local: `http://localhost:5174/{slug}/login` (e.g. `/demo/login`)
- Production pattern: `https://customers.example.com/{slug}/…` (or subdomain equivalent)

Staff/platform admin does **not** use that pattern; staff enter slug only at login.

## Screens

**Platform:** overview, tenants (provision + status), plans, **roles** (Platform Owner / Platform User)  

**Tenant:** dashboard (KPIs), **reports**, **workflow** board, customers, vehicles, appointments, work orders, parts, stock, invoices, catalog, team, roles & access (garage staff only)
