import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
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
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { statusLabel, when } from '../lib/format'

type WorkflowAction = { code: string; label: string }

type WorkflowCard = {
  type: 'appointment' | 'work_order'
  uuid: string
  title: string
  subtitle?: string | null
  status: string
  wo_number?: string
  scheduled_start?: string
  notes?: string | null
  complaint?: string | null
  priority?: string | null
  promised_at?: string | null
  is_overdue?: boolean
  stage?: string
  customer?: { uuid: string; display_name: string; phone?: string | null } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  actions?: WorkflowAction[]
}

type WorkflowStageCol = {
  code: string
  label: string
  description: string
  count: number
  cards: WorkflowCard[]
}

type BoardPayload = {
  stages: WorkflowStageCol[]
  summary?: {
    total: number
    appointments: number
    in_shop: number
    billing: number
    delivery: number
  }
  pipeline?: { code: string; label: string; description: string }[]
  generated_at?: string
}

type PendingAction = {
  card: WorkflowCard
  action: WorkflowAction
}

const PIPELINE_HINT = ['Appointments', 'Inspection', 'Work order', 'Parts', 'Service', 'QA', 'Billing', 'Delivery']

const ACTIONS_NEEDING_FORM = new Set(['complete_inspection', 'pass_qa', 'fail_qa', 'check_in'])

