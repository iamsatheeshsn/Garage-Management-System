# Software Requirements Specification (SRS)

# Garage Management System (GMS)

| Document Attribute | Value |
| --- | --- |
| **Product Name** | Garage Management System (GMS) |
| **Document Type** | Software Requirements Specification |
| **Version** | 1.0 (Draft for Review) |
| **Status** | Baseline (V1 requirements) — living implementation detail in [API Catalog](./GMS-API-Catalog-v1.0.md) & [Documentation Package](./GMS-Documentation-v1.0.md) |
| **Date** | 22 July 2026 |
| **Phase** | Product Discovery & SRS |
| **Companion Document** | [GMS-Product-Discovery-v1.0.md](./GMS-Product-Discovery-v1.0.md) |
| **Classification** | Commercial SaaS — Confidential |
| **Prepared By** | Solution Architecture |
| **Intended Audience** | Product Owner, Engineering, QA, Security, Stakeholders |

---

## Document Control

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | 22 Jul 2026 | Solution Architecture | Initial enterprise SRS for stakeholder review |
| 1.0a | 23 Jul 2026 | Engineering | Marked as baseline; implementation tracked in living docs |

> **Note:** The original approval-gate language below is historical. The V1 code slice is in progress/shipped; treat this SRS as the requirements baseline, not a block on further engineering.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Product Vision](#2-product-vision)
3. [Business Goals](#3-business-goals)
4. [Target Market](#4-target-market)
5. [Functional Requirements](#5-functional-requirements)
6. [Non-Functional Requirements](#6-non-functional-requirements)
7. [User Roles](#7-user-roles)
8. [Complete Module List](#8-complete-module-list)
9. [Business Rules](#9-business-rules)
10. [Vehicle Service Workflow](#10-vehicle-service-workflow)
11. [Customer Journey](#11-customer-journey)
12. [Work Order Lifecycle](#12-work-order-lifecycle)
13. [Inventory Workflow](#13-inventory-workflow)
14. [Billing Workflow](#14-billing-workflow)
15. [Appointment Workflow](#15-appointment-workflow)
16. [Notification Workflow](#16-notification-workflow)
17. [SaaS Features](#17-saas-features)
18. [Security Requirements](#18-security-requirements)
19. [Performance Requirements](#19-performance-requirements)
20. [Scalability Requirements](#20-scalability-requirements)
21. [Compliance Requirements](#21-compliance-requirements)
22. [Future Enhancements](#22-future-enhancements)

---

## 1. Executive Summary

Garage Management System (GMS) is a **multi-tenant commercial SaaS platform** designed to digitize and operate automobile service businesses end-to-end. It unifies workshop operations, multi-branch coordination, inventory, billing, appointments, customer engagement, and financial tracking into a single cloud-delivered product.

### 1.1 Problem Statement

Independent garages and multi-branch service networks typically operate with fragmented tools: paper job cards, spreadsheets, generic POS, WhatsApp updates, and disconnected accounting systems. This leads to:

- Lost job history and weak vehicle service traceability
- Inventory leakage and inaccurate parts costing
- Delayed billing and inconsistent customer communication
- Limited visibility across branches for owners and managers
- Poor appointment utilization and bay/technician idle time
- No single source of truth for warranties, estimates, and approvals

### 1.2 Solution Overview

GMS provides:

| Portal | Primary Users | Purpose |
| --- | --- | --- |
| **Admin Portal** | Garage staff & management | Day-to-day operations, inventory, billing, HR-of-shop workflows, reports |
| **Customer Web Portal** | Vehicle owners / fleet contacts | Appointments, estimates approval, live job status, invoices, vehicle history |
| **Platform Admin (SaaS Control Plane)** | GMS operator staff | Tenant onboarding, plans, billing of tenants, support, feature flags |

Version 1 ships **web portals only**. Architecture is **mobile-API-ready** (Laravel Sanctum token auth, versioned REST APIs) but **no native mobile apps** are in scope for V1.

### 1.3 Technology Baseline (V1)

| Layer | Technology |
| --- | --- |
| Backend | Laravel 12, PHP 8.3+ |
| Frontend | React.js, Vite, Tailwind CSS |
| Database | MySQL |
| Authentication | Laravel Sanctum |
| File Storage | Local storage (tenant-scoped paths) |
| Architecture | Multi-tenant SaaS, multi-branch per tenant |

### 1.4 Delivery Scope Boundary (V1)

**In scope:** Multi-tenant SaaS core, multi-branch garage operations, Admin Portal, Customer Web Portal, work orders, inventory, billing, appointments, notifications, role-based access, reports essential for operations.

**Out of scope (V1):** Native mobile apps, advanced AI diagnostics, telematics integrations, marketplace for parts suppliers, white-label reseller portal (unless later promoted), hardware POS device SDKs beyond browser printing.

---

## 2. Product Vision

### 2.1 Vision Statement

> To become the operating system for modern automotive service businesses—enabling every bay, branch, part, invoice, and customer interaction to run on one secure, multi-tenant platform.

### 2.2 Mission

Empower garage owners and service teams to deliver transparent, efficient, and profitable vehicle services while giving customers a digital experience comparable to premium dealership service.

### 2.3 Product Principles

1. **Operations first** — Optimize real workshop floor workflows before adding peripheral features.
2. **Tenant isolation by design** — No cross-tenant data leakage; every query and file path is tenant-bound.
3. **Branch-aware by default** — Multi-branch is a first-class concept, not a later bolt-on.
4. **Customer transparency** — Estimates, approvals, status, and invoices are visible to customers through a dedicated portal.
5. **API-ready core** — Domain services and auth support future mobile and partner integrations without redesign.
6. **Configurable, not chaotic** — Tenants customize services, taxes, statuses, and roles within controlled boundaries.
7. **Auditability** — Financial and inventory-critical actions are logged and attributable.

### 2.4 Success Vision (12–24 Months)

- Garages run intake → estimate → work → QC → invoice → delivery fully inside GMS.
- Owners see consolidated multi-branch KPIs in near real time.
- Customers self-serve appointments and approvals without calling the front desk for routine updates.
- GMS monetizes via subscription plans with clear upgrade paths (branches, users, storage, advanced modules).

---

## 3. Business Goals

### 3.1 Primary Business Goals

| ID | Goal | Measurable Outcome |
| --- | --- | --- |
| BG-01 | Launch a commercially sellable multi-tenant GMS | Paying tenants live on production |
| BG-02 | Reduce garage operational friction | ≥30% reduction in average job card cycle time (vs. paper/spreadsheet baseline, surveyed) |
| BG-03 | Improve revenue capture | Reduction in unbilled labor/parts; estimate-to-invoice conversion tracking |
| BG-04 | Enable multi-branch operators | Single tenant managing N branches with consolidated + per-branch reporting |
| BG-05 | Differentiate via customer portal | ≥40% of appointments/approvals initiated via Customer Portal within mature tenants |
| BG-06 | Establish recurring SaaS revenue | MRR growth, low churn, plan upgrades for branches/users |
| BG-07 | Build API foundation for V2 mobile | Stable versioned APIs used by both web portals |

### 3.2 Product KPIs (Platform)

- Tenant activation rate (onboarded → first work order within 7 days)
- Weekly active branches / users
- Work orders created per tenant per month
- Average time: appointment → intake → delivery
- Invoice collection aging
- Support ticket volume per tenant
- System availability (uptime %)

### 3.3 Monetization Goals (High Level)

- Subscription tiers based on: branches, users, storage, modules (e.g., advanced inventory, fleet, multi-currency later)
- Optional add-ons: SMS credits, extra storage, premium support
- Trial period with conversion tracking

---

## 4. Target Market

### 4.1 Primary Segments (V1)

| Segment | Characteristics | GMS Fit |
| --- | --- | --- |
| Independent Garages | 1 location, 2–20 staff | Core ops + customer portal |
| Multi-Branch Service Centers | 2–50+ branches | Branch isolation + HQ consolidation |
| Automobile Workshops | Mechanical / electrical repair focus | Work orders, labor, parts |
| Car Wash Centers | High throughput, package services | Appointments, packages, quick billing |
| Tire Shops | SKU-heavy inventory | Inventory + fitment history |
| EV Repair Centers | Specialized services, high ticket | Detailed job documentation, OEM-agnostic workflows |
| Fleet Maintenance Companies | B2B accounts, multiple vehicles | Fleet customer accounts, bulk vehicle profiles, consolidated invoicing |

### 4.2 Buyer Personas

- **Garage Owner / Managing Director** — ROI, control, multi-branch visibility
- **Operations Manager / Service Manager** — Throughput, bay utilization, SLA
- **Service Advisor** — Intake speed, estimate accuracy, customer communication
- **Store / Parts Manager** — Stock accuracy, issues/returns
- **Accountant** — Invoices, taxes, payments, receivables
- **Fleet Manager (Customer side)** — Multi-vehicle scheduling, cost control, history

### 4.3 Geographic / Market Assumptions (V1)

- Initial go-to-market: English UI; tax/currency configurable per tenant (single currency per tenant in V1 unless specified otherwise during finalization)
- Local storage deployment model suitable for self-hosted or single-region cloud VMs initially
- Regulatory needs vary by country; V1 provides configurable tax and invoice fields rather than country-specific e-invoicing mandates (see Compliance)

### 4.4 Competitive Positioning

GMS competes with generic POS, dealership DMS (overkill/expensive), and fragmented local software by offering **garage-native workflows + SaaS multi-tenancy + customer portal** at mid-market price points.

---

## 5. Functional Requirements

Requirements use IDs `FR-<DOMAIN>-###`. Priority: **Must** (V1), **Should** (V1 if capacity), **Could** (stretch / early V1.1).

### 5.1 Tenant & Platform Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-TEN-001 | Platform admin can create, suspend, reactivate, and archive tenants | Must |
| FR-TEN-002 | Each tenant has unique slug/subdomain or tenant code for identification | Must |
| FR-TEN-003 | Tenant subscription plan, limits (users, branches, storage), and status are enforceable | Must |
| FR-TEN-004 | Tenant admin can configure garage profile (legal name, logo, address, contact, tax IDs) | Must |
| FR-TEN-005 | Feature flags / module entitlements per plan | Must |
| FR-TEN-006 | Soft-delete / archive with retention policy for tenant offboarding | Should |

### 5.2 Branch Management

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-BR-001 | Tenant can create multiple branches with independent addresses and contacts | Must |
| FR-BR-002 | Users can be assigned to one or more branches | Must |
| FR-BR-003 | Inventory, work orders, appointments, and cash sessions are branch-scoped | Must |
| FR-BR-004 | HQ/owner roles can view consolidated cross-branch dashboards | Must |
| FR-BR-005 | Branch can be marked active/inactive without deleting history | Must |
| FR-BR-006 | Inter-branch stock transfer requests and receipts | Should |

### 5.3 User, Role & Access Management

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AUTH-001 | Staff authenticate via Admin Portal using Sanctum (session/SPA cookie or token) | Must |
| FR-AUTH-002 | Customers authenticate via Customer Portal separately from staff | Must |
| FR-AUTH-003 | Role-based access control (RBAC) with permission matrix | Must |
| FR-AUTH-004 | Password reset, invite-by-email user provisioning | Must |
| FR-AUTH-005 | Optional MFA for privileged roles | Should |
| FR-AUTH-006 | Session timeout and concurrent session policy (configurable) | Should |
| FR-AUTH-007 | Audit log of login successes/failures | Must |

### 5.4 Customer & Vehicle Management

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CUS-001 | Create/update individual and corporate (fleet) customers | Must |
| FR-CUS-002 | Capture contacts, phones, emails, billing addresses | Must |
| FR-CUS-003 | Register vehicles: VIN/chassis, plate, make, model, year, fuel/EV type, color, odometer | Must |
| FR-CUS-004 | Link multiple vehicles to one customer/fleet account | Must |
| FR-CUS-005 | Vehicle service history timeline across branches (same tenant) | Must |
| FR-CUS-006 | Customer portal account invitation and linking to customer record | Must |
| FR-CUS-007 | Duplicate detection hints (phone, email, plate, VIN) | Should |
| FR-CUS-008 | Vehicle attachments (RC, insurance, photos) in local storage | Must |

### 5.5 Service Catalog & Pricing

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-SVC-001 | Maintain service catalog (labor jobs, packages, inspections) | Must |
| FR-SVC-002 | Labor rates by skill category or service item | Must |
| FR-SVC-003 | Package/combo services (e.g., wash + interior) | Must |
| FR-SVC-004 | Branch-level price overrides (optional) | Should |
| FR-SVC-005 | Tax classes applicable to services and parts | Must |

### 5.6 Appointments & Bay Scheduling

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-APT-001 | Create appointments from Admin and Customer portals | Must |
| FR-APT-002 | Capture preferred date/time, service type, vehicle, notes | Must |
| FR-APT-003 | Appointment statuses: Requested, Confirmed, Checked-In, No-Show, Cancelled, Completed | Must |
| FR-APT-004 | Capacity rules by branch (slots, bays, or simple daily limits) | Must |
| FR-APT-005 | Convert confirmed appointment to intake / work order | Must |
| FR-APT-006 | Calendar views (day/week) per branch | Must |
| FR-APT-007 | Reminder notifications before appointment | Must |

### 5.7 Work Orders / Job Cards

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-WO-001 | Create work order from walk-in or appointment | Must |
| FR-WO-002 | Capture complaints, advisor notes, inspection checklist, media | Must |
| FR-WO-003 | Add labor lines and parts lines with quantities and rates | Must |
| FR-WO-004 | Generate estimate / quotation; send for customer approval | Must |
| FR-WO-005 | Track approvals (approve / reject / revise) with timestamps | Must |
| FR-WO-006 | Assign technicians, supervisors, bay | Must |
| FR-WO-007 | Track job status through defined lifecycle (see §12) | Must |
| FR-WO-008 | Record time logs / labor hours (manual entry V1) | Must |
| FR-WO-009 | Internal notes vs customer-visible notes | Must |
| FR-WO-010 | QC / supervisor sign-off before ready for delivery | Must |
| FR-WO-011 | Print / PDF job card and estimate | Must |
| FR-WO-012 | Link multiple work orders historically to same vehicle | Must |

### 5.8 Inventory & Stores

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-INV-001 | Parts master: SKU, name, brand, category, UOM, min/max stock | Must |
| FR-INV-002 | Multi-branch stock quantities | Must |
| FR-INV-003 | Goods receipt (purchase inward) with cost | Must |
| FR-INV-004 | Issue parts to work order (stock deduction) | Must |
| FR-INV-005 | Return unused parts from work order to stock | Must |
| FR-INV-006 | Stock adjustment with reason codes | Must |
| FR-INV-007 | Low-stock alerts | Must |
| FR-INV-008 | Supplier master and purchase linkage | Should |
| FR-INV-009 | Batch/lot or serial tracking for selected parts | Could |
| FR-INV-010 | Inter-branch transfer | Should |

### 5.9 Billing, Payments & Receivables

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-BIL-001 | Convert completed/approved work into invoice | Must |
| FR-BIL-002 | Invoice lines from labor + parts + miscellaneous fees | Must |
| FR-BIL-003 | Taxes, discounts, rounding rules | Must |
| FR-BIL-004 | Partial payments, multiple payment methods (cash, card, UPI/bank, credit) | Must |
| FR-BIL-005 | Customer ledger / outstanding balances | Must |
| FR-BIL-006 | Credit notes / invoice void with authorization | Must |
| FR-BIL-007 | PDF invoice download; print-friendly layout | Must |
| FR-BIL-008 | Cashier shift/session open-close with reconciliation | Should |
| FR-BIL-009 | Proforma / advance payment against estimate | Should |

### 5.10 Notifications

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-NTF-001 | In-app notifications for staff | Must |
| FR-NTF-002 | Email notifications for key events (appointment, estimate, invoice, ready) | Must |
| FR-NTF-003 | SMS/WhatsApp channel abstraction with provider stubs (credits later) | Should |
| FR-NTF-004 | Customer portal notification center | Must |
| FR-NTF-005 | Configurable templates per tenant | Should |

### 5.11 Reporting & Dashboards

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-RPT-001 | Branch dashboard: open jobs, today’s appointments, revenue today | Must |
| FR-RPT-002 | Owner dashboard: multi-branch revenue, job counts, inventory alerts | Must |
| FR-RPT-003 | Work order aging and technician productivity reports | Must |
| FR-RPT-004 | Sales / invoice reports by date, branch, advisor | Must |
| FR-RPT-005 | Inventory valuation and movement reports | Must |
| FR-RPT-006 | Export CSV for key reports | Should |

### 5.12 Customer Web Portal

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CP-001 | Customer registration/login and profile management | Must |
| FR-CP-002 | View linked vehicles and service history | Must |
| FR-CP-003 | Request/manage appointments | Must |
| FR-CP-004 | View estimates and approve/reject | Must |
| FR-CP-005 | Track active job status (customer-safe statuses) | Must |
| FR-CP-006 | View/download invoices and payment history | Must |
| FR-CP-007 | Upload vehicle documents/photos | Should |
| FR-CP-008 | Message/request callback (simple ticket or note) | Could |

### 5.13 Documents & Media

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-DOC-001 | Upload images/PDFs to local storage with tenant/branch scoping | Must |
| FR-DOC-002 | Attach media to vehicles, work orders, inspections | Must |
| FR-DOC-003 | Enforce file type/size limits per plan | Must |
| FR-DOC-004 | Authorized download only | Must |

### 5.14 System Configuration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CFG-001 | Tenant settings: timezone, currency, date format, tax defaults | Must |
| FR-CFG-002 | Configurable work order statuses within allowed state machine | Should |
| FR-CFG-003 | Numbering series for WO, invoice, estimate (per branch or tenant) | Must |
| FR-CFG-004 | Working hours / holidays per branch for appointments | Must |

---

## 6. Non-Functional Requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-01 | Usability | Admin Portal usable on desktop/laptop; primary workflows completable in ≤5 clicks for trained users where practical |
| NFR-02 | Usability | Customer Portal mobile-responsive (responsive web; not native app) |
| NFR-03 | Reliability | Target availability 99.5% monthly for cloud-hosted production (excluding planned maintenance) |
| NFR-04 | Maintainability | Modular Laravel domain structure; clear separation of tenant, branch, and portal concerns |
| NFR-05 | Observability | Application logs, error tracking hooks, slow-query logging in non-prod/prod as configured |
| NFR-06 | Portability | Deployable on standard LAMP/LEMP-like stacks (XAMPP-compatible for local; Linux for production) |
| NFR-07 | Localization | English UI V1; data fields support Unicode (names, addresses) |
| NFR-08 | Accessibility | Follow WCAG 2.1 AA where practical for Customer Portal forms and primary Admin flows |
| NFR-09 | Backup | Automated DB + storage backup strategy documented for operators |
| NFR-10 | Upgradeability | Schema migrations versioned; zero-downtime preferred for additive changes |
| NFR-11 | API design | Versioned REST APIs (`/api/v1/...`) shared by portals; OpenAPI documentation |
| NFR-12 | Browser support | Latest two major versions of Chrome, Edge, Firefox, Safari |

---

## 7. User Roles

### 7.1 Platform (GMS Operator) Roles

| Role | Description |
| --- | --- |
| **Super Admin** | Full platform control: tenants, plans, global settings, impersonation (audited) |
| **Support Agent** | Read/limited write for support: view tenant health, reset locks, view audit excerpts |
| **Billing Ops** | Manage tenant subscriptions, invoices to tenants, plan changes |

### 7.2 Tenant (Garage) Staff Roles — Admin Portal

| Role | Typical Duties | Key Permissions (summary) |
| --- | --- | --- |
| **Tenant Owner** | Business owner | All tenant settings, all branches, billing visibility, users |
| **Branch Manager** | Run one/more branches | Branch ops, staff assignment within branch, reports |
| **Service Advisor** | Customer-facing intake | Customers, vehicles, appointments, WO create/estimate, customer comms |
| **Technician / Mechanic** | Perform repairs | View assigned WO, update job progress, request parts, add notes/media |
| **Supervisor / QC** | Quality control | Assign jobs, approve QC, reopen if needed |
| **Store Manager / Parts** | Inventory | GRN, issues, returns, adjustments, transfers |
| **Cashier** | Payments | Collect payments, print invoices, cash session |
| **Accountant** | Finance | Invoices, credit notes, receivables, financial reports |
| **Receptionist** | Front desk | Appointments, check-in, basic customer create |
| **Read-Only Auditor** | Compliance review | View reports/audit without mutating ops data |

Roles are **templates**; tenants may assign custom permission sets derived from these templates (V1: predefined roles + permission toggles within safe bounds).

### 7.3 Customer Portal Roles

| Role | Description |
| --- | --- |
| **Customer User** | Individual vehicle owner |
| **Fleet Admin** | Corporate account admin managing multiple vehicles/users |
| **Fleet Viewer** | Read-only fleet history and invoices |

### 7.4 Role Separation Rules

- Staff credentials never grant Customer Portal session interchangeably without explicit dual accounts.
- Platform roles cannot access tenant operational data except through audited support tools.
- Least privilege default: new users get minimal permissions until assigned.

---

## 8. Complete Module List

### 8.1 Platform Modules

1. Tenant Management  
2. Subscription & Plan Entitlements  
3. Platform Billing (SaaS charges to tenants)  
4. Feature Flags  
5. Platform Audit & Support Tools  

### 8.2 Admin Portal Modules

6. Authentication & User Management  
7. Roles & Permissions  
8. Branch Management  
9. Garage / Tenant Settings  
10. Customer Management  
11. Vehicle Management  
12. Fleet Accounts  
13. Service Catalog & Packages  
14. Pricing & Tax Configuration  
15. Appointment & Calendar  
16. Work Order / Job Card  
17. Inspection Checklists  
18. Estimates & Approvals  
19. Technician Assignment & Bay Board  
20. Inventory / Parts Master  
21. Stock Movements (GRN, Issue, Return, Adjust, Transfer)  
22. Suppliers (basic)  
23. Billing & Invoicing  
24. Payments & Receivables  
25. Cashier Sessions  
26. Documents & Media Library  
27. Notifications Center  
28. Reports & Dashboards  
29. Numbering Series & Document Templates  
30. Activity / Audit Log (tenant-scoped)  

### 8.3 Customer Web Portal Modules

31. Customer Auth & Profile  
32. My Vehicles  
33. Book Appointment  
34. Estimate Review & Approval  
35. Job Status Tracking  
36. Invoices & Payments History  
37. Documents Upload/View  
38. Notifications  

### 8.4 Shared Core Services (API Layer)

39. Multi-Tenant Context Resolution  
40. Branch Context Enforcement  
41. File Storage Service (local, tenant-scoped)  
42. Notification Dispatcher  
43. PDF Generation Service  
44. Reporting Query Service  
45. Webhook/Event Bus hooks (internal; external webhooks Could)  

---

## 9. Business Rules

### 9.1 Tenancy & Branch

| ID | Rule |
| --- | --- |
| BR-01 | Every operational record belongs to exactly one tenant. |
| BR-02 | Cross-tenant reads/writes are forbidden except platform admin tools. |
| BR-03 | Branch-scoped entities (WO, stock, appointments, cash sessions) must include `branch_id`. |
| BR-04 | Users may only act within assigned branches unless role grants all-branch access. |
| BR-05 | Inactive branch cannot create new WO/appointments; historical data remains readable. |
| BR-06 | Plan limits (users, branches, storage) are enforced at create time with clear errors. |

### 9.2 Customers & Vehicles

| ID | Rule |
| --- | --- |
| BR-07 | A vehicle may belong to one primary customer account at a time (ownership transfer supported as explicit action). |
| BR-08 | Plate number uniqueness is enforced per tenant (configurable strictness); VIN uniqueness recommended when provided. |
| BR-09 | Soft-deleted customers/vehicles are excluded from new jobs but retain history. |

### 9.3 Work Orders & Estimates

| ID | Rule |
| --- | --- |
| BR-10 | Work order number is unique per tenant (or per branch series as configured). |
| BR-11 | Parts cannot be issued beyond available branch stock unless negative stock is explicitly allowed in settings (default: disallow). |
| BR-12 | Customer-visible estimate requires at least one line item. |
| BR-13 | Labor/parts changes after customer approval require re-approval if delta exceeds tenant threshold (configurable % or amount). |
| BR-14 | QC pass is mandatory before status **Ready for Delivery** when QC module/setting enabled (default: enabled). |
| BR-15 | Cancelled WO cannot be invoiced; void path required if invoice already created. |

### 9.4 Inventory

| ID | Rule |
| --- | --- |
| BR-16 | Every stock change creates an immutable movement ledger entry. |
| BR-17 | Average cost or last cost method is tenant-configurable (V1 default: moving average). |
| BR-18 | Issuing parts to WO reserves/consumes stock and attaches cost to WO for billing defaults. |
| BR-19 | Adjustments require reason code and authorized role. |

### 9.5 Billing

| ID | Rule |
| --- | --- |
| BR-20 | Invoice totals = sum(lines) − discounts + taxes (tax calc order configurable: exclusive default). |
| BR-21 | Payments cannot exceed invoice due + allowed overpayment tolerance (default 0). |
| BR-22 | Credit notes require Accountant/Owner permission. |
| BR-23 | Posted invoices are immutable except via credit note / void workflow. |
| BR-24 | Currency is single per tenant in V1. |

### 9.6 Appointments

| ID | Rule |
| --- | --- |
| BR-25 | Customer-requested appointments start as **Requested** until staff confirm (tenant may auto-confirm). |
| BR-26 | Overbooking beyond capacity requires override permission. |
| BR-27 | No-show marked after configured grace period. |

### 9.7 Security & Audit

| ID | Rule |
| --- | --- |
| BR-28 | All permission checks are server-side. |
| BR-29 | Financial and inventory mutations write audit events (who, when, before/after summary). |
| BR-30 | Customer Portal shows only customer-safe statuses and notes flagged visible. |

---

## 10. Vehicle Service Workflow

End-to-end operational flow for servicing a vehicle inside a tenant branch.

```text
[Lead/Appointment/Walk-in]
        │
        ▼
[Customer & Vehicle Identify / Create]
        │
        ▼
[Check-In / Intake]
  - Odometer, fuel level, belongings checklist
  - Complaint capture + photos
  - Advisor assignment
        │
        ▼
[Inspection / Diagnosis]
        │
        ▼
[Estimate Preparation]
        │
        ├──► Customer Approval (Portal / in-person)
        │         │
        │         ├── Rejected → Revise Estimate
        │         └── Approved
        ▼
[Job Planning]
  - Assign bay, technician(s), priority
        │
        ▼
[Parts Reservation / Issue]
        │
        ▼
[Execution / Repair / Service]
  - Progress updates
  - Additional findings → supplemental estimate if needed
        │
        ▼
[Internal QC / Supervisor Sign-off]
        │
        ▼
[Ready for Delivery]
        │
        ▼
[Invoice & Payment]
        │
        ▼
[Vehicle Delivery / Check-Out]
        │
        ▼
[Post-Service]
  - Feedback (optional V1)
  - Warranty/notes on vehicle history
```

### 10.1 Actor Responsibilities in Service Workflow

| Stage | Primary Actor |
| --- | --- |
| Appointment / Walk-in | Receptionist / Advisor / Customer |
| Intake | Service Advisor |
| Diagnosis | Technician / Advisor |
| Estimate | Service Advisor |
| Approval | Customer (portal) or Advisor (recorded in-person) |
| Execution | Technician |
| Parts | Store Manager |
| QC | Supervisor |
| Billing | Cashier / Accountant |
| Delivery | Advisor / Receptionist |

---

## 11. Customer Journey

### 11.1 Journey Map (Happy Path)

1. **Discover / Onboard** — Garage invites customer to Customer Portal (email link) or customer registers with garage code/tenant identifier as designed.
2. **Profile & Vehicles** — Customer adds/claims vehicles (or staff link vehicles).
3. **Book** — Customer requests appointment for a service package/date.
4. **Confirm** — Receives confirmation + reminders.
5. **Arrive** — Check-in at branch; digital job card created.
6. **Approve** — Receives estimate notification; reviews labor/parts; approves.
7. **Track** — Sees status updates (In Diagnosis, Awaiting Parts, In Progress, QC, Ready).
8. **Pay** — Views invoice; pays at counter (online payment gateway Could for V1.1).
9. **Collect** — Delivery confirmation; downloads invoice/history.
10. **Return** — Uses history for next service; books again.

### 11.2 Fleet Customer Journey Variants

- Fleet Admin manages many vehicles under one account.
- Approvals may be restricted to Fleet Admin role.
- Consolidated monthly statements (Should / V1.1 depending on finalization).

### 11.3 Customer-Visible Statuses (suggested)

`Appointment Confirmed` → `Checked In` → `Diagnosing` → `Awaiting Approval` → `In Progress` → `Quality Check` → `Ready for Pickup` → `Delivered` / `Closed`

Internal-only statuses (e.g., awaiting vendor part PO) map to a customer-safe aggregate status.

---

## 12. Work Order Lifecycle

### 12.1 States (V1 Canonical)

| State | Description | Typical Next States |
| --- | --- | --- |
| `DRAFT` | Intake started, incomplete | `CHECKED_IN`, `CANCELLED` |
| `CHECKED_IN` | Vehicle accepted | `INSPECTION`, `CANCELLED` |
| `INSPECTION` | Diagnosis underway | `ESTIMATE_PENDING`, `IN_PROGRESS` (if pre-approved package) |
| `ESTIMATE_PENDING` | Quote prepared | `AWAITING_APPROVAL`, `CANCELLED` |
| `AWAITING_APPROVAL` | Sent to customer | `APPROVED`, `REJECTED`, `EXPIRED` |
| `REJECTED` | Customer rejected | `ESTIMATE_PENDING` (revise), `CANCELLED` |
| `APPROVED` | Authorized to proceed | `PARTS_PENDING`, `IN_PROGRESS` |
| `PARTS_PENDING` | Waiting on parts | `IN_PROGRESS`, `ON_HOLD` |
| `IN_PROGRESS` | Work executing | `PARTS_PENDING`, `QC`, `ON_HOLD` |
| `ON_HOLD` | Blocked (customer/parts/other) | Previous productive state |
| `QC` | Supervisor review | `IN_PROGRESS` (rework), `READY` |
| `READY` | Ready for delivery | `INVOICED`, `DELIVERED` |
| `INVOICED` | Invoice generated | `PARTIALLY_PAID`, `PAID`, `DELIVERED` |
| `PARTIALLY_PAID` | Partial payment | `PAID` |
| `PAID` | Fully paid | `DELIVERED`, `CLOSED` |
| `DELIVERED` | Vehicle handed over | `CLOSED` |
| `CLOSED` | Terminal success state | — |
| `CANCELLED` | Terminal cancel | — |
| `VOID` | Financial/admin void path | — |

*Implementation may merge payment states onto invoice entity while WO shows derived payment status.*

### 12.2 Transition Guards (Examples)

- `AWAITING_APPROVAL` → `APPROVED` requires authenticated customer approval or staff “in-person approval” with note.
- `QC` → `READY` requires supervisor role.
- `READY` → `INVOICED` requires billable lines finalized.
- Any → `CANCELLED` blocked if posted invoice exists (use void/credit flow).

### 12.3 SLA Fields (V1)

- Promised delivery datetime  
- Priority (Normal, High, Rush)  
- Aging clocks from check-in and from approval  

---

## 13. Inventory Workflow

```text
[Parts Master Create/Update]
        │
        ▼
[Purchase / Goods Receipt (GRN)] ──► Stock ↑ @ branch, cost recorded
        │
        ▼
[Available Stock]
        │
        ├── Issue to Work Order ──► Stock ↓, WO parts line + COGS basis
        ├── Return from Work Order ──► Stock ↑ (if unused/resellable)
        ├── Adjustment (+/−) ──► Reason + auth
        └── Transfer Out/In (inter-branch) ──► Out then In confirmation
        │
        ▼
[Low Stock Alert] ──► Notify Store Manager / Branch Manager
```

### 13.1 Inventory Documents

| Document | Purpose |
| --- | --- |
| GRN / Purchase Receipt | Inward stock |
| Issue Note | Consumption against WO |
| Return Note | Return to shelf |
| Adjustment Note | Cycle count / damage / write-off |
| Transfer Note | Branch-to-branch |

### 13.2 Costing Notes

- Issued part default sell price from price list; cost from inventory valuation method.
- Margin reports compare sell vs cost at invoice time.

---

## 14. Billing Workflow

```text
[Approved / Completed Work Order]
        │
        ▼
[Finalize Billable Lines]
  - Labor, parts, fees, discounts
        │
        ▼
[Generate Invoice] ──► Number series, tax compute, PDF
        │
        ▼
[Customer Notification]
        │
        ├── Pay at Counter (Cashier)
        │     - Full or partial
        │     - Method capture
        │
        ├── Credit Sale (authorized)
        │     - Increases receivables
        │
        └── Advance applied (if any)
        │
        ▼
[Payment Allocation to Invoice]
        │
        ▼
[Receipt PDF]
        │
        ▼
[If error] Credit Note / Void (authorized) ──► Adjust ledger
        │
        ▼
[Close WO financially when paid/settled per policy]
```

### 14.1 Billing Rules Recap

- One primary invoice per WO in V1 (supplemental invoices Could).
- Discounts capped by role permission.
- Tax inclusive vs exclusive per tenant setting.

---

## 15. Appointment Workflow

```text
[Customer Portal Request] OR [Staff Create]
        │
        ▼
[Validate Branch Working Hours + Capacity]
        │
        ├── Fail → Suggest alternatives
        └── Pass
        │
        ▼
[Status: REQUESTED]
        │
        ▼
[Staff Confirm / Auto-Confirm]
        │
        ▼
[Status: CONFIRMED] ──► Notifications + reminders (T-24h, T-2h configurable)
        │
        ▼
[Check-In] ──► Convert to Work Order (link apt_id)
        │
        ├── No-Show
        ├── Cancel (by customer/staff with reason)
        └── Reschedule (new slot; history retained)
```

### 15.1 Capacity Model (V1)

- Configurable per branch: max appointments per hour/day and/or bay count.
- Service duration estimates from catalog (optional) for smarter slotting (Should).

---

## 16. Notification Workflow

### 16.1 Event → Channel Matrix (V1)

| Event | Staff In-App | Email | SMS/WhatsApp (Should) | Customer Portal |
| --- | --- | --- | --- | --- |
| Appointment requested | Yes | Optional | Optional | Yes |
| Appointment confirmed | Yes | Yes | Yes | Yes |
| Appointment reminder | — | Yes | Yes | Yes |
| Estimate ready | Yes | Yes | Yes | Yes |
| Estimate approved/rejected | Yes | Optional | — | Yes |
| Job status major change | Assignee | Optional | Optional | Yes |
| Vehicle ready | Advisor | Yes | Yes | Yes |
| Invoice generated | Cashier/Acct | Yes | Optional | Yes |
| Payment received | Cashier | Optional | — | Yes |
| Low stock | Store Mgmt | Optional | — | — |

### 16.2 Dispatcher Rules

- Notifications are queued asynchronously where possible.
- Tenant can disable channels.
- PII minimized in SMS content.
- Failed deliveries logged and retryable.

---

## 17. SaaS Features

### 17.1 Multi-Tenancy Model

- **Logical isolation** in shared application + shared MySQL database with `tenant_id` on all tenant tables (V1 recommended default).
- Optional path to database-per-tenant later for enterprise tier (Future).
- Tenant resolved via subdomain, header, or path — finalization decision before build.

### 17.2 Subscription Plans (Illustrative)

| Dimension | Starter | Growth | Enterprise |
| --- | --- | --- | --- |
| Branches | 1 | Up to N | Custom |
| Users | Limited | Higher | Custom |
| Storage | Base GB | Higher | Custom |
| Customer Portal | Yes | Yes | Yes |
| Advanced inventory / transfers | Limited | Yes | Yes |
| Support | Email | Priority | Dedicated |

Exact commercial packaging is a product decision at finalization.

### 17.3 Tenant Lifecycle

`Trial` → `Active` → `Past Due` → `Suspended` → `Cancelled` / `Archived`

- Suspended tenants: read-only or login blocked per policy.
- Data export on cancellation (Should).

### 17.4 Onboarding

- Guided setup: company profile → first branch → tax/currency → services → invite users.
- Sample data option for demos.

### 17.5 Metering & Limits

- Enforce max users, branches, file storage.
- Soft warnings at 80%, hard block at 100% for creates.

### 17.6 White-Label (Future-leaning)

- V1: GMS branding with tenant logo on documents/portals.
- Full white-label domains: Future.

---

## 18. Security Requirements

| ID | Requirement |
| --- | --- |
| SEC-01 | Authentication via Laravel Sanctum for SPA/API |
| SEC-02 | Passwords hashed with modern algorithm (bcrypt/argon2) |
| SEC-03 | HTTPS mandatory in production |
| SEC-04 | CSRF protection for cookie-based SPA auth |
| SEC-05 | RBAC enforced on every privileged endpoint |
| SEC-06 | Tenant isolation middleware on all tenant routes |
| SEC-07 | Branch authorization checks for branch-scoped resources |
| SEC-08 | Rate limiting on login and sensitive APIs |
| SEC-09 | Secure file storage paths; no direct public listing of tenant files |
| SEC-10 | Input validation & output encoding to prevent XSS/SQLi |
| SEC-11 | Audit trails for auth, finance, inventory, permission changes |
| SEC-12 | Secrets in environment config; never in source control |
| SEC-13 | Session invalidation on password change / role downgrade |
| SEC-14 | Principle of least privilege for DB and OS accounts |
| SEC-15 | Regular dependency vulnerability scanning in CI (when CI exists) |
| SEC-16 | Support impersonation (if any) must be time-boxed and fully audited |
| SEC-17 | Customer and staff auth realms separated |
| SEC-18 | Upload malware risk mitigated via type/size validation; optional AV hook later |

---

## 19. Performance Requirements

| ID | Metric | Target (V1) |
| --- | --- | --- |
| PERF-01 | Admin Portal p95 API response (simple CRUD) | ≤ 300 ms under normal load |
| PERF-02 | Complex list/search (WO, inventory) p95 | ≤ 800 ms with proper indexes/pagination |
| PERF-03 | Dashboard aggregate queries | ≤ 2 s; cache where needed |
| PERF-04 | PDF generation (invoice/job card) | ≤ 5 s typical |
| PERF-05 | Concurrent users per tenant branch | Support ≥ 25 active users without UX degradation on reference hardware |
| PERF-06 | Pagination | Default page size 20–50; max capped |
| PERF-07 | File upload | Support up to plan limit; chunked if large (Should) |
| PERF-08 | Search | Indexed fields: plate, phone, WO number, invoice number |

Load testing baseline to be defined against reference VM before GA.

---

## 20. Scalability Requirements

| ID | Requirement |
| --- | --- |
| SCL-01 | Horizontal scale of app servers behind load balancer (stateless app + shared DB + shared storage or synced storage strategy) |
| SCL-02 | Database indexing strategy and read replicas path documented for growth |
| SCL-03 | Queue workers for notifications, PDFs, heavy reports |
| SCL-04 | Tenant data growth: partitioning/archival strategy for closed WOs older than N years (Future operationalization) |
| SCL-05 | Storage growth monitored per tenant; quotas enforced |
| SCL-06 | Design APIs and schema to allow future database-per-tenant without rewriting domain logic |
| SCL-07 | Cache (Redis or equivalent) recommended for sessions/permissions/hot configs in production |
| SCL-08 | Support onboarding of new tenants without downtime |

**V1 deployment expectation:** single-region; multi-region active-active is out of scope.

---

## 21. Compliance Requirements

### 21.1 Data Protection

| ID | Requirement |
| --- | --- |
| CMP-01 | Privacy policy and tenant DPA-ready data handling |
| CMP-02 | Customer personal data accessible only to authorized tenant users |
| CMP-03 | Right to export customer data (tenant-initiated) — Should |
| CMP-04 | Right to erase / anonymize on request where legally required — Should (with financial retention exceptions) |
| CMP-05 | Retention policies configurable for logs and soft-deleted records |
| CMP-06 | Breach notification process documented operationally |

*Jurisdiction-specific regimes (GDPR, PDP laws, etc.) depend on go-to-market; V1 builds controls that support compliance rather than claiming certification.*

### 21.2 Financial & Tax

| ID | Requirement |
| --- | --- |
| CMP-07 | Immutable invoice numbering sequences (no gaps policy where required by local law — configurable) |
| CMP-08 | Tax configuration flexible; country e-invoicing integrations Future |
| CMP-09 | Auditability of voids/credit notes |

### 21.3 Industry / Operational

| ID | Requirement |
| --- | --- |
| CMP-10 | Vehicle job history retained for warranty disputes |
| CMP-11 | Document authenticity: generated PDFs include tenant identity and document numbers |

### 21.4 Security Compliance Posture

- Aim for practices aligned with SOC 2-type controls over time (access control, logging, change management) — certification is Future/business decision.

---

## 22. Future Enhancements

Explicitly **out of V1** unless promoted during SRS finalization:

### 22.1 Product

- Native iOS/Android apps for staff and customers (API already ready)
- Online payment gateway (Razorpay/Stripe/etc.)
- WhatsApp Business API deep integration
- OEM warranty claim workflows
- Advanced bay scheduling with drag-and-drop shop floor board
- AI-assisted diagnosis suggestions / predictive maintenance
- Customer review/NPS automation
- Loyalty programs and coupons
- Vendor marketplace / auto PO suggestions
- Telematics / OBD integrations
- Multi-currency and multi-language UI
- Full white-label custom domains
- Accounting software sync (QuickBooks/Xero/Tally)
- Advanced fleet SLAs and contract billing
- EV battery health specialized modules
- Serial/batch lot traceability expanded
- Biometric/staff time clock hardware integrations

### 22.2 Platform

- Database-per-tenant enterprise isolation
- Multi-region deployment
- Marketplace of plugins
- Partner/reseller portal
- SOC 2 / ISO 27001 certification program

### 22.3 Analytics

- Cohort and churn analytics for SaaS operator
- ML demand forecasting for parts

---

## Appendix A — Glossary

| Term | Definition |
| --- | --- |
| **Tenant** | A subscribing garage business on GMS |
| **Branch** | A physical location under a tenant |
| **Work Order (WO)** | Job card representing a service engagement for a vehicle |
| **Estimate** | Pre-approval quotation of labor/parts |
| **GRN** | Goods Receipt Note — stock inward |
| **RBAC** | Role-Based Access Control |
| **Customer Portal** | Web app for vehicle owners/fleet users |
| **Admin Portal** | Web app for garage internal users |
| **Sanctum** | Laravel authentication package for SPA/API tokens |

## Appendix B — Assumptions & Dependencies

1. Production hosting and domain strategy will be decided at infrastructure design phase.
2. Email delivery requires SMTP/provider credentials per environment.
3. SMS is optional and credit-based if enabled.
4. Local storage implies shared filesystem or object-storage migration path later; V1 uses local disks with tenant folders.
5. No mobile apps in V1; API contracts must not block mobile later.
6. Single currency per tenant in V1.
7. English UI in V1.

## Appendix C — Open Items for Finalization

Stakeholders should resolve before design kickoff:

| # | Open Item | Options / Notes |
| --- | --- | --- |
| 1 | Tenant resolution strategy | Subdomain vs path vs header |
| 2 | Multi-tenancy isolation level | Shared DB + tenant_id (recommended V1) vs DB-per-tenant |
| 3 | Online payments in V1? | In or defer |
| 4 | SMS/WhatsApp in V1? | Stub only vs live provider |
| 5 | Default costing method | Moving average vs last purchase |
| 6 | Invoice sequence scope | Per tenant vs per branch |
| 7 | Auto-confirm appointments? | Default off vs on |
| 8 | Negative stock allowed? | Default no |
| 9 | Plan catalog & pricing | Commercial packaging |
| 10 | Mandatory QC? | Default on |
| 11 | Fleet consolidated billing | V1 vs V1.1 |
| 12 | Data residency / hosting region | Affects compliance claims |

## Appendix D — Requirement Traceability (Summary)

| Area | Primary Sections |
| --- | --- |
| Portals | §1, §5.12, §7, §8 |
| Multi-tenant / SaaS | §5.1, §17, §18 |
| Multi-branch | §5.2, §9, §20 |
| Core ops workflows | §10–§16 |
| Security / NFR | §6, §18–§21 |
| Roadmap boundary | §1.4, §22 |

---

## Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Product Owner | | | |
| Solution Architect | | | |
| Engineering Lead | | | |
| Security Reviewer | | | |

**Document status:** Draft v1.0 — awaiting finalization.

**Next phase (only after approval):** System Architecture Design → Data Model → API Specification → UI/UX Information Architecture → Implementation Plan.

---

*End of Software Requirements Specification — Garage Management System (GMS) v1.0*
