// Builds Queensland_Sic_Bo_Research_Report.docx from report/report_content.json (same source as the PDF).
// Run from research/:  node scripts/build_docx.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Document, Packer, Paragraph, TextRun, ExternalHyperlink, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType,
  BorderStyle, ShadingType, LevelFormat, ImageRun, PageBreak, Header, Footer, PageNumber, TableLayoutType,
} from 'docx';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const content = JSON.parse(fs.readFileSync(path.join(root, 'report', 'report_content.json'), 'utf8'));
const qcPath = path.join(root, 'report', 'qc_results.json');
const qc = fs.existsSync(qcPath) ? JSON.parse(fs.readFileSync(qcPath, 'utf8')) : null;
const { meta, blocks } = content;

const NAVY = '14213A', GOLD = 'B8923C';
const CONTENT_W = 9638;
const CLS = { VERIFIED: 'CFEEE0', CORROBORATED: 'CFE3F7', PROVISIONAL: 'FBE6B8', UNKNOWN: 'E6E8EC', CONTRADICTED: 'F6CFCC' };
const FONT = 'Arial';

// ---------------------------------------------------------------- inline markup
function runs(text, base = {}) {
  const out = [];
  const re = /\*\*(.+?)\*\*|`(.+?)`|\[(.+?)\]\((.+?)\)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), font: FONT, ...base }));
    if (m[1] !== undefined) out.push(new TextRun({ text: m[1], bold: true, font: FONT, ...base }));
    else if (m[2] !== undefined) out.push(new TextRun({ text: m[2], font: 'Consolas', ...base, size: Math.max(14, (base.size ?? 20) - 2) }));
    else out.push(new ExternalHyperlink({ children: [new TextRun({ text: m[3], style: 'Hyperlink', font: FONT, ...base })], link: m[4] }));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), font: FONT, ...base }));
  return out;
}
const para = (text, opts = {}, base = {}) => new Paragraph({ children: runs(text, base), spacing: { after: 100, line: 276 }, ...opts });

// ---------------------------------------------------------------- numbering (restart per list)
const numberedLists = blocks.filter((b) => b.t === 'numbered').length + 2;
const numbering = { config: [
  { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
  ...Array.from({ length: numberedLists }, (_, i) => ({ reference: `num${i}`, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] })),
] };
let numIdx = 0;

// ---------------------------------------------------------------- tables
const border = { style: BorderStyle.SINGLE, size: 4, color: 'C9CFDA' };
const borders = { top: border, bottom: border, left: border, right: border };
function widthsFor(ratios, n) {
  const r = ratios && ratios.length === n ? ratios : Array(n).fill(1 / n);
  const sum = r.reduce((a, b) => a + b, 0);
  const w = r.map((x) => Math.round((x / sum) * CONTENT_W));
  w[w.length - 1] += CONTENT_W - w.reduce((a, b) => a + b, 0);
  return w;
}
function cell(text, w, { header = false, size = 17, fill, bold = false } = {}) {
  const t = String(text);
  const key = Object.keys(CLS).find((k) => t === k || t.startsWith(k + ' '));
  const shading = header ? { type: ShadingType.CLEAR, fill: NAVY, color: 'auto' } : fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : key && t.length < 22 ? { type: ShadingType.CLEAR, fill: CLS[key], color: 'auto' } : undefined;
  const lines = t.split('\n');
  return new TableCell({
    width: { size: w, type: WidthType.DXA }, borders, shading,
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: lines.map((ln) => new Paragraph({ children: runs(ln, { size, bold: header || bold, color: header ? 'FFFFFF' : undefined }), spacing: { after: 0, line: 252 } })),
  });
}
function makeTable(header, rows, ratios, size) {
  const w = widthsFor(ratios, header.length);
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: w, layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, i) => cell(h, w[i], { header: true, size })) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, w[i], { size })) })),
    ],
  });
}
const caption = (t) => new Paragraph({ children: [new TextRun({ text: t, italics: true, size: 17, color: '4A5568', font: FONT })], spacing: { before: 60, after: 200 } });

function callout(kind, text) {
  const fill = { finding: 'E8F5EE', warning: 'FBE9E7', note: 'EAF2FB' }[kind] ?? 'EAF2FB';
  const bar = { finding: '1C7A58', warning: 'C53030', note: '2B6CB0' }[kind] ?? '2B6CB0';
  const label = { finding: 'Finding', warning: 'Warning', note: 'Note' }[kind] ?? 'Note';
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [CONTENT_W],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: CONTENT_W, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
      borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.SINGLE, size: 24, color: bar } },
      margins: { top: 100, bottom: 100, left: 160, right: 140 },
      children: [new Paragraph({ children: [new TextRun({ text: `${label}: `, bold: true, font: FONT, size: 19, color: bar }), ...runs(text, { size: 19 })], spacing: { after: 0, line: 264 } })],
    })] })],
  });
}

function kvTable(title, rows) {
  const w = [2500, CONTENT_W - 2500];
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: w, layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ cantSplit: true, children: [new TableCell({ columnSpan: 2, width: { size: CONTENT_W, type: WidthType.DXA }, borders, shading: { type: ShadingType.CLEAR, fill: NAVY, color: 'auto' }, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: runs(title, { size: 18, bold: true, color: 'FFFFFF' }), spacing: { after: 0 }, keepNext: true })] })] }),
      ...rows.map(([k, v]) => new TableRow({ cantSplit: true, children: [cell(k, w[0], { size: 16, fill: 'F1F4F9', bold: true }), cell(v, w[1], { size: 16 })] })),
    ],
  });
}

function pngSize(buf) { return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }; }

