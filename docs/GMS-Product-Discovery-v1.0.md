# Product Discovery

# Garage Management System (GMS)

| Document Attribute | Value |
| --- | --- |
| **Product Name** | Garage Management System (GMS) |
| **Document Type** | Product Discovery |
| **Version** | 1.0 (Draft for Review) |
| **Status** | Pending Finalization |
| **Date** | 22 July 2026 |
| **Companion Document** | [GMS-SRS-v1.0.md](./GMS-SRS-v1.0.md) |
| **Phase** | Product Discovery & SRS |
| **Classification** | Commercial SaaS — Confidential |

---

## Document Control

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | 22 Jul 2026 | Product / Solution Architecture | Initial product discovery for SRS alignment |

**Phase Gate:** Discovery insights below justify and constrain the SRS. Architecture and implementation start only after both this document and the SRS are finalized.

---

## 1. Discovery Purpose

This document captures **why** GMS should exist, **who** it serves, **what jobs** it must complete, and **how** V1 scope is prioritized. The SRS translates these findings into formal requirements.

### 1.1 Discovery Questions Answered

1. What operational pain is acute enough to pay for SaaS?
2. Which customer segments are primary vs adjacent for V1?
3. Which workflows are core (must ship) vs adjacent (defer)?
4. What product principles prevent scope sprawl?
5. What risks could invalidate the V1 bet?
6. What does “good enough to sell” look like for GA?

---

## 2. Market & Problem Discovery

### 2.1 Market Context

Automotive aftersales (service, repair, wash, tires, EV maintenance, fleet upkeep) is operationally intensive and still heavily dependent on:

- Paper / Excel job cards
- WhatsApp for customer updates and internal coordination
- Generic retail POS not designed for vehicle job lifecycles
- Separate tools for accounting, inventory, and appointments
- Owner intuition instead of branch-level operational data

Digitization demand rises with multi-branch growth, customer expectation of status transparency, parts cost pressure, and EV/fleet complexity.

### 2.2 Core Problem Themes

| Theme | Pain | Business Impact |
| --- | --- | --- |
| **Job opacity** | Hard to know where every vehicle is in the shop | Missed SLAs, idle bays, customer escalations |
| **Estimate friction** | Verbal quotes, weak approval trail | Disputes, rework, revenue leakage |
| **Parts leakage** | Stock not tied tightly to jobs | Shrinkage, wrong margins |
| **Billing lag** | Invoice after delivery, missing lines | Unbilled labor/parts, cash delay |
| **Multi-branch blindness** | Each location runs its own spreadsheet | No consolidated control for owners |
| **Customer communication debt** | Staff spend time answering “is it ready?” | Advisor overload, poor NPS |
| **History loss** | No durable vehicle service memory | Weak warranty defense, repeat diagnosis |

### 2.3 Problem Statement (Product)

> Mid-market automotive service businesses lack a single multi-tenant, multi-branch operating system that connects intake → estimate approval → workshop execution → parts → invoice → customer transparency—without forcing them into heavy dealership DMS or underpowered POS.

### 2.4 Opportunity Statement

> Build a SaaS garage OS with an Admin Portal for internal roles and a Customer Web Portal for owners/fleets, sold on subscription, expandable later to mobile and integrations via API-first design.

---

## 3. Target Segments & ICP

### 3.1 Ideal Customer Profile (ICP) — V1

**Primary ICP**

- Independent garage or service center with **1–10 branches**
- **5–80 staff** across advisor, tech, stores, cashier, accounts
- Mix of mechanical / electrical / periodic maintenance work
- Currently on paper, Excel, or fragmented local software
- Willing to run operations on **web browsers** (desktop for staff; mobile web for customers)
- Needs customer-facing estimate approval and job status

**Strong fit secondary ICP**

- Tire shops and car wash centers with package/SKU intensity
- EV repair centers needing detailed job documentation
- Small–mid fleet maintenance providers (dozens to hundreds of vehicles)

**Poor fit for V1 (intentionally deprioritized)**

