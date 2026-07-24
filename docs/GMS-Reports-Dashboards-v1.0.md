# GMS Reports & Dashboards

| Attribute | Value |
| --- | --- |
| **Version** | 1.0 |
| **Permission** | `reports.view` |
| **Scope** | Active `X-Branch-Id`, or tenant-wide when omitted (owners) |

## Purpose

Read-only operational insights over live transactional data (no reporting mart in V1).

## Dashboard KPIs (FR-RPT-001 / 002)

`GET /api/v1/staff/reports/dashboard`

- Open jobs, today’s appointments
- Revenue today / MTD (recorded payments)
- Invoiced today, receivables
- Overdue jobs, low-stock alerts
- Aging buckets, recent WO / appointments / invoices
- Branch rollup when scope is tenant-wide

## Reports

| Endpoint | Content |
| --- | --- |
| `GET /staff/reports/work-order-aging` | Age buckets, overdue rows, advisor productivity |
| `GET /staff/reports/sales?from&to&advisor_uuid` | Invoice register + branch/advisor totals |
| `GET /staff/reports/inventory/valuation` | Qty × avg cost, low-stock flags |
| `GET /staff/reports/inventory/movements?from&to&movement_type` | Stock ledger |
| `GET /staff/reports/export/{sales\|aging\|valuation\|movements}` | CSV download |

## Admin UI

- `/` — KPI dashboard (requires `reports.view`)
- `/reports` — tabbed aging / sales / valuation / movements + CSV export

## Code

- `App\Domain\Reporting\Services\ReportingQueryService`
- `App\Http\Controllers\Api\V1\Staff\Reporting\ReportController`
