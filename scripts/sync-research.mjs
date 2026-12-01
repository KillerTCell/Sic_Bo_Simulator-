// Copies the verified research artifacts into the app so the rules engine is built from them.
//   research/sicbo_verified_rules.json        -> src/rules/sicbo_verified_rules.json   (byte-identical copy)
//   research/Sic_Bo_Evidence_Register.csv     -> src/rules/evidence_register.json      (converted)
// A unit test asserts the copies stay identical to the research originals. Run: npm run sync:research
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
fs.copyFileSync(path.join(root, 'research', 'sicbo_verified_rules.json'), path.join(root, 'src', 'rules', 'sicbo_verified_rules.json'));

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const rows = parseCsv(fs.readFileSync(path.join(root, 'research', 'Sic_Bo_Evidence_Register.csv'), 'utf8'));
const [head, ...body] = rows;
const idx = Object.fromEntries(head.map((h, i) => [h, i]));
const out = {};
for (const r of body) {
  out[r[idx['Evidence ID']]] = {
    id: r[idx['Evidence ID']], claim: r[idx['Claim']], casino: r[idx['Casino']], game: r[idx['Game variant']], url: r[idx['Source URL']],
    published: r[idx['Publication date']], accessed: r[idx['Access date']], section: r[idx['Relevant section']],
    classification: r[idx['Evidence classification']], confidence: r[idx['Confidence']], notes: r[idx['Notes']],
  };
}
fs.writeFileSync(path.join(root, 'src', 'rules', 'evidence_register.json'), JSON.stringify(out, null, 1));
console.log(`synced rules JSON and ${Object.keys(out).length} evidence entries`);
