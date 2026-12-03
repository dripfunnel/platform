import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib'
import type { InvoiceLine, InvoiceModel } from './model'

// The invoice as an A4 PDF in Noto Sans (OFL, fonts/OFL.txt), so ₹ and € print; a character the font lacks prints as "?".
// Imported when a PDF is made, so Node scripts that load the engine (print-schema, seed) never meet a .ttf.
const loadFonts = async () => Promise.all([import('./fonts/NotoSans-Regular.ttf'), import('./fonts/NotoSans-Bold.ttf')])

const page = { width: 595.28, height: 841.89, margin: 36 }
const ink = rgb(0.08, 0.09, 0.12)
const muted = rgb(0.38, 0.42, 0.48)
const stripe = rgb(0.965, 0.968, 0.975)
const white = rgb(1, 1, 1)

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
const colourOf = (hex: string): RGB => rgb(...channels(hex))
/** The colour mixed with white: 0 is the colour, 1 is white. */
const tintOf = (hex: string, amount: number): RGB => rgb(...(channels(hex).map((c) => c + (1 - c) * amount) as [number, number, number]))
// WCAG relative luminance, as the emails pick black or white text on the partner's colour (saas/email/render.ts).
const textOn = (hex: string): RGB => {
  const l = channels(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (l[0] ?? 0) + 0.7152 * (l[1] ?? 0) + 0.0722 * (l[2] ?? 0) > 0.179 ? ink : white
}

interface Fonts {
  regular: PDFFont
  bold: PDFFont
  known: Set<number>
}

const printable = (fonts: Fonts, text: string) =>
  [...text.replace(/\s+/g, ' ')].map((ch) => (fonts.known.has(ch.codePointAt(0) ?? 0) ? ch : '?')).join('')

/** The text cut into lines that fit the width, breaking at spaces and, for one long word, anywhere. */
const wrap = (font: PDFFont, text: string, size: number, width: number): string[] => {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= width) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const ch of word) {
      if (font.widthOfTextAtSize(line + ch, size) > width && line) {
        lines.push(line)
        line = ''
      }
      line += ch
    }
  }
  if (line) lines.push(line)
  return lines.length > 0 ? lines : ['']
}

/** The shop's logo, where it is a PNG or JPEG (PDF takes no WebP or SVG); null prints the shop's name instead. */
export interface InvoiceLogo {
  bytes: Uint8Array
  mime: string
}

