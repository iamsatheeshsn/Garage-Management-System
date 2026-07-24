# Enterprise System Architecture

# Garage Management System (GMS)

| Document Attribute | Value |
| --- | --- |
| **Product Name** | Garage Management System (GMS) |
| **Document Type** | Enterprise System Architecture (ESA) |
| **Version** | 1.0 (Draft for Review) |
| --- | --- |
| **Status** | Baseline architecture — see [Architecture Summary](./Architecture-Summary.md) for the short living view |
| **Date** | 22 July 2026 |
| **Phase** | Enterprise System Architecture |
| **Upstream** | [Product Discovery](./GMS-Product-Discovery-v1.0.md), [SRS](./GMS-SRS-v1.0.md) |
| **Classification** | Commercial SaaS — Confidential |
| **Prepared By** | Solution Architecture |

---

## Document Control

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | 22 Jul 2026 | Solution Architecture | Initial enterprise architecture aligned to Discovery & SRS |
| 1.0a | 23 Jul 2026 | Engineering | Baseline stamp; implementation lives in `backend/` and portals |

> **Note:** Sections that defer “implementation code” are historical. Code now exists under `backend/`, `admin-portal/`, and `customer-portal/`. OpenAPI export remains deferred; the [API Catalog](./GMS-API-Catalog-v1.0.md) is the living contract.

**Scope of this document:** Logical, application, data (logical), security, integration, and deployment architecture.  
**Deferred to next gated phases:** Detailed physical ERD / migration DDL, OpenAPI contracts, UI wireframes, implementation code.

**Assumption:** Architecture decisions below adopt Discovery §15 recommendations unless stakeholders override during finalization.

---

## Table of Contents