- Full OEM dealership networks needing factory DMS certification
- Businesses requiring native offline mobile shop-floor apps on day one
- Enterprises requiring multi-region active-active and contractual SOC 2 on day one

### 3.2 Segment Priority

| Priority | Segment | Why |
| --- | --- | --- |
| P0 | Independent garages | Fastest sales cycle; proves core WO loop |
| P0 | Multi-branch service centers | Validates tenancy + branch model; higher ACV |
| P1 | Tire shops / workshops | Inventory depth stress-tests stock module |
| P1 | Fleet maintenance | Expands customer portal to B2B accounts |
| P2 | Car wash | High throughput; simpler jobs; packaging later |
| P2 | EV specialists | Differentiator narrative; specialized catalogs later |

---

## 4. Personas & Jobs To Be Done

### 4.1 Buyer & User Personas

#### Persona A — Garage Owner / Managing Director

- **Goal:** Profitability, control, brand reputation across locations
- **JTBD:** “When I run one or more workshops, I want one system that shows jobs, cash, and stock by branch, so I can manage the business instead of chasing updates.”
- **Success:** Daily/weekly consolidated revenue, open jobs, inventory alerts
- **Friction today:** Calling managers, reconciling Excel, stock surprises

#### Persona B — Service Advisor

- **Goal:** Fast intake, accurate estimates, fewer angry calls
- **JTBD:** “When a vehicle arrives, I want to open a job, capture complaints, send an estimate, and keep the customer informed without leaving the desk workflow.”
- **Success:** Estimate turnaround time, approval rate, reduced inbound status calls
- **Friction today:** Paper cards, WhatsApp photo threads, missed approvals

#### Persona C — Technician / Mechanic

- **Goal:** Clear assigned work, parts availability, less admin
- **JTBD:** “When I am assigned a job, I want the complaint, history, and parts status visible so I can finish quality work on time.”
- **Success:** Jobs completed per day, rework rate
- **Friction today:** Incomplete job info, waiting on parts with no system signal

#### Persona D — Store / Parts Manager

- **Goal:** Right part, right job, accurate stock
- **JTBD:** “When a job needs parts, I want issue/return against the work order so stock and cost stay correct.”
- **Success:** Stock accuracy, fewer emergency purchases, margin integrity
- **Friction today:** Informal counter issues, unrecorded consumption

#### Persona E — Cashier / Accountant

- **Goal:** Clean invoices, payments, receivables
- **JTBD:** “When work is done, I want billable lines finalized and payments applied without retyping from paper.”
- **Success:** Same-day invoicing, lower outstanding AR, audit-ready voids/credits
- **Friction today:** Missing parts/labor on bills, unclear discounts

#### Persona F — Vehicle Owner (B2C Customer)

- **Goal:** Trust, convenience, no surprise bills
- **JTBD:** “When my car is in service, I want to book, approve the estimate, and know when it’s ready without calling repeatedly.”
- **Success:** Portal usage for book/approve/track/pay history
- **Friction today:** Phone tag, verbal quotes, pickup uncertainty

#### Persona G — Fleet Admin (B2B Customer)

- **Goal:** Cost control and uptime across many vehicles
- **JTBD:** “When I manage a fleet, I want one login for vehicles, approvals, and invoices so maintenance spend is traceable.”
- **Success:** Multi-vehicle visibility, approval governance
- **Friction today:** Email chains per vehicle, weak spend rollup

#### Persona H — Platform Operator (GMS SaaS team)

- **Goal:** Acquire, activate, retain tenants profitably
- **JTBD:** “When a garage signs up, I want onboarding, plan limits, and support tools so tenants go live quickly and stay paying.”
- **Success:** Time-to-first-WO, conversion from trial, churn

---

## 5. Value Proposition

### 5.1 Positioning

**For** automotive service businesses  
**Who** struggle with fragmented job, stock, billing, and customer communication tools  
**GMS is** a multi-tenant garage operations SaaS  
**That** runs multi-branch workshops with staff Admin Portal and customer web portal  
**Unlike** generic POS or heavy dealership DMS  
**GMS** is garage-workflow-native, subscription-priced, and API-ready for future mobile.

