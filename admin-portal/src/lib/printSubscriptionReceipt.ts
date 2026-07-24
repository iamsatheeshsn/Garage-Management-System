import { escapeHtml, openPrintDocument } from './openPrintDocument'

/** Print-ready SaaS subscription payment receipt */

export type PrintableSubscriptionPayment = {
  receipt_number: string
  amount: number
  currency: string
  method: string
  reference_no?: string | null
  status: string
  paid_at?: string | null
  received_by?: string | null
  notes?: string | null
  refunded_at?: string | null
  invoice?: {
    invoice_number?: string
    plan_name?: string | null
    period_start?: string | null
    period_end?: string | null
    total?: number
  } | null
  garage?: {
    slug?: string
    legal_name?: string
    trade_name?: string | null
    tax_id?: string | null
  } | null
  issuer?: {
    name?: string
    legal_name?: string
    tagline?: string
    support_email?: string
  } | null
}

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${currency} ${Number(value || 0).toFixed(2)}`
  }
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function fmtDateOnly(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function label(v: string) {
  return v.replaceAll('_', ' ')
}

export function printSubscriptionReceipt(pay: PrintableSubscriptionPayment) {
  const currency = pay.currency || 'INR'
  const issuerName = pay.issuer?.legal_name || pay.issuer?.name || 'GMS Platform Billing'
  const billTo = pay.garage?.legal_name || 'Subscriber'
  const trade = pay.garage?.trade_name
  const statusClass = pay.status === 'completed' ? 'ok' : pay.status === 'refunded' ? 'refund' : 'muted'
  const title = `Receipt ${pay.receipt_number || ''}`.trim()

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0; color: #0f172a; background: #fff;
      font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
      font-size: 13px; line-height: 1.45;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .sheet { max-width: 720px; margin: 0 auto; padding: 28px 32px 40px; }
    .toolbar { display:flex; justify-content:flex-end; gap:8px; margin-bottom:18px; }
    .toolbar button {
      border: 1px solid #cbd5e1; background: #163038; color: #fff;
      border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer;
    }
    .toolbar button.secondary { background:#fff; color:#0f172a; }
    .hero {
      background: linear-gradient(135deg, #163038 0%, #1e404c 100%);
      color: #fff; border-radius: 14px; padding: 22px 24px;
      display: flex; justify-content: space-between; gap: 20px; align-items: flex-start;
    }
    .hero .tag {
      margin: 0 0 6px; font-size: 10px; font-weight: 700;
      letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.75;
    }
    .hero h1 { margin: 0; font-size: 26px; letter-spacing: 0.02em; }
    .hero .sub { margin: 6px 0 0; font-size: 12px; opacity: 0.8; }
    .amount-box { text-align: right; }
    .amount-box .label { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.75; }
    .amount-box .value { margin-top: 4px; font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
    .pill {
      display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 999px;
      font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
      background: rgba(255,255,255,0.18);
    }
    .pill.ok { background: #bbf7d0; color: #166534; }
    .pill.refund { background: #fecaca; color: #991b1b; }
    .pill.muted { background: #e2e8f0; color: #334155; }
    .grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 22px 0 8px;
    }
    .block h3 {
      margin: 0 0 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.1em;
      text-transform: uppercase; color: #64748b;
    }
    .block p { margin: 0 0 3px; }
    .strong { font-weight: 700; font-size: 14px; }
    .muted { color: #64748b; }
    table.details {
      width: 100%; border-collapse: collapse; margin-top: 18px;
    }
    table.details th {
      text-align: left; background: #163038; color: #fff;
      padding: 10px 12px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase;
    }
    table.details td {
      padding: 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top;
    }
    table.details td.right { text-align: right; font-weight: 600; }
    .notes {
      margin-top: 22px; padding: 14px 16px; background: #f8fafc;
      border: 1px solid #e2e8f0; border-radius: 10px;
    }
    .notes h3 {
      margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b;
    }
    .foot {
      margin-top: 32px; padding-top: 14px; border-top: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; gap: 16px;
      font-size: 11px; color: #94a3b8;
    }
    @media print {
      .toolbar { display: none !important; }
      .sheet { padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="toolbar">
      <button type="button" class="secondary" onclick="window.close()">Close</button>
      <button type="button" onclick="window.print()">Print receipt</button>
    </div>

    <div class="hero">
      <div>
        <p class="tag">Payment receipt</p>
        <h1>${escapeHtml(issuerName)}</h1>
        <p class="sub">${escapeHtml(pay.issuer?.tagline || 'SaaS subscription payments')}</p>
        ${pay.issuer?.support_email ? `<p class="sub">${escapeHtml(pay.issuer.support_email)}</p>` : ''}
      </div>
      <div class="amount-box">
        <div class="label">Amount received</div>
        <div class="value">${escapeHtml(money(pay.amount, currency))}</div>
        <span class="pill ${statusClass}">${escapeHtml(label(pay.status || ''))}</span>
      </div>
    </div>

    <div class="grid">
      <div class="block">
        <h3>Received from</h3>
        <p class="strong">${escapeHtml(billTo)}</p>
        ${trade ? `<p>${escapeHtml(trade)}</p>` : ''}
        ${pay.garage?.slug ? `<p class="muted">Garage ID: ${escapeHtml(pay.garage.slug)}</p>` : ''}
        ${pay.garage?.tax_id ? `<p class="muted">Tax ID: ${escapeHtml(pay.garage.tax_id)}</p>` : ''}
      </div>
      <div class="block">
        <h3>Receipt details</h3>
        <p><span class="muted">Receipt No:</span> <strong>${escapeHtml(pay.receipt_number || '')}</strong></p>
        <p><span class="muted">Paid on:</span> ${escapeHtml(fmtDate(pay.paid_at))}</p>
        <p><span class="muted">Method:</span> ${escapeHtml(label(pay.method || ''))}</p>
        ${pay.reference_no ? `<p><span class="muted">Reference:</span> ${escapeHtml(pay.reference_no)}</p>` : ''}
        ${pay.received_by ? `<p><span class="muted">Received by:</span> ${escapeHtml(pay.received_by)}</p>` : ''}
        ${pay.refunded_at ? `<p><span class="muted">Refunded:</span> ${escapeHtml(fmtDate(pay.refunded_at))}</p>` : ''}
      </div>
    </div>

    <table class="details">
      <thead>
        <tr>
          <th>Applied to</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escapeHtml(pay.invoice?.invoice_number || 'Subscription payment')}</strong><br/>
            <span class="muted">
              ${escapeHtml(pay.invoice?.plan_name || 'Plan subscription')}
              ${
                pay.invoice?.period_start
                  ? ` · ${escapeHtml(fmtDateOnly(pay.invoice.period_start))} – ${escapeHtml(fmtDateOnly(pay.invoice.period_end))}`
                  : ''
              }
            </span>
          </td>
          <td class="right">${escapeHtml(money(pay.amount, currency))}</td>
        </tr>
      </tbody>
    </table>

    ${
      pay.notes
        ? `<div class="notes"><h3>Notes</h3><p>${escapeHtml(pay.notes)}</p></div>`
        : ''
    }

    <div class="foot">
      <span>This receipt confirms payment received for SaaS subscription billing. Computer-generated.</span>
      <span>${escapeHtml(pay.receipt_number || '')}</span>
    </div>
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`

  openPrintDocument(html, title)
}
