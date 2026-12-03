// One layout for every email: plain text plus a simple HTML version that mail clients render
// alike. Every value is escaped; nothing from a payload reaches the HTML unescaped.

export interface Brand {
  /** The name readers know: the partner's product name, or DripFunnel. */
  name: string
  primary: string
  accent: string
  supportEmail: string | null
  supportUrl: string | null
  poweredBy: boolean
  /** A shop's logo for its order emails' header band (https); null shows the name alone. */
  logoUrl?: string | null
}

export interface EmailContent {
  subject: string
  heading: string
  paragraphs: readonly string[]
  /** An order's lines as a table, its totals under them, and side-by-side panels (an address, the payment). */
  order?: {
    heading: string
    /** The order's facts (number, date, invoice) as tiles above the lines. */
    facts: readonly { label: string; value: string }[]
    /** `quantity` is worded already ("Qty 2"). */
    items: readonly { name: string; details: readonly string[]; quantity: string; amount: string }[]
    totals: readonly { label: string; value: string; strong?: boolean }[]
    panels: readonly { heading: string; lines: readonly string[] }[]
  }
  action?: { label: string; url: string }
  /** Small print under the action, e.g. how long a link works. */
  note?: string
  /** Paragraphs after the action, e.g. what happens next. */
  closing?: readonly string[]
}