export const renderInvoicePdf = async (invoice: InvoiceModel, logo: InvoiceLogo | null = null): Promise<Uint8Array<ArrayBuffer>> => {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(`${invoice.title} ${invoice.number}`)
  doc.setCreator('DripFunnel')
  const [regularFont, boldFont] = await loadFonts()
  const regular = await doc.embedFont(regularFont.default, { subset: true })
  const bold = await doc.embedFont(boldFont.default, { subset: true })
  const fonts: Fonts = { regular, bold, known: new Set(regular.getCharacterSet()) }
  const image: PDFImage | null = await (logo?.mime === 'image/png' ? doc.embedPng(logo.bytes) : logo?.mime === 'image/jpeg' ? doc.embedJpg(logo.bytes) : Promise.resolve(null)).catch(() => null)

  const brand = colourOf(invoice.brand.colour)
  const onBrand = textOn(invoice.brand.colour)
  const tint = tintOf(invoice.brand.colour, 0.92)
  const left = page.margin
  const right = page.width - page.margin
  const width = right - left
  let current: PDFPage = doc.addPage([page.width, page.height])
  let y = page.height - page.margin
  const bottom = page.margin + 30
  const room = (needed: number) => {
    if (y - needed >= bottom) return false
    current = doc.addPage([page.width, page.height])
    y = page.height - page.margin
    return true
  }
  type Style = { size?: number; font?: PDFFont; color?: RGB; alignRight?: boolean; centre?: boolean }
  const text = (s: string, x: number, at: number, o: Style = {}) => {
    const size = o.size ?? 9
    const font = o.font ?? regular
    const value = printable(fonts, s)
    const w = font.widthOfTextAtSize(value, size)
    current.drawText(value, { x: o.alignRight ? x - w : o.centre ? x - w / 2 : x, y: at, size, font, color: o.color ?? ink })
  }
  const box = (x: number, top: number, w: number, h: number, color: RGB) => current.drawRectangle({ x, y: top - h, width: w, height: h, color })

  // The header band: the logo or the shop's name, and what the document is.
  const band = 92
  box(0, page.height, page.width, band, brand)
  if (image) {
    const scale = Math.min(150 / image.width, 46 / image.height)
    const w = image.width * scale
    const h = image.height * scale
    box(left, page.height - (band - h - 16) / 2, w + 16, h + 16, white)
    current.drawImage(image, { x: left + 8, y: page.height - (band - h - 16) / 2 - h - 8, width: w, height: h })
    text(wrap(bold, printable(fonts, invoice.brand.name), 13, 200)[0] ?? '', left + w + 30, page.height - band / 2 - 4, { size: 13, font: bold, color: onBrand })
  } else {
    const lines = wrap(bold, printable(fonts, invoice.brand.name), 17, 260).slice(0, 2)
    lines.forEach((l, i) => text(l, left, page.height - band / 2 + 4 - i * 20 + (lines.length - 1) * 8, { size: 17, font: bold, color: onBrand }))
  }
  text(invoice.title.toUpperCase(), right, page.height - 38, { size: 15, font: bold, color: onBrand, alignRight: true })
  text(invoice.number, right, page.height - 58, { size: 11, color: onBrand, alignRight: true })
  y = page.height - band - 18

  // The invoice's facts as tiles, three a row.
  const perRow = 3
  const gap = 8
  const tileW = (width - gap * (perRow - 1)) / perRow
  invoice.facts.forEach((f, i) => {
    const col = i % perRow
    const top = y - Math.floor(i / perRow) * 42
    const x = left + col * (tileW + gap)
    box(x, top, tileW, 36, tint)
    current.drawRectangle({ x, y: top - 36, width: 3, height: 36, color: brand })
    text(f.label.toUpperCase(), x + 11, top - 13, { size: 6.8, font: bold, color: muted })
    text(wrap(bold, printable(fonts, f.value), 9.5, tileW - 18)[0] ?? '', x + 11, top - 27, { size: 9.5, font: bold })
  })
  y -= Math.ceil(invoice.facts.length / perRow) * 42 + 14

  // Who sells, who pays, where it goes.
  const parties = [
    { heading: invoice.headings.soldBy, lines: invoice.seller },
    { heading: invoice.headings.billTo, lines: invoice.buyer },
    { heading: invoice.headings.shipTo, lines: invoice.shipTo },
  ].filter((p) => p.lines.length > 0)
  const colW = (width - 18 * (parties.length - 1)) / parties.length
  let partiesBottom = y
  parties.forEach((p, i) => {
    const x = left + i * (colW + 18)
    text(p.heading.toUpperCase(), x, y, { size: 7.5, font: bold, color: brand })
    current.drawLine({ start: { x, y: y - 5 }, end: { x: x + colW, y: y - 5 }, thickness: 1.2, color: brand })
    let at = y - 18
    p.lines.forEach((l, n) => {
      for (const part of wrap(n === 0 ? bold : regular, printable(fonts, l), 8.6, colW)) {
        text(part, x, at, { size: 8.6, font: n === 0 ? bold : regular })
        at -= 11.5
      }
    })
    partiesBottom = Math.min(partiesBottom, at)
  })
  y = partiesBottom - 12

  // The lines: a filled header in the shop's colour, striped rows.
  type Column = { key: Exclude<keyof InvoiceLine, 'detail'>; head: keyof InvoiceModel['headers']; width: number }
  const columns: Column[] = invoice.taxPerLine
    ? [
        { key: 'description', head: 'item', width: 147 },
        { key: 'hsCode', head: 'hsn', width: 50 },
        { key: 'quantity', head: 'qty', width: 28 },
        { key: 'unit', head: 'unit', width: 62 },
        { key: 'taxable', head: 'taxable', width: 72 },
        { key: 'rate', head: 'rate', width: 50 },
        { key: 'tax', head: 'tax', width: 57 },
        { key: 'total', head: 'total', width: width - 466 },
      ]
    : [
        { key: 'description', head: 'item', width: 250 },
        { key: 'hsCode', head: 'hsn', width: 60 },
        { key: 'quantity', head: 'qty', width: 40 },
        { key: 'unit', head: 'unit', width: 80 },
        { key: 'total', head: 'total', width: width - 430 },
      ]
  const drawHeader = () => {
    box(left, y + 12, width, 22, brand)
    let x = left
    for (const c of columns) {
      text(invoice.headers[c.head], c.key === 'description' ? x + 8 : x + c.width - 8, y - 3, { size: 7.6, font: bold, color: onBrand, alignRight: c.key !== 'description' })
      x += c.width
    }
    y -= 22
  }
  room(80)
  drawHeader()
  invoice.lines.forEach((line, i) => {
    const described = wrap(bold, printable(fonts, line.description), 8.6, (columns[0]?.width ?? 150) - 16)
    const height = (described.length + (line.detail ? 1 : 0)) * 11 + 12
    if (room(height + 30)) drawHeader()
    if (i % 2 === 1) box(left, y + 11, width, height, stripe)
    let x = left
    for (const c of columns) {
      if (c.key === 'description') {
        let at = y - 2
        for (const part of described) {
          text(part, x + 8, at, { size: 8.6, font: bold })
          at -= 11
        }
        if (line.detail) text(line.detail, x + 8, at, { size: 7.4, color: muted })
      } else {
        text(line[c.key], x + c.width - 8, y - 2, { size: 8.6, font: c.key === 'total' ? bold : regular, alignRight: true })
      }
      x += c.width
    }
    y -= height
  })
  current.drawLine({ start: { x: left, y: y + 11 }, end: { x: right, y: y + 11 }, thickness: 1, color: brand })
  y -= 10

  // The tax breakdown on the left, the totals on the right, the amount due in the shop's colour.
  const totalsW = 230
  const rows = invoice.totals.filter((t) => !t.strong)
  const grand = invoice.totals.find((t) => t.strong)
  const breakdownH = 26 + invoice.taxes.length * 14
  room(Math.max(breakdownH, rows.length * 15 + 40) + 20)
  const top = y
  if (invoice.taxes.length > 0) {
    const bw = width - totalsW - 24
    box(left, top + 8, bw, breakdownH, tint)
    text(invoice.words.taxBreakdown.toUpperCase(), left + 10, top - 7, { size: 7, font: bold, color: brand })
    invoice.taxes.forEach((t, i) => {
      text(t.label, left + 10, top - 23 - i * 14, { size: 8.6, color: muted })
      text(t.value, left + bw - 10, top - 23 - i * 14, { size: 8.6, alignRight: true })
    })
  }
  rows.forEach((t, i) => {
    text(t.label, right - totalsW, top - i * 15, { size: 9, color: muted })
    text(t.value, right, top - i * 15, { size: 9, alignRight: true })
  })
  let at = top - rows.length * 15 - 6
  if (grand) {
    box(right - totalsW - 8, at + 12, totalsW + 8, 30, brand)
    text(grand.label, right - totalsW, at - 7, { size: 12, font: bold, color: onBrand })
    text(grand.value, right - 8, at - 7, { size: 13, font: bold, color: onBrand, alignRight: true })
    at -= 30
  }
  y = Math.min(at, top - breakdownH) - 26

  // Who stands behind it, then the notes and a thank-you.
  room(70)
  text(invoice.words.forStore(invoice.brand.name), right, y, { size: 8.6, font: bold, alignRight: true })
  current.drawLine({ start: { x: right - 150, y: y - 30 }, end: { x: right, y: y - 30 }, thickness: 0.6, color: muted })
  text(invoice.words.signatory, right, y - 41, { size: 7.6, color: muted, alignRight: true })
  let noteAt = y
  for (const note of invoice.notes) {
    for (const part of wrap(regular, printable(fonts, note), 7.8, width - 190)) {
      text(part, left, noteAt, { size: 7.8, color: muted })
      noteAt -= 11
    }
  }
  y = Math.min(noteAt, y - 41) - 22
  room(16)
  text(invoice.words.thanks(invoice.brand.name), page.width / 2, y, { size: 10, font: bold, color: brand, centre: true })

  // Every page's foot: a rule in the shop's colour, its name and the page.
  const pages = doc.getPages()
  pages.forEach((p, i) => {
    current = p
    current.drawLine({ start: { x: left, y: page.margin + 14 }, end: { x: right, y: page.margin + 14 }, thickness: 0.8, color: brand })
    text(`${invoice.brand.name} · ${invoice.number}`, left, page.margin, { size: 7.2, color: muted })
    text(invoice.words.page(i + 1, pages.length), right, page.margin, { size: 7.2, color: muted, alignRight: true })
  })

  return new Uint8Array(await doc.save())
}
