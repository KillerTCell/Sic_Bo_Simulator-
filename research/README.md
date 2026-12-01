# research/ — Queensland Sic Bo deep-research deliverables (30 Nov 2026)

Public-source research on the Sic Bo games at **The Star Gold Coast** and **The Star Brisbane**. The application in `../src` was **not modified** by this work (QC verifies this).

## Deliverables

| File | Purpose |
|---|---|
| `Queensland_Sic_Bo_Research_Report.pdf` | Full report (20 sections + appendices) |
| `Queensland_Sic_Bo_Research_Report.docx` | Editable version of the same report (same content source) |
| `Sic_Bo_API_Investigation.md` | Live-feed / API investigation: conclusion **no authorised feed exists**; tests performed |
| `sicbo_verified_rules.json` | Machine-readable rules per game, each value classified and linked to evidence IDs; unknowns are `null` |
| `Sic_Bo_Evidence_Register.csv` | 67 classified claims with source URL, dates, section, confidence |
| `Sic_Bo_Application_Improvement_Plan.md` | Prioritised roadmap based only on verified research |

## Supporting material

- `verification/` — independent Python (exact fractions) verification + app cross-check (`math_verification.md/.json`, `simulator_outputs.json`)
- Source documents (venue guides, NSW/Crown comparator rules, regulator documents) are **not stored in this repository**; each is cited by URL, publication date and evidence ID in `Sic_Bo_Evidence_Register.csv`. Rule extracts under a Creative Commons licence are in `../docs/evidence/`.
- `figures/` — original diagrams and charts used in the report
- `report/` — `report_content.json` (single content source), `qc_results.json`, `qc_log.txt`

## Regenerate

```powershell
# Python: pip install matplotlib reportlab pymupdf    Node: npm install (in research/) for docx
python -I scripts/verify_math.py          # exact maths  (needs verification/simulator_outputs.json from the next line)
cd .. ; npx vite-node research/scripts/sim_crosscheck.ts ; cd research
python scripts/data_model.py              # evidence CSV + rules JSON
python scripts/make_figures.py
python scripts/build_content.py
python scripts/build_pdf.py ; node scripts/build_docx.mjs
python scripts/qc.py                      # QC; then rebuild to embed Appendix D
```

## Cautions

- Comparator documents (Star Sydney, Crown Melbourne, Crown Perth) are **not** Queensland venue evidence.
- No credentials exist anywhere in these files; `SICBO_*` variables are empty placeholders for a feed that does not exist.
- The `.docx` could not be rendered here (no LibreOffice); open it once in Word to confirm layout.