### 5.2 Value Pillars

1. **Operational spine** — Work order lifecycle as system of record  
2. **Money integrity** — Parts + labor → invoice with auditability  
3. **Customer trust** — Estimates, status, history in a dedicated portal  
4. **Multi-branch scale** — One tenant, many locations, HQ visibility  
5. **SaaS readiness** — Plans, isolation, entitlements, onboarding  

### 5.3 Anti-Goals (V1)

- Not a full ERP/accounting replacement
- Not an OEM-certified dealership DMS
- Not a native mobile shop-floor suite
- Not a parts marketplace
- Not a telematics platform

---

## 6. Competitive Landscape (Discovery View)

| Category | Examples (generic) | Gap GMS Exploits |
| --- | --- | --- |
| Paper / Excel | Manual job cards | Digitize WO + history + multi-user |
| Generic POS | Retail billing tools | Weak vehicle/job lifecycle |
| Local garage software | On-prem single shop tools | Poor SaaS multi-tenant / portal / multi-branch |
| Dealership DMS | Enterprise OEM suites | Cost/complexity overkill for independents |
| Horizontal SaaS | Generic CRM + sheets | Not workshop + inventory + bay native |

**Differentiation bet:** Garage-native WO + inventory + billing + customer portal + multi-branch SaaS in one product at mid-market price.

*Note: Formal competitor teardown with named vendors can be added after local market selection.*

---

## 7. Opportunity Solution Tree (Summary)

```text
Desired outcome: Garages run profitable, transparent service operations on GMS
│
├── Outcome A: Faster job cycle (intake → delivery)
│   ├── Appointment & check-in
│   ├── Work order + bay/tech assignment
│   └── Status discipline + QC gate
│
├── Outcome B: Higher revenue capture
│   ├── Estimate → approval trail
│   ├── Parts issue tied to WO
│   └── Invoice completeness + payments
│
├── Outcome C: Customer trust / less inbound noise
│   ├── Customer portal booking
│   ├── Estimate approve/reject
│   └── Status + ready notifications
│
├── Outcome D: Multi-branch control
│   ├── Branch-scoped ops data
│   ├── Cross-branch owner dashboards
│   └── (Should) inter-branch transfers
│
└── Outcome E: Sellable SaaS platform
    ├── Tenant isolation & plans
    ├── Onboarding & entitlements
    └── Support/admin control plane
```

---

## 8. MVP / V1 Scope Prioritization

### 8.1 MoSCoW for Product Capabilities

| Priority | Capability | Rationale |
| --- | --- | --- |
| **Must** | Multi-tenant + multi-branch foundation | Core architecture bet |
| **Must** | Staff Admin Portal auth/RBAC | Without this, unusable |
| **Must** | Customers, vehicles, service catalog | Master data spine |
| **Must** | Appointments → WO conversion | Demand capture |
| **Must** | Work order lifecycle + estimates/approvals | Heart of product |
| **Must** | Inventory issue/return to WO | Margin & leakage control |
| **Must** | Invoicing + payments + PDFs | Monetization for garage |
| **Must** | Customer Web Portal (book/approve/track/invoice view) | Differentiation |
| **Must** | Notifications (in-app + email) | Close communication loop |
| **Must** | Core dashboards/reports | Owner/manager buy-in |
| **Must** | Local media storage for jobs/vehicles | Evidence & trust |
| **Should** | Inter-branch stock transfer | Multi-branch maturity |
| **Should** | Cashier sessions | Cash control |
| **Should** | SMS/WhatsApp provider hooks | Channel preference in many markets |
| **Should** | CSV export | Accountant workflow |
| **Could** | Online payment gateway | High value; integration risk |
| **Could** | Customer messaging/tickets | Can start with phone + notes |
| **Won’t (V1)** | Native mobile apps | Explicit V1 boundary |
| **Won’t (V1)** | AI diagnostics / telematics / marketplace | Future |

### 8.2 V1 “Sellable Slice” Definition

A tenant can:

