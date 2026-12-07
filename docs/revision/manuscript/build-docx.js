// Builds the Word change documents from the Markdown sources in this folder.
// Usage: node docs/revision/manuscript/build-docx.js ch3-changes.md [more.md ...]
// Markdown subset: #, ##, ### headings; paragraphs; "> " current-text quotes; "::: revised" … ":::" blocks;
// "1. " numbered and "- " bullet lines; pipe tables; **bold**, *italic*; [TO VERIFY: …] is highlighted.
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, AlignmentType, LevelFormat, Footer, PageNumber,
} = require('docx')

const FONT = 'Arial'
const CONTENT_WIDTH = 9360 // US Letter, 1-inch margins
const GREEN = '2E7D32'
const GREY = '666666'

function inlineRuns(text, base = {}) {
  const runs = []
  const re = /(\[TO VERIFY:[^\]]*\])|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)/g
  let last = 0, m
  while ((m = re.exec(text))) {
    if (m.index > last) runs.push(new TextRun({ text: text.slice(last, m.index), font: FONT, ...base }))
    if (m[1]) runs.push(new TextRun({ text: m[1], font: FONT, ...base, bold: true, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFF176' } }))
    else if (m[2]) runs.push(new TextRun({ text: m[2].slice(2, -2), font: FONT, ...base, bold: true }))
    else runs.push(new TextRun({ text: m[3].slice(1, -1), font: FONT, ...base, italics: true }))
    last = re.lastIndex
  }
  if (last < text.length) runs.push(new TextRun({ text: text.slice(last), font: FONT, ...base }))
  return runs
}

const revisedBox = {
  border: { left: { style: BorderStyle.SINGLE, size: 18, color: GREEN, space: 8 } },
  shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F8F1' },
  indent: { left: 240 },
}
const quoteBox = {
  border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'BBBBBB', space: 8 } },
  indent: { left: 240 },
}

function para(text, { revised = false, quote = false, list = null } = {}) {
  const opts = { spacing: { after: 120, line: 276 } }
  let base = {}
  if (quote) { Object.assign(opts, quoteBox); base = { italics: true, color: GREY } }
  if (revised) Object.assign(opts, revisedBox)
  if (list && list.type === 'num') {
    opts.indent = { left: (opts.indent?.left || 0) + 480, hanging: 360 }
    return new Paragraph({ ...opts, children: [new TextRun({ text: list.label + '\t', font: FONT, ...base }), ...inlineRuns(text, base)], tabStops: [{ type: 'left', position: (opts.indent.left) }] })
  }
  if (list && list.type === 'bullet') {
    return new Paragraph({ ...opts, numbering: { reference: 'bullets', level: 0 }, children: inlineRuns(text, base) })
  }
  return new Paragraph({ ...opts, children: inlineRuns(text, base) })
}

function colWidths(rows) {
  const n = rows[0].length
  const lens = Array.from({ length: n }, (_, i) => Math.max(...rows.map(r => (r[i] || '').length)))
  const capped = lens.map(l => Math.min(Math.max(l, 8), 120))
  const sum = capped.reduce((a, b) => a + b, 0)
  const w = capped.map(l => Math.max(1100, Math.round(CONTENT_WIDTH * l / sum)))
  const diff = CONTENT_WIDTH - w.reduce((a, b) => a + b, 0)
  w[w.indexOf(Math.max(...w))] += diff
  return w
}

function table(lines) {
  const rows = lines.filter(l => !/^\|\s*-+/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
  const widths = colWidths(rows)
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' }
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map((r, ri) => new TableRow({
      tableHeader: ri === 0,
      children: r.map((c, ci) => new TableCell({
        width: { size: widths[ci], type: WidthType.DXA },
        borders: { top: border, bottom: border, left: border, right: border },
        shading: ri === 0 ? { type: ShadingType.CLEAR, color: 'auto', fill: 'E8E8E8' } : undefined,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [new Paragraph({ children: inlineRuns(c, ri === 0 ? { bold: true, size: 20 } : { size: 20 }) })],
      })),
    })),
  })
}

function convert(md) {
  const out = []
  const lines = md.replace(/\r/g, '').split('\n')
  let i = 0, inRevised = false, buf = []
  const flush = () => {
    if (!buf.length) return
    out.push(para(buf.join(' '), { revised: inRevised }))
    buf = []
  }
  while (i < lines.length) {
    const line = lines[i]
    if (/^:::\s*revised/.test(line)) {
      flush(); inRevised = true
      out.push(new Paragraph({ spacing: { before: 120, after: 60 }, children: [new TextRun({ text: 'REVISED TEXT', font: FONT, bold: true, size: 16, color: GREEN })] }))
      i++; continue
    }
    if (/^:::\s*$/.test(line)) { flush(); inRevised = false; out.push(new Paragraph({ spacing: { after: 60 }, children: [] })); i++; continue }
    if (/^#{1,3} /.test(line)) {
      flush()
      const level = line.match(/^#+/)[0].length
      const text = line.replace(/^#+ /, '')
      const heading = level === 1 ? HeadingLevel.TITLE : level === 2 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2
      out.push(new Paragraph({ heading, children: inlineRuns(text) }))
      i++; continue
    }
    if (/^\|/.test(line)) {
      flush()
      const tl = []
      while (i < lines.length && /^\|/.test(lines[i])) tl.push(lines[i++])
      out.push(table(tl))
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }))
      continue
    }
    if (/^> /.test(line)) { flush(); out.push(para(line.slice(2), { quote: true })); i++; continue }
    const num = line.match(/^(\d+)\.\s+(.*)$/)
    if (num) { flush(); out.push(para(num[2], { revised: inRevised, list: { type: 'num', label: num[1] + '.' } })); i++; continue }
    const bul = line.match(/^-\s+(.*)$/)
    if (bul) { flush(); out.push(para(bul[1], { revised: inRevised, list: { type: 'bullet' } })); i++; continue }
    if (!line.trim()) { flush(); i++; continue }
    buf.push(line.trim())
    i++
  }
  flush()
  return out
}

async function build(file) {
  const src = path.resolve(__dirname, file)
  const md = fs.readFileSync(src, 'utf8')
  const doc = new Document({
    creator: 'ManoboLit Archive revision',
    title: md.split('\n')[0].replace(/^#\s*/, ''),
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 36, bold: true }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 28, bold: true, color: '8F000D' }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 24, bold: true }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['Page ', PageNumber.CURRENT], font: FONT, size: 18, color: GREY })] })] }) },
      children: convert(md),
    }],
  })
  const outFile = src.replace(/\.md$/, '.docx')
  fs.writeFileSync(outFile, await Packer.toBuffer(doc))
  console.log('wrote', path.relative(process.cwd(), outFile))
}

;(async () => { for (const f of process.argv.slice(2)) await build(f) })().catch(e => { console.error(e); process.exit(1) })
