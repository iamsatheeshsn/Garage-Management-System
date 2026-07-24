# Database Design (ERD & Tables)

# Garage Management System (GMS)

| Document Attribute | Value |
| --- | --- |
| **Product Name** | Garage Management System (GMS) |
| **Document Type** | Database Design — Logical / Physical Spec |
| **Version** | 1.0 (Draft for Review) |
| **Status** | Pending Finalization |
| **Date** | 22 July 2026 |
| **Phase** | Database Design |
| **Upstream** | [SRS](./GMS-SRS-v1.0.md), [ESA](./GMS-Enterprise-Architecture-v1.0.md), [Module Planning](./GMS-Module-Planning-v1.0.md) |
| **Database** | MySQL 8.x (InnoDB, utf8mb4) |
| **Classification** | Commercial SaaS — Confidential |

---

## Document Control

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | 22 Jul 2026 | Solution Architecture | Initial ERD + table dictionary for V1 |

**Scope:** Logical ERDs, physical table definitions, keys, indexes, enums, tenancy/branch rules.  
**Out of scope:** Migration code, seeders, ORM models, query optimization beyond index guidance.

---

## Table of Contents

1. [Design Goals & Conventions](#1-design-goals--conventions)
2. [Tenancy & Key Strategy](#2-tenancy--key-strategy)
3. [Conceptual ERD (System Overview)](#3-conceptual-erd-system-overview)
4. [Domain ERDs](#4-domain-erds)
5. [Enumeration Catalog](#5-enumeration-catalog)
6. [Table Dictionary](#6-table-dictionary)
7. [Index Strategy Summary](#7-index-strategy-summary)
8. [Integrity & Business Constraints](#8-integrity--business-constraints)
9. [Volume & Retention Notes](#9-volume--retention-notes)
10. [V1 Deferrals](#10-v1-deferrals)
11. [Phase Exit Criteria](#11-phase-exit-criteria)

---

## 1. Design Goals & Conventions

| Goal | Approach |
| --- | --- |
| Multi-tenant isolation | `tenant_id` on all tenant-owned tables; unique keys include `tenant_id` |
| Multi-branch ops | `branch_id` on appointments, WOs, stock, invoices, cashier sessions |
| Auditability | `created_at/by`, `updated_at/by`; append-only movements & audit_logs |
| Soft delete | `deleted_at` on masters & mutable docs; **no** soft delete on stock_movements / payments allocations (use reverse docs) |
| Money | `DECIMAL(14,2)` amounts; `DECIMAL(14,4)` unit costs where needed |
| Qty | `DECIMAL(14,3)` for parts qty |
| IDs | `BIGINT UNSIGNED` PK surrogate; `CHAR(36)` UUID `uuid` for external/API refs |
| Naming | `snake_case` tables/columns; singular domain names avoided — **plural table names** |
| Engine | InnoDB; FK constraints enabled within same DB |
| Charset | `utf8mb4` / `utf8mb4_unicode_ci` |

### 1.1 Standard Columns

Most mutable tables include:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT UNSIGNED PK AI | Internal |
| `uuid` | CHAR(36) | Unique globally or per-tenant as noted |
| `tenant_id` | BIGINT UNSIGNED | NULL only on pure platform tables |
| `created_at` | TIMESTAMP | |
| `updated_at` | TIMESTAMP | |
| `deleted_at` | TIMESTAMP NULL | Soft delete where applicable |
| `created_by` | BIGINT UNSIGNED NULL | FK users.id (polymorphic realm noted in app) |
| `updated_by` | BIGINT UNSIGNED NULL | |

---

## 2. Tenancy & Key Strategy

### 2.1 Platform vs Tenant Tables

| Category | `tenant_id` | Examples |
| --- | --- | --- |
| Platform | No | `plans`, `plan_entitlements`, `platform_users` |
| Tenant root | PK is tenant | `tenants` |
| Tenant-owned | Required | Almost all operational tables |
| Laravel system | N/A | `jobs`, `failed_jobs`, `cache`, `sessions` (framework) |

### 2.2 User Realms (Physical Choice)

V1 uses **three user tables** for hard realm separation (ESA ADR-006):

- `platform_users` — GMS operators  
- `staff_users` — garage staff (tenant-scoped)  
- `customer_users` — portal users (tenant-scoped)

Permissions apply to `staff_users` (and optionally fleet roles on `customer_users`).

### 2.3 UUID Uniqueness

- `uuid` unique **globally** on all primary business entities (simpler CDN/file keys).
- Business numbers (`wo_number`, `invoice_number`) unique per `(tenant_id, branch_id, series_type)` via `number_series` + document unique keys.

---

## 3. Conceptual ERD (System Overview)

```mermaid
erDiagram
    TENANTS ||--o{ BRANCHES : has
    TENANTS ||--o{ STAFF_USERS : has
    TENANTS ||--o{ CUSTOMERS : has
    TENANTS ||--o{ VEHICLES : has
    PLANS ||--o{ TENANTS : subscribes

    BRANCHES ||--o{ APPOINTMENTS : hosts
    BRANCHES ||--o{ WORK_ORDERS : hosts
    BRANCHES ||--o{ STOCK_BALANCES : holds
    BRANCHES ||--o{ INVOICES : issues

    CUSTOMERS ||--o{ VEHICLES : owns
    CUSTOMERS ||--o{ APPOINTMENTS : books
    CUSTOMERS ||--o{ WORK_ORDERS : requests
    CUSTOMERS ||--o{ INVOICES : billed_to

    VEHICLES ||--o{ WORK_ORDERS : serviced_on
    APPOINTMENTS |o--o| WORK_ORDERS : converts_to

    WORK_ORDERS ||--o{ WORK_ORDER_LINES : contains
    WORK_ORDERS ||--o{ ESTIMATES : quoted_as
    WORK_ORDERS ||--o{ STOCK_MOVEMENTS : consumes
    WORK_ORDERS ||--o| INVOICES : billed_by

    PARTS ||--o{ STOCK_BALANCES : stocked_as
    PARTS ||--o{ STOCK_MOVEMENTS : moved_as

    INVOICES ||--o{ INVOICE_LINES : contains
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : settled_by
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
```

---

## 4. Domain ERDs

### 4.1 Tenancy & Plans

```mermaid
erDiagram
    PLANS ||--o{ PLAN_ENTITLEMENTS : defines
    PLANS ||--o{ TENANTS : priced_for
    TENANTS ||--o| TENANT_SUBSCRIPTIONS : has
    TENANTS ||--o{ TENANT_SETTINGS : configures
    TENANTS ||--o{ FEATURE_FLAGS : overrides
```

### 4.2 Identity, Roles, Branches

```mermaid
erDiagram
    TENANTS ||--o{ STAFF_USERS : employs
    TENANTS ||--o{ ROLES : defines
    TENANTS ||--o{ BRANCHES : operates
    PERMISSIONS ||--o{ ROLE_PERMISSION : grants
    ROLES ||--o{ ROLE_PERMISSION : has
    ROLES ||--o{ STAFF_USER_ROLE : assigned
    STAFF_USERS ||--o{ STAFF_USER_ROLE : has
    STAFF_USERS ||--o{ BRANCH_STAFF_USER : member_of
    BRANCHES ||--o{ BRANCH_STAFF_USER : includes
    BRANCHES ||--o{ BAYS : has
    BRANCHES ||--o{ BRANCH_WORKING_HOURS : schedules
    BRANCHES ||--o{ NUMBER_SERIES : numbers
```

### 4.3 CRM, Vehicles, Catalog

```mermaid
erDiagram
    TENANTS ||--o{ CUSTOMERS : has
    CUSTOMERS ||--o{ CUSTOMER_CONTACTS : has
    CUSTOMERS ||--o| FLEET_ACCOUNTS : may_be
    FLEET_ACCOUNTS ||--o{ CUSTOMER_USERS : portal_access
    CUSTOMERS ||--o{ VEHICLES : owns
    VEHICLES ||--o{ FILES : attachments
    TENANTS ||--o{ TAX_RATES : configures
    TENANTS ||--o{ SERVICES : catalogs
    TENANTS ||--o{ SERVICE_PACKAGES : offers
    SERVICE_PACKAGES ||--o{ SERVICE_PACKAGE_ITEMS : includes
    SERVICES ||--o{ SERVICE_PACKAGE_ITEMS : item
    SERVICES }o--|| TAX_RATES : taxed_by
    TENANTS ||--o{ PARTS : catalogs
    PARTS }o--o| TAX_RATES : taxed_by
```

### 4.4 Appointments & Work Orders

```mermaid
erDiagram
    BRANCHES ||--o{ APPOINTMENTS : books
    CUSTOMERS ||--o{ APPOINTMENTS : requests
    VEHICLES ||--o{ APPOINTMENTS : for
    APPOINTMENTS |o--o| WORK_ORDERS : becomes
    BRANCHES ||--o{ WORK_ORDERS : owns
    WORK_ORDERS ||--o{ WORK_ORDER_LINES : lines
    WORK_ORDERS ||--o{ WORK_ORDER_STATUS_HISTORY : history
    WORK_ORDERS ||--o{ WORK_ORDER_ASSIGNMENTS : assigns
    WORK_ORDERS ||--o{ INSPECTIONS : inspects
    WORK_ORDERS ||--o{ ESTIMATES : estimates
    ESTIMATES ||--o{ ESTIMATE_LINES : lines
    ESTIMATES ||--o{ ESTIMATE_APPROVALS : approvals
    INSPECTIONS ||--o{ INSPECTION_ITEMS : items
    BAYS ||--o{ WORK_ORDERS : used_by
```

### 4.5 Inventory

```mermaid
erDiagram
    PARTS ||--o{ STOCK_BALANCES : balance
    BRANCHES ||--o{ STOCK_BALANCES : at
    PARTS ||--o{ STOCK_MOVEMENTS : movement
    BRANCHES ||--o{ STOCK_MOVEMENTS : at
    WORK_ORDERS ||--o{ STOCK_MOVEMENTS : against
    SUPPLIERS ||--o{ PURCHASE_RECEIPTS : supplies
    PURCHASE_RECEIPTS ||--o{ PURCHASE_RECEIPT_LINES : lines
    PURCHASE_RECEIPT_LINES ||--o{ STOCK_MOVEMENTS : posts
    STOCK_TRANSFERS ||--o{ STOCK_TRANSFER_LINES : lines
    STOCK_TRANSFER_LINES ||--o{ STOCK_MOVEMENTS : posts
```

### 4.6 Billing

```mermaid
erDiagram
    WORK_ORDERS ||--o| INVOICES : invoices
    INVOICES ||--o{ INVOICE_LINES : lines
    INVOICES ||--o{ CREDIT_NOTES : corrected_by
    CREDIT_NOTES ||--o{ CREDIT_NOTE_LINES : lines
    CUSTOMERS ||--o{ PAYMENTS : makes
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : splits
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : receives
    BRANCHES ||--o{ CASHIER_SESSIONS : runs
    CASHIER_SESSIONS ||--o{ PAYMENTS : collects
```

### 4.7 Notifications, Files, Audit

```mermaid
erDiagram
    TENANTS ||--o{ NOTIFICATION_TEMPLATES : has
    TENANTS ||--o{ NOTIFICATIONS : raises
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : delivers
    TENANTS ||--o{ FILES : stores
    TENANTS ||--o{ AUDIT_LOGS : records
```

---

## 5. Enumeration Catalog

Store as `VARCHAR` with app-level enums (flexible) unless noted.

| Enum | Values |
| --- | --- |
| `tenant_status` | `trial`, `active`, `past_due`, `suspended`, `cancelled`, `archived` |
| `branch_status` | `active`, `inactive` |
| `staff_user_status` | `invited`, `active`, `disabled` |
| `customer_type` | `individual`, `corporate` |
| `customer_user_role` | `customer`, `fleet_admin`, `fleet_viewer` |
| `fuel_type` | `petrol`, `diesel`, `hybrid`, `ev`, `cng`, `lpg`, `other` |
| `appointment_status` | `requested`, `confirmed`, `checked_in`, `no_show`, `cancelled`, `completed` |
| `wo_status` | `draft`, `checked_in`, `inspection`, `estimate_pending`, `awaiting_approval`, `rejected`, `approved`, `parts_pending`, `in_progress`, `on_hold`, `qc`, `ready`, `invoiced`, `partially_paid`, `paid`, `delivered`, `closed`, `cancelled`, `void` |
| `wo_priority` | `normal`, `high`, `rush` |
| `line_type` | `labor`, `part`, `package`, `fee`, `discount` |
| `estimate_status` | `draft`, `sent`, `approved`, `rejected`, `expired`, `superseded` |
| `approval_channel` | `portal`, `in_person`, `phone`, `email` |
| `inspection_result` | `pass`, `fail`, `na`, `attention` |
| `stock_movement_type` | `grn`, `issue`, `return`, `adjust_in`, `adjust_out`, `transfer_out`, `transfer_in` |
| `transfer_status` | `draft`, `in_transit`, `completed`, `cancelled` |
| `invoice_status` | `draft`, `posted`, `partially_paid`, `paid`, `void`, `written_off` |
| `payment_method` | `cash`, `card`, `upi`, `bank_transfer`, `credit`, `other` |
| `payment_status` | `recorded`, `reversed` |
| `cashier_session_status` | `open`, `closed` |
| `notification_channel` | `in_app`, `email`, `sms`, `push` (push reserved; delivery off until provider) |
| `delivery_status` | `pending`, `sent`, `failed`, `skipped` |
| `file_visibility` | `internal`, `customer` |
| `series_type` | `work_order`, `estimate`, `invoice`, `payment_receipt`, `credit_note`, `grn`, `stock_transfer` |
| `actor_type` | `platform_user`, `staff_user`, `customer_user`, `system` |

---

## 6. Table Dictionary

Column lists show **core fields**. Assume standard audit columns (`created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`) unless “No soft delete” or “Append-only” noted.

### 6.1 Platform & Tenancy

#### `plans`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| code | VARCHAR(50) UQ | N | `starter`, `growth` |
| name | VARCHAR(100) | N | |
| max_branches | INT | N | |
| max_users | INT | N | |
| max_storage_mb | INT | N | |
| is_active | TINYINT(1) | N | default 1 |
| meta_json | JSON | Y | |

#### `plan_entitlements`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| plan_id | BIGINT FK → plans | N | |
| feature_key | VARCHAR(100) | N | e.g. `inventory.transfers` |
| is_enabled | TINYINT(1) | N | |
| limit_value | INT | Y | optional numeric limit |
| UNIQUE | (plan_id, feature_key) | | |

#### `tenants`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| slug | VARCHAR(63) UQ | N | subdomain |
| legal_name | VARCHAR(255) | N | |
| trade_name | VARCHAR(255) | Y | |
| status | VARCHAR(30) | N | tenant_status |
| plan_id | BIGINT FK → plans | N | |
| timezone | VARCHAR(64) | N | default `UTC` |
| currency_code | CHAR(3) | N | e.g. `INR` |
| locale | VARCHAR(20) | N | `en` |
| tax_id | VARCHAR(100) | Y | |
| logo_file_id | BIGINT | Y | FK files (nullable cross) |
| trial_ends_at | TIMESTAMP | Y | |
| suspended_at | TIMESTAMP | Y | |

#### `tenant_subscriptions`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK UQ | N | one current row V1 |
| plan_id | BIGINT FK | N | |
| status | VARCHAR(30) | N | |
| starts_at | TIMESTAMP | N | |
| ends_at | TIMESTAMP | Y | |
| renews_at | TIMESTAMP | Y | |

#### `tenant_settings`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| key | VARCHAR(100) | N | e.g. `qc.mandatory` |
| value_json | JSON | N | |
| UNIQUE | (tenant_id, key) | | |

#### `feature_flags`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | Y | NULL = global default |
| feature_key | VARCHAR(100) | N | |
| is_enabled | TINYINT(1) | N | |
| UNIQUE | (tenant_id, feature_key) | | |

#### `platform_users`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| name | VARCHAR(150) | N | |
| email | VARCHAR(191) UQ | N | |
| password | VARCHAR(255) | N | |
| role | VARCHAR(50) | N | super_admin/support/billing |
| is_active | TINYINT(1) | N | |
| last_login_at | TIMESTAMP | Y | |
| Soft delete | Yes | | |

---

### 6.2 Staff Identity & RBAC

#### `permissions`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| code | VARCHAR(100) UQ | N | `work_orders.qc` |
| name | VARCHAR(150) | N | |
| module | VARCHAR(50) | N | |

#### `roles`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(50) | N | |
| name | VARCHAR(100) | N | |
| is_system | TINYINT(1) | N | template roles |
| UNIQUE | (tenant_id, code) | | |

#### `role_permission`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| role_id | BIGINT FK | N | PK composite |
| permission_id | BIGINT FK | N | PK composite |

#### `staff_users`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| name | VARCHAR(150) | N | |
| email | VARCHAR(191) | N | |
| phone | VARCHAR(30) | Y | |
| password | VARCHAR(255) | Y | null while invited |
| status | VARCHAR(30) | N | |
| default_branch_id | BIGINT FK | Y | |
| last_login_at | TIMESTAMP | Y | |
| UNIQUE | (tenant_id, email) | | |
| INDEX | (tenant_id, phone) | | |

#### `staff_user_role`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| staff_user_id | BIGINT FK | N | PK composite |
| role_id | BIGINT FK | N | PK composite |

#### `staff_invites`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| email | VARCHAR(191) | N | |
| token_hash | VARCHAR(255) | N | |
| role_id | BIGINT FK | Y | |
| expires_at | TIMESTAMP | N | |
| accepted_at | TIMESTAMP | Y | |

#### `customer_users`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| customer_id | BIGINT FK | N | |
| fleet_account_id | BIGINT FK | Y | |
| name | VARCHAR(150) | N | |
| email | VARCHAR(191) | N | |
| phone | VARCHAR(30) | Y | |
| password | VARCHAR(255) | Y | |
| role | VARCHAR(30) | N | customer_user_role |
| status | VARCHAR(30) | N | |
| UNIQUE | (tenant_id, email) | | |

---

### 6.3 Organization

#### `branches`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(30) | N | |
| name | VARCHAR(150) | N | |
| status | VARCHAR(20) | N | |
| phone | VARCHAR(30) | Y | |
| email | VARCHAR(191) | Y | |
| address_line1 | VARCHAR(255) | Y | |
| address_line2 | VARCHAR(255) | Y | |
| city | VARCHAR(100) | Y | |
| state | VARCHAR(100) | Y | |
| postal_code | VARCHAR(20) | Y | |
| country_code | CHAR(2) | Y | |
| timezone | VARCHAR(64) | Y | override |
| UNIQUE | (tenant_id, code) | | |

#### `branch_staff_user`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| branch_id | BIGINT FK | N | PK composite |
| staff_user_id | BIGINT FK | N | PK composite |
| is_primary | TINYINT(1) | N | default 0 |

#### `bays`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| code | VARCHAR(30) | N | |
| name | VARCHAR(100) | N | |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, branch_id, code) | | |

#### `branch_working_hours`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| weekday | TINYINT | N | 0–6 |
| opens_at | TIME | Y | null = closed |
| closes_at | TIME | Y | |
| UNIQUE | (branch_id, weekday) | | |

#### `branch_holidays`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| holiday_date | DATE | N | |
| name | VARCHAR(100) | N | |
| UNIQUE | (branch_id, holiday_date) | | |

#### `number_series`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | per-branch series (ADR-011) |
| series_type | VARCHAR(40) | N | |
| prefix | VARCHAR(20) | N | e.g. `WO-` |
| next_number | BIGINT | N | allocate with row lock |
| padding | TINYINT | N | default 6 |
| UNIQUE | (tenant_id, branch_id, series_type) | | |

---

### 6.4 CRM & Vehicles

#### `customers`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| customer_type | VARCHAR(20) | N | |
| display_name | VARCHAR(200) | N | |
| email | VARCHAR(191) | Y | |
| phone | VARCHAR(30) | Y | |
| alt_phone | VARCHAR(30) | Y | |
| tax_id | VARCHAR(100) | Y | |
| billing_address_json | JSON | Y | |
| notes | TEXT | Y | |
| INDEX | (tenant_id, phone) | | |
| INDEX | (tenant_id, email) | | |
| INDEX | (tenant_id, display_name) | | |

#### `customer_contacts`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| customer_id | BIGINT FK | N | |
| name | VARCHAR(150) | N | |
| email | VARCHAR(191) | Y | |
| phone | VARCHAR(30) | Y | |
| is_primary | TINYINT(1) | N | |

#### `fleet_accounts`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| customer_id | BIGINT FK UQ | N | corporate customer |
| account_code | VARCHAR(50) | Y | |
| credit_limit | DECIMAL(14,2) | Y | |

#### `vehicles`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| customer_id | BIGINT FK | N | primary owner |
| plate_no | VARCHAR(30) | N | |
| plate_no_normalized | VARCHAR(30) | N | search |
| vin | VARCHAR(32) | Y | |
| make | VARCHAR(80) | Y | |
| model | VARCHAR(80) | Y | |
| year | SMALLINT | Y | |
| color | VARCHAR(50) | Y | |
| fuel_type | VARCHAR(20) | Y | |
| odometer_unit | VARCHAR(10) | N | `km`/`mi` |
| last_odometer | DECIMAL(12,1) | Y | |
| notes | TEXT | Y | |
| UNIQUE | (tenant_id, plate_no_normalized) | | |
| UNIQUE | (tenant_id, vin) WHERE vin not null | | *emulate with app or generated column* |
| INDEX | (tenant_id, customer_id) | | |

---

### 6.5 Catalog & Tax

#### `tax_rates`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(30) | N | |
| name | VARCHAR(100) | N | |
| rate_percent | DECIMAL(8,4) | N | |
| is_inclusive | TINYINT(1) | N | default 0 |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, code) | | |

#### `services`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(40) | N | |
| name | VARCHAR(200) | N | |
| description | TEXT | Y | |
| duration_minutes | INT | Y | |
| default_price | DECIMAL(14,2) | N | |
| tax_rate_id | BIGINT FK | Y | |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, code) | | |

#### `service_packages`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(40) | N | |
| name | VARCHAR(200) | N | |
| package_price | DECIMAL(14,2) | Y | optional override |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, code) | | |

#### `service_package_items`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| service_package_id | BIGINT FK | N | |
| service_id | BIGINT FK | Y | |
| part_id | BIGINT FK | Y | optional parts in package |
| qty | DECIMAL(14,3) | N | |
| CHECK | service_id OR part_id | | app-enforced |

#### `branch_service_prices` (Should)

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| service_id | BIGINT FK | N | |
| price | DECIMAL(14,2) | N | |
| UNIQUE | (branch_id, service_id) | | |

---

### 6.6 Appointments

#### `appointments`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| customer_id | BIGINT FK | N | |
| vehicle_id | BIGINT FK | N | |
| service_id | BIGINT FK | Y | |
| service_package_id | BIGINT FK | Y | |
| status | VARCHAR(30) | N | |
| scheduled_start | DATETIME | N | |
| scheduled_end | DATETIME | Y | |
| checked_in_at | DATETIME | Y | |
| cancelled_at | DATETIME | Y | |
| cancel_reason | VARCHAR(255) | Y | |
| source | VARCHAR(30) | N | `admin`/`portal` |
| notes | TEXT | Y | |
| work_order_id | BIGINT FK | Y | set on convert |
| INDEX | (tenant_id, branch_id, scheduled_start) | | |
| INDEX | (tenant_id, status) | | |

---

### 6.7 Work Orders, Estimates, Inspections

#### `work_orders`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| wo_number | VARCHAR(40) | N | |
| appointment_id | BIGINT FK | Y | |
| customer_id | BIGINT FK | N | |
| vehicle_id | BIGINT FK | N | |
| status | VARCHAR(30) | N | |
| priority | VARCHAR(20) | N | |
| bay_id | BIGINT FK | Y | |
| advisor_staff_user_id | BIGINT FK | Y | |
| complaint | TEXT | Y | |
| advisor_notes | TEXT | Y | internal |
| customer_notes | TEXT | Y | visible |
| odometer_in | DECIMAL(12,1) | Y | |
| odometer_out | DECIMAL(12,1) | Y | |
| fuel_level_in | VARCHAR(20) | Y | |
| promised_at | DATETIME | Y | |
| checked_in_at | DATETIME | Y | |
| approved_at | DATETIME | Y | |
| ready_at | DATETIME | Y | |
| delivered_at | DATETIME | Y | |
| closed_at | DATETIME | Y | |
| qc_passed_at | DATETIME | Y | |
| qc_by_staff_user_id | BIGINT FK | Y | |
| payment_status | VARCHAR(30) | Y | derived/cached |
| UNIQUE | (tenant_id, branch_id, wo_number) | | |
| INDEX | (tenant_id, branch_id, status) | | |
| INDEX | (tenant_id, vehicle_id) | | |
| INDEX | (tenant_id, customer_id) | | |

#### `work_order_status_history`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | Append-only; no soft delete |
| tenant_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| from_status | VARCHAR(30) | Y | |
| to_status | VARCHAR(30) | N | |
| changed_by_type | VARCHAR(30) | N | actor_type |
| changed_by_id | BIGINT | Y | |
| note | VARCHAR(255) | Y | |
| created_at | TIMESTAMP | N | |

#### `work_order_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| line_type | VARCHAR(20) | N | |
| service_id | BIGINT FK | Y | |
| part_id | BIGINT FK | Y | |
| description | VARCHAR(255) | N | |
| qty | DECIMAL(14,3) | N | |
| unit_price | DECIMAL(14,2) | N | |
| unit_cost | DECIMAL(14,4) | Y | from stock |
| tax_rate_id | BIGINT FK | Y | |
| tax_amount | DECIMAL(14,2) | N | default 0 |
| line_total | DECIMAL(14,2) | N | |
| is_billable | TINYINT(1) | N | default 1 |
| sort_order | INT | N | default 0 |

#### `work_order_assignments`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| staff_user_id | BIGINT FK | N | |
| role_on_job | VARCHAR(30) | N | technician/supervisor |
| assigned_at | DATETIME | N | |
| unassigned_at | DATETIME | Y | |
| INDEX | (tenant_id, staff_user_id) | | |

#### `work_order_time_logs`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| staff_user_id | BIGINT FK | N | |
| hours | DECIMAL(8,2) | N | manual V1 |
| logged_on | DATE | N | |
| notes | VARCHAR(255) | Y | |

#### `inspections`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| template_name | VARCHAR(100) | Y | |
| performed_by | BIGINT FK | Y | staff_users |
| performed_at | DATETIME | Y | |
| summary | TEXT | Y | |

#### `inspection_items`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| inspection_id | BIGINT FK | N | |
| item_label | VARCHAR(200) | N | |
| result | VARCHAR(20) | N | |
| notes | VARCHAR(255) | Y | |
| sort_order | INT | N | |

#### `inspection_templates` (optional master)

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| name | VARCHAR(100) | N | |
| items_json | JSON | N | labels list |
| is_active | TINYINT(1) | N | |

#### `estimates`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | |
| estimate_number | VARCHAR(40) | N | |
| version | INT | N | starts 1 |
| status | VARCHAR(30) | N | |
| subtotal | DECIMAL(14,2) | N | |
| discount_amount | DECIMAL(14,2) | N | |
| tax_amount | DECIMAL(14,2) | N | |
| total | DECIMAL(14,2) | N | |
| valid_until | DATE | Y | |
| sent_at | DATETIME | Y | |
| UNIQUE | (tenant_id, branch_id, estimate_number) | | |
| INDEX | (work_order_id, version) | | |

#### `estimate_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| estimate_id | BIGINT FK | N | |
| line_type | VARCHAR(20) | N | |
| service_id | BIGINT FK | Y | |
| part_id | BIGINT FK | Y | |
| description | VARCHAR(255) | N | |
| qty | DECIMAL(14,3) | N | |
| unit_price | DECIMAL(14,2) | N | |
| tax_rate_id | BIGINT FK | Y | |
| tax_amount | DECIMAL(14,2) | N | |
| line_total | DECIMAL(14,2) | N | |
| sort_order | INT | N | |

#### `estimate_approvals`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | Append-oriented |
| tenant_id | BIGINT FK | N | |
| estimate_id | BIGINT FK | N | |
| action | VARCHAR(20) | N | `approved`/`rejected` |
| channel | VARCHAR(20) | N | |
| actor_type | VARCHAR(30) | N | |
| actor_id | BIGINT | Y | |
| note | TEXT | Y | |
| acted_at | DATETIME | N | |

---

### 6.8 Inventory

#### `suppliers`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| code | VARCHAR(40) | Y | |
| name | VARCHAR(200) | N | |
| phone | VARCHAR(30) | Y | |
| email | VARCHAR(191) | Y | |
| address_json | JSON | Y | |
| is_active | TINYINT(1) | N | |

#### `parts`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| sku | VARCHAR(60) | N | |
| name | VARCHAR(200) | N | |
| brand | VARCHAR(100) | Y | |
| category | VARCHAR(100) | Y | |
| uom | VARCHAR(20) | N | default `pcs` |
| tax_rate_id | BIGINT FK | Y | |
| default_sell_price | DECIMAL(14,2) | N | |
| min_stock | DECIMAL(14,3) | Y | |
| max_stock | DECIMAL(14,3) | Y | |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, sku) | | |
| INDEX | (tenant_id, name) | | |

#### `stock_balances`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | No soft delete |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| part_id | BIGINT FK | N | |
| qty_on_hand | DECIMAL(14,3) | N | |
| avg_unit_cost | DECIMAL(14,4) | N | moving average |
| UNIQUE | (tenant_id, branch_id, part_id) | | |

#### `stock_movements`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | Append-only |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| part_id | BIGINT FK | N | |
| movement_type | VARCHAR(30) | N | |
| qty | DECIMAL(14,3) | N | signed: +in / −out **or** absolute + direction — V1: signed qty |
| unit_cost | DECIMAL(14,4) | N | |
| balance_after | DECIMAL(14,3) | N | snapshot |
| work_order_id | BIGINT FK | Y | |
| work_order_line_id | BIGINT FK | Y | |
| purchase_receipt_id | BIGINT FK | Y | |
| stock_transfer_id | BIGINT FK | Y | |
| reason_code | VARCHAR(50) | Y | adjustments |
| note | VARCHAR(255) | Y | |
| occurred_at | DATETIME | N | |
| created_by | BIGINT | Y | staff |
| created_at | TIMESTAMP | N | |
| INDEX | (tenant_id, branch_id, part_id, occurred_at) | | |
| INDEX | (tenant_id, work_order_id) | | |

#### `purchase_receipts`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| supplier_id | BIGINT FK | Y | |
| grn_number | VARCHAR(40) | N | |
| received_at | DATETIME | N | |
| status | VARCHAR(20) | N | `draft`/`posted` |
| notes | TEXT | Y | |
| UNIQUE | (tenant_id, branch_id, grn_number) | | |

#### `purchase_receipt_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| purchase_receipt_id | BIGINT FK | N | |
| part_id | BIGINT FK | N | |
| qty | DECIMAL(14,3) | N | |
| unit_cost | DECIMAL(14,4) | N | |
| line_total | DECIMAL(14,2) | N | |

#### `stock_transfers` (Should)

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| transfer_number | VARCHAR(40) | N | |
| from_branch_id | BIGINT FK | N | |
| to_branch_id | BIGINT FK | N | |
| status | VARCHAR(20) | N | |
| shipped_at | DATETIME | Y | |
| received_at | DATETIME | Y | |
| UNIQUE | (tenant_id, transfer_number) | | |

#### `stock_transfer_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| stock_transfer_id | BIGINT FK | N | |
| part_id | BIGINT FK | N | |
| qty | DECIMAL(14,3) | N | |

---

### 6.9 Billing

#### `invoices`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| work_order_id | BIGINT FK | N | V1 one primary; UNIQUE when posted |
| customer_id | BIGINT FK | N | |
| invoice_number | VARCHAR(40) | Y | null while draft |
| status | VARCHAR(30) | N | |
| invoice_date | DATE | Y | |
| due_date | DATE | Y | |
| subtotal | DECIMAL(14,2) | N | |
| discount_amount | DECIMAL(14,2) | N | |
| tax_amount | DECIMAL(14,2) | N | |
| total | DECIMAL(14,2) | N | |
| amount_paid | DECIMAL(14,2) | N | default 0 |
| amount_due | DECIMAL(14,2) | N | |
| posted_at | DATETIME | Y | |
| voided_at | DATETIME | Y | |
| notes | TEXT | Y | |
| UNIQUE | (tenant_id, branch_id, invoice_number) | | |
| INDEX | (tenant_id, customer_id, status) | | |
| INDEX | (tenant_id, work_order_id) | | |

#### `invoice_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| invoice_id | BIGINT FK | N | |
| work_order_line_id | BIGINT FK | Y | traceability |
| line_type | VARCHAR(20) | N | |
| description | VARCHAR(255) | N | |
| qty | DECIMAL(14,3) | N | |
| unit_price | DECIMAL(14,2) | N | |
| tax_rate_id | BIGINT FK | Y | |
| tax_amount | DECIMAL(14,2) | N | |
| line_total | DECIMAL(14,2) | N | |
| sort_order | INT | N | |

#### `credit_notes`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| invoice_id | BIGINT FK | N | |
| credit_note_number | VARCHAR(40) | N | |
| status | VARCHAR(20) | N | `posted`/`void` |
| total | DECIMAL(14,2) | N | |
| reason | TEXT | Y | |
| posted_at | DATETIME | N | |
| UNIQUE | (tenant_id, branch_id, credit_note_number) | | |

#### `credit_note_lines`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| credit_note_id | BIGINT FK | N | |
| description | VARCHAR(255) | N | |
| qty | DECIMAL(14,3) | N | |
| unit_price | DECIMAL(14,2) | N | |
| line_total | DECIMAL(14,2) | N | |

#### `payments`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| customer_id | BIGINT FK | N | |
| cashier_session_id | BIGINT FK | Y | |
| receipt_number | VARCHAR(40) | Y | |
| method | VARCHAR(30) | N | |
| status | VARCHAR(20) | N | |
| amount | DECIMAL(14,2) | N | |
| paid_at | DATETIME | N | |
| reference_no | VARCHAR(100) | Y | card/UPI ref |
| notes | VARCHAR(255) | Y | |
| idempotency_key | VARCHAR(80) | Y | |
| UNIQUE | (tenant_id, idempotency_key) | | nullable unique handling |
| INDEX | (tenant_id, customer_id, paid_at) | | |

#### `payment_allocations`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | No soft delete |
| tenant_id | BIGINT FK | N | |
| payment_id | BIGINT FK | N | |
| invoice_id | BIGINT FK | N | |
| amount | DECIMAL(14,2) | N | |
| UNIQUE | (payment_id, invoice_id) | | |

#### `cashier_sessions` (Should)

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | N | |
| opened_by | BIGINT FK | N | staff |
| closed_by | BIGINT FK | Y | |
| status | VARCHAR(20) | N | |
| opening_float | DECIMAL(14,2) | N | |
| closing_amount | DECIMAL(14,2) | Y | |
| opened_at | DATETIME | N | |
| closed_at | DATETIME | Y | |
| notes | TEXT | Y | |

---

### 6.10 Files, Notifications, Audit

#### `files`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| branch_id | BIGINT FK | Y | |
| disk | VARCHAR(30) | N | `local` |
| path | VARCHAR(500) | N | relative |
| original_name | VARCHAR(255) | N | |
| mime_type | VARCHAR(100) | N | |
| size_bytes | BIGINT | N | |
| checksum | VARCHAR(64) | Y | |
| visibility | VARCHAR(20) | N | |
| owner_type | VARCHAR(50) | N | morph: vehicle, work_order, ... |
| owner_id | BIGINT | N | |
| uploaded_by_type | VARCHAR(30) | Y | |
| uploaded_by_id | BIGINT | Y | |
| INDEX | (tenant_id, owner_type, owner_id) | | |

#### `notification_templates`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | Y | null = system default |
| event_key | VARCHAR(100) | N | `estimate.sent` |
| channel | VARCHAR(20) | N | |
| subject | VARCHAR(255) | Y | |
| body | TEXT | N | |
| is_active | TINYINT(1) | N | |
| UNIQUE | (tenant_id, event_key, channel) | | |

#### `notifications`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| uuid | CHAR(36) UQ | N | |
| tenant_id | BIGINT FK | N | |
| recipient_type | VARCHAR(30) | N | |
| recipient_id | BIGINT | N | |
| event_key | VARCHAR(100) | N | |
| title | VARCHAR(255) | N | |
| body | TEXT | Y | |
| data_json | JSON | Y | |
| read_at | DATETIME | Y | |
| created_at | TIMESTAMP | N | |
| INDEX | (tenant_id, recipient_type, recipient_id, read_at) | | |

#### `notification_deliveries`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | |
| tenant_id | BIGINT FK | N | |
| notification_id | BIGINT FK | N | |
| channel | VARCHAR(20) | N | |
| status | VARCHAR(20) | N | |
| provider_ref | VARCHAR(100) | Y | |
| error_message | VARCHAR(500) | Y | |
| attempted_at | DATETIME | N | |
| INDEX | (status, attempted_at) | | |

#### `audit_logs`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| id | BIGINT PK | N | Append-only |
| tenant_id | BIGINT FK | Y | null for platform |
| actor_type | VARCHAR(30) | N | |
| actor_id | BIGINT | Y | |
| action | VARCHAR(100) | N | |
| entity_type | VARCHAR(50) | Y | |
| entity_id | BIGINT | Y | |
| before_json | JSON | Y | |
| after_json | JSON | Y | |
| ip_address | VARCHAR(45) | Y | |
| user_agent | VARCHAR(255) | Y | |
| created_at | TIMESTAMP | N | |
| INDEX | (tenant_id, created_at) | | |
| INDEX | (tenant_id, entity_type, entity_id) | | |

---

### 6.11 Framework / Support Tables (Laravel)

Use standard Laravel tables (not redesigned here): `sessions`, `password_reset_tokens`, `personal_access_tokens` (Sanctum), `jobs`, `job_batches`, `failed_jobs`, `cache`, `cache_locks`.

Optional: `media` morph not used — GMS uses `files`.

---

## 7. Index Strategy Summary

| Pattern | Apply to |
| --- | --- |
| `(tenant_id, …)` leading composite | All tenant tables hot paths |
| Unique business numbers | `(tenant_id, branch_id, *_number)` |
| Search | plate_normalized, phone, email, sku, wo_number, invoice_number |
| Status boards | `(tenant_id, branch_id, status, updated_at)` on WO/appointments |
| Ledger | `(tenant_id, branch_id, part_id, occurred_at)` on movements |
| Idempotency | `(tenant_id, idempotency_key)` on payments |

---

## 8. Integrity & Business Constraints

| Rule | Enforcement |
| --- | --- |
| Tenant isolation | App global scope + FK to `tenants` |
| Branch belongs to same tenant | App validation; composite checks |
| No negative stock (default) | Transaction + check `qty_on_hand` before issue |
| Posted invoice immutable | Status guard; edits via credit notes |
| WO status transitions | Application state machine only |
| Estimate re-approval threshold | Application + `tenant_settings` |
| One primary posted invoice per WO (V1) | Partial unique index on `(work_order_id)` where status in posted/paid* — app-enforced if MySQL version limits |
| Number allocation | `SELECT … FOR UPDATE` on `number_series` row |
| Soft-deleted masters excluded | Global scope `deleted_at IS NULL` |

### 8.1 Foreign Keys

Enable FKs for:

- Child → parent within tenant modules  
- `ON DELETE RESTRICT` for financial/inventory parents  
- `ON DELETE CASCADE` only for pure dependent lines (estimate_lines, invoice_lines, etc.)

Avoid FK from `files.logo` circular issues: `tenants.logo_file_id` may be nullable without FK or set after insert.

---

## 9. Volume & Retention Notes

| Table | Growth | Retention idea |
| --- | --- | --- |
| `stock_movements` | High | Keep online 24–36 months; archive later |
| `audit_logs` | High | 12–24 months hot |
| `notifications` | High | Purge read > 90 days |
| `work_orders` / `invoices` | Medium | Soft retain indefinitely for warranty |
| `files` | High | Quota per plan; orphan GC job |

---

## 10. V1 Deferrals

| Deferred table / feature | Reason |
| --- | --- |
| Serial/lot tables | Could |
| Payment gateway tables | V1.1 |
| External webhook_endpoints | Could |
| Multi-currency rates | Won’t-V1 |
| Dedicated reporting marts | Future |
| SaaS invoice tables for PLT-03 | Should — can add `platform_invoices` later |

### Mobile readiness (V1 stub)

`device_registrations` — tenant-scoped push/device rows for staff & customer users (`owner_type` + `owner_id`). Stores optional `push_token`; delivery remains disabled until FCM/APNs is wired.

---

## 11. Phase Exit Criteria

- [ ] ERD domains reviewed and approved  
- [ ] Table list stable (rename freeze for Wave 0–4 Must tables)  
- [ ] Enums aligned to SRS WO/appointment/invoice statuses  
- [ ] Index & tenancy rules accepted  
- [ ] Authorization to proceed to **API Specification** and/or **Laravel migrations** (implementation phase)

---

## Appendix A — Table Inventory (V1)

**Platform:** plans, plan_entitlements, tenants, tenant_subscriptions, tenant_settings, feature_flags, platform_users  

**IAM/Org:** permissions, roles, role_permission, staff_users, staff_user_role, staff_invites, customer_users, branches, branch_staff_user, bays, branch_working_hours, branch_holidays, number_series  

**MDM:** customers, customer_contacts, fleet_accounts, vehicles, tax_rates, services, service_packages, service_package_items, branch_service_prices  

**Ops:** appointments, work_orders, work_order_status_history, work_order_lines, work_order_assignments, work_order_time_logs, inspections, inspection_items, inspection_templates, estimates, estimate_lines, estimate_approvals  

**Inv:** suppliers, parts, stock_balances, stock_movements, purchase_receipts, purchase_receipt_lines, stock_transfers, stock_transfer_lines  

**Bil:** invoices, invoice_lines, credit_notes, credit_note_lines, payments, payment_allocations, cashier_sessions  

**Eng/Audit:** files, notification_templates, notifications, notification_deliveries, audit_logs  

---

## Appendix B — Traceability

| Design area | Source |
| --- | --- |
| Tenancy / branch | ESA §6–7, ADR-002/011 |
| WO states | SRS §12 |
| Inventory ledger | ESA §11.4, SRS §13 |
| Billing immutability | SRS §14, BR-23 |
| Module ownership | Module Planning §16–17 |

---

## Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Product Owner | | | |
| Solution Architect | | | |
| Engineering Lead | | | |
| Data / Backend Lead | | | |

**Document status:** Draft v1.0 — awaiting finalization.

**Next phase:** API Specification (OpenAPI) and/or UI Information Architecture. Physical migrations only after explicit implementation kickoff.

---

*End of Database Design — Garage Management System (GMS) v1.0*
