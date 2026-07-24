import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta } from '../api/types'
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
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type ChecklistItem = { code?: string | null; label: string }

type Template = {
  uuid: string
  name: string
  code?: string | null
  description?: string | null
  is_active: boolean
  sort_order: number
  item_count: number
  items: ChecklistItem[]
  updated_at?: string | null
}

type QueueJob = {
  uuid: string
  wo_number: string
  status: string
  priority?: string
  complaint?: string | null
  inspection_notes?: string | null
  customer?: { uuid: string; display_name: string } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  checklist_count: number
  actions?: { code: string; label: string }[]
}

type RecentRow = {
  uuid: string
  wo_number: string
  status: string
  inspection_completed_at?: string | null
  inspection_notes?: string | null
  customer?: string | null
  vehicle?: string | null
  items: { label: string; result: string; notes?: string | null }[]
  attention_count: number
}

type ResultRow = { label: string; code?: string | null; result: string; notes: string }

const RESULT_OPTIONS = [
  { value: 'ok', label: 'OK' },
  { value: 'attention', label: 'Attention' },
  { value: 'fail', label: 'Fail' },
  { value: 'na', label: 'N/A' },
]

const emptyTemplateForm = () => ({
  name: '',
  code: '',
  description: '',
  is_active: true,
  itemsText: 'Exterior body condition\nLights & indicators\nTyres & wheels\nBrakes\nEngine fluids\nBattery\nInterior / belongings',
})

function parseItemsText(text: string): ChecklistItem[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((label, i) => ({
      label,
      code: `item_${i + 1}`,
    }))
}

function itemsToText(items: ChecklistItem[]) {
  return items.map((i) => i.label).join('\n')
}

function resultTone(result: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (result === 'ok') return 'ok'
  if (result === 'attention') return 'warn'
  if (result === 'fail') return 'danger'
  return 'neutral'
}

