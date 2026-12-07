// Compliance matrix for routing (minutes F-TGN-004 of 1 Dec 2026). Usage: node build.js <repo> <out.docx>
const path = require('path'), fs = require('fs')
const repo = process.argv[2], out = process.argv[3]
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  AlignmentType, PageOrientation, VerticalAlign, Footer, PageNumber } = require('docx')
const F = 'Arial', S = 18 // 9 pt
const t = (text, o = {}) => new TextRun({ text, font: F, size: o.size || S, bold: o.bold, italics: o.italics })
const P = (runs, o = {}) => new Paragraph({ children: Array.isArray(runs) ? runs : [t(runs, o)], alignment: o.align, spacing: { after: o.after ?? 60, before: o.before ?? 0 }, keepNext: o.keepNext })
const B = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
const borders = { top: B, bottom: B, left: B, right: B }
const W = [1250, 1650, 1750, 4450, 1650, 1250, 1680] // = 13680 (landscape Letter, 0.75 in margins)
const cell = (content, w, o = {}) => new TableCell({
  width: { size: w, type: WidthType.DXA }, borders, verticalAlign: o.v || VerticalAlign.TOP,
  shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
  margins: { top: 60, bottom: 60, left: 80, right: 80 },
  children: (Array.isArray(content) ? content : [content]).map(c => typeof c === 'string' ? P(c, { bold: o.bold, align: o.align }) : c),
})
const head = ['Topic', 'Issue', 'Resolution (panel)', 'Action taken', 'Page No. in the revised manuscript', 'Status', "Panel's remarks"]
const rows = require('./items.json')
const table = new Table({
  width: { size: 13680, type: WidthType.DXA }, columnWidths: W,
  rows: [
    new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, W[i], { bold: true, fill: 'D9EAD3', align: AlignmentType.CENTER, v: VerticalAlign.CENTER })) }),
    ...rows.map(r => new TableRow({ cantSplit: false, children: [
      cell([P([t(r.no + '. ', { bold: true }), t(r.topic, { bold: true })])], W[0]),
      cell(r.issue, W[1]), cell(r.resolution, W[2]),
      cell(r.action.map(a => P(a)), W[3]),
      cell(r.pages.map(a => P(a)), W[4]),
      cell(r.status, W[5], { bold: true }), cell('', W[6]),
    ] })),
  ],
})
const pts = require('./points.json')
const W2 = [3200, 6200, 2600, 1680]
const table2 = new Table({
  width: { size: 13680, type: WidthType.DXA }, columnWidths: W2,
  rows: [
    new TableRow({ tableHeader: true, children: ['Point in the panel\'s summary', 'Action taken', 'Page No. / Status', "Panel's remarks"].map((h, i) => cell(h, W2[i], { bold: true, fill: 'D9EAD3', align: AlignmentType.CENTER })) }),
    ...pts.map(r => new TableRow({ children: [cell(r[0], W2[0]), cell(r[1], W2[1]), cell(r[2], W2[2]), cell('', W2[3])] })),
  ],
})
const sig = (name, role) => [P('', { after: 360 }), P('______________________________', { after: 0 }), P(name, { bold: true, after: 0 }), P(role, { after: 0 }), P('Date: ______________', { after: 120 })]
const sigTable = (pairs) => new Table({
  width: { size: 13680, type: WidthType.DXA }, columnWidths: pairs.map(() => Math.floor(13680 / pairs.length)),
  rows: [new TableRow({ children: pairs.map(([n, r]) => new TableCell({ width: { size: Math.floor(13680 / pairs.length), type: WidthType.DXA }, borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } }, children: sig(n, r) })) })],
})
const meta = JSON.parse(fs.readFileSync(path.join(__dirname, 'meta.json'), 'utf8'))
const doc = new Document({
  styles: { default: { document: { run: { font: F, size: S } } } },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [t('Compliance Matrix — page ', { size: 16 }), new TextRun({ children: [PageNumber.CURRENT], font: F, size: 16 }), t(' of ', { size: 16 }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: F, size: 16 })] })] }) },
    children: [
      P('COMPLIANCE MATRIX OF REVISIONS', { bold: true, size: 28, align: AlignmentType.CENTER, after: 40 }),
      P('Final Thesis Defense — Minutes of Thesis Defense (F-TGN-004)', { size: 20, align: AlignmentType.CENTER, after: 200 }),
      ...meta.lines.map(([k, v]) => P([t(k + ': ', { bold: true, size: 20 }), t(v, { size: 20 })], { after: 40 })),
      P(meta.note, { italics: true, before: 120, after: 160 }),
      table,
      P('Points in the summary paragraph of the minutes that have no row in the table', { bold: true, size: 20, before: 240, after: 100, keepNext: true }),
      table2,
      P(meta.summary, { before: 200, after: 120 }),
      sigTable([[meta.researcher, 'Researcher'], [meta.adviser, 'Adviser']]),
      P('Conformed by the Examining Committee:', { bold: true, before: 200, after: 0 }),
      sigTable(meta.panel),
    ],
  }],
})
Packer.toBuffer(doc).then(b => { fs.writeFileSync(out, b); console.log('wrote', out) })
