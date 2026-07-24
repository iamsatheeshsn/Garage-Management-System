/** Spreadsheet-friendly CSV (opens in Excel) + print-ready PDF via browser */
import { escapeHtml, openPrintDocument } from './openPrintDocument'

export function exportRowsAsExcel(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
) {
  const escape = (v: string | number | null | undefined) => {
    const s = String(v ?? '')
    if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`
    return s
  }
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))]
  const bom = '\uFEFF'
  const blob = new Blob([bom + lines.join('\n')], { type: 'application/vnd.ms-excel;charset=utf-8' })
  downloadBlob(blob, filename.endsWith('.xls') || filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function exportRowsAsPdf(title: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const th = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const body = rows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(String(c ?? ''))}</td>`).join('')}</tr>`)
    .join('')
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>
  @page { margin: 14mm; size: A4 landscape; }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 28px 32px 40px;
    background: #fff;
  }
  .brand {
    display: flex; justify-content: space-between; align-items: flex-end;
    border-bottom: 3px solid #163038; padding-bottom: 14px; margin-bottom: 18px;
  }
  .brand h1 { font-size: 22px; margin: 0; letter-spacing: -0.02em; color: #163038; }
  .brand .tag { font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; font-weight: 700; }
  .meta { color: #64748b; font-size: 12px; margin: 0 0 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th {
    text-align: left; background: linear-gradient(180deg, #163038, #1e404c);
    color: #fff; padding: 10px 9px; font-weight: 600; border: none;
  }
  td { border-bottom: 1px solid #e2e8f0; padding: 8px 9px; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafc; }
  .foot {
    margin-top: 22px; padding-top: 12px; border-top: 1px solid #e2e8f0;
    font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between;
  }
</style></head><body>
  <div class="brand">
    <div>
      <div class="tag">Garage Management System</div>
      <h1>${escapeHtml(title)}</h1>
    </div>
    <div class="tag">Confidential</div>
  </div>
  <p class="meta">Generated ${escapeHtml(new Date().toLocaleString())} · ${rows.length} row(s)</p>
  <table><thead><tr>${th}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}">No data</td></tr>`}</tbody></table>
  <div class="foot"><span>GMS report export</span><span>Page 1</span></div>
  <script>
    window.addEventListener('load', function () { window.print(); });
  </script>
</body></html>`
  openPrintDocument(html, title)
}

/** Portrait financial statement PDF for Profit & Loss */
export function exportProfitLossPdf(opts: {
  title: string
  subtitle: string
  periodLabel: string
  lines: { label: string; amount: string; emphasize?: boolean; memo?: boolean }[]
  categories: { category: string; count: string; total: string }[]
  kpis: { label: string; value: string }[]
}) {
  const lineRows = opts.lines
    .map((l) => {
      const cls = [l.emphasize ? 'emph' : '', l.memo ? 'memo' : ''].filter(Boolean).join(' ')
      return `<tr class="${cls}"><td>${escapeHtml(l.label)}</td><td class="num">${escapeHtml(l.amount)}</td></tr>`
    })
    .join('')
  const catRows = opts.categories
    .map(
      (c) =>
        `<tr><td>${escapeHtml(c.category)}</td><td class="num">${escapeHtml(c.count)}</td><td class="num">${escapeHtml(c.total)}</td></tr>`,
    )
    .join('')
  const kpiRows = opts.kpis
    .map((k) => `<tr><td>${escapeHtml(k.label)}</td><td class="num">${escapeHtml(k.value)}</td></tr>`)
    .join('')

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(opts.title)}</title>
<style>
  @page { margin: 16mm; size: A4 portrait; }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    color: #0f172a; margin: 0; padding: 28px 36px 40px; background: #fff;
  }
  .brand { border-bottom: 3px solid #163038; padding-bottom: 14px; margin-bottom: 8px; }
  .brand .tag { font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #64748b; font-weight: 700; }
  .brand h1 { font-size: 24px; margin: 6px 0 0; color: #163038; letter-spacing: -0.02em; }
  .sub { color: #64748b; font-size: 13px; margin: 8px 0 20px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin: 22px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  td { padding: 9px 4px; border-bottom: 1px solid #e2e8f0; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  tr.emph td { font-weight: 700; border-bottom: 2px solid #163038; background: #f8fafc; }
  tr.memo td { color: #64748b; font-weight: 500; font-style: italic; }
  .foot {
    margin-top: 28px; padding-top: 12px; border-top: 1px solid #e2e8f0;
    font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between;
  }
</style></head><body>
  <div class="brand">
    <div class="tag">Garage Management System · Financial</div>
    <h1>${escapeHtml(opts.title)}</h1>
  </div>
  <p class="sub">${escapeHtml(opts.subtitle)}<br/>Period: ${escapeHtml(opts.periodLabel)} · Generated ${escapeHtml(new Date().toLocaleString())}</p>
  <h2>Statement</h2>
  <table><tbody>${lineRows}</tbody></table>
  <h2>Expenses by category</h2>
  <table>
    <thead><tr><td>Category</td><td class="num">Count</td><td class="num">Total</td></tr></thead>
    <tbody>${catRows || '<tr><td colspan="3">No recorded expenses</td></tr>'}</tbody>
  </table>
  <h2>Key figures</h2>
  <table><tbody>${kpiRows}</tbody></table>
  <div class="foot"><span>Confidential · Internal use</span><span>GMS P&amp;L</span></div>
  <script>window.addEventListener('load', function () { window.print(); });</script>
</body></html>`
  openPrintDocument(html, opts.title)
}

function downloadBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(href)
}
