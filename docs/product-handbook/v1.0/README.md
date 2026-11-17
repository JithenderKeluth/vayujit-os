# Edition 1.0 candidate maintenance

Updated 16 November 2026. Continue the existing full handbook; do not replace or regenerate the separate compact edition.

Output: `../VAYUJIT_OS_Complete_Product_Handbook_v1.0.docx`. The filename is the requested edition target; its cover/header/content explicitly say **1.0 candidate**. It is not a verified v1.0 release.

## Reconciled baseline

The reported older baseline was 20 chapters, 104 families, 150 page routes, 693 fields, 21 detailed reviews, 19 historical images, six tutorials, 24 prompts, nine self-tests and 17 structural checks. Before this task, edition 0.9.1 had already increased source semantic reviews to 26 and self-tests to 11. All original Word files, the compact guide and the unified reference source are retained unchanged.

This update reconciles 131 unchanged component sources and route/template hashes, retains 20 chapters, and expands source semantic reviews to 64. It does not equate source indexing, a test filename or an authored example with current UI/runtime verification.

## Sources and outputs

- `../source/ui-inventory.json` remains the frozen source census; component and route hashes were independently rechecked.
- `../source/book.json` and `../source/handbook.md` remain the previous reference source.
- `../source/v1-field-reviews.mjs` holds 38 additional source semantic reviews and bounded walkthrough additions.
- `book.json` is the incremental candidate composition, preserving the 20 chapters, all six tutorials and 24 prompts. Source walkthroughs and reviewed field rows change locally; it is not a new handbook project.
- `route-verification.json`, `page-verification.json`, `field-verification.json` and `action-verification.json` record exact evidence and limits. The root inventory registers reflect these current records.
- `screenshot-capture-plan.json` covers the twelve priority entries. Existing images are never marked fresh.
- `preservation-baseline.json`, `previous-registers.json` and `baseline-quality.json` retain the original file hashes, registers and earlier quality receipts.
- `assessment.json`, `generation.json`, `validation.json` and the three JUnit receipts record actual work and results.

## Incremental update procedure

1. Compare current routes, component/template sources and original acceptance criteria. Do not run the old discovery/composition scripts over the current registers blindly.
2. If the census changed, perform a separately reviewed source re-census; preserve stable IDs and the old snapshot. `prepare-v1.mjs` fails closed on changed recorded source/route hashes rather than silently applying old IDs.
3. Edit only relevant semantic reviews or walkthroughs. Keep business facts, source declarations and directly observed behaviour separate. Do not evaluate application modules to discover defaults.
4. For screenshots, first establish an explicitly approved current synthetic session and prepared context. Navigate read-only; do not create fixtures or submit forms under documentation authorization. Review each new capture for sensitive data, label exact URL/environment/build/state/viewport/date and replace only affected images.
5. Regenerate the candidate and run checks below. The builder requires the candidate source/output/receipt combination and rejects overwriting a reference using candidate data.
6. Use only an approved isolated renderer. Never launch/control Word, use COM, terminate Office or change a document outside this handbook directory. Until that renderer exists, retain visual rendering, page count and TOC values as NOT VERIFIED.
7. Add a changelog entry and update acceptance status only with evidence. Do not promote historical local/fake-provider results to live certification.

```powershell
node docs/product-handbook/tools/prepare-v1.mjs
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File docs/product-handbook/tools/build-handbook.ps1 -OutputName VAYUJIT_OS_Complete_Product_Handbook_v1.0.docx -BookSource v1.0/book.json -ReceiptPath v1.0/generation.json
node --test --test-reporter=junit --test-reporter-destination=docs/product-handbook/v1.0/tests.xml docs/product-handbook/tools/test-v1.mjs
node --test --test-reporter=junit --test-reporter-destination=docs/product-handbook/v1.0/reference-tests.xml docs/product-handbook/tools/test-handbook.mjs
node --test --test-reporter=junit --test-reporter-destination=docs/product-handbook/v1.0/compact-tests.xml docs/product-handbook/tools/test-compact.mjs
node docs/product-handbook/tools/validate-v1.mjs
git diff --check -- docs/product-handbook
```

These commands are documentation-only. No application tests or runtime setup are included. They use the existing file-package fallback because the managed document dependency loader, python-docx and bundled isolated renderer are unavailable. No dependency was installed and no application lockfile changed.

The full reference candidate is separate from the earlier compact 67-designed-page guide. No actual page count or 110-page certification is asserted for either without safe rendering.

The current candidate became locked after generation. Do not close Office, terminate a process or force an unlock to rebuild it. The delivered file was validated through a stable read-only byte snapshot with complete source-text and embedded-image matching. If it remains locked, stop the generation step; do not silently deliver a different source revision or claim a new build succeeded.