1. Onboard company + branch + users  
2. Register customer/vehicle  
3. Book or walk-in → create WO  
4. Issue estimate → customer approves on portal  
5. Issue parts → complete work → QC → ready  
6. Invoice → take payment → deliver  
7. Owner sees branch dashboard metrics  

If any step above is broken, V1 is not GA-ready.

### 8.3 Explicit Deferrals

See SRS §22. Discovery confirms deferral of mobile apps, deep accounting sync, white-label domains, and advanced AI until core loop retention is proven.

---

## 9. User Journeys (Discovery Level)

Detailed state machines live in the SRS; discovery focuses on critical paths to validate.

### 9.1 Critical Path — Walk-in Repair

Owner pain solved: lost paper trail → digital WO with approval and invoice.

### 9.2 Critical Path — Portal Appointment + Approval

Customer pain solved: phone tag → self-serve book/approve/track.

### 9.3 Critical Path — Multi-Branch Owner Morning Review

Owner pain solved: call-around → consolidated open jobs, revenue, stock alerts.

### 9.4 Critical Path — Parts Issue Against Job

Store pain solved: informal counter issue → stock ledger tied to WO cost/sell.

### 9.5 Journey Risks to Prototype/Test Early

- Estimate re-approval rules when scope changes mid-job  
- Customer-safe status mapping (don’t leak internal holds awkwardly)  
- Branch switching UX for multi-branch staff  
- Permission complexity vs speed for advisors  

---

## 10. Assumptions, Hypotheses & Validation Plan

### 10.1 Key Assumptions

| ID | Assumption | Risk if Wrong |
| --- | --- | --- |
| A1 | Garages will pay SaaS subscription for WO+inventory+portal combined | Weak willingness-to-pay |
| A2 | Staff will use desktop web for daily ops | Adoption failure → need mobile earlier |
| A3 | Customers will use a web portal for approvals | Approvals stay verbal; portal ROI drops |
| A4 | Shared DB multi-tenancy is enough for V1 ICP | Enterprise deals blocked |
| A5 | Email (+ later SMS) is enough for notifications at launch | Missed engagement in SMS-first markets |
| A6 | Single currency / English UI is acceptable for first geo | Geo expansion blocked |
| A7 | Local storage is acceptable initially | Scaling/ops pain; need object storage sooner |

### 10.2 Hypotheses

| ID | Hypothesis | Signal to Validate |
| --- | --- | --- |
| H1 | Advisors cut status-call volume when portal status is live | Interview + pilot metrics |
| H2 | Parts-to-WO issuing reduces unbilled parts | Pilot invoice completeness |
| H3 | Multi-branch owners upgrade plan for extra branches | Conversion/expansion MRR |
| H4 | Time-to-first-WO &lt; 7 days predicts retention | Activation analytics |

### 10.3 Validation Methods (Pre- and Post-Build)

1. **Stakeholder workshops** — confirm ICP, Must/Should, open SRS items  
2. **Problem interviews** (owners, advisors, store) — frequency/intensity of pains  
3. **Concept walkthroughs** — clickable flows after IA (next phase)  
4. **Design partner pilot** — 1–3 garages on staging/GA candidate  
5. **Activation metrics** — first WO, first invoice, first portal approval  

*This discovery doc does not claim completed field research; it defines the research backlog to de-risk build.*

---

## 11. Success Metrics (Discovery → Product)

### 11.1 Garage (Tenant) Outcomes

| Metric | Direction | Notes |
| --- | --- | --- |
| Average job cycle time (check-in → delivery) | ↓ | vs baseline survey |
| % jobs with digital estimate approval | ↑ | portal or recorded in-person |
| % invoices issued same day as Ready | ↑ | billing discipline |
| Unbilled parts incidents | ↓ | qualitative + exception reports |
| Inbound “status?” contacts per job | ↓ | advisor survey |
| Stock adjustment rate (shrink signals) | monitor | process health |

### 11.2 SaaS (Platform) Outcomes

