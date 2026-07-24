# GMS Ops Runbook

Operational notes for local and staging. Not a full production SRE playbook.

## Environments

| Env | API | Admin | Customer | DB |
| --- | --- | --- | --- | --- |
| Local (XAMPP) | `:8000` | `:5173` | `:5174` | MySQL `gms` |
| CI | — | build only | build only | SQLite `:memory:` (PHPUnit) |
| Staging | HTTPS API | SPA build | SPA build | MySQL |

## Critical env vars (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `APP_KEY` | Required (`php artisan key:generate`) |
| `APP_URL` | API public URL |
| `DB_*` | MySQL connection |
| `QUEUE_CONNECTION` | `database` (local); Redis recommended later |
| `SESSION_DRIVER` | `database` for SPA-ready setup |
| `SANCTUM_STATEFUL_DOMAINS` | Include Vite hosts if using cookies |
| `GMS_TENANT_HEADER` | Default `X-Tenant` |
| `GMS_BRANCH_HEADER` | Default `X-Branch-Id` |
| `GMS_PUSH_REGISTRATION_ENABLED` | Device stub (default true) |
| `GMS_PUSH_DELIVERY_ENABLED` | Live push — keep **false** until FCM/APNs |

See `backend/config/gms.php` for client header names / min versions.

## Day-2 commands

```bash
# Migrate + seed demo
php artisan migrate --seed

# Reset demo data (destructive)
php artisan migrate:fresh --seed

# Queue worker (notifications/jobs when enabled)
php artisan queue:work --tries=1

# Health
curl http://localhost:8000/api/v1/health
```

## Tenant lifecycle

| Action | How |
| --- | --- |
| Provision | Platform UI or `POST /api/v1/platform/tenants` |
| Suspend / activate | Platform → tenant status (`PATCH .../status`) |
| Staff login | `X-Tenant: {slug}` + Bearer |
| Customer login | Portal `/{slug}/login` |

Demo slug: **`demo`**.

## Backups (minimum)

1. Nightly MySQL dump of `gms`
2. Copy `storage/app` (tenant files) if used
3. Keep `.env` out of git; back up secrets separately

## CI expectations

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

1. `composer install` → `php artisan test --filter=Api\\V1`
2. `admin-portal` / `customer-portal` → `npm ci` → `npm run build`

Local: `cd backend && composer test`

## Incident cheatsheet

| Issue | Check |
| --- | --- |
| Cross-tenant leak | `TenantIsolationTest`; `EnsureUserBelongsToTenant` |
| 426 on API | Client below `gms.client.min_versions` |
| Queue backlog | `failed_jobs`, `queue:work` running |
| Wrong branch data | `X-Branch-Id` + owner “All branches” |
| Portal can’t reach API | Proxy target `:8000`, CORS/Sanctum domains |

## Release smoke

See manual checklist in [Testing Strategy §8](./GMS-Testing-Strategy-v1.0.md).

## Related

- [Getting Started](./Getting-Started.md)
- [Architecture Summary](./Architecture-Summary.md)
- [Mobile Client Guide](./GMS-Mobile-Client-Guide-v0.1.md)
