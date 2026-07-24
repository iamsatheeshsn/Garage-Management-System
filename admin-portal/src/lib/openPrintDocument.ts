/** Open HTML in a new tab and trigger the browser print dialog. */

export function openPrintDocument(html: string, title = 'Print') {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  // Avoid feature-string "noopener" — it makes window.open return null while still
  // leaving a blank about:blank tab (Chrome / Edge). Blob URLs are safer.
  const w = window.open(url, '_blank')
  if (!w) {
    URL.revokeObjectURL(url)
    // Popup blocked — fall back to same-tab print via iframe
    printViaHiddenIframe(html)
    return
  }

  try {
    w.focus()
  } catch {
    /* ignore */
  }

  // Revoke after the new document has a chance to load
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  void title
}

function printViaHiddenIframe(html: string) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument || iframe.contentWindow?.document
  if (!doc) {
    iframe.remove()
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const runPrint = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      window.setTimeout(() => iframe.remove(), 1000)
    }
  }

  // Allow layout/styles to settle before printing
  window.setTimeout(runPrint, 300)
}

export function escapeHtml(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