export function InspectionChecklistPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('work_orders.manage') || hasPermission('work_orders.qc')
  const { success, setSuccess } = useSuccessMessage()

  const [templates, setTemplates] = useState<Template[]>([])
  const [queue, setQueue] = useState<QueueJob[]>([])
  const [recent, setRecent] = useState<RecentRow[]>([])
  const [summary, setSummary] = useState({
    templates: 0,
    active: 0,
    inactive: 0,
    awaiting_inspection: 0,
    completed_today: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Template | null>(null)
  const [form, setForm] = useState(emptyTemplateForm())
  const [pendingDelete, setPendingDelete] = useState<Template | null>(null)
  const [runFor, setRunFor] = useState<QueueJob | null>(null)
  const [selectedTemplateUuid, setSelectedTemplateUuid] = useState('')
  const [resultRows, setResultRows] = useState<ResultRow[]>([])
  const [inspectionNotes, setInspectionNotes] = useState('')
  const [needsEstimate, setNeedsEstimate] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const loadTemplates = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Template[]>('/staff/inspection/templates', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(q ? { q } : {}),
        })
        setTemplates(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          templates: res.meta.summary?.templates ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          awaiting_inspection: res.meta.summary?.awaiting_inspection ?? 0,
          completed_today: res.meta.summary?.completed_today ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load checklists')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, q],
  )

  const loadQueueAndRecent = useCallback(async () => {
    try {
      const [qRows, rRows] = await Promise.all([
        apiRef.current.get<QueueJob[]>('/staff/inspection/queue'),
        apiRef.current.get<RecentRow[]>('/staff/inspection/recent'),
      ])
      setQueue(Array.isArray(qRows) ? qRows : [])
      setRecent(Array.isArray(rRows) ? rRows : [])
    } catch {
      /* optional panels */
    }
  }, [])

  useEffect(() => {
    void loadTemplates(page)
  }, [page, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter])

  useEffect(() => {
    setPage(1)
    void loadTemplates(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    void loadQueueAndRecent()
  }, [loadQueueAndRecent])

  async function refreshAll() {
    await Promise.all([loadTemplates(page), loadQueueAndRecent()])
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyTemplateForm())
    setFieldErrors({})
    setOpen(true)
  }

  function openEdit(t: Template) {
    setEditing(t)
    setForm({
      name: t.name,
      code: t.code || '',
      description: t.description || '',
      is_active: t.is_active,
      itemsText: itemsToText(t.items),
    })
    setFieldErrors({})
    setOpen(true)
  }

  function validateTemplate() {
    const items = parseItemsText(form.itemsText)
    return collectErrors({
      name: [required(form.name, 'Name')],
      itemsText: items.length ? [] : ['Add at least one checklist item'],
    })
  }

  async function onSaveTemplate(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validateTemplate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() || null,
        description: form.description.trim() || null,
        is_active: form.is_active,
        items: parseItemsText(form.itemsText),
      }
      if (editing) {
        await api.put(`/staff/inspection/templates/${editing.uuid}`, payload)
        setSuccess(`Checklist “${payload.name}” updated.`)
      } else {
        await api.post('/staff/inspection/templates', payload)
        setSuccess(`Checklist “${payload.name}” created.`)
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyTemplateForm())
      await refreshAll()
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else {
        setError('Save failed')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/inspection/templates/${pendingDelete.uuid}`)
      setSuccess(`Checklist “${pendingDelete.name}” deleted.`)
      setPendingDelete(null)
      await refreshAll()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  function openRun(job: QueueJob) {
    const active = templates.find((t) => t.is_active) || templates[0]
    const tpl = active || null
    setRunFor(job)
    setSelectedTemplateUuid(tpl?.uuid || '')
    setInspectionNotes(job.inspection_notes || '')
    setNeedsEstimate(true)
    setResultRows(
      (tpl?.items || []).map((i) => ({
        label: i.label,
        code: i.code,
        result: 'ok',
        notes: '',
      })),
    )
  }

  function applyTemplate(uuid: string) {
    setSelectedTemplateUuid(uuid)
    const tpl = templates.find((t) => t.uuid === uuid)
    setResultRows(
      (tpl?.items || []).map((i) => ({
        label: i.label,
        code: i.code,
        result: 'ok',
        notes: '',
      })),
    )
  }

  async function startInspection(job: QueueJob) {
    if (!canManage) return
    setBusy(true)
    try {
      await api.post(`/staff/workflow/work-orders/${job.uuid}/actions/start_inspection`, {})
      setSuccess(`Inspection started on ${job.wo_number}.`)
      await refreshAll()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start inspection')
    } finally {
      setBusy(false)
    }
  }

  async function submitChecklist(e: FormEvent) {
    e.preventDefault()
    if (!runFor || !canManage) return
    if (resultRows.length === 0) {
      setError('Select a checklist template with at least one item.')
      return
    }
    setBusy(true)
    try {
      if (runFor.status === 'draft' || runFor.status === 'checked_in') {
        await api.post(`/staff/workflow/work-orders/${runFor.uuid}/actions/start_inspection`, {})
      }
      await api.post(`/staff/workflow/work-orders/${runFor.uuid}/actions/complete_inspection`, {
        inspection_notes: inspectionNotes.trim() || null,
        needs_estimate: needsEstimate,
        checklist: resultRows.map((r) => ({
          label: r.label,
          item_code: r.code || null,
          result: r.result,
          notes: r.notes.trim() || null,
        })),
      })
      setSuccess(`Checklist saved for ${runFor.wo_number}.`)
      setRunFor(null)
      await refreshAll()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Checklist submit failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Inspection</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Checklists</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Inspection checklist
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Build reusable multi-point checklists and run them on intake jobs — capture OK / attention / fail results
              before estimate or service.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void refreshAll()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to="/vehicle-inspection">
              <Button type="button" variant="ghost">
                Inspection board
              </Button>
            </Link>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New checklist
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Templates" value={String(summary.templates)} hint="Saved checklists" />
        <Kpi label="Active" value={String(summary.active)} hint="Ready to use" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Archived templates" />
        <Kpi label="Awaiting" value={String(summary.awaiting_inspection)} hint="Jobs need inspection" tone="warn" />
        <Kpi label="Done today" value={String(summary.completed_today)} hint="Inspections completed" tone="ok" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Name, code…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Checklist templates</h2>
              <p className="text-sm text-ink-muted">
                {loading ? 'Loading…' : `${meta.total} template${meta.total === 1 ? '' : 's'}`}
              </p>
            </div>
            {!canManage ? (
              <p className="text-xs text-ink-muted">You need work_orders.manage or work_orders.qc to edit templates.</p>
            ) : null}
          </div>

          {templates.length === 0 && !loading ? (
            <div className="px-5 py-12 text-center">
              <p className="font-display text-lg font-semibold text-ink">No templates yet</p>
              <p className="mt-1 text-sm text-ink-muted">Create a multi-point checklist for intake or QC.</p>
              {canManage ? (
                <Button type="button" className="mt-4" onClick={openCreate}>
                  New checklist
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <Table headers={['Checklist', 'Items', 'Status', '']}>
                {templates.map((t) => (
                  <tr key={t.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3 text-sm">
                      <p className="font-semibold text-ink">{t.name}</p>
                      <p className="text-[11px] text-ink-muted">
                        {t.code ? `${t.code} · ` : ''}
                        {t.description || 'No description'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-sm font-semibold">{t.item_count}</td>
                    <td className="px-3 py-3">
                      <Badge tone={t.is_active ? 'ok' : 'neutral'}>{t.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      {canManage ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(t)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDelete(t)}
                          >
                            Delete
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </Table>
              <PaginationBar
                page={meta.current_page}
                lastPage={meta.last_page}
                total={meta.total}
                perPage={meta.per_page || DEFAULT_PAGE_SIZE}
                onPageChange={setPage}
                disabled={loading}
              />
            </>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">Inspection queue</h2>
              <p className="text-sm text-ink-muted">Jobs waiting for intake checklist</p>
            </div>
            {queue.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-ink-muted">No jobs awaiting inspection.</p>
            ) : (
              <ul className="divide-y divide-line">
                {queue.map((job) => (
                  <li key={job.uuid} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/work-orders/${job.uuid}`}
                            className="font-semibold text-brand hover:underline"
                          >
                            {job.wo_number}
                          </Link>
                          <Badge tone={statusTone(job.status)}>{statusLabel(job.status)}</Badge>
                        </div>
                        <p className="mt-0.5 text-sm text-ink">
                          {job.customer?.display_name || '—'} ·{' '}
                          <span className="font-mono text-xs font-semibold">{job.vehicle?.plate_no || '—'}</span>
                        </p>
                        {job.complaint ? (
                          <p className="mt-1 line-clamp-1 text-[11px] text-ink-muted">{job.complaint}</p>
                        ) : null}
                      </div>
                      {canManage ? (
                        <div className="flex flex-wrap gap-1.5">
                          {job.status !== 'inspection' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              className="!px-2.5 !py-1.5 !text-xs"
                              disabled={busy}
                              onClick={() => void startInspection(job)}
                            >
                              Start
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={busy}
                            onClick={() => openRun(job)}
                          >
                            Run checklist
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">Recent results</h2>
              <p className="text-sm text-ink-muted">Latest completed inspections</p>
            </div>
            {recent.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-ink-muted">No completed inspections yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {recent.map((row) => (
                  <li key={row.uuid} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Link to={`/work-orders/${row.uuid}`} className="font-semibold text-brand hover:underline">
                          {row.wo_number}
                        </Link>
                        <p className="text-xs text-ink-muted">
                          {row.customer || '—'} · {row.vehicle || '—'} · {when(row.inspection_completed_at)}
                        </p>
                      </div>
                      {row.attention_count > 0 ? (
                        <Badge tone="warn">{row.attention_count} attention</Badge>
                      ) : (
                        <Badge tone="ok">Clear</Badge>
                      )}
                    </div>
                    {row.items.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {row.items.slice(0, 6).map((i, idx) => (
                          <Badge key={`${row.uuid}-${idx}`} tone={resultTone(i.result)}>
                            {i.label}: {statusLabel(i.result)}
                          </Badge>
                        ))}
                        {row.items.length > 6 ? (
                          <span className="text-[11px] text-ink-muted">+{row.items.length - 6} more</span>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Modal
        open={open}
        title={editing ? 'Edit checklist' : 'New checklist'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSaveTemplate(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required error={fieldErrors.name}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.name)}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Standard intake checklist"
              />
            </Field>
            <Field label="Code" hint="Optional short code">
              <Input
                disabled={busy}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="INTAKE"
              />
            </Field>
          </div>
          <Field label="Description">
            <TextArea
              rows={2}
              disabled={busy}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label="Checklist items" required error={fieldErrors.itemsText} hint="One item per line">
            <TextArea
              rows={8}
              disabled={busy}
              invalid={Boolean(fieldErrors.itemsText)}
              value={form.itemsText}
              onChange={(e) => setForm({ ...form, itemsText: e.target.value })}
            />
          </Field>
          <Field label="Status">
            <Select
              disabled={busy}
              value={form.is_active ? '1' : '0'}
              onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}
            >
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create checklist'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(runFor)}
        title="Run inspection checklist"
        onClose={() => {
          if (busy) return
          setRunFor(null)
        }}
        wide
      >
        {runFor ? (
          <form className="space-y-4" onSubmit={(e) => void submitChecklist(e)}>
            <div className="rounded-xl border border-line bg-surface/60 px-4 py-3">
              <p className="font-semibold text-ink">
                {runFor.wo_number} · {runFor.customer?.display_name || 'Customer'}
              </p>
              <p className="font-mono text-xs text-ink-muted">{runFor.vehicle?.plate_no || '—'}</p>
            </div>
            <Field label="Template">
              <Select
                disabled={busy}
                value={selectedTemplateUuid}
                onChange={(e) => applyTemplate(e.target.value)}
              >
                <option value="">Select template…</option>
                {templates
                  .filter((t) => t.is_active)
                  .map((t) => (
                    <option key={t.uuid} value={t.uuid}>
                      {t.name} ({t.item_count})
                    </option>
                  ))}
              </Select>
            </Field>
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-line p-3">
              {resultRows.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">Choose a template to load items.</p>
              ) : (
                resultRows.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className="grid gap-2 rounded-lg bg-surface/50 p-2 sm:grid-cols-[1fr_8rem_1fr]">
                    <p className="text-sm font-semibold text-ink">{row.label}</p>
                    <Select
                      disabled={busy}
                      value={row.result}
                      onChange={(e) => {
                        const next = [...resultRows]
                        next[idx] = { ...next[idx], result: e.target.value }
                        setResultRows(next)
                      }}
                    >
                      {RESULT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      disabled={busy}
                      placeholder="Notes (optional)"
                      value={row.notes}
                      onChange={(e) => {
                        const next = [...resultRows]
                        next[idx] = { ...next[idx], notes: e.target.value }
                        setResultRows(next)
                      }}
                    />
                  </div>
                ))
              )}
            </div>
            <Field label="Inspection notes">
              <TextArea
                rows={3}
                disabled={busy}
                value={inspectionNotes}
                onChange={(e) => setInspectionNotes(e.target.value)}
              />
            </Field>
            <Field label="After checklist">
              <Select
                disabled={busy}
                value={needsEstimate ? 'estimate' : 'service'}
                onChange={(e) => setNeedsEstimate(e.target.value === 'estimate')}
              >
                <option value="estimate">Send to estimate / work order</option>
                <option value="service">Skip estimate → start service</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setRunFor(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || resultRows.length === 0}>
                {busy ? 'Saving…' : 'Complete inspection'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete checklist?"
        message={`Delete “${pendingDelete?.name || 'this checklist'}”? Jobs already inspected keep their saved results.`}
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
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