1. [Architecture Vision & Principles](#1-architecture-vision--principles)
2. [Architecture Decision Records (Summary)](#2-architecture-decision-records-summary)
3. [System Context](#3-system-context)
4. [High-Level Solution Architecture](#4-high-level-solution-architecture)
5. [Application Architecture](#5-application-architecture)
6. [Multi-Tenancy Architecture](#6-multi-tenancy-architecture)
7. [Multi-Branch Architecture](#7-multi-branch-architecture)
8. [Portal & Channel Architecture](#8-portal--channel-architecture)
9. [API Architecture](#9-api-architecture)
10. [Authentication & Authorization Architecture](#10-authentication--authorization-architecture)
11. [Domain / Modular Monolith Design](#11-domain--modular-monolith-design)
12. [Logical Data Architecture](#12-logical-data-architecture)
13. [Storage Architecture](#13-storage-architecture)
14. [Async Processing & Notifications](#14-async-processing--notifications)
15. [Integration Architecture](#15-integration-architecture)
16. [Security Architecture](#16-security-architecture)
17. [Deployment Architecture](#17-deployment-architecture)
18. [Scalability & Performance Architecture](#18-scalability--performance-architecture)
19. [Observability, Backup & DR](#19-observability-backup--dr)
20. [Mobile API Readiness](#20-mobile-api-readiness)
21. [Cross-Cutting Concerns](#21-cross-cutting-concerns)
22. [Architecture Risks & Evolution](#22-architecture-risks--evolution)
23. [Phase Exit Criteria](#23-phase-exit-criteria)

---

## 1. Architecture Vision & Principles

### 1.1 Vision

GMS V1 is a **modular monolith** SaaS backend (Laravel 12) serving two React SPAs (Admin Portal, Customer Portal) plus a Platform Admin surface, on **shared MySQL** with **row-level tenant isolation**, **branch-scoped operations**, **Sanctum auth**, and **local tenant-scoped file storage**—designed so V2 mobile clients consume the same versioned APIs without redesign.

### 1.2 Architecture Principles

| # | Principle | Implication |
| --- | --- | --- |
| P1 | **Tenant isolation by default** | Every tenant query, job, file path, and cache key is tenant-bound |
| P2 | **Branch-aware operations** | Operational aggregates default to branch; HQ roles opt into consolidation |
| P3 | **API-first between UI and domain** | React apps are clients of `/api/v1`; no server-rendered business pages for portals |
| P4 | **Modular monolith over microservices (V1)** | Bounded contexts as Laravel modules/domains; extract later if needed |
| P5 | **Single write model, derived reads** | MySQL is system of record; dashboards may use cached aggregates |
| P6 | **Async for slow/side effects** | Email, SMS hooks, PDF-heavy jobs, bulk reports via queues |
| P7 | **Security in depth** | Authn → authz (RBAC) → tenant → branch → resource ownership |
| P8 | **Replaceable infrastructure adapters** | Storage, mail, SMS behind interfaces for future S3/WhatsApp/etc. |
| P9 | **Audit critical mutations** | Finance, inventory, permissions, auth events are attributable |
| P10 | **Evolve without big-bang** | Feature flags / plan entitlements gate modules |

### 1.3 Style Choice (V1)

| Style | Selected? | Notes |
| --- | --- | --- |
| Modular monolith | **Yes** | Primary |
| Microservices | No | Premature for V1 team/ops |
| Serverless-only | No | Optional workers later |
| BFF per portal | Optional thin | Prefer shared API + portal-specific route groups/policies |

---

## 2. Architecture Decision Records (Summary)

| ADR | Decision | Status |
| --- | --- | --- |
| ADR-001 | Modular monolith (Laravel) + dual React SPAs (Vite) | Accepted |
| ADR-002 | Shared DB multi-tenancy with mandatory `tenant_id` | Accepted |
| ADR-003 | Tenant resolution via **subdomain** (`{tenant}.gms.example.com`) | Accepted |
| ADR-004 | Platform admin on dedicated host (`admin.gms.example.com` or apex control plane) | Accepted |
| ADR-005 | Laravel Sanctum: SPA cookie auth for web; token auth supported for future mobile | Accepted |
| ADR-006 | Separate auth guards/realms: `platform`, `staff`, `customer` | Accepted |
| ADR-007 | Local disk storage with tenant/branch path prefix; Storage interface for future object store | Accepted |
| ADR-008 | REST JSON API `/api/v1` + OpenAPI; no GraphQL in V1 | Accepted |
| ADR-009 | Queue workers (database or Redis queue) for notifications/PDFs/reports | Accepted |
| ADR-010 | Redis recommended in production for cache/sessions/queues; file/database drivers OK for local/XAMPP | Accepted |
| ADR-011 | Invoice number series **per branch** | Accepted |
| ADR-012 | Inventory costing default: **moving average** | Accepted |
| ADR-013 | Online payment gateway deferred to V1.1 | Accepted |
| ADR-014 | SMS/WhatsApp: channel abstraction; email Must; SMS provider optional | Accepted |
| ADR-015 | Negative stock disallowed by default | Accepted |
| ADR-016 | QC gate enabled by default before Ready | Accepted |

---

## 3. System Context

### 3.1 C4 Context (Conceptual)

```text
                    ┌─────────────────────────────────────────┐
                    │     Garage Staff (Admin Portal users)   │
                    └──────────────────┬──────────────────────┘
                                       │ HTTPS
┌──────────────────┐                   │
│ Vehicle Owners / │                   ▼
│ Fleet Admins     │──────────►┌──────────────────┐◄──────────┐
│ (Customer Portal)│           │                  │           │
└──────────────────┘           │   GMS Platform   │           │
                               │  (Laravel + SPA) │           │
┌──────────────────┐           │                  │           │
│ GMS Operator     │──────────►└────────┬─────────┘           │
│ (Platform Admin) │                    │                     │
└──────────────────┘                    │                     │
                                        ▼                     │
                        ┌───────────────────────────┐         │
                        │ MySQL │ Local Files │ Queue│         │
                        └───────────────────────────┘         │
                                                              │
                        ┌───────────────────────────┐         │
                        │ Email Provider (SMTP)     │◄────────┘
                        │ SMS Provider (optional)   │
                        └───────────────────────────┘
```

### 3.2 External Actors

| Actor | Interaction |
| --- | --- |
| Staff users | Admin Portal SPA → API |
| Customers / fleet users | Customer Portal SPA → API |
| Platform operators | Platform Admin → API |
| SMTP provider | Outbound email |
| SMS provider (optional) | Outbound SMS |
| Future mobile apps | Same `/api/v1` + Sanctum tokens |

### 3.3 Trust Boundaries

1. **Internet ↔ Edge (HTTPS termination)**  
2. **SPA ↔ API** (Sanctum session/token)  
3. **Tenant boundary** (logical isolation)  
4. **Platform vs tenant data** (separate control plane permissions)  
5. **File storage** (authorized download only; no public bucket listing)

---

## 4. High-Level Solution Architecture

### 4.1 Logical Layers

```text
┌──────────────────────────────────────────────────────────────┐
│ Presentation                                                 │
│  Admin SPA │ Customer SPA │ Platform Admin SPA (or section)  │
└─────────────────────────────┬────────────────────────────────┘
                              │ HTTPS / JSON
┌─────────────────────────────▼────────────────────────────────┐
│ Edge / API Gateway concerns (web server)                     │
│  TLS, static SPA assets, rate limit, reverse proxy           │
└─────────────────────────────┬────────────────────────────────┘
                              │
┌─────────────────────────────▼────────────────────────────────┐
│ Application Layer (Laravel 12)                               │
│  HTTP Kernel → Middleware (tenant, auth, branch, throttle) │
│  Controllers / Form Requests → Application Services          │
│  Domain Services / State Machines / Policies                 │
│  Eloquent Repositories / Query Objects                       │
└──────┬──────────────────┬──────────────────┬─────────────────┘
       │                  │                  │
       ▼                  ▼                  ▼
┌─────────────┐   ┌──────────────┐   ┌─────────────────────────┐
│ MySQL       │   │ Local Disk   │   │ Queue Workers           │
│ (SoR)       │   │ (media/PDF)  │   │ notify / pdf / reports  │
└─────────────┘   └──────────────┘   └─────────────────────────┘
```

### 4.2 Runtime Components (V1)

| Component | Responsibility |
| --- | --- |
| `web` (PHP-FPM / Apache) | Serve API + SPA assets |
| `queue worker` | Async jobs |
| `scheduler` | Reminders, trial expiry, soft cleanup |
| `mysql` | Persistent data |
| `redis` (prod recommended) | Cache, queue, optional sessions |
| `local storage volume` | Tenant files |

### 4.3 Repository / Codebase Topology (Recommended)

Monorepo or dual-folder single project:

```text
gms/
├── apps/
│   ├── admin-portal/          # React + Vite + Tailwind
│   ├── customer-portal/       # React + Vite + Tailwind
│   └── platform-admin/        # React + Vite + Tailwind (or admin section)
├── backend/                   # Laravel 12 API + domain
│   ├── app/Domain/...
│   ├── app/Http/...
│   ├── routes/api.php
│   └── storage/app/tenants/...
└── docs/
```

*Exact folder naming is an implementation concern; bounded contexts below are normative.*

---

## 5. Application Architecture

### 5.1 Backend Pattern

**Modular monolith** organized by domain modules:

- Clear module boundaries (Customers, Vehicles, Appointments, WorkOrders, Inventory, Billing, Notifications, Tenancy, Identity)
- **No cross-module DB joins that bypass APIs of the owning module** where avoidable; shared kernel for Tenant/Branch/Auth only
- Application services orchestrate use cases; domain services encapsulate invariants (WO state machine, stock movements, invoice posting)

### 5.2 Frontend Pattern

- React SPAs with route-based code splitting
- API client layer (Axios/fetch wrapper) with tenant base URL awareness
- Auth session bootstrap (`/api/v1/auth/me` or equivalent)
- Role/permission-driven menu and route guards (UX only; server enforces)
- Tailwind design tokens shared via small UI package or duplicated lightly in V1

### 5.3 Request Pipeline (Tenant API)

```text
Request
  → ResolveTenant (subdomain → tenants.slug)
  → EnsureTenantActive (block suspended)
  → Authenticate (Sanctum guard)
  → SetPermissionTeam/Context
  → ResolveBranchContext (header/query/user default)
  → Authorize (policy/permission)
  → Controller → Service → DB/Storage
  → JSON Resource response
```

### 5.4 Consistency Model

- **Strong consistency** for inventory movements, payments, invoice posting (DB transactions)
- **Eventual** for notifications and some dashboard counters (cache TTL refresh)

---

## 6. Multi-Tenancy Architecture

### 6.1 Model

| Dimension | V1 Choice |
| --- | --- |
| Isolation | Shared app + **shared MySQL schema** + `tenant_id` |
| Resolution | Subdomain → tenant record |
| Enforcement | Global scopes + middleware + policies |
| Files | `storage/app/tenants/{tenant_uuid}/...` |
| Cache keys | Prefixed `t:{tenant_id}:...` |
| Queues | Job payload includes `tenant_id`; worker re-binds context |

### 6.2 Tenant Entity Concerns

- `id` (UUID preferred for external refs), `slug`, legal profile, plan, status, timezone, currency, settings JSON
- Lifecycle: `trial` → `active` → `past_due` → `suspended` → `cancelled`/`archived`

### 6.3 Isolation Enforcement Checklist

1. Eloquent global scope on tenant-owned models  
2. Middleware aborts if tenant missing/mismatch  
3. Forbidden to accept `tenant_id` from client body for switching context  
4. Automated tests attempting cross-tenant access must fail  
5. Platform tools use explicit elevated context with audit  

### 6.4 Future Escape Hatch

Enterprise tier may move a tenant to dedicated database using the same domain services and a tenant connection resolver—**domain code must not assume a single connection name hardcoded in business logic**.

---

## 7. Multi-Branch Architecture

### 7.1 Branch as First-Class Scope

Operational entities carry `branch_id`:

- Appointments, Work Orders, Stock balances & movements, Cash sessions, Invoice series counters, Bay resources

Master data may be tenant-global with optional branch overrides:

- Customers, Vehicles (tenant-global; service history cross-branch)
- Parts master (tenant-global); **quantity on hand per branch**
- Service catalog (tenant-global; branch price override optional)

### 7.2 Branch Context

- Staff user has `assigned_branches[]` and `default_branch_id`
- Client sends `X-Branch-Id` (or equivalent) on operational requests
- Server validates membership unless role has `branches.all`
- HQ dashboards query with explicit multi-branch aggregation endpoints

### 7.3 Inter-Branch Transfer (Should)

Transfer = two-phase stock movement: `TRANSFER_OUT` at source (pending) → `TRANSFER_IN` at destination (confirm). Never a silent dual update without ledger rows.

---

## 8. Portal & Channel Architecture

### 8.1 Surfaces

| Surface | Users | Hosting pattern |
| --- | --- | --- |
| Admin Portal | Staff | `{tenant}.domain` + `/app` or `app.{tenant}.domain` |
| Customer Portal | Customers | `{tenant}.domain` + `/portal` or `portal.{tenant}.domain` |
| Platform Admin | Operators | `admin.domain` (no tenant subdomain) |

V1 recommendation: **same tenant origin** with path-separated SPAs to simplify cookies; alternatively subdomains per SPA if cookie domain configured carefully.

### 8.2 Cookie / CORS Strategy (SPA + Sanctum)

- Same-site deployment preferred for cookie auth
- Sanctum stateful domains configured per environment
- CSRF cookie bootstrap for Admin & Customer SPAs
- Platform Admin separate stateful domain

### 8.3 Customer vs Staff Separation

- Distinct user tables or typed user model with `user_type` **and** distinct guards
- Distinct login endpoints and password reset flows
- Customer tokens/sessions cannot call staff-only routes (and vice versa)

---

## 9. API Architecture

### 9.1 Style

- RESTful JSON under `/api/v1`
- Resource-oriented URLs; RPC-style only for transitions (`POST /work-orders/{id}/approve-estimate`)
- JSON:API-lite or simple `{ data, meta, errors }` envelope—pick one standard in API Spec phase
- OpenAPI 3.x as contract source of truth (next phase)

### 9.2 Route Grouping

```text
/api/v1/platform/*     # platform guard
/api/v1/staff/*        # staff guard + tenant
/api/v1/customer/*     # customer guard + tenant
/api/v1/public/*       # limited: health, tenant branding bootstrap
```

### 9.3 Versioning

- URI versioning `/api/v1`
- Breaking changes require `/api/v2`; additive fields preferred inside v1

### 9.4 Idempotency

- Payment posting and stock adjustments accept optional `Idempotency-Key` header (Should for V1 finance endpoints)

### 9.5 Pagination & Filtering

- Cursor or offset pagination (offset OK V1 with max limits)
- Indexed filters: plate, phone, WO number, invoice number, date ranges

### 9.6 Error Model

- HTTP status + machine-readable `code` + human `message` + optional `fields`
- Domain rule violations → `422` with business rule codes (e.g., `STOCK_INSUFFICIENT`, `WO_INVALID_TRANSITION`)

---

## 10. Authentication & Authorization Architecture

### 10.1 AuthN

| Realm | Mechanism (V1 Web) | Future Mobile |
| --- | --- | --- |
| Staff | Sanctum SPA session (cookie) | Personal access / token |
| Customer | Sanctum SPA session (cookie) | Token |
| Platform | Sanctum SPA session | Token (ops tools) |

Supporting features: invite links, password reset, optional MFA for privileged roles (Should).

### 10.2 AuthZ — RBAC

```text
Permission (string codes)
    ↑
Role templates (Owner, Advisor, Tech, ...)
    ↑
User ↔ Role (per tenant)
    +
Branch assignment constraints
```

- Permission checks via policies/gates on every mutating endpoint
- Frontend mirrors permissions for UX only

### 10.3 Representative Permission Domains

`tenants.settings`, `branches.manage`, `users.manage`, `customers.write`, `vehicles.write`, `appointments.manage`, `work_orders.manage`, `work_orders.qc`, `estimates.send`, `inventory.adjust`, `inventory.issue`, `invoices.post`, `payments.collect`, `reports.view`, `audit.view`

### 10.4 Impersonation (Platform Support)

- Time-boxed, reason-coded, fully audited
- Never expose impersonation to tenant roles

---

## 11. Domain / Modular Monolith Design

### 11.1 Bounded Contexts

| Context | Owns | Key Invariants |
| --- | --- | --- |
| **Tenancy** | Tenants, plans, entitlements, feature flags | Plan limits enforced |
| **Identity** | Users, roles, permissions, invites | Realm separation |
| **Organization** | Branches, working hours, bays | Branch active checks |
| **CRM** | Customers, fleet accounts, contacts | Tenant uniqueness rules |
| **Vehicle** | Vehicles, attachments, ownership | Plate/VIN rules |
| **Catalog** | Services, packages, tax classes, price lists | Tax/price consistency |
| **Scheduling** | Appointments, capacity | Capacity & hours |
| **WorkOrder** | Job cards, estimates, approvals, assignments, QC | State machine |
| **Inventory** | Parts, stock, movements, suppliers, transfers | Ledger immutability; no negative stock default |
| **Billing** | Invoices, payments, credit notes, cashier sessions | Posted doc immutability |
| **Notification** | Templates, outbox, delivery logs | Channel abstraction |
| **Documents** | File metadata, PDF generation requests | Authorized access |
| **Reporting** | Read models / query services | No bypass of auth |
| **Audit** | Audit events | Append-only |

### 11.2 Cross-Context Collaboration

Prefer **domain events** (in-process for V1) over tight coupling:

| Event | Consumers |
| --- | --- |
| `EstimateSubmitted` | Notification |
| `EstimateApproved` | WorkOrder transition, Notification |
| `PartsIssued` | WorkOrder cost rollup |
| `WorkOrderMarkedReady` | Notification, Billing eligibility |
| `InvoicePosted` | Notification, Reporting cache bust |
| `PaymentRecorded` | WO payment status projection |
| `StockLow` | Notification |

V1 may implement events as Laravel events/listeners; external message bus not required.

### 11.3 Work Order State Machine (Architectural Control)

- Central `WorkOrderStateMachine` service validates transitions + guards (SRS §12)
- Controllers never set status strings freely
- Side effects (notify, unlock billing) triggered on successful transition

### 11.4 Inventory Ledger

- `stock_balances` (current qty/cost per branch/part) + `stock_movements` (append-only)
- Updates in a **single DB transaction** with row locks on balance rows

### 11.5 Billing Posting

- Draft invoice editable → `POST` posts immutable invoice + allocates number from branch series
- Corrections via credit note / void workflows only

---

## 12. Logical Data Architecture

### 12.1 Database

- MySQL 8.x recommended
- InnoDB, FK where practical inside tenant (composite uniqueness includes `tenant_id`)
- UUID or ULID for public identifiers; internal bigint optional

### 12.2 Core Entity Map (Logical)

```text
TENANCY        tenants, plans, plan_entitlements, subscriptions
IDENTITY       users, roles, permissions, role_user, branch_user
ORG            branches, branch_settings, bays, holidays
CRM            customers, customer_contacts, fleet_accounts
VEHICLE        vehicles, vehicle_customer, vehicle_documents
CATALOG        services, packages, package_items, tax_rates, price_books
SCHEDULING     appointments
WORK ORDER     work_orders, work_order_lines, estimates, estimate_approvals,
               work_order_assignments, work_order_status_history, inspections, media
INVENTORY      parts, stock_balances, stock_movements, suppliers, purchase_receipts,
               stock_transfers
BILLING        invoices, invoice_lines, payments, payment_allocations,
               credit_notes, cashier_sessions, number_series
NOTIFY         notification_templates, notifications, notification_deliveries
DOCS           files
AUDIT          audit_logs
```

*Detailed ERD + column dictionary = next phase (Data Model).*

### 12.3 Indexing Strategy (High Level)

- Composite indexes `(tenant_id, ...)` on all hot filters
- Unique `(tenant_id, slug)`, `(tenant_id, branch_id, document_no)` for series
- `(tenant_id, plate_no)`, `(tenant_id, phone)` search indexes

### 12.4 Soft Delete & Retention

- Soft deletes on master/operational docs; hard delete only per retention jobs
- Financial and stock movements: prefer void/reverse entries over hard delete

---

## 13. Storage Architecture

### 13.1 Local Storage Layout

```text
storage/app/tenants/{tenant_uuid}/
  ├── branches/{branch_uuid}/
  │     └── work-orders/{wo_uuid}/...
  ├── vehicles/{vehicle_uuid}/...
  ├── invoices/{yyyy}/...
  └── tmp/
```

### 13.2 Access Pattern

- Files stored privately; download via authorized API streaming
- Metadata in `files` table: owner type/id, mime, size, checksum, path, created_by
- Quotas enforced on upload against plan storage

### 13.3 Adapter

- `FileStoragePort` interface; `LocalFileStorageAdapter` V1
- Future: `S3FileStorageAdapter` without domain changes

### 13.4 PDF Artifacts

- Generated PDFs stored as files and/or regenerated on demand
- Queue PDF generation for heavy templates

---

## 14. Async Processing & Notifications

### 14.1 Queue Responsibilities

| Job Type | Examples |
| --- | --- |
| Notification dispatch | Email/SMS/in-app fan-out |
| Document generation | Invoice PDF, job card PDF |
| Reporting | Heavy CSV exports |
| Scheduling | Appointment reminders, trial checks |

### 14.2 Notification Pipeline

```text
Domain Event → Notification Outbox/Dispatcher
  → Channel resolvers (InApp, Mail, Sms)
  → Delivery attempt log
  → Retry with backoff
```

### 14.3 Scheduler

- Reminder windows (T-24h, T-2h configurable)
- Suspended tenant enforcement sweeps
- Temporary file cleanup

---

## 15. Integration Architecture

### 15.1 V1 Integrations

| Integration | Direction | Pattern |
| --- | --- | --- |
| SMTP / Mail | Outbound | Laravel Mail + provider |
| SMS (optional) | Outbound | `SmsSenderPort` |
| Calendar none | — | Internal only |

### 15.2 Explicit Non-Integrations (V1)

- Payment gateways (ADR-013)
- Accounting packages
- WhatsApp Business API (beyond optional SMS abstraction)
- OEM/telematics

### 15.3 Webhooks (Could / Future)

- Outbound webhooks for `invoice.posted`, `appointment.confirmed` behind feature flag

---

## 16. Security Architecture

### 16.1 Controls Mapped to SRS

| Control | Implementation Approach |
| --- | --- |
| HTTPS | Edge TLS only in prod |
| Sanctum auth | Cookie SPA + token-ready |
| CSRF | Sanctum/SPA CSRF |
| RBAC | Policies + permission matrix |
| Tenant isolation | Middleware + global scopes + tests |
| Branch authz | Branch membership checks |
| Rate limits | Login & sensitive routes |
| Upload safety | MIME/size allow-list; private store |
| Secrets | `.env` / secret manager; never commit |
| Audit | Append-only `audit_logs` |
| Headers | Standard security headers at edge |

### 16.2 Threat Focus Areas

1. Broken tenant isolation (IDOR across tenants)  
2. Branch IDOR within tenant  
3. Privilege escalation via role APIs  
4. Insecure direct object refs on file IDs  
5. Estimate approval forgery  
6. Inventory/payment double-submit  

Mitigation: policies, signed approval actions, idempotency, transaction locks, security test suite.

### 16.3 Data Classification

| Class | Examples | Handling |
| --- | --- | --- |
| Public | Tenant marketing name on login page | Cacheable |
| Internal | Operational WO notes | Staff only |
| Confidential | Customer PII, phone, email | Tenant RBAC |
| Restricted | Auth credentials, payment refs | Encrypt at rest where applicable; minimize |

---

## 17. Deployment Architecture

### 17.1 Local Development (XAMPP-aligned)

```text
Apache/Nginx + PHP 8.3 → Laravel
MySQL
Node (Vite) for SPA dev servers / built assets
Queue: `database` driver acceptable
Storage: local disk
```

### 17.2 Production Reference (Single Region)

```text
                 ┌────────────┐
Users ─HTTPS───►│ Load Balancer / Reverse Proxy │
                 └──────┬─────┘
            ┌───────────┴───────────┐
            ▼                       ▼
     ┌────────────┐          ┌────────────┐
     │ App Node A │          │ App Node B │  (stateless PHP)
     └──────┬─────┘          └──────┬─────┘
            │                       │
            └───────────┬───────────┘
                        ▼
              ┌──────────────────┐
              │ MySQL Primary    │
              └────────┬─────────┘
                       │ optional replica (later)
              ┌────────▼─────────┐
              │ Redis            │
              │ Queue Workers    │
              │ Shared Filesystem│  (NFS/cloud disk) OR sticky single-node files V1
              └──────────────────┘
```

**V1 storage note:** Local storage with multiple app nodes requires **shared volume**. If unavailable, run single writer node for files or accelerate S3 migration.

### 17.3 Environment Promotion

`local` → `staging` → `production`  
Migrations versioned; secrets per env; feature flags for risky modules.

### 17.4 SPA Delivery

- Build SPAs to static assets served by web server or Laravel public
- Cache-bust hashed assets; API on same site to simplify auth

---

## 18. Scalability & Performance Architecture

### 18.1 Scale Axes

| Axis | V1 Approach |
| --- | --- |
| More tenants | Shared DB; indexes; monitor noisy neighbors |
| More users/branch | Horizontal app nodes; queue offload |
| Heavier reports | Async export; read replica later |
| File growth | Quotas; object storage evolution |
| Hot tenant | Connection resolver path to dedicated DB (future) |

### 18.2 Performance Patterns

- Eager-loading discipline; avoid N+1
- Pagination defaults
- Cache permissions & tenant settings
- Dashboard materialization / cached counters with TTL
- DB transactions kept short

### 18.3 Capacity Baseline Targets

Align to SRS PERF/SCL: p95 CRUD ≤300ms; support ≥25 concurrent users/branch on reference hardware; queue for PDF/email.

---

## 19. Observability, Backup & DR

### 19.1 Observability

| Signal | Approach |
| --- | --- |
| App logs | Structured logs with `tenant_id`, `request_id`, `user_id` |
| Errors | Exception reporting hook (e.g., Sentry-class) |
| Metrics | Request latency, queue depth, job failures |
| Audit | Business audit separate from tech logs |

### 19.2 Backup

- Daily MySQL backups + binlog/PITR where hosted
- File storage volume snapshots
- Periodic restore drills on staging

### 19.3 DR (V1 Realistic)

- RPO/RTO targets defined per hosting tier (suggested RPO ≤ 24h starter; tighter for paid enterprise later)
- Single-region; multi-region active-active out of scope

---

## 20. Mobile API Readiness

Even with **no mobile apps in V1**, architecture guarantees:

1. All business capabilities exposed via `/api/v1` (not SPA-only hacks)  
2. Sanctum token auth path documented and testable  
3. Branch context via header works for non-browser clients  
4. Pagination/error contracts stable  
5. File upload/download APIs usable without cookie CSRF (token clients)  
6. Customer and staff APIs remain realm-separated  

V2 mobile becomes primarily a **new client**, not a backend rewrite.

---

## 21. Cross-Cutting Concerns

| Concern | Approach |
| --- | --- |
| Validation | Form Requests + domain invariants |
| Localization | English UI; Unicode data; timezone per tenant |
| Numbering series | Branch-scoped counters in transactions |
| Feature flags | Plan entitlements + runtime flags |
| Config | Tenant settings JSON + typed settings service |
| PDF/branding | Tenant logo/letterhead on documents |
| Search | DB indexes first; external search engine future |
| Multi-currency | Not in V1 (single currency/tenant) |

---

## 22. Architecture Risks & Evolution

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Shared DB noisy neighbor | Perf | Indexes, limits, future dedicated DB |
| Local storage multi-node | File inconsistency | Shared volume or early S3 |
| Modular monolith erosion | Spaghetti | Module ownership + code review rules |
| Over-complex RBAC | Slow UX | Role templates |
| State machine bypass | Data corruption | Single transition API |
| Queue backlog | Delayed notifies | Monitoring + horizontal workers |

### Evolution Roadmap (Architecture)

1. **V1.1** — Payment gateway adapter; SMS provider hardening  
2. **V1.x** — Object storage; read replica  
3. **V2** — Mobile clients; optional webhook bus  
4. **Enterprise** — DB-per-tenant; stronger compliance evidence  

---

## 23. Phase Exit Criteria

Enterprise System Architecture phase is complete when:

- [ ] ESA v1.0 approved by Product Owner + Engineering Lead  
- [ ] ADRs 001–016 accepted or explicitly overridden  
- [ ] Tenant/branch/auth/storage/API shapes agreed  
- [ ] Deployment topology for local + production accepted  
- [ ] Authorization to proceed to **Logical/Physical Data Model** and **API Specification**

---

## Appendix A — Technology Mapping

| Layer | Technology |
| --- | --- |
| Backend | Laravel 12, PHP 8.3+ |
| Frontend | React.js, Vite, Tailwind CSS |
| DB | MySQL |
| Auth | Laravel Sanctum |
| Cache/Queue (prod) | Redis recommended |
| Storage V1 | Local disk (tenant-scoped) |
| API | REST `/api/v1` |
| PDF | Server-side generator (library choice in implementation) |
| Web server | Apache (XAMPP) / Nginx (prod) |

## Appendix B — Traceability to SRS

| ESA Section | SRS |
| --- | --- |
| Multi-tenancy / SaaS | §5.1, §17 |
| Multi-branch | §5.2, §9 |
| Portals | §1, §5.12, §7 |
| Modules/domains | §8 |
| WO/Inventory/Billing | §10–§14 |
| Notifications | §16 |
| Security/Perf/Scale | §18–§20 |
| Future mobile | §1.4, §22 |

## Appendix C — Next Documents

1. **Data Model Specification** (ERD, tables, keys, state enums)  
2. **API Specification** (OpenAPI)  
3. **UI/UX Information Architecture**  
4. **Implementation Plan / Epic Breakdown**

---

## Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Product Owner | | | |
| Solution Architect | | | |
| Engineering Lead | | | |
| Security Reviewer | | | |

**Document status:** Draft v1.0 — awaiting finalization.

**Next phase (only after approval):** Data Model Specification → API Specification.

---

*End of Enterprise System Architecture — Garage Management System (GMS) v1.0*