// ---------------------------------------------------------------- QC table
function qcBlock() {
  if (!qc) return [para('Quality-control results are recorded in Appendix D after the verification pass.')];
  return [makeTable(['Check', 'Result', 'Detail'], qc.rows, [0.34, 0.14, 0.52], 16), caption('Table D1. Independent verification pass (automated where possible).')];
}

// ---------------------------------------------------------------- build children
const children = [];
// cover
children.push(new Paragraph({ spacing: { before: 1800, after: 0 }, children: [new TextRun({ text: 'RESEARCH REPORT', font: FONT, size: 22, bold: true, color: GOLD, characterSpacing: 60 })] }));
children.push(new Paragraph({ spacing: { before: 200, after: 120 }, children: [new TextRun({ text: meta.title, font: FONT, size: 60, bold: true, color: NAVY })] }));
children.push(new Paragraph({ spacing: { after: 360 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: GOLD, space: 8 } }, children: [new TextRun({ text: meta.subtitle, font: FONT, size: 28, color: '3A4559' })] }));
for (const [k, v] of [['Date', meta.date], ['Scope', 'The Star Gold Coast and The Star Brisbane (Queensland, Australia)'], ['Status', meta.status], ['Evidence register', `${meta.evidence_count} classified entries (companion file Sic_Bo_Evidence_Register.csv)`], ['Companion files', 'Sic_Bo_API_Investigation.md · sicbo_verified_rules.json · Sic_Bo_Application_Improvement_Plan.md']]) {
  children.push(new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: `${k}: `, bold: true, font: FONT, size: 21, color: NAVY }), new TextRun({ text: v, font: FONT, size: 21 })] }));
}
children.push(new Paragraph({ spacing: { before: 500, after: 0 }, children: [new TextRun({ text: meta.disclaimer, font: FONT, size: 17, italics: true, color: '4A5568' })] }));
children.push(new Paragraph({ children: [new PageBreak()] }));
// contents
children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Contents', font: FONT })] }));
for (const s of ['1. Cover page', ...meta.sections]) children.push(new Paragraph({ spacing: { after: 60 }, indent: { left: 240 }, children: [new TextRun({ text: s, font: FONT, size: 21 })] }));
children.push(new Paragraph({ children: [new PageBreak()] }));

let firstH1 = true;
for (const b of blocks) {
  switch (b.t) {
    case 'h1':
      if (!firstH1 && ['20.'].some((p) => b.text.startsWith(p))) children.push(new Paragraph({ children: [new PageBreak()] }));
      firstH1 = false;
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: b.text, font: FONT })] })); break;
    case 'h2': children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: b.text, font: FONT })] })); break;
    case 'h3': children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: b.text, font: FONT })] })); break;
    case 'p': children.push(para(b.text)); break;
    case 'bullets': for (const it of b.items) children.push(new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 70, line: 270 }, children: runs(it) })); break;
    case 'numbered': { const ref = `num${numIdx++}`; for (const it of b.items) children.push(new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 80, line: 270 }, children: runs(it) })); break; }
    case 'table':
      children.push(makeTable(b.header, b.rows, b.widths, Math.round((b.font ?? 8.5) * 2)));
      children.push(b.caption ? caption(b.caption) : new Paragraph({ spacing: { after: 120 }, children: [] })); break;
    case 'figure': {
      const buf = fs.readFileSync(path.join(root, b.path)); const { w, h } = pngSize(buf);
      const wpx = Math.round(b.width_in * 96), hpx = Math.round((wpx * h) / w);
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 40 }, keepNext: true, children: [new ImageRun({ type: 'png', data: buf, transformation: { width: wpx, height: hpx }, altText: { title: b.caption, description: b.caption, name: path.basename(b.path) } })] }));
      children.push(caption(b.caption)); break; }
    case 'callout': children.push(callout(b.kind, b.text)); children.push(new Paragraph({ spacing: { after: 120 }, children: [] })); break;
    case 'kv': children.push(kvTable(b.title, b.rows)); children.push(new Paragraph({ spacing: { after: 140 }, children: [] })); break;
    case 'code':
      for (const ln of b.text.split('\n')) children.push(new Paragraph({ shading: { type: ShadingType.CLEAR, fill: 'F1F4F9', color: 'auto' }, spacing: { after: 0 }, indent: { left: 200 }, children: [new TextRun({ text: ln, font: 'Consolas', size: 19 })] }));
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] })); break;
    case 'pagebreak': children.push(new Paragraph({ children: [new PageBreak()] })); break;
    case 'qc_placeholder': children.push(...qcBlock()); break;
    default: throw new Error('unknown block ' + b.t);
  }
}

const doc = new Document({
  creator: 'Research team (AI-assisted)', title: meta.title, description: meta.subtitle,
  styles: {
    default: { document: { run: { font: FONT, size: 20 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 32, bold: true, color: NAVY }, paragraph: { spacing: { before: 320, after: 140 }, keepNext: true, outlineLevel: 0, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: GOLD, space: 4 } } } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: NAVY }, paragraph: { spacing: { before: 260, after: 100 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 22, bold: true, color: '2B3A55' }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
    characterStyles: [{ id: 'Hyperlink', name: 'Hyperlink', basedOn: 'DefaultParagraphFont', run: { color: '0563C1', underline: {} } }],
  },
  numbering,
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${meta.title} — ${meta.date}`, font: FONT, size: 16, color: '6B7280' })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Virtual-money research · public sources only · Page ', font: FONT, size: 16, color: '6B7280' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '6B7280' }), new TextRun({ text: ' of ', font: FONT, size: 16, color: '6B7280' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: '6B7280' })] })] }) },
    children,
  }],
});
const out = path.join(root, 'Queensland_Sic_Bo_Research_Report.docx');
fs.writeFileSync(out, await Packer.toBuffer(doc));
console.log('wrote', out, fs.statSync(out).size, 'bytes');

