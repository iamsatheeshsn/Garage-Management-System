import { escapeHtml, openPrintDocument } from './openPrintDocument'

export type PrintableGarageInvoice = {
  invoice_number: string
  status: string
  invoice_date?: string | null
  due_date?: string | null
  currency?: string
  subtotal: number | string
  discount_amount?: number | string
  tax_amount: number | string
  total: number | string
  amount_paid: number | string
  amount_due: number | string
  notes?: string | null
  customer?: {
    display_name?: string
    phone?: string | null
    email?: string | null
    tax_id?: string | null
  } | null
  vehicle?: {
    plate_no?: string
    make?: string | null
    model?: string | null
  } | null
  work_order?: { wo_number?: string } | null
  branch?: { code?: string; name?: string } | null
  lines?: {
    line_type?: string
    description: string
    qty: number | string
    unit_price: number | string
    tax_amount?: number | string
    line_total: number | string
  }[] | null
  issuer?: {
    legal_name?: string
    trade_name?: string | null
    tax_id?: string | null
    currency_code?: string
  } | null
}

function money(value: number | string, currency: string) {
  const n = Number(value || 0)
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(n)
  } catch {
    return `${currency} ${n.toFixed(2)}`
  }
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ')
}

export function printGarageInvoice(inv: PrintableGarageInvoice) {
  const currency = inv.currency || inv.issuer?.currency_code || 'INR'
  const issuerName = inv.issuer?.trade_name || inv.issuer?.legal_name || 'Garage'
  const billTo = inv.customer?.display_name || 'Customer'
  const title = `Invoice ${inv.invoice_number || ''}`.trim()
  const lines = inv.lines || []

  const lineRows = lines
    .map(
      (l) => `<tr>
      <td>
        <strong>${escapeHtml(l.description)}</strong>
        ${l.line_type ? `<br/><span class="muted">${escapeHtml(String(l.line_type))}</span>` : ''}
      </td>
      <td class="right">${escapeHtml(String(l.qty))}</td>
      <td class="right">${escapeHtml(money(l.unit_price, currency))}</td>
      <td class="right">${escapeHtml(money(l.tax_amount || 0, currency))}</td>
      <td class="right">${escapeHtml(money(l.line_total, currency))}</td>
    </tr>`,
    )
    .join('')

  const vehicleLine = inv.vehicle
    ? [inv.vehicle.plate_no, [inv.vehicle.make, inv.vehicle.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
    : ''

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
    .sheet { max-width: 800px; margin: 0 auto; padding: 28px 32px 40px; }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 18px; }
    .toolbar button {
      border: 1px solid #cbd5e1; background: #163038; color: #fff;
      border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer;
    }
    .toolbar button.secondary { background: #fff; color: #0f172a; }
    .top {
      display: flex; justify-content: space-between; gap: 24px;
      align-items: flex-start; border-bottom: 3px solid #163038; padding-bottom: 18px;
    }
    .brand-tag {
      font-size: 10px; font-weight: 700; letter-spacing: 0.14em;
      text-transform: uppercase; color: #64748b; margin: 0 0 6px;
    }
    .brand-name { margin: 0; font-size: 22px; font-weight: 700; color: #163038; letter-spacing: -0.02em; }
    .brand-sub { margin: 4px 0 0; color: #64748b; font-size: 12px; }
    .doc-meta { text-align: right; }
    .doc-meta h1 {
      margin: 0; font-size: 28px; font-weight: 700; letter-spacing: 0.04em;
      text-transform: uppercase; color: #163038;
    }
    .doc-meta .num { margin-top: 6px; font-size: 15px; font-weight: 600; }
    .pill {
      display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 999px;
      font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
      background: #e2e8f0; color: #334155;
    }
    .pill.paid { background: #dcfce7; color: #166534; }
    .pill.posted, .pill.partially_paid { background: #dbeafe; color: #1e40af; }
    .pill.void, .pill.draft { background: #f1f5f9; color: #475569; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin: 22px 0 8px; }
    .block h3 {
      margin: 0 0 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.1em;
      text-transform: uppercase; color: #64748b;
    }
    .block p { margin: 0 0 3px; }
    .block .strong { font-weight: 700; font-size: 14px; }
    .muted { color: #64748b; }
    table.lines { width: 100%; border-collapse: collapse; margin-top: 18px; }
    table.lines th {
      text-align: left; background: #163038; color: #fff;
      padding: 10px 12px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase;
    }
    table.lines th.right, table.lines td.right { text-align: right; }
    table.lines td { padding: 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .totals { width: 280px; margin-left: auto; margin-top: 16px; }
    .totals .row {
      display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0;
    }
    .totals .row.grand {
      border-bottom: none; margin-top: 4px; padding-top: 10px;
      border-top: 2px solid #163038; font-size: 16px; font-weight: 700;
    }
    .notes {
      margin-top: 28px; padding: 14px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
    }
    .notes h3 {
      margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b;
    }
    .foot {
      margin-top: 36px; padding-top: 14px; border-top: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; gap: 16px; font-size: 11px; color: #94a3b8;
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
      <button type="button" onclick="window.print()">Print invoice</button>
    </div>

    <div class="top">
      <div>
        <p class="brand-tag">Garage invoice</p>
        <h2 class="brand-name">${escapeHtml(issuerName)}</h2>
        ${inv.issuer?.legal_name && inv.issuer.legal_name !== issuerName ? `<p class="brand-sub">${escapeHtml(inv.issuer.legal_name)}</p>` : ''}
        ${inv.issuer?.tax_id ? `<p class="brand-sub">Tax ID: ${escapeHtml(inv.issuer.tax_id)}</p>` : ''}
        ${inv.branch ? `<p class="brand-sub">${escapeHtml(inv.branch.code || '')} — ${escapeHtml(inv.branch.name || '')}</p>` : ''}
      </div>
      <div class="doc-meta">
        <h1>Invoice</h1>
        <div class="num">${escapeHtml(inv.invoice_number || '')}</div>
        <span class="pill ${escapeHtml(inv.status || '')}">${escapeHtml(statusLabel(inv.status || ''))}</span>
      </div>
    </div>

    <div class="grid">
      <div class="block">
        <h3>Bill to</h3>
        <p class="strong">${escapeHtml(billTo)}</p>
        ${inv.customer?.phone ? `<p>${escapeHtml(inv.customer.phone)}</p>` : ''}
        ${inv.customer?.email ? `<p class="muted">${escapeHtml(inv.customer.email)}</p>` : ''}
        ${inv.customer?.tax_id ? `<p class="muted">Tax ID: ${escapeHtml(inv.customer.tax_id)}</p>` : ''}
        ${vehicleLine ? `<p class="muted">Vehicle: ${escapeHtml(vehicleLine)}</p>` : ''}
      </div>
      <div class="block">
        <h3>Invoice details</h3>
        <p><span class="muted">Invoice date:</span> ${escapeHtml(fmtDate(inv.invoice_date))}</p>
        <p><span class="muted">Due date:</span> ${escapeHtml(fmtDate(inv.due_date))}</p>
        ${inv.work_order?.wo_number ? `<p><span class="muted">Job card:</span> ${escapeHtml(inv.work_order.wo_number)}</p>` : ''}
      </div>
    </div>

    <table class="lines">
      <thead>
        <tr>
          <th>Description</th>
          <th class="right">Qty</th>
          <th class="right">Unit</th>
          <th class="right">Tax</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${
          lineRows ||
          `<tr><td colspan="5" class="muted">No line items</td></tr>`
        }
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span class="muted">Subtotal</span><span>${escapeHtml(money(inv.subtotal, currency))}</span></div>
      ${
        Number(inv.discount_amount || 0) > 0
          ? `<div class="row"><span class="muted">Discount</span><span>-${escapeHtml(money(inv.discount_amount || 0, currency))}</span></div>`
          : ''
      }
      <div class="row"><span class="muted">Tax</span><span>${escapeHtml(money(inv.tax_amount, currency))}</span></div>
      <div class="row grand"><span>Total</span><span>${escapeHtml(money(inv.total, currency))}</span></div>
      <div class="row"><span class="muted">Amount paid</span><span>${escapeHtml(money(inv.amount_paid, currency))}</span></div>
      <div class="row"><span class="muted">Amount due</span><strong>${escapeHtml(money(inv.amount_due, currency))}</strong></div>
    </div>

    ${
      inv.notes
        ? `<div class="notes"><h3>Notes</h3><p>${escapeHtml(inv.notes)}</p></div>`
        : ''
    }

    <div class="foot">
      <span>Thank you for your business. This is a computer-generated garage invoice.</span>
      <span>${escapeHtml(inv.invoice_number || '')}</span>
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
