# GMS Testing Strategy

| Attribute | Value |
| --- | --- |
| **Version** | 1.0 |
| **Scope** | Laravel `/api/v1` + Admin/Customer React portals |
| **Principle** | Risk-based V1 — prove isolation, money, and core journeys; avoid coverage theater |

## 1. Purpose

Define what we test, how, and when — aligned to SRS NFR/SEC/PERF and Architecture tenant-isolation rules — without requiring a separate QA org for V1.

## 2. Test pyramid (what we run)

```text
        ┌─────────────────┐
        │ E2E smoke (few) │  ← later (Playwright); not a PR gate yet
        ├─────────────────┤
        │ Feature API     │  ← PRIMARY gate (PHPUnit)
        ├─────────────────┤
        │ Unit (focused)  │  ← state machine, pure helpers only when Feature is clumsy
        └─────────────────┘
```

| Layer | Tool | V1 expectation |
| --- | --- | --- |
| Feature API | PHPUnit + `RefreshDatabase` | Required on every PR |
| Unit | PHPUnit | Optional; prefer Feature |
| Portal unit | Vitest | Deferred until UI stabilizes |
| E2E | Playwright | 5–10 smokes post-stabilize |
| Load / PERF | k6 / manual | Staging before GA, not every PR |
| A11y | Manual checklist | Critical forms only |

## 3. Mandatory suites

| Suite | Why | Location / status |
| --- | --- | --- |
| Foundation | Health, tenant bootstrap | `FoundationApiTest` ✅ |
| Auth & SaaS | Login realms, provision | `AuthAndSaasFoundationTest` ✅ |
| RBAC | Owner lock, deny paths | `RbacTest` ✅ |
| Tenant isolation | Cross-tenant read/write must fail (ESA) | `TenantIsolationTest` ✅ |
| Realm separation | Staff token ≠ customer routes | Included in isolation ✅ |
| Token↔tenant bind | `TENANT_MISMATCH` if `X-Tenant` ≠ user tenant | `EnsureUserBelongsToTenant` ✅ |
| Module happy path | Customer → WO → stock → invoice | `ModuleApisTest` ✅ |
| Stock invariants | Negative stock blocked | `ModuleApisTest` ✅ |
| Workflow pipeline | Appt → delivery | `WorkflowEngineTest` ✅ |
| Reports | Dashboard + permission gate | `ReportsApiTest` ✅ |
| Mobile readiness | Bearer + devices + min version | `MobileApiReadinessTest` ✅ |
| Customer portal API | Book / list | `CustomerPortalApiTest` ✅ |

## 4. How to write Feature tests

1. Prefer **HTTP** against `/api/v1` (same path mobile/web use).
2. `RefreshDatabase` + `$this->seed()` (demo tenant) unless creating isolated tenants.
3. Assert **status + business `error.code`**, not only message text.
4. Never trust client-supplied `tenant_id`; always set `X-Tenant`.
5. Staff ops: send `X-Branch-Id` when the flow is branch-scoped.
6. New **mutating** endpoint → at least one happy-path Feature assertion.
7. Tenancy / RBAC change → isolation or deny-path test in the same PR.
8. When switching realms/tokens in one test, call `Auth::forgetGuards()` (sticky guard users cause false `REALM_UNAUTHORIZED`).

### Naming

`tests/Feature/Api/V1/{Area}Test.php` — keep filters as `Api\\V1`.

## 5. Environments

| Env | DB | Use |
| --- | --- | --- |
| Local / CI | SQLite `:memory:` (`phpunit.xml`) | Fast Feature suite |
| Staging | MySQL | Smoke + optional PERF spot-check |
| Production | MySQL | No automated writes; monitor only |

Re-run a suspect test on MySQL if SQLite hides dialect issues (rare for our SQL).

## 6. CI gate (minimum)

On push / PR:

1. `composer install` → `php artisan test --filter=Api\\V1`
2. `admin-portal`: `npm ci` → `npm run build`
3. `customer-portal`: `npm ci` → `npm run build`
4. Optional: `composer audit` / `npm audit --omit=dev` (warn or fail once baselines are clean)

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

## 7. NFR / SEC traceability (lightweight)

| ID | Verification |
| --- | --- |
| SEC tenant isolation | `TenantIsolationTest` + middleware/scopes |
| SEC realm split | Staff↔customer deny |
| SEC RBAC | `RbacTest` + permission middleware |
| SEC-15 deps | CI audit when enabled |
| PERF-01/03 | Staging spot-check; not PR gate |
| NFR API versioning | `/api/v1` + mobile readiness manifest |
| Workflow correctness | `WorkflowEngineTest` |

## 8. Manual smoke checklist (release)

Staff (`demo`):

- [ ] Login → Dashboard KPIs load
- [ ] Workflow board opens
- [ ] Check-in appointment → WO → invoice → payment
- [ ] Reports CSV exports

Customer (`/{slug}`):

- [ ] Login → vehicles → book appointment → see job/invoice

Platform:

- [ ] Login → list tenants → provision trial tenant

## 9. Definition of Done (testing)

A change is not done unless:

- Relevant Feature tests pass locally
- CI green (when using GitHub)
- Isolation/RBAC touched → matching deny test updated
- Portal-only CSS polish → `npm run build` still passes (no new FE test required yet)

## 10. Out of scope (V1)

- 80% line-coverage gates
- Visual regression / full browser matrix
- Chaos engineering, mutation testing
- Device farm for native apps
- OpenAPI contract suite (add when OpenAPI is published)

## 11. Commands

```bash
# Backend (primary)
cd backend
composer test                 # Api\V1 Feature filter
php artisan test              # all suites
php artisan test --filter=TenantIsolation

# Portals (compile gate)
cd admin-portal && npm run build
cd customer-portal && npm run build
```

## 12. Related docs

- [SRS](./GMS-SRS-v1.0.md) §6 NFR, §18 SEC, §19 PERF  
- [Enterprise Architecture](./GMS-Enterprise-Architecture-v1.0.md) tenant isolation  
- [API Catalog](./GMS-API-Catalog-v1.0.md)  
- [Mobile Client Guide](./GMS-Mobile-Client-Guide-v0.1.md)  
