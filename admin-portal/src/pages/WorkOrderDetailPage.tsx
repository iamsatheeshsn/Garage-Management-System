import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Part } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { money, qty, statusLabel, when } from '../lib/format'

type WoLine = {
  uuid: string
  line_type: string
  description: string
  qty: number | string
  unit_price: number | string
  tax_amount?: number | string
  line_total: number | string
}

type WorkflowSnapshot = {
  work_order: {
    uuid: string
    wo_number: string
    status: string
    priority: string
    complaint?: string | null
    advisor_notes?: string | null
    customer_notes?: string | null
    odometer_in?: number | string | null
    promised_at?: string | null
    checked_in_at?: string | null
    inspection_notes?: string | null
    inspection_completed_at?: string | null
    service_started_at?: string | null
    qa_notes?: string | null
    ready_at?: string | null
    delivered_at?: string | null
    payment_status?: string | null
    lines_total?: number | string
    customer?: { uuid: string; display_name: string; phone?: string | null } | null
    vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
    lines?: WoLine[] | null
    inspections?: { label: string; result: string; notes?: string | null }[] | null
  }
  stage: { code: string; label: string; description: string }
  pipeline: { code: string; label: string; description: string }[]
  available_actions: { code: string; label: string }[]
  status_history?: { from_status?: string | null; to_status: string; note?: string | null; created_at?: string | null }[]
}

type ChecklistItem = { label: string; result: 'ok' | 'fail' | 'na'; notes: string }

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { label: 'General condition', result: 'ok', notes: '' },
  { label: 'Brakes & safety', result: 'ok', notes: '' },
  { label: 'Lights & electrics', result: 'ok', notes: '' },
  { label: 'Fluids & leaks', result: 'ok', notes: '' },
]

const LOCKED_LINE_STATUSES = new Set(['invoiced', 'partially_paid', 'paid', 'closed', 'cancelled', 'void', 'delivered'])

