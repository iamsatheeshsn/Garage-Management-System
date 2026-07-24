import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError, downloadCsv } from '../api/client'
import type {
  AgingReport,
  CustomerReport,
  InventoryMovementsReport,
  InventoryValuationReport,
  SalesReport,
} from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { exportRowsAsExcel, exportRowsAsPdf } from '../lib/export'
import { money, qty, statusLabel, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../lib/pagination'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../components/ui'

type Tab = 'aging' | 'mechanics' | 'sales' | 'customers' | 'inventory' | 'movements'
type StockFilter = 'all' | 'low' | 'ok'
type InventorySort = 'sku' | 'value_desc' | 'qty_desc' | 'name'

const VALID_TABS: Tab[] = ['aging', 'mechanics', 'sales', 'customers', 'inventory', 'movements']

function defaultRange() {
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - 29)
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  }
}

function parseTab(raw: string | null): Tab {
  return raw && (VALID_TABS as string[]).includes(raw) ? (raw as Tab) : 'aging'
}

function pageMetaFor(tab: Tab) {
  switch (tab) {
    case 'aging':
      return {
        title: 'Service reports',
        subtitle: 'Open work-order aging by bucket and promise date — jobs that need floor attention.',
        eyebrow: 'Operations',
      }
    case 'mechanics':
      return {
        title: 'Mechanic performance',
        subtitle:
          'Advisor / mechanic workload (open vs completed jobs) plus invoiced revenue attributed in the selected period.',
        eyebrow: 'Operations',
      }
    case 'sales':
      return {
        title: 'Revenue',
        subtitle:
          'Invoice revenue for the selected period — totals collected vs outstanding, with branch and advisor split.',
        eyebrow: 'Financial',
      }
    case 'customers':
      return {
        title: 'Customer reports',
        subtitle:
          'Spend and activity by customer for the selected period — invoices, collections, outstanding balances, and open jobs.',
        eyebrow: 'CRM',
      }
    case 'inventory':
      return {
        title: 'Inventory valuation',
        subtitle:
          'On-hand stock value by SKU for the active branch — average unit cost × quantity, with low-stock highlights for reorder decisions.',
        eyebrow: 'Inventory',
      }
    case 'movements':
      return {
        title: 'Stock movements',
        subtitle: 'Receipts, issues, adjustments, and transfers in the selected period for the active branch.',
        eyebrow: 'Inventory',
      }
  }
}