| Metric | Direction |
| --- | --- |
| Trial → paid conversion | ↑ |
| Time-to-first-WO | ↓ |
| Weekly active users / branch | ↑ |
| Logo churn / revenue churn | ↓ |
| Expansion MRR (branches/users) | ↑ |
| Support tickets per tenant | ↓ then stabilize |

### 11.3 North Star (Proposed)

> **Number of work orders completed with digital estimate approval and posted invoice per active tenant per week**

This balances adoption (WO volume), differentiation (approval), and commercial completeness (invoice).

---

## 12. Risks & Mitigations

| Risk | Type | Mitigation |
| --- | --- | --- |
| Scope creep into ERP/DMS | Product | Anti-goals + MoSCoW gate |
| Weak portal adoption | Product/UX | In-person approval fallback; SMS later |
| Inventory complexity delays GA | Delivery | V1: GRN/issue/return/adjust; defer lots/serials |
| Tenant data leakage | Security | Mandatory tenant middleware + tests |
| Permission model too heavy | UX | Role templates with safe toggles |
| Local storage ops limits | Infra | Quotas now; object storage path later |
| Market SMS-dependence | Go-to-market | Channel abstraction + provider add-on |
| Underestimating tax/compliance locality | Legal/Product | Configurable tax; no false certification claims |

---

## 13. Pricing & Packaging Signals (Discovery Input)

Not final commercial pricing—inputs for plan design in SRS §17:

| Value driver customers pay for | Packaging lever |
| --- | --- |
| More locations | Branch count |
| More staff | User seats |
| Photos/documents growth | Storage GB |
| Advanced stock transfers / fleet | Module add-ons |
| SMS volume | Usage credits |
| Priority support | Support tier |

**Trial recommendation:** time-boxed trial with full Must capabilities on 1 branch, conversion prompted at first invoice week.

---

## 14. Requirements Traceability (Discovery → SRS)

| Discovery Outcome | SRS Mapping |
| --- | --- |
| Problem & vision | SRS §1–§2 |
| Business goals & KPIs | SRS §3 |
| Segments & ICP | SRS §4 |
| Personas / roles | SRS §7 |
| Must capabilities | SRS §5, §8 |
| Workflows | SRS §10–§16 |
| SaaS model | SRS §17 |
| Security/NFR | SRS §6, §18–§21 |
| Won’t / future | SRS §1.4, §22 |
| Open decisions | SRS Appendix C |

---

## 15. Open Discovery Decisions

Align with SRS Appendix C; product discovery owners must close:

| # | Decision | Recommendation for V1 |
| --- | --- | --- |
| 1 | Tenant resolution | Subdomain per tenant |
| 2 | Tenancy isolation | Shared DB + `tenant_id` |
| 3 | Online payments | Defer (Could → V1.1) |
| 4 | SMS/WhatsApp | Abstract + email Must; SMS Should if geo needs |
| 5 | Costing method | Moving average default |
| 6 | Invoice series | Per branch series |
| 7 | Appointment auto-confirm | Default off |
| 8 | Negative stock | Disallow by default |
| 9 | QC mandatory | Default on |
| 10 | Fleet consolidated billing | V1.1 unless a pilot fleet requires it |
| 11 | First launch geography | Decide for tax/language assumptions |
| 12 | Design partners | Identify 1–3 garages before build freeze |

---

## 16. Phase Exit Criteria — Product Discovery & SRS

This phase is **complete** when:

- [ ] Product Discovery v1.0 approved  
- [ ] SRS v1.0 approved (all 22 sections + appendices)  
- [ ] Appendix C / §15 open decisions resolved or explicitly deferred with owners  
- [ ] V1 MoSCoW locked (no silent scope adds)  
- [ ] Success metrics & north star accepted  
- [ ] Explicit written approval to start **System Architecture Design**

---

## Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Product Owner | | | |
| Solution Architect | | | |
| Engineering Lead | | | |
| Business Stakeholder | | | |

**Document status:** Draft v1.0 — awaiting finalization.

**Next phase (only after approval):** System Architecture Design.

---

*End of Product Discovery — Garage Management System (GMS) v1.0*