export function WorkflowBoardPage({
  variant = 'service-progress',
}: {
  variant?: 'garage-workflow' | 'service-progress' | 'vehicle-inspection'
}) {
  const isGarage = variant === 'garage-workflow'
  const isInspection = variant === 'vehicle-inspection'
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { tenant, hasPermission } = useAuth()
  const canManage = hasPermission('work_orders.manage') || hasPermission('appointments.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [stages, setStages] = useState<WorkflowStageCol[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    appointments: 0,
    in_shop: 0,
    billing: 0,
    delivery: 0,
  })
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [stageFilter, setStageFilter] = useState(() => (isInspection ? 'inspection' : ''))
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formAction, setFormAction] = useState<PendingAction | null>(null)
  const [inspectionNotes, setInspectionNotes] = useState('')
  const [needsEstimate, setNeedsEstimate] = useState(true)
  const [qaNotes, setQaNotes] = useState('')
  const [checkInComplaint, setCheckInComplaint] = useState('')
  const [odometerIn, setOdometerIn] = useState('')

  useEffect(() => {
    setStageFilter(isInspection ? 'inspection' : '')
    setQDraft('')
    setQ('')
  }, [variant, isInspection])

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim().toLowerCase()), 300)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRef.current.get<BoardPayload>('/staff/workflow/board')
      setStages(Array.isArray(data.stages) ? data.stages : [])
      setSummary({
        total: data.summary?.total ?? 0,
        appointments: data.summary?.appointments ?? 0,
        in_shop: data.summary?.in_shop ?? 0,
        billing: data.summary?.billing ?? 0,
        delivery: data.summary?.delivery ?? 0,
      })
      setGeneratedAt(data.generated_at || null)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load workflow board')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const visibleStages = useMemo(() => {
    const allowedCodes = isInspection
      ? new Set(['appointments', 'inspection'])
      : isGarage
        ? null
        : new Set(['inspection', 'work_order', 'parts', 'service', 'qa', 'billing', 'delivery'])

    return stages
      .filter((s) => {
        if (allowedCodes && !allowedCodes.has(s.code)) return false
        if (stageFilter && s.code !== stageFilter) return false
        return true
      })
      .map((s) => ({
        ...s,
        cards: s.cards.filter((c) => {
          if (!q) return true
          const hay = [
            c.title,
            c.subtitle,
            c.wo_number,
            c.status,
            c.complaint,
            c.notes,
            c.customer?.display_name,
            c.customer?.phone,
            c.vehicle?.plate_no,
            c.vehicle?.make,
            c.vehicle?.model,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          return hay.includes(q)
        }),
      }))
  }, [stages, stageFilter, q, isInspection, isGarage])

  const pageMeta = isInspection
    ? {
        badge: 'Intake',
        title: 'Vehicle inspection',
        description:
          'Intake diagnosis and checklists — confirm arrivals, start inspection, and move vehicles into the work-order plan.',
        siblingTo: '/service-progress',
        siblingLabel: 'Service progress',
      }
    : isGarage
      ? {
          badge: 'Floor pipeline',
          title: 'Garage workflow',
          description:
            'Appointments → Inspection → Work order → Parts → Service → QA → Billing → Delivery — the full shop-floor pipeline on one board.',
          siblingTo: '/service-progress',
          siblingLabel: 'Service progress',
        }
      : {
          badge: 'In shop',
          title: 'Service progress',
          description:
            'Live in-shop progress from inspection through delivery — advance repairs, QA, billing, and handover without leaving the board.',
          siblingTo: '/garage-workflow',
          siblingLabel: 'Garage workflow',
        }

  function openAction(card: WorkflowCard, action: WorkflowAction) {
    if (ACTIONS_NEEDING_FORM.has(action.code)) {
      setFormAction({ card, action })
      setInspectionNotes('')
      setNeedsEstimate(true)
      setQaNotes('')
      setCheckInComplaint(card.notes || card.complaint || '')
      setOdometerIn('')
      setFormOpen(true)
      return
    }
    setPending({ card, action })
  }

  async function executeAction(card: WorkflowCard, action: WorkflowAction, payload: Record<string, unknown> = {}) {
    const key = `${card.type}:${card.uuid}:${action.code}`
    setBusy(key)
    try {
      if (card.type === 'appointment') {
        if (action.code === 'confirm') {
          await api.post(`/staff/appointments/${card.uuid}/confirm`)
          setSuccess(`Appointment confirmed for ${card.title}.`)
        } else if (action.code === 'check_in') {
          const res = await api.post<{
            appointment: { status: string }
            work_order?: { wo_number?: string }
          }>(`/staff/appointments/${card.uuid}/check-in`, payload)
          setSuccess(
            res.work_order?.wo_number
              ? `Checked in — job card ${res.work_order.wo_number} created.`
              : `Checked in ${card.subtitle || card.title}.`,
          )
        } else {
          throw new Error('Unknown appointment action')
        }
      } else {
        const res = await api.post<{
          work_order?: { wo_number?: string; status?: string }
          invoice?: { invoice_number?: string }
        }>(`/staff/workflow/work-orders/${card.uuid}/actions/${action.code}`, payload)

        if (res.invoice?.invoice_number) {
          setSuccess(`Invoice ${res.invoice.invoice_number} created for ${card.wo_number || card.title}.`)
        } else {
          setSuccess(`${action.label} — ${card.wo_number || card.title} updated.`)
        }
      }
      setPending(null)
      setFormOpen(false)
      setFormAction(null)
      await load()
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault()
    if (!formAction) return
    const { card, action } = formAction
    if (action.code === 'complete_inspection') {
      await executeAction(card, action, {
        inspection_notes: inspectionNotes.trim() || null,
        needs_estimate: needsEstimate,
      })
      return
    }
    if (action.code === 'pass_qa' || action.code === 'fail_qa') {
      await executeAction(card, action, { qa_notes: qaNotes.trim() || null })
      return
    }
    if (action.code === 'check_in') {
      await executeAction(card, action, {
        complaint: checkInComplaint.trim() || null,
        odometer_in: odometerIn !== '' ? Number(odometerIn) : null,
      })
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Workshop</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">{pageMeta.badge}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {pageMeta.title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{pageMeta.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || Boolean(busy)} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to={pageMeta.siblingTo}>
              <Button type="button" variant="ghost">
                {pageMeta.siblingLabel}
              </Button>
            </Link>
            {!isInspection ? (
              <Link to="/vehicle-inspection">
                <Button type="button" variant="ghost">
                  Inspection
                </Button>
              </Link>
            ) : (
              <Link to="/appointments">
                <Button type="button" variant="ghost">
                  Appointments
                </Button>
              </Link>
            )}
            <Link to="/job-cards">
              <Button type="button" variant="secondary">
                Job cards
              </Button>
            </Link>
          </div>
        </div>

        {isGarage || (!isInspection && !isGarage) ? (
          <div className="mt-5 flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1">
            {(isGarage
              ? PIPELINE_HINT
              : ['Inspection', 'Work order', 'Parts', 'Service', 'QA', 'Billing', 'Delivery']
            ).map((label, i) => (
              <div key={label} className="flex items-center gap-1.5">
                {i > 0 ? <span className="text-ink-muted/50">→</span> : null}
                <span className="rounded-lg border border-line bg-surface/80 px-2.5 py-1 text-[11px] font-semibold text-ink">
                  {label}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-1.5">
            {['Appointments', 'Inspection'].map((label, i) => (
              <div key={label} className="flex items-center gap-1.5">
                {i > 0 ? <span className="text-ink-muted/50">→</span> : null}
                <span className="rounded-lg border border-line bg-surface/80 px-2.5 py-1 text-[11px] font-semibold text-ink">
                  {label}
                </span>
              </div>
            ))}
          </div>
        )}
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="On board" value={String(summary.total)} hint="Visible cards" />
        <Kpi label="Appointments" value={String(summary.appointments)} hint="Awaiting check-in" tone="warn" />
        <Kpi label="In shop" value={String(summary.in_shop)} hint="Inspection → QA" tone="ok" />
        <Kpi label="Billing" value={String(summary.billing)} hint="Ready / invoiced" />
        <Kpi label="Delivery" value={String(summary.delivery)} hint="Handed over" tone="ok" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Stage</label>
              <Select className="w-48" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
                <option value="">All stages</option>
                {stages
                  .filter((s) => {
                    if (isInspection) return ['appointments', 'inspection'].includes(s.code)
                    if (!isGarage) {
                      return ['inspection', 'work_order', 'parts', 'service', 'qa', 'billing', 'delivery'].includes(
                        s.code,
                      )
                    }
                    return true
                  })
                  .map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label} ({s.count})
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
              <Input
                className="w-56"
                placeholder="Customer, plate, WO…"
                value={qDraft}
                onChange={(e) => setQDraft(e.target.value)}
              />
            </div>
            {(stageFilter || qDraft) && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStageFilter('')
                  setQDraft('')
                  setQ('')
                }}
              >
                Reset
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-muted">
            {generatedAt ? `Updated ${when(generatedAt)}` : loading ? 'Loading…' : 'Live floor board'}
          </p>
        </div>
      </Panel>

      {!canManage ? (
        <Panel>
          <p className="text-sm text-ink-muted">
            You need work_orders.manage or appointments.manage to advance jobs on this board.
          </p>
        </Panel>
      ) : null}

      <div className="flex gap-3 overflow-x-auto pb-2">
        {visibleStages.map((stage) => (
          <section
            key={stage.code}
            className="flex w-[17.5rem] shrink-0 flex-col rounded-2xl border border-line bg-panel shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <header className="border-b border-line px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-ink">{stage.label}</h2>
                <span className="rounded-lg bg-surface px-2 py-0.5 text-xs font-semibold text-ink-muted">
                  {stage.cards.length}
                  {stage.cards.length !== stage.count ? ` / ${stage.count}` : ''}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-ink-muted">{stage.description}</p>
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5" style={{ maxHeight: '68vh' }}>
              {stage.cards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line px-3 py-8 text-center">
                  <p className="text-xs font-semibold text-ink-muted">No cards</p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {q || stageFilter ? 'Nothing matches filters.' : 'Stage is clear.'}
                  </p>
                </div>
              ) : (
                stage.cards.map((card) => (
                  <article
                    key={`${card.type}-${card.uuid}`}
                    className="rounded-xl border border-line bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-brand/25"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{card.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                          {card.type === 'work_order' ? card.wo_number || '—' : card.subtitle || 'Appointment'}
                        </p>
                      </div>
                      <Badge tone={statusTone(card.status)}>{statusLabel(card.status)}</Badge>
                    </div>

                    {card.type === 'work_order' && card.subtitle ? (
                      <p className="mt-1.5 text-[11px] text-ink-muted">
                        Plate <span className="font-mono font-semibold text-ink">{card.subtitle}</span>
                        {[card.vehicle?.make, card.vehicle?.model].filter(Boolean).length
                          ? ` · ${[card.vehicle?.make, card.vehicle?.model].filter(Boolean).join(' ')}`
                          : ''}
                      </p>
                    ) : null}

                    {card.type === 'appointment' && card.scheduled_start ? (
                      <p className="mt-1.5 text-[11px] text-ink-muted">{when(card.scheduled_start)}</p>
                    ) : null}

                    {card.complaint || card.notes ? (
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-ink-muted">{card.complaint || card.notes}</p>
                    ) : null}

                    <div className="mt-2 flex flex-wrap gap-1">
                      {card.priority && card.priority !== 'normal' ? (
                        <Badge tone={card.priority === 'urgent' || card.priority === 'high' ? 'warn' : 'neutral'}>
                          {statusLabel(card.priority)}
                        </Badge>
                      ) : null}
                      {card.is_overdue ? <Badge tone="danger">Overdue</Badge> : null}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {card.type === 'work_order' ? (
                        <Link
                          to={`/work-orders/${card.uuid}`}
                          className="inline-flex items-center rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink hover:bg-surface"
                        >
                          Open
                        </Link>
                      ) : (
                        <Link
                          to="/appointments"
                          className="inline-flex items-center rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink hover:bg-surface"
                        >
                          List
                        </Link>
                      )}
                      {canManage
                        ? (card.actions || []).slice(0, 3).map((a) => {
                            const key = `${card.type}:${card.uuid}:${a.code}`
                            return (
                              <button
                                key={a.code}
                                type="button"
                                disabled={busy === key || loading}
                                onClick={() => openAction(card, a)}
                                className="inline-flex items-center rounded-lg bg-brand px-2 py-1 text-[11px] font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
                              >
                                {busy === key ? '…' : a.label}
                              </button>
                            )
                          })
                        : null}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        ))}
      </div>

      {visibleStages.length === 0 && !loading ? (
        <Panel>
          <div className="py-10 text-center">
            <p className="font-display text-lg font-semibold text-ink">No stages to show</p>
            <p className="mt-1 text-sm text-ink-muted">Reset filters or refresh the board.</p>
          </div>
        </Panel>
      ) : null}

      <Panel>
        <p className="text-sm text-ink-muted">
          Primary actions advance the job with QC and billing guards applied. Use the job card detail page for
          inspection checklists, parts issue quantities, and full line editing.
        </p>
      </Panel>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending ? pending.action.label : 'Confirm action'}
        message={
          pending
            ? `Run “${pending.action.label}” on ${
                pending.card.type === 'work_order'
                  ? pending.card.wo_number || pending.card.title
                  : pending.card.title
              }?`
            : ''
        }
        confirmLabel={pending?.action.label || 'Confirm'}
        busy={Boolean(busy)}
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (pending) void executeAction(pending.card, pending.action)
        }}
      />

      <Modal
        open={formOpen}
        title={formAction?.action.label || 'Workflow action'}
        onClose={() => {
          if (busy) return
          setFormOpen(false)
          setFormAction(null)
        }}
      >
        {formAction ? (
          <form className="space-y-4" onSubmit={(e) => void submitForm(e)}>
            <p className="text-sm text-ink-muted">
              {formAction.card.type === 'work_order'
                ? `${formAction.card.wo_number || 'Job'} · ${formAction.card.title}`
                : `${formAction.card.title}${formAction.card.subtitle ? ` · ${formAction.card.subtitle}` : ''}`}
            </p>

            {formAction.action.code === 'complete_inspection' ? (
              <>
                <Field label="Inspection notes">
                  <TextArea
                    rows={3}
                    disabled={Boolean(busy)}
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="Findings for the advisor / bay…"
                  />
                </Field>
                <Field label="Next step">
                  <Select
                    disabled={Boolean(busy)}
                    value={needsEstimate ? 'estimate' : 'service'}
                    onChange={(e) => setNeedsEstimate(e.target.value === 'estimate')}
                  >
                    <option value="estimate">Send to estimate / work order</option>
                    <option value="service">Skip estimate → start service</option>
                  </Select>
                </Field>
              </>
            ) : null}

            {formAction.action.code === 'pass_qa' || formAction.action.code === 'fail_qa' ? (
              <Field label="QA notes">
                <TextArea
                  rows={3}
                  disabled={Boolean(busy)}
                  value={qaNotes}
                  onChange={(e) => setQaNotes(e.target.value)}
                  placeholder={
                    formAction.action.code === 'fail_qa' ? 'What failed / rework needed…' : 'Optional sign-off notes…'
                  }
                />
              </Field>
            ) : null}

            {formAction.action.code === 'check_in' ? (
              <>
                <Field label="Odometer in">
                  <Input
                    type="number"
                    disabled={Boolean(busy)}
                    value={odometerIn}
                    onChange={(e) => setOdometerIn(e.target.value)}
                    placeholder="e.g. 45200"
                  />
                </Field>
                <Field label="Complaint / notes">
                  <TextArea
                    rows={3}
                    disabled={Boolean(busy)}
                    value={checkInComplaint}
                    onChange={(e) => setCheckInComplaint(e.target.value)}
                  />
                </Field>
              </>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={Boolean(busy)}
                onClick={() => {
                  setFormOpen(false)
                  setFormAction(null)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={Boolean(busy)}>
                {busy ? 'Working…' : formAction.action.label}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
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
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