export function ReportsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { token, tenant, branchId, hasPermission } = useAuth()
  const canView = hasPermission('reports.view')
  const { success, setSuccess } = useSuccessMessage()
  const [params, setParams] = useSearchParams()
  const tab = parseTab(params.get('tab'))
  const range0 = useMemo(() => defaultRange(), [])
  const [from, setFrom] = useState(range0.from)
  const [to, setTo] = useState(range0.to)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [aging, setAging] = useState<AgingReport | null>(null)
  const [sales, setSales] = useState<SalesReport | null>(null)
  const [customers, setCustomers] = useState<CustomerReport | null>(null)
  const [valuation, setValuation] = useState<InventoryValuationReport | null>(null)
  const [movements, setMovements] = useState<InventoryMovementsReport | null>(null)

  const [invSearch, setInvSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [invSort, setInvSort] = useState<InventorySort>('value_desc')
  const [invPage, setInvPage] = useState(1)
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerPage, setCustomerPage] = useState(1)

  function setTab(next: Tab) {
    const p = new URLSearchParams(params)
    p.set('tab', next)
    setParams(p)
  }

  const load = useCallback(async () => {
    if (!canView) return
    setLoading(true)
    setError(null)
    try {
      if (tab === 'aging') {
        setAging(await apiRef.current.get<AgingReport>('/staff/reports/work-order-aging'))
      } else if (tab === 'mechanics') {
        const [agingData, salesData] = await Promise.all([
          apiRef.current.get<AgingReport>('/staff/reports/work-order-aging'),
          apiRef.current.get<SalesReport>('/staff/reports/sales', { from, to }),
        ])
        setAging(agingData)
        setSales(salesData)
      } else if (tab === 'sales') {
        setSales(await apiRef.current.get<SalesReport>('/staff/reports/sales', { from, to }))
      } else if (tab === 'customers') {
        setCustomers(await apiRef.current.get<CustomerReport>('/staff/reports/customers', { from, to }))
      } else if (tab === 'inventory') {
        setValuation(await apiRef.current.get<InventoryValuationReport>('/staff/reports/inventory/valuation'))
      } else {
        setMovements(
          await apiRef.current.get<InventoryMovementsReport>('/staff/reports/inventory/movements', { from, to }),
        )
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load report')
    } finally {
      setLoading(false)
    }
  }, [canView, tab, from, to])

  useEffect(() => {
    void load()
  }, [load, branchId])

  useEffect(() => {
    setInvPage(1)
  }, [invSearch, stockFilter, invSort, branchId, tab])

  useEffect(() => {
    setCustomerPage(1)
  }, [customerSearch, branchId, tab, from, to])

  function salesForAdvisor(name: string | null | undefined) {
    if (!name) return { invoice_count: 0, total: 0 }
    const match = sales?.by_advisor.find((a) => a.advisor === name)
    return match ?? { invoice_count: 0, total: 0 }
  }

  const filteredInventory = useMemo(() => {
    if (!valuation) return []
    const q = invSearch.trim().toLowerCase()
    let rows = valuation.rows.filter((r) => {
      if (stockFilter === 'low' && !r.is_low) return false
      if (stockFilter === 'ok' && r.is_low) return false
      if (!q) return true
      return (
        r.sku.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.branch?.code || '').toLowerCase().includes(q) ||
        (r.branch?.name || '').toLowerCase().includes(q)
      )
    })
    rows = [...rows].sort((a, b) => {
      if (invSort === 'sku') return a.sku.localeCompare(b.sku)
      if (invSort === 'name') return a.name.localeCompare(b.name)
      if (invSort === 'qty_desc') return Number(b.qty_on_hand) - Number(a.qty_on_hand)
      return Number(b.valuation) - Number(a.valuation)
    })
    return rows
  }, [valuation, invSearch, stockFilter, invSort])

  const inventoryPage = useMemo(
    () => paginateLocal(filteredInventory, invPage, DEFAULT_PAGE_SIZE),
    [filteredInventory, invPage],
  )

  const filteredCustomers = useMemo(() => {
    if (!customers) return []
    const q = customerSearch.trim().toLowerCase()
    if (!q) return customers.rows
    return customers.rows.filter((r) => {
      const c = r.customer
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      )
    })
  }, [customers, customerSearch])

  const customersPage = useMemo(
    () => paginateLocal(filteredCustomers, customerPage, DEFAULT_PAGE_SIZE),
    [filteredCustomers, customerPage],
  )

  const inventoryFilterTotals = useMemo(() => {
    const lineCount = filteredInventory.length
    const qtyOnHand = filteredInventory.reduce((s, r) => s + Number(r.qty_on_hand), 0)
    const valuationSum = filteredInventory.reduce((s, r) => s + Number(r.valuation), 0)
    const lowStock = filteredInventory.filter((r) => r.is_low).length
    return { lineCount, qtyOnHand, valuationSum, lowStock }
  }, [filteredInventory])

  function currentExportPayload(): { title: string; headers: string[]; rows: (string | number)[][]; filename: string } | null {
    if (tab === 'aging' && aging) {
      return {
        title: 'Work Order Aging',
        filename: 'gms-service-aging-report.csv',
        headers: ['WO', 'Age (days)', 'Customer', 'Status', 'Promised', 'Overdue'],
        rows: aging.rows.map((r) => [
          r.wo_number,
          r.age_days,
          r.customer || '',
          r.status,
          r.promised_at || '',
          r.is_overdue ? 'Yes' : 'No',
        ]),
      }
    }
    if (tab === 'mechanics' && aging) {
      return {
        title: `Mechanic Performance ${from} – ${to}`,
        filename: `gms-mechanic-performance-${from}-${to}.csv`,
        headers: ['Advisor / mechanic', 'Open jobs', 'Completed', 'Total jobs', 'Invoices', 'Revenue'],
        rows: aging.advisor_productivity.map((row) => {
          const rev = salesForAdvisor(row.advisor?.name)
          return [
            row.advisor?.name || 'Unassigned',
            row.jobs_open,
            row.jobs_completed,
            row.jobs_total,
            rev.invoice_count,
            Number(rev.total),
          ]
        }),
      }
    }
    if (tab === 'sales' && sales) {
      return {
        title: `Revenue ${from} – ${to}`,
        filename: `gms-revenue-${from}-${to}.csv`,
        headers: ['Invoice', 'Date', 'Customer', 'Advisor', 'Total', 'Due'],
        rows: sales.rows.map((r) => [
          r.invoice_number,
          r.invoice_date || '',
          r.customer || '',
          r.advisor?.name || '',
          Number(r.total),
          Number(r.amount_due),
        ]),
      }
    }
    if (tab === 'customers' && customers) {
      return {
        title: `Customer Report ${from} – ${to}`,
        filename: `gms-customer-report-${from}-${to}.csv`,
        headers: [
          'Customer',
          'Phone',
          'Email',
          'Invoices',
          'Total',
          'Paid',
          'Due',
          'Last invoice',
          'Jobs in period',
          'Open jobs',
        ],
        rows: filteredCustomers.map((r) => [
          r.customer.name,
          r.customer.phone || '',
          r.customer.email || '',
          r.invoice_count,
          Number(r.total),
          Number(r.amount_paid),
          Number(r.amount_due),
          r.last_invoice_date || '',
          r.jobs_in_period,
          r.open_jobs,
        ]),
      }
    }
    if (tab === 'inventory' && valuation) {
      return {
        title: 'Inventory Valuation',
        filename: `gms-inventory-valuation-${new Date().toISOString().slice(0, 10)}.csv`,
        headers: ['SKU', 'Name', 'Branch', 'Qty on hand', 'Min stock', 'Avg unit cost', 'Valuation', 'Low stock'],
        rows: filteredInventory.map((r) => [
          r.sku,
          r.name,
          r.branch?.code || '',
          Number(r.qty_on_hand),
          Number(r.min_stock),
          Number(r.avg_unit_cost),
          Number(r.valuation),
          r.is_low ? 'Yes' : 'No',
        ]),
      }
    }
    if (tab === 'movements' && movements) {
      return {
        title: `Stock Movements ${from} – ${to}`,
        filename: `gms-stock-movements-${from}-${to}.csv`,
        headers: ['When', 'Type', 'SKU', 'Part', 'Branch', 'Qty', 'Balance'],
        rows: movements.rows.map((r) => [
          r.occurred_at || '',
          r.movement_type,
          r.part.sku,
          r.part.name,
          r.branch?.code || '',
          Number(r.qty),
          Number(r.balance_after),
        ]),
      }
    }
    return null
  }

  function exportExcel() {
    const payload = currentExportPayload()
    if (!payload) {
      setError('Load the report before exporting.')
      return
    }
    exportRowsAsExcel(payload.filename, payload.headers, payload.rows)
    setSuccess('Excel export downloaded.')
  }

  function exportPdf() {
    const payload = currentExportPayload()
    if (!payload) {
      setError('Load the report before exporting.')
      return
    }
    exportRowsAsPdf(payload.title, payload.headers, payload.rows)
    setSuccess('PDF export opened for printing.')
  }

  async function exportCsvServer() {
    const type =
      tab === 'inventory' ? 'valuation' : tab === 'mechanics' ? 'aging' : tab === 'customers' ? 'customers' : tab
    setExporting(true)
    try {
      await downloadCsv(`/staff/reports/export/${type}`, {
        token,
        tenant,
        branchId,
        query: { from, to },
      })
      setSuccess('Server CSV downloaded.')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  if (!canView) {
    return (
      <div>
        <PageHeader title="Reports" subtitle="Requires reports.view permission." />
        <Panel>
          <EmptyState title="Access denied" hint="Ask a tenant owner to grant report access." />
        </Panel>
      </div>
    )
  }

  const meta = pageMetaFor(tab)
  const exportDisabled = loading || exporting || !currentExportPayload()
  const totalValuation = Number(valuation?.totals.valuation ?? 0)

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Reports</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">{meta.eyebrow}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {meta.title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{meta.subtitle}</p>
            {tab === 'inventory' ? (
              <p className="mt-2 text-xs text-ink-muted">
                Related:{' '}
                <Link to="/parts" className="font-medium text-brand hover:underline">
                  Spare parts
                </Link>
                {' · '}
                <Link to="/stock" className="font-medium text-brand hover:underline">
                  Stock balances
                </Link>
                {' · '}
                <Link to="/reports?tab=movements" className="font-medium text-brand hover:underline">
                  Stock movements
                </Link>
                {' · '}
                <Link to="/stock/adjustments" className="font-medium text-brand hover:underline">
                  Adjustments
                </Link>
              </p>
            ) : null}
            {tab === 'customers' ? (
              <p className="mt-2 text-xs text-ink-muted">
                Related:{' '}
                <Link to="/customers" className="font-medium text-brand hover:underline">
                  Customers
                </Link>
                {' · '}
                <Link to="/customers/history" className="font-medium text-brand hover:underline">
                  Customer history
                </Link>
                {' · '}
                <Link to="/reports?tab=sales" className="font-medium text-brand hover:underline">
                  Revenue
                </Link>
                {' · '}
                <Link to="/invoices" className="font-medium text-brand hover:underline">
                  Invoices
                </Link>
              </p>
            ) : null}
            {tab === 'sales' ? (
              <p className="mt-2 text-xs text-ink-muted">
                Related:{' '}
                <Link to="/reports/pnl" className="font-medium text-brand hover:underline">
                  Profit &amp; Loss
                </Link>
                {' · '}
                <Link to="/reports?tab=customers" className="font-medium text-brand hover:underline">
                  Customer reports
                </Link>
                {' · '}
                <Link to="/invoices" className="font-medium text-brand hover:underline">
                  Invoices
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || exporting} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" variant="ghost" disabled={exportDisabled} onClick={() => void exportCsvServer()}>
              {exporting ? 'Exporting…' : 'Server CSV'}
            </Button>
            <Button type="button" variant="secondary" disabled={exportDisabled} onClick={exportExcel}>
              Export Excel
            </Button>
            <Button type="button" disabled={exportDisabled} onClick={exportPdf}>
              Export PDF
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['aging', 'Service / WO aging'],
            ['mechanics', 'Mechanic performance'],
            ['sales', 'Revenue'],
            ['customers', 'Customers'],
            ['inventory', 'Inventory value'],
            ['movements', 'Stock movements'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              tab === id ? 'bg-brand text-white' : 'border border-line bg-panel text-ink hover:bg-surface'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === 'sales' || tab === 'customers' || tab === 'movements' || tab === 'mechanics') && (
        <Panel>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="From">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
            <Button type="button" onClick={() => void load()} disabled={loading}>
              {loading ? 'Loading…' : 'Apply range'}
            </Button>
            {tab === 'mechanics' ? (
              <p className="pb-2 text-xs text-ink-muted">Date range applies to invoiced revenue columns.</p>
            ) : null}
            {tab === 'customers' ? (
              <Field label="Search customer">
                <Input
                  className="min-w-[200px]"
                  placeholder="Name, phone, or email"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                />
              </Field>
            ) : null}
          </div>
        </Panel>
      )}

      {tab === 'inventory' && (
        <Panel>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search SKU / part / branch">
              <Input
                className="min-w-[220px]"
                placeholder="e.g. OIL-5W30 or MAIN"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
              />
            </Field>
            <Field label="Stock status">
              <Select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              >
                <option value="all">All lines</option>
                <option value="low">Low stock only</option>
                <option value="ok">Healthy stock</option>
              </Select>
            </Field>
            <Field label="Sort by">
              <Select value={invSort} onChange={(e) => setInvSort(e.target.value as InventorySort)}>
                <option value="value_desc">Highest value</option>
                <option value="qty_desc">Highest qty</option>
                <option value="sku">SKU A–Z</option>
                <option value="name">Name A–Z</option>
              </Select>
            </Field>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setInvSearch('')
                setStockFilter('all')
                setInvSort('value_desc')
              }}
            >
              Clear filters
            </Button>
          </div>
        </Panel>
      )}

      {loading && !aging && !sales && !customers && !valuation && !movements ? (
        <Panel>
          <p className="text-sm text-ink-muted">Loading report…</p>
        </Panel>
      ) : null}

      {tab === 'aging' && aging && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Open jobs" value={String(aging.summary.open_total)} />
            <Stat label="Overdue" value={String(aging.summary.overdue)} />
            <Stat label="0–2 days" value={String(aging.summary.buckets['0_2'])} />
            <Stat label="3–7 days" value={String(aging.summary.buckets['3_7'])} />
            <Stat label="15+ days" value={String(aging.summary.buckets['15_plus'])} />
          </div>
          <Panel>
            {!aging.rows.length ? (
              <EmptyState title="No open work orders" />
            ) : (
              <Table headers={['WO', 'Age', 'Customer', 'Status', 'Promised']}>
                {aging.rows.map((r) => (
                  <tr key={r.uuid} className="border-b border-line/70">
                    <td className="px-3 py-2">
                      <Link className="font-semibold text-brand hover:underline" to={`/work-orders/${r.uuid}`}>
                        {r.wo_number}
                      </Link>
                      {r.is_overdue ? (
                        <Badge tone="danger" className="ml-2">
                          overdue
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{r.age_days}d</td>
                    <td className="px-3 py-2">{r.customer || '—'}</td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                    </td>
                    <td className="px-3 py-2">{when(r.promised_at)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      )}

      {tab === 'mechanics' && aging && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Advisors / mechanics" value={String(aging.advisor_productivity.length)} />
            <Stat
              label="Open jobs"
              value={String(aging.advisor_productivity.reduce((s, r) => s + r.jobs_open, 0))}
            />
            <Stat
              label="Completed jobs"
              value={String(aging.advisor_productivity.reduce((s, r) => s + r.jobs_completed, 0))}
            />
            <Stat
              label="Period revenue"
              value={money(sales?.by_advisor.reduce((s, a) => s + Number(a.total), 0) ?? 0)}
            />
          </div>
          <Panel>
            {!aging.advisor_productivity.length ? (
              <EmptyState
                title="No advisor / mechanic assignments"
                hint="Assign advisors on work orders to see performance here."
              />
            ) : (
              <Table headers={['Name', 'Open', 'Completed', 'Total jobs', 'Invoices', 'Revenue']}>
                {aging.advisor_productivity.map((row, i) => {
                  const rev = salesForAdvisor(row.advisor?.name)
                  return (
                    <tr key={row.advisor?.uuid || i} className="border-b border-line/70">
                      <td className="px-3 py-2 font-semibold">{row.advisor?.name || 'Unassigned'}</td>
                      <td className="px-3 py-2">{row.jobs_open}</td>
                      <td className="px-3 py-2">{row.jobs_completed}</td>
                      <td className="px-3 py-2">{row.jobs_total}</td>
                      <td className="px-3 py-2">{rev.invoice_count}</td>
                      <td className="px-3 py-2">{money(rev.total)}</td>
                    </tr>
                  )
                })}
              </Table>
            )}
          </Panel>
        </>
      )}

      {tab === 'customers' && customers && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Customers" value={String(filteredCustomers.length)} />
            <Stat label="Invoices" value={String(customers.totals.invoice_count)} />
            <Stat label="Billed" value={money(customers.totals.total)} />
            <Stat label="Collected" value={money(customers.totals.amount_paid)} />
            <Stat label="Open jobs" value={String(customers.totals.open_jobs)} />
          </div>
          <Panel className="overflow-x-auto p-0">
            <div className="border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold text-ink">Customers by spend</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Showing {customersPage.rows.length} of {customersPage.meta.total} customer
                {customersPage.meta.total === 1 ? '' : 's'} · {customers.from} → {customers.to}
              </p>
            </div>
            {!filteredCustomers.length ? (
              <div className="p-5">
                <EmptyState
                  title="No customer activity in range"
                  hint="Try a wider date range, or create invoices linked to customers."
                />
              </div>
            ) : (
              <>
                <Table
                  headers={[
                    'Customer',
                    'Invoices',
                    'Billed',
                    'Collected',
                    'Due',
                    'Last invoice',
                    'Jobs',
                    'Open',
                  ]}
                >
                  {customersPage.rows.map((r, i) => (
                    <tr key={r.customer.uuid || `row-${i}`} className="border-b border-line/70">
                      <td className="px-3 py-2.5">
                        {r.customer.uuid ? (
                          <Link
                            className="font-semibold text-brand hover:underline"
                            to={`/customers/history?customer=${encodeURIComponent(r.customer.uuid)}`}
                          >
                            {r.customer.name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-ink">{r.customer.name}</span>
                        )}
                        <p className="text-xs text-ink-muted">
                          {[r.customer.phone, r.customer.email].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{r.invoice_count}</td>
                      <td className="px-3 py-2.5 tabular-nums font-medium">{money(r.total)}</td>
                      <td className="px-3 py-2.5 tabular-nums">{money(r.amount_paid)}</td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {Number(r.amount_due) > 0 ? (
                          <span className="font-medium text-amber-700">{money(r.amount_due)}</span>
                        ) : (
                          money(r.amount_due)
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-ink-muted">{r.last_invoice_date || '—'}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.jobs_in_period}</td>
                      <td className="px-3 py-2.5">
                        {r.open_jobs > 0 ? <Badge tone="warn">{r.open_jobs}</Badge> : <span className="text-ink-muted">0</span>}
                      </td>
                    </tr>
                  ))}
                </Table>
                <div className="border-t border-line px-5 py-3">
                  <PaginationBar
                    page={customersPage.meta.current_page}
                    lastPage={customersPage.meta.last_page}
                    total={customersPage.meta.total}
                    perPage={customersPage.meta.per_page}
                    onPageChange={setCustomerPage}
                    disabled={loading}
                  />
                </div>
              </>
            )}
          </Panel>
        </>
      )}

      {tab === 'sales' && sales && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Invoices" value={String(sales.totals.invoice_count)} />
            <Stat label="Total revenue" value={money(sales.totals.total)} />
            <Stat label="Collected" value={money(sales.totals.amount_paid)} />
            <Stat label="Outstanding" value={money(sales.totals.amount_due)} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel>
              <h2 className="mb-3 font-display text-lg font-semibold">By branch</h2>
              {!sales.by_branch.length ? (
                <EmptyState title="No sales in range" />
              ) : (
                <Table headers={['Branch', 'Invoices', 'Total']}>
                  {sales.by_branch.map((b) => (
                    <tr key={b.branch_code} className="border-b border-line/70">
                      <td className="px-3 py-2">{b.branch_code}</td>
                      <td className="px-3 py-2">{b.invoice_count}</td>
                      <td className="px-3 py-2">{money(b.total)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
            <Panel>
              <h2 className="mb-3 font-display text-lg font-semibold">By advisor</h2>
              {!sales.by_advisor.length ? (
                <EmptyState title="No advisor split" />
              ) : (
                <Table headers={['Advisor', 'Invoices', 'Total']}>
                  {sales.by_advisor.map((a) => (
                    <tr key={a.advisor} className="border-b border-line/70">
                      <td className="px-3 py-2">{a.advisor}</td>
                      <td className="px-3 py-2">{a.invoice_count}</td>
                      <td className="px-3 py-2">{money(a.total)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>
          <Panel>
            <Table headers={['Invoice', 'Date', 'Customer', 'Advisor', 'Total', 'Due']}>
              {sales.rows.map((r) => (
                <tr key={r.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2 font-semibold">{r.invoice_number}</td>
                  <td className="px-3 py-2">{r.invoice_date || '—'}</td>
                  <td className="px-3 py-2">{r.customer || '—'}</td>
                  <td className="px-3 py-2">{r.advisor?.name || '—'}</td>
                  <td className="px-3 py-2">{money(r.total)}</td>
                  <td className="px-3 py-2">{money(r.amount_due)}</td>
                </tr>
              ))}
            </Table>
          </Panel>
        </>
      )}

      {tab === 'inventory' && valuation && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="SKU lines"
              value={String(inventoryFilterTotals.lineCount)}
              hint={
                inventoryFilterTotals.lineCount !== valuation.totals.line_count
                  ? `of ${valuation.totals.line_count} total`
                  : 'Matching filters'
              }
              tone="neutral"
            />
            <Kpi
              label="Qty on hand"
              value={qty(inventoryFilterTotals.qtyOnHand)}
              hint="Sum of filtered lines"
              tone="ok"
            />
            <Kpi
              label="Stock valuation"
              value={money(inventoryFilterTotals.valuationSum)}
              hint="Qty × avg unit cost"
              tone="brand"
            />
            <Kpi
              label="Low stock"
              value={String(inventoryFilterTotals.lowStock)}
              hint="At or below min stock"
              tone={inventoryFilterTotals.lowStock > 0 ? 'warn' : 'ok'}
            />
          </section>

          <Panel className="overflow-x-auto p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">Stock valuation by SKU</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Showing {inventoryPage.rows.length} of {inventoryPage.meta.total} line
                  {inventoryPage.meta.total === 1 ? '' : 's'}
                  {stockFilter !== 'all' || invSearch.trim()
                    ? ' (filtered — Excel/PDF export uses the same filter)'
                    : ''}
                </p>
              </div>
              {valuation.totals.low_stock_count > 0 ? (
                <Button type="button" variant="ghost" className="!text-xs" onClick={() => setStockFilter('low')}>
                  View {valuation.totals.low_stock_count} low-stock item
                  {valuation.totals.low_stock_count === 1 ? '' : 's'}
                </Button>
              ) : null}
            </div>

            {!filteredInventory.length ? (
              <div className="p-5">
                <EmptyState
                  title="No stock lines match"
                  hint={
                    valuation.rows.length === 0
                      ? 'Receive stock or adjust balances to populate valuation.'
                      : 'Try clearing search or stock status filters.'
                  }
                />
              </div>
            ) : (
              <>
                <Table headers={['SKU / part', 'Branch', 'Qty', 'Min', 'Avg cost', 'Value', 'Share', 'Status']}>
                  {inventoryPage.rows.map((r) => {
                    const share =
                      totalValuation > 0 ? (Number(r.valuation) / totalValuation) * 100 : 0
                    return (
                      <tr key={`${r.part_uuid}-${r.branch?.uuid || 'x'}`} className="border-b border-line/70">
                        <td className="px-3 py-2.5">
                          <Link className="font-semibold text-brand hover:underline" to="/parts" title={`Open parts catalog · ${r.sku}`}>
                            {r.sku}
                          </Link>
                          <p className="text-xs text-ink-muted">{r.name}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-ink">{r.branch?.code || '—'}</p>
                          {r.branch?.name ? (
                            <p className="text-xs text-ink-muted">{r.branch.name}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">{qty(r.qty_on_hand)}</td>
                        <td className="px-3 py-2.5 tabular-nums text-ink-muted">{qty(r.min_stock)}</td>
                        <td className="px-3 py-2.5 tabular-nums">{money(r.avg_unit_cost)}</td>
                        <td className="px-3 py-2.5 tabular-nums font-semibold text-ink">{money(r.valuation)}</td>
                        <td className="px-3 py-2.5">
                          <div className="min-w-[72px]">
                            <p className="tabular-nums text-xs text-ink-muted">{share.toFixed(1)}%</p>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface">
                              <div
                                className="h-full rounded-full bg-brand/80"
                                style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {r.is_low ? (
                            <Badge tone="danger">Low stock</Badge>
                          ) : (
                            <Badge tone="ok">OK</Badge>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </Table>
                <div className="border-t border-line px-5 py-3">
                  <PaginationBar
                    page={inventoryPage.meta.current_page}
                    lastPage={inventoryPage.meta.last_page}
                    total={inventoryPage.meta.total}
                    perPage={inventoryPage.meta.per_page}
                    onPageChange={setInvPage}
                    disabled={loading}
                  />
                </div>
              </>
            )}
          </Panel>
        </>
      )}

      {tab === 'movements' && movements && (
        <>
          <div className="flex flex-wrap gap-2">
            {movements.by_type.map((t) => (
              <div key={t.movement_type} className="rounded-xl border border-line bg-panel px-3 py-2 text-sm">
                <span className="font-semibold">{statusLabel(t.movement_type)}</span>
                <span className="ml-2 text-ink-muted">
                  {t.count} · qty {qty(t.qty_net)}
                </span>
              </div>
            ))}
          </div>
          <Panel>
            {!movements.rows.length ? (
              <EmptyState title="No movements in range" />
            ) : (
              <Table headers={['When', 'Type', 'Part', 'Branch', 'Qty', 'Balance']}>
                {movements.rows.map((r) => (
                  <tr key={r.uuid} className="border-b border-line/70">
                    <td className="px-3 py-2">{when(r.occurred_at)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone(r.movement_type)}>{statusLabel(r.movement_type)}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold">{r.part.sku}</p>
                      <p className="text-xs text-ink-muted">{r.part.name}</p>
                    </td>
                    <td className="px-3 py-2">{r.branch?.code || '—'}</td>
                    <td className="px-3 py-2">{qty(r.qty)}</td>
                    <td className="px-3 py-2">{qty(r.balance_after)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Panel>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold text-ink">{value}</p>
    </Panel>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'neutral' | 'ok' | 'warn' | 'brand'
}) {
  const accent =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'brand'
          ? 'border-l-brand'
          : 'border-l-slate-300'

  return (
    <Panel className={`border-l-4 ${accent}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </Panel>
  )
}