export function WorkOrderDetailPage() {
  const { uuid = '' } = useParams()
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('work_orders.manage')
  const canQc = hasPermission('work_orders.qc', 'work_orders.manage')
  const canInvoice = hasPermission('invoices.post', 'work_orders.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [snap, setSnap] = useState<WorkflowSnapshot | null>(null)
  const [parts, setParts] = useState<Part[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [inspectionNotes, setInspectionNotes] = useState('')
  const [qaNotes, setQaNotes] = useState('')
  const [advisorNotes, setAdvisorNotes] = useState('')
  const [complaint, setComplaint] = useState('')
  const [checklist, setChecklist] = useState<ChecklistItem[]>(DEFAULT_CHECKLIST)
  const [inspectOpen, setInspectOpen] = useState(false)
  const [issueOpen, setIssueOpen] = useState(false)
  const [issueForm, setIssueForm] = useState({ part_uuid: '', qty: '1', unit_price: '0' })
  const [pendingAction, setPendingAction] = useState<{ code: string; label: string } | null>(null)
  const [lastInvoice, setLastInvoice] = useState<{ uuid: string; invoice_number: string } | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [lineForm, setLineForm] = useState({
    description: '',
    qty: '1',
    unit_price: '0',
    tax_amount: '0',
    line_type: 'service',
  })

  const load = useCallback(async () => {
    if (!uuid) return
    setLoading(true)
    try {
      const data = await apiRef.current.get<WorkflowSnapshot>(`/staff/workflow/work-orders/${uuid}`)
      setSnap(data)
      setInspectionNotes(data.work_order.inspection_notes || '')
      setQaNotes(data.work_order.qa_notes || '')
      setAdvisorNotes(data.work_order.advisor_notes || '')
      setComplaint(data.work_order.complaint || '')
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load work order')
      setSnap(null)
    } finally {
      setLoading(false)
    }
  }, [uuid])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Part[]>('/staff/parts', { per_page: 100, status: 'active' })
        setParts(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional */
      }
    })()
  }, [])

  const wo = snap?.work_order
  const linesLocked = wo ? LOCKED_LINE_STATUSES.has(wo.status) : true
  const linesTotal = useMemo(() => {
    if (!wo) return 0
    if (wo.lines_total != null) return Number(wo.lines_total)
    return (wo.lines || []).reduce((s, l) => s + Number(l.line_total || 0), 0)
  }, [wo])

  const pipelineIndex = useMemo(() => {
    if (!snap) return -1
    return snap.pipeline.findIndex((p) => p.code === snap.stage.code)
  }, [snap])

  async function runAction(code: string, payload: Record<string, unknown> = {}) {
    setBusy(true)
    try {
      const res = await api.post<WorkflowSnapshot | { invoice?: { uuid: string; invoice_number: string }; workflow?: WorkflowSnapshot }>(
        `/staff/workflow/work-orders/${uuid}/actions/${code}`,
        payload,
      )
      if (res && typeof res === 'object' && 'invoice' in res && res.invoice) {
        setLastInvoice({ uuid: res.invoice.uuid, invoice_number: res.invoice.invoice_number })
        setSuccess(`Invoice ${res.invoice.invoice_number} created.`)
        if (res.workflow) {
          setSnap(res.workflow)
          setInspectionNotes(res.workflow.work_order.inspection_notes || '')
          setQaNotes(res.workflow.work_order.qa_notes || '')
        } else {
          await load()
        }
      } else {
        setSnap(res as WorkflowSnapshot)
        const next = res as WorkflowSnapshot
        setInspectionNotes(next.work_order.inspection_notes || '')
        setQaNotes(next.work_order.qa_notes || '')
        setAdvisorNotes(next.work_order.advisor_notes || '')
        setComplaint(next.work_order.complaint || '')
        setSuccess('Workflow updated.')
      }
      setError(null)
      setInspectOpen(false)
      setIssueOpen(false)
      setPendingAction(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  function onActionClick(code: string, label: string) {
    if (code === 'complete_inspection') {
      setChecklist(DEFAULT_CHECKLIST.map((c) => ({ ...c })))
      setInspectOpen(true)
      return
    }
    if (code === 'issue_part') {
      setIssueForm({ part_uuid: '', qty: '1', unit_price: '0' })
      setFieldErrors({})
      setIssueOpen(true)
      return
    }
    if (code === 'fail_qa' || code === 'close' || code === 'deliver') {
      setPendingAction({ code, label })
      return
    }
    if (code === 'pass_qa' || code === 'fail_qa') {
      void runAction(code, { qa_notes: qaNotes })
      return
    }
    if (code === 'approve_estimate') {
      void runAction(code, { request_parts: false, start_service: false })
      return
    }
    void runAction(code)
  }

  async function submitInspection(e: FormEvent) {
    e.preventDefault()
    await runAction('complete_inspection', {
      inspection_notes: inspectionNotes,
      complaint: complaint || undefined,
      needs_estimate: true,
      checklist: checklist.map((c) => ({
        label: c.label,
        result: c.result,
        notes: c.notes || null,
      })),
    })
  }

  async function submitIssue(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      part_uuid: [required(issueForm.part_uuid, 'Part')],
      qty: [
        required(issueForm.qty, 'Qty'),
        positiveNumber(issueForm.qty, 'Qty'),
        Number(issueForm.qty) <= 0 ? 'Qty must be greater than zero.' : null,
      ],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    await runAction('issue_part', {
      part_uuid: issueForm.part_uuid,
      qty: Number(issueForm.qty),
      unit_price: Number(issueForm.unit_price) || 0,
    })
  }

  async function saveNotes() {
    if (!canManage || !wo) return
    setBusy(true)
    try {
      await api.put(`/staff/work-orders/${uuid}`, {
        complaint: complaint || null,
        advisor_notes: advisorNotes || null,
      })
      setSuccess('Job notes saved.')
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save notes')
    } finally {
      setBusy(false)
    }
  }

  async function addLine(e: FormEvent) {
    e.preventDefault()
    if (!snap || !canManage || linesLocked) return
    const errs = collectErrors({
      description: [required(lineForm.description, 'Description')],
      qty: [required(lineForm.qty, 'Qty'), positiveNumber(lineForm.qty, 'Qty')],
      unit_price: [positiveNumber(lineForm.unit_price, 'Unit price')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const existing = (snap.work_order.lines || []).map((l) => ({
      line_type: l.line_type,
      description: l.description,
      qty: Number(l.qty),
      unit_price: Number(l.unit_price),
      tax_amount: Number(l.tax_amount || 0),
      is_billable: true,
    }))
    existing.push({
      line_type: lineForm.line_type,
      description: lineForm.description.trim(),
      qty: Number(lineForm.qty),
      unit_price: Number(lineForm.unit_price),
      tax_amount: Number(lineForm.tax_amount) || 0,
      is_billable: true,
    })
    try {
      await api.put(`/staff/work-orders/${uuid}/lines`, { lines: existing })
      setLineForm({ description: '', qty: '1', unit_price: '0', tax_amount: '0', line_type: 'service' })
      setFieldErrors({})
      setSuccess('Line added.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save lines')
    } finally {
      setBusy(false)
    }
  }

  async function removeLine(lineUuid: string) {
    if (!snap || !canManage || linesLocked) return
    setBusy(true)
    const remaining = (snap.work_order.lines || [])
      .filter((l) => l.uuid !== lineUuid)
      .map((l) => ({
        line_type: l.line_type,
        description: l.description,
        qty: Number(l.qty),
        unit_price: Number(l.unit_price),
        tax_amount: Number(l.tax_amount || 0),
        is_billable: true,
      }))
    try {
      await api.put(`/staff/work-orders/${uuid}/lines`, { lines: remaining })
      setSuccess('Line removed.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update lines')
    } finally {
      setBusy(false)
    }
  }

  const visibleActions = (snap?.available_actions || []).filter((a) => {
    if (a.code === 'create_invoice') return canInvoice
    if (a.code === 'pass_qa' || a.code === 'fail_qa') return canQc
    return canManage || canQc
  })

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Workshop</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              {wo ? <Badge tone={statusTone(wo.status)}>{statusLabel(wo.status)}</Badge> : null}
              {snap ? <Badge tone="neutral">{snap.stage.label}</Badge> : null}
              {wo?.priority ? <Badge tone={wo.priority === 'high' || wo.priority === 'urgent' ? 'warn' : 'neutral'}>{wo.priority}</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {wo?.wo_number || (loading ? 'Loading…' : 'Work order')}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {wo
                ? `${wo.customer?.display_name || 'Customer'} · ${wo.vehicle?.plate_no || 'Vehicle'}${
                    wo.vehicle?.make || wo.vehicle?.model
                      ? ` · ${[wo.vehicle.make, wo.vehicle.model].filter(Boolean).join(' ')}`
                      : ''
                  }`
                : 'Job card detail — inspection, lines, parts, QA, and billing on one screen.'}
            </p>
            {snap ? <p className="mt-1 text-xs text-ink-muted">{snap.stage.description}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/work-orders">
              <Button type="button" variant="ghost">
                All work orders
              </Button>
            </Link>
            <Link to="/garage-workflow">
              <Button type="button" variant="ghost">
                Workflow board
              </Button>
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
          </div>
        </div>

        {snap?.pipeline?.length ? (
          <div className="mt-5 overflow-x-auto border-t border-line pt-4">
            <div className="flex min-w-max gap-1.5">
              {snap.pipeline.map((stage, i) => {
                const active = i === pipelineIndex
                const done = pipelineIndex >= 0 && i < pipelineIndex
                return (
                  <div
                    key={stage.code}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
                      active
                        ? 'border-brand bg-brand text-white'
                        : done
                          ? 'border-emerald-200 bg-emerald-50 text-ok'
                          : 'border-line bg-white text-ink-muted'
                    }`}
                    title={stage.description}
                  >
                    {stage.label}
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />
      {lastInvoice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-ok">
          Invoice <span className="font-semibold">{lastInvoice.invoice_number}</span> ready.{' '}
          <Link to="/invoices" className="font-semibold underline">
            Open invoices
          </Link>
        </div>
      ) : null}

      {!wo && !loading ? (
        <Panel>
          <div className="px-2 py-10 text-center">
            <p className="font-display text-lg font-semibold">Work order not found</p>
            <p className="mt-1 text-sm text-ink-muted">Check the link or return to the work orders list.</p>
            <Link to="/work-orders">
              <Button type="button" className="mt-4">
                Back to work orders
              </Button>
            </Link>
          </div>
        </Panel>
      ) : null}

      {wo && snap ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Stage" value={snap.stage.label} hint={statusLabel(wo.status)} />
            <Kpi label="Lines total" value={money(linesTotal)} hint={`${wo.lines?.length || 0} line(s)`} tone="ok" />
            <Kpi
              label="Promised"
              value={wo.promised_at ? when(wo.promised_at) : '—'}
              hint={wo.checked_in_at ? `In ${when(wo.checked_in_at)}` : 'Check-in pending'}
            />
            <Kpi
              label="Payment"
              value={wo.payment_status ? statusLabel(wo.payment_status) : '—'}
              hint={wo.customer?.phone || 'No phone on file'}
              tone="warn"
            />
          </section>

          <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
            <div className="space-y-4">
              <Panel>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Job details</h2>
                    <p className="text-sm text-ink-muted">Complaint, notes, and vehicle context</p>
                  </div>
                  {canManage ? (
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => void saveNotes()}>
                      Save notes
                    </Button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-surface/50 p-3 text-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Customer</p>
                    <p className="mt-1 font-semibold">{wo.customer?.display_name || '—'}</p>
                    <p className="text-ink-muted">{wo.customer?.phone || '—'}</p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface/50 p-3 text-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Vehicle</p>
                    <p className="mt-1 font-semibold">{wo.vehicle?.plate_no || '—'}</p>
                    <p className="text-ink-muted">
                      {[wo.vehicle?.make, wo.vehicle?.model].filter(Boolean).join(' ') || '—'}
                      {wo.odometer_in != null ? ` · ${wo.odometer_in} km` : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  <Field label="Complaint">
                    <TextArea
                      rows={3}
                      disabled={!canManage || busy}
                      value={complaint}
                      onChange={(e) => setComplaint(e.target.value)}
                    />
                  </Field>
                  <Field label="Advisor notes">
                    <TextArea
                      rows={2}
                      disabled={!canManage || busy}
                      value={advisorNotes}
                      onChange={(e) => setAdvisorNotes(e.target.value)}
                    />
                  </Field>
                </div>
              </Panel>

              <Panel className="!p-0 overflow-hidden">
                <div className="border-b border-line px-5 py-4">
                  <h2 className="font-display text-lg font-semibold">Job lines</h2>
                  <p className="text-sm text-ink-muted">Services, labor, and parts billed on this job</p>
                </div>
                {(wo.lines || []).length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">No lines yet. Add service or parts below.</p>
                ) : (
                  <Table headers={['Type', 'Description', 'Qty', 'Price', 'Total', '']}>
                    {(wo.lines || []).map((l) => (
                      <tr key={l.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                        <td className="px-3 py-3 text-sm capitalize text-ink-muted">{l.line_type}</td>
                        <td className="px-3 py-3 text-sm font-medium">{l.description}</td>
                        <td className="px-3 py-3 text-sm">{qty(l.qty)}</td>
                        <td className="px-3 py-3 text-sm">{money(l.unit_price)}</td>
                        <td className="px-3 py-3 text-sm font-semibold">{money(l.line_total)}</td>
                        <td className="px-3 py-3">
                          {canManage && !linesLocked ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2 !py-1 !text-xs"
                              disabled={busy}
                              onClick={() => void removeLine(l.uuid)}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
                {canManage && !linesLocked ? (
                  <form className="grid gap-3 border-t border-line p-5 md:grid-cols-6" onSubmit={(e) => void addLine(e)} noValidate>
                    <Field label="Type">
                      <Select
                        disabled={busy}
                        value={lineForm.line_type}
                        onChange={(e) => setLineForm({ ...lineForm, line_type: e.target.value })}
                      >
                        <option value="service">Service</option>
                        <option value="part">Part</option>
                        <option value="labor">Labor</option>
                        <option value="other">Other</option>
                      </Select>
                    </Field>
                    <div className="md:col-span-2">
                      <Field label="Description" required error={fieldErrors.description}>
                        <Input
                          disabled={busy}
                          invalid={Boolean(fieldErrors.description)}
                          value={lineForm.description}
                          onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label="Qty" required error={fieldErrors.qty}>
                      <Input
                        type="number"
                        step="0.001"
                        disabled={busy}
                        invalid={Boolean(fieldErrors.qty)}
                        value={lineForm.qty}
                        onChange={(e) => setLineForm({ ...lineForm, qty: e.target.value })}
                      />
                    </Field>
                    <Field label="Unit price" error={fieldErrors.unit_price}>
                      <Input
                        type="number"
                        step="0.01"
                        disabled={busy}
                        invalid={Boolean(fieldErrors.unit_price)}
                        value={lineForm.unit_price}
                        onChange={(e) => setLineForm({ ...lineForm, unit_price: e.target.value })}
                      />
                    </Field>
                    <Field label="Tax">
                      <Input
                        type="number"
                        step="0.01"
                        disabled={busy}
                        value={lineForm.tax_amount}
                        onChange={(e) => setLineForm({ ...lineForm, tax_amount: e.target.value })}
                      />
                    </Field>
                    <div className="flex items-end justify-end md:col-span-6">
                      <Button type="submit" disabled={busy}>
                        {busy ? 'Saving…' : 'Add line'}
                      </Button>
                    </div>
                  </form>
                ) : linesLocked ? (
                  <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">
                    Lines are locked in {statusLabel(wo.status)} status.
                  </p>
                ) : null}
              </Panel>

              {(wo.inspections || []).length > 0 ? (
                <Panel>
                  <h2 className="mb-3 font-display text-lg font-semibold">Inspection checklist</h2>
                  <ul className="space-y-2">
                    {wo.inspections!.map((i, idx) => (
                      <li
                        key={`${i.label}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium">{i.label}</p>
                          {i.notes ? <p className="text-xs text-ink-muted">{i.notes}</p> : null}
                        </div>
                        <Badge tone={i.result === 'ok' ? 'ok' : i.result === 'fail' ? 'danger' : 'warn'}>
                          {i.result}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  {wo.inspection_notes ? (
                    <p className="mt-3 whitespace-pre-wrap rounded-xl bg-surface px-3 py-2 text-sm text-ink-muted">
                      {wo.inspection_notes}
                    </p>
                  ) : null}
                </Panel>
              ) : null}

              {(snap.status_history || []).length > 0 ? (
                <Panel>
                  <h2 className="mb-3 font-display text-lg font-semibold">Status history</h2>
                  <ul className="space-y-2">
                    {snap.status_history!.map((h, idx) => (
                      <li key={idx} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/70 py-2 text-sm last:border-0">
                        <div>
                          <p className="font-medium">
                            {h.from_status ? `${statusLabel(h.from_status)} → ` : ''}
                            {statusLabel(h.to_status)}
                          </p>
                          {h.note ? <p className="text-xs text-ink-muted">{h.note}</p> : null}
                        </div>
                        <span className="text-xs text-ink-muted">{when(h.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ) : null}
            </div>

            <div className="space-y-4">
              <Panel>
                <h2 className="mb-1 font-display text-lg font-semibold">Workflow actions</h2>
                <p className="mb-4 text-sm text-ink-muted">Advance this job through the garage pipeline</p>
                <div className="space-y-2">
                  {visibleActions.length === 0 ? (
                    <p className="text-sm text-ink-muted">No actions available for this status or your role.</p>
                  ) : (
                    visibleActions.map((a) => (
                      <Button
                        key={a.code}
                        type="button"
                        className="w-full"
                        variant={a.code.includes('fail') || a.code === 'close' ? 'danger' : 'primary'}
                        disabled={busy}
                        onClick={() => onActionClick(a.code, a.label)}
                      >
                        {a.label}
                      </Button>
                    ))
                  )}
                </div>
              </Panel>

              {wo.status === 'inspection' || wo.status === 'checked_in' || wo.status === 'draft' ? (
                <Panel>
                  <Field label="Inspection notes">
                    <TextArea rows={4} disabled={busy} value={inspectionNotes} onChange={(e) => setInspectionNotes(e.target.value)} />
                  </Field>
                </Panel>
              ) : null}

              {wo.status === 'qc' ? (
                <Panel>
                  <Field label="QA notes">
                    <TextArea rows={3} disabled={busy} value={qaNotes} onChange={(e) => setQaNotes(e.target.value)} />
                  </Field>
                </Panel>
              ) : null}

              <Panel>
                <h3 className="mb-2 text-sm font-semibold text-ink">Timeline</h3>
                <dl className="space-y-2 text-sm">
                  <Row label="Checked in" value={when(wo.checked_in_at)} />
                  <Row label="Inspection done" value={when(wo.inspection_completed_at)} />
                  <Row label="Service started" value={when(wo.service_started_at)} />
                  <Row label="Ready" value={when(wo.ready_at)} />
                  <Row label="Delivered" value={when(wo.delivered_at)} />
                </dl>
              </Panel>
            </div>
          </div>
        </>
      ) : null}

      <Modal
        open={inspectOpen}
        title="Complete inspection"
        onClose={() => {
          if (busy) return
          setInspectOpen(false)
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void submitInspection(e)}>
          <Field label="Inspection notes">
            <TextArea rows={3} disabled={busy} value={inspectionNotes} onChange={(e) => setInspectionNotes(e.target.value)} />
          </Field>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Checklist</p>
            {checklist.map((item, i) => (
              <div key={item.label} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <p className="text-sm font-medium">{item.label}</p>
                </div>
                <div className="sm:col-span-3">
                  <Select
                    disabled={busy}
                    value={item.result}
                    onChange={(e) => {
                      const next = [...checklist]
                      next[i] = { ...next[i], result: e.target.value as ChecklistItem['result'] }
                      setChecklist(next)
                    }}
                  >
                    <option value="ok">OK</option>
                    <option value="fail">Fail</option>
                    <option value="na">N/A</option>
                  </Select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    disabled={busy}
                    placeholder="Notes"
                    value={item.notes}
                    onChange={(e) => {
                      const next = [...checklist]
                      next[i] = { ...next[i], notes: e.target.value }
                      setChecklist(next)
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setInspectOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Complete inspection'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={issueOpen}
        title="Issue part to job"
        onClose={() => {
          if (busy) return
          setIssueOpen(false)
        }}
      >
        <form className="space-y-3" onSubmit={(e) => void submitIssue(e)} noValidate>
          <Field label="Part" required error={fieldErrors.part_uuid}>
            <Select
              disabled={busy}
              invalid={Boolean(fieldErrors.part_uuid)}
              value={issueForm.part_uuid}
              onChange={(e) => {
                const part = parts.find((p) => p.uuid === e.target.value)
                setIssueForm({
                  ...issueForm,
                  part_uuid: e.target.value,
                  unit_price: part ? String(part.default_sell_price ?? '0') : issueForm.unit_price,
                })
              }}
            >
              <option value="">Select…</option>
              {parts.map((p) => (
                <option key={p.uuid} value={p.uuid}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Qty" required error={fieldErrors.qty}>
            <Input
              type="number"
              step="0.001"
              disabled={busy}
              invalid={Boolean(fieldErrors.qty)}
              value={issueForm.qty}
              onChange={(e) => setIssueForm({ ...issueForm, qty: e.target.value })}
            />
          </Field>
          <Field label="Unit price">
            <Input
              type="number"
              step="0.01"
              disabled={busy}
              value={issueForm.unit_price}
              onChange={(e) => setIssueForm({ ...issueForm, unit_price: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setIssueOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Issuing…' : 'Issue part'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction ? `${pendingAction.label}?` : 'Confirm'}
        message={
          pendingAction?.code === 'fail_qa'
            ? 'Mark QA as failed and send this job back for rework.'
            : pendingAction?.code === 'close'
              ? 'Close this work order permanently for the register.'
              : `Confirm “${pendingAction?.label || ''}” for ${wo?.wo_number || 'this job'}.`
        }
        confirmLabel={pendingAction?.label || 'Confirm'}
        busy={busy}
        onClose={() => setPendingAction(null)}
        onConfirm={() => {
          if (!pendingAction) return
          const payload =
            pendingAction.code === 'pass_qa' || pendingAction.code === 'fail_qa'
              ? { qa_notes: qaNotes }
              : {}
          void runAction(pendingAction.code, payload)
        }}
      />
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5 last:border-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium text-ink">{value || '—'}</dd>
    </div>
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
  hint: string
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white'
        : 'border-line bg-panel'
  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