export interface FooterWords {
  support: (contact: string) => string
  poweredBy: string
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const hexColor = /^#[0-9a-fA-F]{6}$/

// WCAG relative luminance, to pick black or white text on the partner's own colour.
const textOn = (background: string) => {
  const channel = (i: number) => {
    const c = parseInt(background.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return luminance > 0.179 ? '#14181f' : '#ffffff'
}

const supportContact = (brand: Brand) => brand.supportEmail ?? brand.supportUrl

/** The colour mixed with white: 0 is the colour, 1 is white. */
const tint = (hex: string, amount: number) =>
  `#${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).map((c) => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0')).join('')}`

// An order email's header: a band in the shop's colour, its logo on a white tile beside its name.
const bandHtml = (brand: Brand, primary: string, cell: string): string => {
  const logo = brand.logoUrl?.startsWith('https://')
    ? `<td width="1" style="padding-right:14px"><div style="background:#ffffff;border-radius:6px;padding:6px;line-height:0"><img src="${escapeHtml(brand.logoUrl)}" alt="" height="40" style="display:block;height:40px;max-width:140px"></div></td>`
    : ''
  return `<tr><td style="${cell}padding:22px 28px;background:${primary};border-radius:8px 8px 0 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${logo}<td style="${cell}font-size:20px;font-weight:700;color:${textOn(primary)}">${escapeHtml(brand.name)}</td></tr></table></td></tr>`
}

const orderHtml = (order: NonNullable<EmailContent['order']>, cell: string, primary: string): string => {
  const soft = tint(primary, 0.9)
  const on = textOn(primary)
  const facts = order.facts
    .map((f) => `<td valign="top" style="${cell}padding:10px 12px;background:${soft};border-left:3px solid ${primary};border-radius:4px"><div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#5a6472;font-weight:700">${escapeHtml(f.label)}</div><div style="font-size:15px;font-weight:700;color:#14181f;padding-top:2px">${escapeHtml(f.value)}</div></td>`)
    .join('<td width="8" style="font-size:0">&nbsp;</td>')
  const items = order.items
    .map(
      (i, n) => `<tr style="background:${n % 2 === 1 ? '#f7f7f8' : '#ffffff'}"><td style="${cell}padding:12px 14px;font-size:14px;line-height:1.45;color:#14181f;font-weight:600">${escapeHtml(i.name)}
${i.details.map((d) => `<br><span style="font-size:12px;color:#5a6472;font-weight:400">${escapeHtml(d)}</span>`).join('')}
<br><span style="font-size:12px;color:#5a6472;font-weight:400">${escapeHtml(i.quantity)}</span></td>
<td align="right" valign="top" style="${cell}padding:12px 14px;font-size:14px;font-weight:700;color:#14181f;white-space:nowrap">${escapeHtml(i.amount)}</td></tr>`,
    )
    .join('\n')
  const rows = order.totals
    .filter((t) => !t.strong)
    .map((t) => `<tr><td align="right" style="${cell}padding:4px 14px;font-size:13px;color:#5a6472">${escapeHtml(t.label)}</td><td align="right" width="120" style="${cell}padding:4px 14px;font-size:13px;color:#14181f;white-space:nowrap">${escapeHtml(t.value)}</td></tr>`)
    .join('\n')
  const grand = order.totals.find((t) => t.strong)
  const total = grand
    ? `<tr><td colspan="2" style="padding:10px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${primary};border-radius:6px"><tr><td style="${cell}padding:14px;font-size:17px;font-weight:700;color:${on}">${escapeHtml(grand.label)}</td><td align="right" style="${cell}padding:14px;font-size:20px;font-weight:700;color:${on};white-space:nowrap">${escapeHtml(grand.value)}</td></tr></table></td></tr>`
    : ''
  const panels = order.panels
    .map(
      (p) =>
        `<td valign="top" width="${Math.floor(100 / Math.max(order.panels.length, 1))}%" style="${cell}padding:14px 16px;border:1px solid #e6e3df;border-top:3px solid ${primary};border-radius:6px;font-size:13px;line-height:1.55;color:#14181f"><div style="font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:${primary};margin-bottom:6px">${escapeHtml(p.heading)}</div>${p.lines.map((l, n) => (n === 0 ? `<strong>${escapeHtml(l)}</strong>` : escapeHtml(l))).join('<br>')}</td>`,
    )
    .join('<td width="12" style="font-size:0">&nbsp;</td>')
  return `${facts ? `<tr><td style="padding:12px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${facts}</tr></table></td></tr>` : ''}
<tr><td style="padding:16px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6e3df;border-radius:8px;border-collapse:separate;overflow:hidden">
<tr><td colspan="2" style="${cell}padding:12px 14px;background:${primary};font-size:15px;font-weight:700;color:${on}">${escapeHtml(order.heading)}</td></tr>
${items}
<tr><td colspan="2" style="padding:8px 14px 14px;border-top:1px solid #e6e3df"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}${total}</table></td></tr>
</table></td></tr>
${panels ? `<tr><td style="padding:14px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${panels}</tr></table></td></tr>` : ''}`
}

export const renderEmail = (brand: Brand, content: EmailContent, words: FooterWords): { subject: string; text: string; html: string } => {
  const primary = hexColor.test(brand.primary) ? brand.primary : '#0a2a4a'
  const accent = hexColor.test(brand.accent) ? brand.accent : primary
  const contact = supportContact(brand)
  const footer = [contact ? words.support(contact) : null, brand.poweredBy ? words.poweredBy : null].filter((line): line is string => line !== null)

  const text = [
    brand.name,
    '',
    content.heading,
    '',
    ...content.paragraphs.flatMap((p) => [p, '']),
    ...(content.order
      ? [
          ...content.order.facts.map((f) => `${f.label}: ${f.value}`),
          '',
          content.order.heading,
          ...content.order.items.flatMap((i) => [`${i.name} — ${i.amount}`, `  ${i.quantity}`, ...i.details.map((d) => `  ${d}`)]),
          '',
          ...content.order.totals.map((t) => `${t.label}: ${t.value}`),
          '',
          ...content.order.panels.flatMap((p) => [p.heading, ...p.lines, '']),
        ]
      : []),
    ...(content.action ? [`${content.action.label}: ${content.action.url}`, ''] : []),
    ...(content.note ? [content.note, ''] : []),
    ...(content.closing ?? []).flatMap((p) => [p, '']),
    ...(footer.length > 0 ? ['--', ...footer] : []),
  ].join('\n')

  const cell = 'font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;'
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(content.subject)}</title></head>
<body style="margin:0;padding:0;background:#f6f4f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f4f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px">
${content.order ? bandHtml(brand, primary, cell) : `<tr><td style="${cell}padding:20px 28px;border-bottom:3px solid ${primary};font-size:18px;font-weight:700;color:${primary}">${escapeHtml(brand.name)}</td></tr>`}
<tr><td style="${cell}padding:24px 28px 8px;font-size:20px;font-weight:700;color:#14181f">${escapeHtml(content.heading)}</td></tr>
${content.paragraphs.map((p) => `<tr><td style="${cell}padding:8px 28px;font-size:15px;line-height:1.5;color:#14181f">${escapeHtml(p)}</td></tr>`).join('\n')}
${content.order ? orderHtml(content.order, cell, primary) : ''}
${
  content.action
    ? `<tr><td style="${cell}padding:16px 28px"><a href="${escapeHtml(content.action.url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:${accent};color:${textOn(accent)};font-size:15px;font-weight:600;text-decoration:none">${escapeHtml(content.action.label)}</a></td></tr>
<tr><td style="${cell}padding:0 28px 8px;font-size:13px;line-height:1.5;color:#5a6472;word-break:break-all">${escapeHtml(content.action.url)}</td></tr>`
    : ''
}
${content.note ? `<tr><td style="${cell}padding:8px 28px;font-size:13px;line-height:1.5;color:#5a6472">${escapeHtml(content.note)}</td></tr>` : ''}
${(content.closing ?? []).map((p) => `<tr><td style="${cell}padding:8px 28px;font-size:15px;line-height:1.5;color:#14181f">${escapeHtml(p)}</td></tr>`).join('\n')}
<tr><td style="${cell}padding:20px 28px 24px;font-size:12px;line-height:1.5;color:#5a6472">${footer.map(escapeHtml).join('<br>')}</td></tr>
</table></td></tr></table>
</body></html>`

  return { subject: content.subject, text, html }
}
