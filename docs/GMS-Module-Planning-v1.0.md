# Module Planning

# Garage Management System (GMS)

| Document Attribute | Value |
| --- | --- |
| **Product Name** | Garage Management System (GMS) |
| **Document Type** | Module Planning |
| **Version** | 1.0 (Draft for Review) |
| **Status** | Pending Finalization |
| **Date** | 22 July 2026 |
| **Phase** | Module Planning |
| **Upstream** | [Discovery](./GMS-Product-Discovery-v1.0.md), [SRS](./GMS-SRS-v1.0.md), [ESA](./GMS-Enterprise-Architecture-v1.0.md) |
| **Classification** | Commercial SaaS — Confidential |
| **Prepared By** | Solution Architecture |

---

## Document Control

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | 22 Jul 2026 | Solution Architecture | Initial module plan, dependency map, and delivery waves |

**Purpose:** Decompose GMS into buildable modules with ownership boundaries, MoSCoW priority, dependencies, portal surfaces, and delivery waves.  
**Out of scope here:** Table DDL, OpenAPI paths, UI mockups, source code.

---

## Table of Contents

1. [Planning Objectives](#1-planning-objectives)
2. [Module Taxonomy](#2-module-taxonomy)
3. [Priority Legend & Delivery Waves](#3-priority-legend--delivery-waves)
4. [Dependency Map](#4-dependency-map)
5. [Foundation Modules (Wave 0)](#5-foundation-modules-wave-0)
6. [Platform Modules](#6-platform-modules)
7. [Identity & Organization Modules](#7-identity--organization-modules)
8. [Master Data Modules](#8-master-data-modules)
9. [Operations Modules](#9-operations-modules)
10. [Inventory Modules](#10-inventory-modules)
11. [Billing Modules](#11-billing-modules)
12. [Engagement & Documents Modules](#12-engagement--documents-modules)
13. [Insights Modules](#13-insights-modules)
14. [Customer Portal Modules](#14-customer-portal-modules)
15. [Shared Core Services](#15-shared-core-services)
16. [Module ↔ Bounded Context Matrix](#16-module--bounded-context-matrix)
17. [Cross-Module Contracts](#17-cross-module-contracts)
18. [V1 Inclusion Matrix](#18-v1-inclusion-matrix)
19. [Suggested Epic Breakdown](#19-suggested-epic-breakdown)
20. [Phase Exit Criteria](#20-phase-exit-criteria)

---

## 1. Planning Objectives

1. Translate SRS §8 module list into **implementation-ready module definitions**.
2. Align modules to ESA **bounded contexts** to prevent spaghetti ownership.
3. Sequence delivery so the **sellable slice** (Discovery §8.2) lands early.
4. Make dependencies explicit so teams do not build billing before work orders, etc.
5. Separate **Must / Should / Could / Won’t (V1)** at module and sub-capability level.

### 1.1 Sellable Slice Reminder

A tenant must be able to: onboard → register customer/vehicle → WO → estimate approval → parts issue → QC → invoice → payment → delivery → owner dashboard.

Modules that do not contribute to this path are deferred or thinned for V1.

---

## 2. Module Taxonomy

| Layer | Code Prefix | Description |
| --- | --- | --- |
| Foundation | `FND` | Tenancy context, storage, API shell, queues |
| Platform | `PLT` | SaaS operator control plane |
| Identity & Org | `IAM` / `ORG` | Auth, RBAC, branches, tenant settings |
| Master Data | `MDM` | Customers, vehicles, catalog, tax/pricing |
| Operations | `OPS` | Appointments, work orders, estimates, QC |
| Inventory | `INV` | Parts, stock movements, suppliers |
| Billing | `BIL` | Invoices, payments, cashier |
| Engagement | `ENG` | Notifications, documents/PDFs |
| Insights | `RPT` | Dashboards, reports, audit views |
| Customer Portal | `CPR` | Customer-facing features (consume staff APIs/domains) |

Each module has:

- **Module ID**
- **Name**
- **Priority** (Must / Should / Could / Won’t-V1)
- **Wave** (0–5)
- **Primary actors**
- **Owns (data/behavior)**
- **Depends on**
- **Provides to**
- **Admin / Customer / Platform surfaces**
- **V1 in-scope capabilities**
- **V1 out-of-scope**
- **Key SRS refs**

---

## 3. Priority Legend & Delivery Waves

### 3.1 Priority

| Priority | Meaning |
| --- | --- |
| **Must** | Required for V1 GA sellable slice |
| **Should** | V1 if capacity; otherwise first post-GA |
| **Could** | Nice-to-have; do not block GA |
| **Won’t-V1** | Explicitly deferred |

### 3.2 Delivery Waves

| Wave | Name | Goal |
| --- | --- | --- |
| **0** | Foundation | Tenant context, auth shell, storage, API versioning, CI-ready skeleton |
| **1** | Platform + Org | Tenants, plans, branches, users/roles, settings, numbering |
| **2** | Master Data + Scheduling | Customers, vehicles, catalog, appointments |
| **3** | Core Ops Loop | Work orders, estimates/approvals, assignment/QC, documents |
| **4** | Inventory + Billing | Stock ledger, issue/return, invoices, payments |
| **5** | Portal + Polish | Customer portal parity, notifications hardening, reports, platform support tools |

Waves can overlap slightly (e.g., notification stubs in Wave 0–1; full templates in Wave 5), but **hard dependencies must be respected**.

---

## 4. Dependency Map

```text
FND-TENANT / FND-STORAGE / FND-API / FND-QUEUE
        │
        ▼
PLT-TENANT + PLT-PLAN ──► IAM-AUTH + IAM-RBAC + ORG-BRANCH + ORG-SETTINGS + ORG-SERIES
        │
        ▼
MDM-CUSTOMER + MDM-VEHICLE + MDM-FLEET + MDM-CATALOG + MDM-TAX
        │
        ▼
OPS-APPOINTMENT ──────────────────────────────┐
        │                                       │
        ▼                                       ▼
OPS-WORKORDER ◄── ENG-DOCS ◄── FND-STORAGE     OPS-INSPECT
        │
        ├── OPS-ESTIMATE ──► CPR-APPROVAL
        ├── OPS-ASSIGN-QC
        │
        ▼
INV-PARTS + INV-STOCK (+ INV-SUPPLIER, INV-TRANSFER)
        │
        ▼
BIL-INVOICE + BIL-PAYMENT (+ BIL-CASHIER)
        │
        ▼
ENG-NOTIFY + RPT-DASHBOARD + RPT-AUDIT + CPR-* (full)
```

---

## 5. Foundation Modules (Wave 0)

### FND-01 — Multi-Tenant Context Resolution

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 0 |
| Owns | Tenant resolution from subdomain; request tenant binding |
| Depends on | — |
| Provides to | All tenant modules |
| Surfaces | All |
| V1 in | Subdomain → tenant; active/suspended checks; refuse cross-tenant |
| V1 out | DB-per-tenant resolver (design-ready only) |
| SRS | FR-TEN-*, SEC-06, ESA ADR-002/003 |

### FND-02 — Branch Context Enforcement

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 0–1 |
| Owns | `X-Branch-Id` resolution; membership validation helpers |
| Depends on | FND-01, ORG-BRANCH |
| Provides to | OPS, INV, BIL, Scheduling |
| V1 in | Header/default branch; all-branch role bypass |
| SRS | FR-BR-*, BR-03/04 |

### FND-03 — File Storage Service

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 0 |
| Owns | Storage port, local adapter, path layout, quota check hook |
| Depends on | FND-01 |
| Provides to | ENG-DOCS, MDM-VEHICLE, OPS-WORKORDER |
| V1 in | Local tenant-scoped private files; authorized download API |
| V1 out | S3 adapter implementation (interface only) |
| SRS | FR-DOC-*, ADR-007 |

### FND-04 — API Shell & Cross-Cutting HTTP

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 0 |
| Owns | `/api/v1` routing groups, error envelope, pagination helpers, rate limit baselines |
| Depends on | — |
| Provides to | All |
| V1 in | Staff/customer/platform route groups; health endpoint |
| SRS | NFR-11, ESA §9 |

### FND-05 — Queue & Scheduler Runtime

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 0 |
| Owns | Queue connection, failed jobs, scheduler entrypoints |
| Depends on | FND-01 (tenant context in jobs) |
| Provides to | ENG-NOTIFY, ENG-PDF, RPT exports |
| V1 in | Database queue OK locally; Redis recommended prod |
| SRS | ADR-009/010 |

---

## 6. Platform Modules

### PLT-01 — Tenant Management

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Actors | Super Admin, Support |
| Owns | Tenant CRUD lifecycle, slug, status, profile bootstrap |
| Depends on | FND-01, PLT-02 |
| Provides to | Entire SaaS |
| Surfaces | Platform Admin |
| V1 in | Create/suspend/reactivate/archive; tenant branding fields |
| V1 out | Self-serve public signup automation (can be manual ops initially) |
| SRS | FR-TEN-001..006 |

### PLT-02 — Subscription & Plan Entitlements

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Owns | Plans, limits (users/branches/storage), feature flags per plan |
| Depends on | PLT-01 |
| Provides to | Limit enforcement across ORG/IAM/FND-03 |
| V1 in | Enforce limits at create; soft warn at 80% |
| V1 out | Complex usage-based metering UI |
| SRS | FR-TEN-003/005, §17 |

### PLT-03 — Platform Billing (SaaS → Tenant)

| Field | Detail |
| --- | --- |
| Priority | Should |
| Wave | 5 |
| Owns | Subscription invoices to tenants, plan changes ledger |
| Depends on | PLT-02 |
| V1 in | Manual/plan status updates acceptable if automated billing slips |
| V1 out | Full payment gateway for SaaS fees (can mirror ADR-013) |
| SRS | §17.3 |

### PLT-04 — Feature Flags

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Owns | Flag registry; tenant overrides; plan defaults |
| Depends on | PLT-02 |
| V1 in | Module toggles (transfers, cashier, SMS) |
| SRS | FR-TEN-005 |

### PLT-05 — Platform Audit & Support Tools

| Field | Detail |
| --- | --- |
| Priority | Should |
| Wave | 5 |
| Owns | Support tenant view, audited impersonation, lock resets |
| Depends on | PLT-01, IAM, RPT-AUDIT |
| V1 in | Minimal support read + password unlock |
| V1 out | Full observability suite |
| SRS | §7.1, SEC-16 |

---

## 7. Identity & Organization Modules

### IAM-01 — Authentication & User Management (Staff)

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Actors | Owner, Branch Manager |
| Owns | Staff users, invites, password reset, Sanctum staff sessions |
| Depends on | FND-01, PLT-02 (user limits), IAM-02 |
| Surfaces | Admin Portal |
| V1 in | Invite, login, logout, me, reset; session auth |
| V1 out | MFA (Should), social login |
| SRS | FR-AUTH-* |

### IAM-02 — Roles & Permissions

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Owns | Role templates, permission codes, assignments |
| Depends on | IAM-01 |
| Provides to | All authorized modules |
| V1 in | Predefined roles + safe toggles |
| V1 out | Fully arbitrary custom role builder complexity |
| SRS | FR-AUTH-003, §7.2 |

### ORG-01 — Branch Management

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Owns | Branches, active flag, addresses, user↔branch |
| Depends on | PLT-01/02 |
| Surfaces | Admin |
| V1 in | Multi-branch create; assign users; deactivate |
| SRS | FR-BR-* |

### ORG-02 — Garage / Tenant Settings

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 |
| Owns | Timezone, currency, tax defaults, QC mandatory, negative stock policy, approval thresholds |
| Depends on | PLT-01 |
| V1 in | Settings service typed keys |
| SRS | FR-CFG-* |

### ORG-03 — Numbering Series & Document Templates

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1–3 |
| Owns | Per-branch series for WO, estimate, invoice; letterhead fields |
| Depends on | ORG-01, ORG-02 |
| Provides to | OPS-WORKORDER, OPS-ESTIMATE, BIL-INVOICE |
| V1 in | Atomic counter allocation in transactions |
| V1 out | Visual WYSIWYG template designer |
| SRS | FR-CFG-003, ADR-011 |

---

## 8. Master Data Modules

### MDM-01 — Customer Management

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 2 |
| Owns | Individual/corporate customers, contacts, duplicate hints |
| Depends on | IAM, ORG |
| Surfaces | Admin; read via Customer Portal profile link |
| V1 in | CRUD, search phone/email, soft delete |
| SRS | FR-CUS-001/002/007 |

### MDM-02 — Vehicle Management

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 2 |
| Owns | Vehicles, ownership link, history timeline query, attachments metadata |
| Depends on | MDM-01, FND-03 |
| V1 in | Plate/VIN, specs, odometer on jobs, media |
| SRS | FR-CUS-003..008 |

### MDM-03 — Fleet Accounts

| Field | Detail |
| --- | --- |
| Priority | Should (Must if fleet pilot) |
| Wave | 2 / 5 |
| Owns | Fleet org account, fleet users roles (admin/viewer) |
| Depends on | MDM-01/02, CPR-AUTH |
| V1 thin | Corporate customer type + multi-vehicle; full fleet portal roles Should |
| SRS | §4 fleet, FR-CUS-001 |

### MDM-04 — Service Catalog & Packages

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 2 |
| Owns | Services, labor categories, packages/combos |
| Depends on | MDM-05 |
| Provides to | OPS-APPOINTMENT, OPS-WORKORDER, OPS-ESTIMATE |
| V1 in | Catalog CRUD; package items |
| V1 out | Dynamic OEM labor time guides |
| SRS | FR-SVC-001..003 |

### MDM-05 — Pricing & Tax Configuration

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 2 |
| Owns | Tax classes/rates, price defaults, branch price override (Should) |
| Depends on | ORG-02 |
| V1 in | Exclusive tax default; single currency |
| V1 out | Multi-currency, e-invoicing tax authority APIs |
| SRS | FR-SVC-004/005, BR-20/24 |

---

## 9. Operations Modules

### OPS-01 — Appointment & Calendar

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 2 |
| Owns | Appointments, statuses, capacity rules, calendar queries, convert-to-WO |
| Depends on | MDM-*, ORG-01 (hours), ENG-NOTIFY |
| Surfaces | Admin + CPR-BOOK |
| V1 in | Request/confirm/check-in/cancel/no-show; capacity limits |
| V1 out | Advanced drag-drop bay optimizer |
| SRS | FR-APT-*, §15 |

### OPS-02 — Work Order / Job Card

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3 |
| Owns | WO aggregate, lines shell, status history, customer/internal notes, lifecycle transitions |
| Depends on | MDM-*, ORG-03, OPS-01 (optional), ENG-DOCS |
| Provides to | INV issue target, BIL source, CPR status |
| V1 in | Full state machine per SRS §12; print/PDF job card |
| V1 out | External dealer warranty claim packets |
| SRS | FR-WO-*, §10, §12 |

### OPS-03 — Inspection Checklists

| Field | Detail |
| --- | --- |
| Priority | Must (basic) |
| Wave | 3 |
| Owns | Checklist templates, inspection responses, intake checklist |
| Depends on | OPS-02 |
| V1 in | Configurable simple checklists + photos |
| V1 out | OEM-specific inspection protocols library |
| SRS | FR-WO-002 |

### OPS-04 — Estimates & Approvals

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3 |
| Owns | Estimate versions, send, approve/reject/revise, re-approval threshold logic |
| Depends on | OPS-02, MDM-04/05, ENG-NOTIFY, CPR-APPROVAL |
| V1 in | Portal + in-person approval recording |
| SRS | FR-WO-004/005, BR-12/13 |

### OPS-05 — Technician Assignment & Bay Board

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3 |
| Owns | Assignments, bay link, priority, basic board views, labor time log (manual) |
| Depends on | OPS-02, ORG-01 |
| V1 in | Assign tech/supervisor/bay; list/board by status |
| V1 out | Real-time shop-floor WS board, GPS clock-in |
| SRS | FR-WO-006/008 |

### OPS-06 — QC / Supervisor Sign-off

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3 |
| Owns | QC pass/fail, rework loop into IN_PROGRESS |
| Depends on | OPS-02, IAM-02, ORG-02 (QC mandatory flag) |
| V1 in | Mandatory QC default on |
| SRS | FR-WO-010, ADR-016 |

---

## 10. Inventory Modules

### INV-01 — Inventory / Parts Master

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 4 |
| Owns | Parts master, categories, UOM, min/max, sell price defaults |
| Depends on | ORG, MDM-05 (tax class) |
| V1 in | CRUD + search SKU/name |
| V1 out | Full parts e-commerce catalog |
| SRS | FR-INV-001 |

### INV-02 — Stock Movements

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 4 |
| Owns | Balances, movements ledger, GRN, issue to WO, return, adjust; costing (moving average) |
| Depends on | INV-01, OPS-02, ORG-02 (neg stock policy) |
| V1 in | No negative stock default; immutable movements |
| V1 out | Batch/lot/serial (Could) |
| SRS | FR-INV-002..007, §13, ADR-012/015 |

### INV-03 — Suppliers (Basic)

| Field | Detail |
| --- | --- |
| Priority | Should |
| Wave | 4–5 |
| Owns | Supplier master; link on GRN |
| Depends on | INV-02 |
| V1 in | Basic supplier CRUD + GRN supplier_id |
| V1 out | PO workflow, supplier portal |
| SRS | FR-INV-008 |

### INV-04 — Inter-Branch Transfer

| Field | Detail |
| --- | --- |
| Priority | Should |
| Wave | 5 |
| Owns | Transfer requests, out/in confirmation |
| Depends on | INV-02, ORG-01, PLT-04 flag |
| V1 out if slipped | Does not block single-branch GA |
| SRS | FR-INV-010, FR-BR-006 |

---

## 11. Billing Modules

### BIL-01 — Billing & Invoicing

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 4 |
| Owns | Invoice aggregate, lines, tax/discount, post/void, PDF, receivables snapshot |
| Depends on | OPS-02, INV-02 (cost/sell), ORG-03, MDM-05, ENG-PDF |
| V1 in | One primary invoice per WO; posted immutability |
| V1 out | Recurring fleet contracts, multi-invoice supplements (Could) |
| SRS | FR-BIL-001..003/006/007, §14 |

### BIL-02 — Payments & Receivables

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 4 |
| Owns | Payments, allocations, methods, customer ledger, advance apply (Should) |
| Depends on | BIL-01 |
| V1 in | Cash/card/UPI-bank/credit; partial payments; no online gateway |
| V1 out | Razorpay/Stripe (V1.1) |
| SRS | FR-BIL-004/005/009, ADR-013 |

### BIL-03 — Cashier Sessions

| Field | Detail |
| --- | --- |
| Priority | Should |
| Wave | 5 |
| Owns | Open/close shift, reconciliation totals |
| Depends on | BIL-02, ORG-01 |
| Flag | PLT-04 |
| SRS | FR-BIL-008 |

---

## 12. Engagement & Documents Modules

### ENG-01 — Documents & Media Library

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3 |
| Owns | File metadata, attach to vehicle/WO/inspection, download authz |
| Depends on | FND-03 |
| Surfaces | Admin + limited CPR |
| SRS | FR-DOC-* |

### ENG-02 — PDF Generation Service

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 3–4 |
| Owns | Job card, estimate, invoice, receipt PDF jobs |
| Depends on | FND-05, ORG-03, ENG-01 |
| V1 in | Queue-generated PDFs stored privately |
| SRS | FR-WO-011, FR-BIL-007 |

### ENG-03 — Notifications Center & Dispatcher

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 stub → 5 harden |
| Owns | In-app notifications, email send, SMS port, templates, delivery logs |
| Depends on | FND-05, domain events from OPS/BIL/INV |
| Surfaces | Admin + CPR |
| V1 in | In-app + email Must; SMS optional |
| V1 out | WhatsApp Business deep templates |
| SRS | FR-NTF-*, §16, ADR-014 |

---

## 13. Insights Modules

### RPT-01 — Reports & Dashboards

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 5 (basic widgets earlier OK) |
| Owns | Branch/owner dashboards; WO aging; sales; inventory valuation/movement; CSV export (Should) |
| Depends on | OPS, INV, BIL |
| V1 in | Core KPIs for sellable slice |
| V1 out | OLAP warehouse / ML forecasting |
| SRS | FR-RPT-* |

### RPT-02 — Activity / Audit Log (Tenant)

| Field | Detail |
| --- | --- |
| Priority | Must |
| Wave | 1 hooks → 5 UI |
| Owns | Append-only audit events for auth/finance/inventory/permission changes |
| Depends on | FND, IAM |
| Surfaces | Admin (Owner/Auditor) |
| SRS | FR-AUTH-007, BR-29, SEC-11 |

---

## 14. Customer Portal Modules

Customer modules are **presentation + authorized use-cases** over shared domains (not a second database).

### CPR-01 — Customer Auth & Profile

| Priority | Must | Wave | 5 (auth shell can start Wave 1) |
| Depends | FND, MDM-01 link | SRS | FR-CP-001 |

### CPR-02 — My Vehicles

| Priority | Must | Wave | 5 | Depends | MDM-02 | SRS | FR-CP-002 |

### CPR-03 — Book Appointment

| Priority | Must | Wave | 5 | Depends | OPS-01 | SRS | FR-CP-003 |

### CPR-04 — Estimate Review & Approval

| Priority | Must | Wave | 5 | Depends | OPS-04 | SRS | FR-CP-004 |

### CPR-05 — Job Status Tracking

| Priority | Must | Wave | 5 | Depends | OPS-02 (customer-safe projection) | SRS | FR-CP-005 |

### CPR-06 — Invoices & Payments History

| Priority | Must | Wave | 5 | Depends | BIL-01/02 | SRS | FR-CP-006 |

### CPR-07 — Documents Upload/View

| Priority | Should | Wave | 5 | Depends | ENG-01 | SRS | FR-CP-007 |

### CPR-08 — Message / Callback Request

| Priority | Could | Wave | — | Won’t-V1 unless capacity | SRS | FR-CP-008 |

---

## 15. Shared Core Services

| ID | Service | Priority | Wave | Notes |
| --- | --- | --- | --- | --- |
| FND-01 | Multi-Tenant Context | Must | 0 | See §5 |
| FND-02 | Branch Context | Must | 0–1 | See §5 |
| FND-03 | File Storage | Must | 0 | See §5 |
| ENG-03 | Notification Dispatcher | Must | 1–5 | See §12 |
| ENG-02 | PDF Generation | Must | 3–4 | See §12 |
| RPT-01 | Reporting Query Service | Must | 5 | Read-only queries; no auth bypass |
| CORE-WH | Webhook/Event Bus (external) | Could | Won’t-V1 | Internal Laravel events only in V1 |

---

## 16. Module ↔ Bounded Context Matrix

| Module | ESA Context |
| --- | --- |
| PLT-* | Tenancy |
| IAM-* | Identity |
| ORG-* | Organization |
| MDM-01/03 | CRM |
| MDM-02 | Vehicle |
| MDM-04/05 | Catalog |
| OPS-01 | Scheduling |
| OPS-02..06 | WorkOrder |
| INV-* | Inventory |
| BIL-* | Billing |
| ENG-03 | Notification |
| ENG-01/02 | Documents |
| RPT-01 | Reporting |
| RPT-02 | Audit |
| CPR-* | (App layer over CRM/Vehicle/Scheduling/WO/Billing) |

---

## 17. Cross-Module Contracts

These contracts will become API/events in later specs; planning-level only:

| Producer | Contract | Consumer |
| --- | --- | --- |
| OPS-04 | `EstimateSubmitted` / `EstimateApproved` / `EstimateRejected` | ENG-03, OPS-02, CPR-04 |
| OPS-02 | `WorkOrderStatusChanged` | ENG-03, CPR-05, RPT-01 |
| OPS-06 | `WorkOrderReady` | ENG-03, BIL-01 eligibility |
| INV-02 | `PartsIssued` / `PartsReturned` | OPS-02 line costs |
| INV-02 | `StockLow` | ENG-03 |
| BIL-01 | `InvoicePosted` | ENG-03, CPR-06, RPT-01 |
| BIL-02 | `PaymentRecorded` | OPS-02 payment projection, CPR-06 |
| PLT-02 | `EntitlementChanged` | Limit guards across modules |
| ORG-03 | `allocateNextNumber(type, branch)` | OPS-02, OPS-04, BIL-01 |

**Hard rules**

1. Only Inventory module writes stock balances/movements.  
2. Only Billing module allocates invoice numbers and posts invoices.  
3. Only WorkOrder module mutates WO status (via state machine).  
4. CPR never writes staff-only notes or internal statuses.

---

## 18. V1 Inclusion Matrix

| Module | Must | Should | Could | Won’t-V1 |
| --- | --- | --- | --- | --- |
| FND-01..05 | ✓ | | | |
| PLT-01,02,04 | ✓ | | | |
| PLT-03,05 | | ✓ | | |
| IAM-01,02 | ✓ | MFA | Social login | |
| ORG-01..03 | ✓ | | WYSIWYG templates | |
| MDM-01,02,04,05 | ✓ | Branch price override | | |
| MDM-03 Fleet | thin ✓ | full roles | | |
| OPS-01..06 | ✓ | Smart duration slotting | Drag-drop bay AI | |
| INV-01,02 | ✓ | | Lot/serial | |
| INV-03,04 | | ✓ | | |
| BIL-01,02 | ✓ | Advances | Online pay | Online pay = V1.1 |
| BIL-03 | | ✓ | | |
| ENG-01,02,03 | ✓ | SMS, templates UI | WhatsApp API | |
| RPT-01,02 | ✓ | CSV | Warehouse | |
| CPR-01..06 | ✓ | | | |
| CPR-07 | | ✓ | | |
| CPR-08 | | | ✓ | default defer |
| External webhooks | | | ✓ | defer |

---

## 19. Suggested Epic Breakdown

Use for Implementation Plan phase; not a schedule commitment.

| Epic | Modules | Wave |
| --- | --- | --- |
| E0 Platform Skeleton | FND-* | 0 |
| E1 SaaS Tenancy & Access | PLT-01/02/04, IAM-*, ORG-* | 1 |
| E2 Master Data | MDM-* | 2 |
| E3 Scheduling | OPS-01 | 2 |
| E4 Job Card Core | OPS-02/03/05/06, ENG-01/02 | 3 |
| E5 Estimates | OPS-04 | 3 |
| E6 Inventory Ledger | INV-01/02 | 4 |
| E7 Billing Loop | BIL-01/02 | 4 |
| E8 Customer Portal | CPR-01..06 | 5 |
| E9 Notifications Hardening | ENG-03 | 5 |
| E10 Dashboards & Audit UI | RPT-* | 5 |
| E11 Should Pack | INV-03/04, BIL-03, PLT-03/05, CPR-07 | 5+ |

### 19.1 Team Swimlanes (Suggested)

| Lane | Focus |
| --- | --- |
| Platform | FND, PLT, IAM, ORG |
| Ops | MDM, OPS, ENG-DOCS |
| Commerce | INV, BIL |
| Experience | CPR, ENG-NOTIFY UI, RPT |

---

## 20. Phase Exit Criteria

Module Planning is complete when:

- [ ] Module list accepted (IDs stable)
- [ ] Waves & Must/Should split approved
- [ ] Dependency map accepted (no circular ownership)
- [ ] Cross-module contracts listed for API/Event specs
- [ ] Authorization granted to proceed to **Data Model** (entities per module) and/or **API Specification** (endpoints per module)

---

## Appendix A — SRS Module ID Crosswalk

| SRS # | Name | Planning ID |
| --- | --- | --- |
| 1 | Tenant Management | PLT-01 |
| 2 | Subscription & Plan Entitlements | PLT-02 |
| 3 | Platform Billing | PLT-03 |
| 4 | Feature Flags | PLT-04 |
| 5 | Platform Audit & Support | PLT-05 |
| 6 | Authentication & User Management | IAM-01 |
| 7 | Roles & Permissions | IAM-02 |
| 8 | Branch Management | ORG-01 |
| 9 | Garage / Tenant Settings | ORG-02 |
| 10 | Customer Management | MDM-01 |
| 11 | Vehicle Management | MDM-02 |
| 12 | Fleet Accounts | MDM-03 |
| 13 | Service Catalog & Packages | MDM-04 |
| 14 | Pricing & Tax Configuration | MDM-05 |
| 15 | Appointment & Calendar | OPS-01 |
| 16 | Work Order / Job Card | OPS-02 |
| 17 | Inspection Checklists | OPS-03 |
| 18 | Estimates & Approvals | OPS-04 |
| 19 | Technician Assignment & Bay Board | OPS-05 |
| 20 | Inventory / Parts Master | INV-01 |
| 21 | Stock Movements | INV-02 |
| 22 | Suppliers | INV-03 |
| 23 | Billing & Invoicing | BIL-01 |
| 24 | Payments & Receivables | BIL-02 |
| 25 | Cashier Sessions | BIL-03 |
| 26 | Documents & Media Library | ENG-01 |
| 27 | Notifications Center | ENG-03 |
| 28 | Reports & Dashboards | RPT-01 |
| 29 | Numbering Series & Document Templates | ORG-03 |
| 30 | Activity / Audit Log | RPT-02 |
| 31–38 | Customer Portal modules | CPR-01..08 |
| 39–45 | Shared core services | FND-* / ENG-02 / CORE-WH |

## Appendix B — Related Documents

| Doc | Relationship |
| --- | --- |
| SRS §5 / §8 | Requirements & module inventory |
| Discovery §8 | MoSCoW & sellable slice |
| ESA §11 | Bounded contexts & events |
| Next: Data Model | Entities per module |
| Next: API Spec | Endpoints per module |
| Next: Implementation Plan | Dates/effort against epics E0–E11 |

---

## Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Product Owner | | | |
| Solution Architect | | | |
| Engineering Lead | | | |

**Document status:** Draft v1.0 — awaiting finalization.

**Next phase (only after approval):** Data Model Specification (module-aligned ERD) → API Specification.

---

*End of Module Planning — Garage Management System (GMS) v1.0*
