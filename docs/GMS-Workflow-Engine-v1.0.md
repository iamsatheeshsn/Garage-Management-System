# GMS Garage Workflow Engine

| Attribute | Value |
| --- | --- |
| **Version** | 1.0 |
| **Pipeline** | Appointments → Inspection → Work Order → Parts → Service → QA → Billing → Delivery |

## Purpose

Orchestrate the floor journey as **named stage actions** with guards, instead of only raw status transitions.

## Pipeline stages

| Stage | Typical WO statuses | Primary actions |
| --- | --- | --- |
| Appointments | (appointments, not WO) | Confirm, Check-in → WO |
| Inspection | `draft`, `checked_in`, `inspection` | `start_inspection`, `complete_inspection` |
| Work order | `estimate_pending`, `awaiting_approval`, `approved`, … | `plan_job`, `approve_estimate` |
| Parts | `parts_pending` | `issue_part`, `parts_ready` |
| Service | `in_progress`, `on_hold` | `start_service`, `submit_qa` |
| QA | `qc` | `pass_qa`, `fail_qa` (needs `work_orders.qc`) |
| Billing | `ready`, `invoiced`, `partially_paid`, `paid` | `create_invoice`, collect payment |
| Delivery | `delivered` | `deliver`, then `close` |

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/staff/workflow/stages` | Stage catalog |
| GET | `/api/v1/staff/workflow/board` | Kanban columns + cards |
| GET | `/api/v1/staff/workflow/work-orders/{uuid}` | Snapshot + available actions |
| POST | `/api/v1/staff/workflow/work-orders/{uuid}/actions/{action}` | Run staged action |

## Guards

- **QC mandatory** (tenant setting `qc.mandatory`, default true): cannot reach `ready` without passing through `qc`.
- **QA pass** requires `work_orders.qc` permission.
- **Invoice** only from `ready`.
- Branch scoping still enforced by middleware / ownership rules.

## Code

- `App\Domain\Workflow\Services\GarageWorkflowEngine`
- `App\Domain\Workflow\Services\WorkflowStageMapper`
- `App\Domain\WorkOrder\Services\WorkOrderStateMachine`

## Admin UI

- `/workflow` — floor board
- Work order detail — staged action buttons + inspection/QA notes
