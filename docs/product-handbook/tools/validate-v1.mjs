// Non-destructive documentation validation. No Office, application or DB use.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root='docs/product-handbook',out=root+'/v1.0';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=async name=>JSON.parse((await fs.readFile(out+'/'+name,'utf8')).replace(/^\uFEFF/,''));
const assessment=await read('assessment.json');
const book=await read('book.json');
const baseline=await read('preservation-baseline.json');
const checks=[];const check=(name,ok,detail)=>checks.push({name,status:ok?'PASS':'FAIL',detail});
let identical=0;for(const [p,digest]of Object.entries(baseline))if(sha(await fs.readFile(p))===digest)identical++;
check('All protected prior Word files and unified sources preserved',identical===Object.keys(baseline).length,{identical,total:Object.keys(baseline).length});
check('Current route source reconciles to inventory',sha(await fs.readFile('apps/web/src/app/app.routes.ts'))===assessment.route_sha256,{page_routes:assessment.counts.page_routes,redirects:assessment.counts.redirects});
let same=0;for(const s of assessment.source_snapshot)if(sha(await fs.readFile(s.file))===s.source_sha256)same++;
check('All recorded component sources unchanged during authoring',same===131,same);
const suites=[];
for(const name of ['tests.xml','reference-tests.xml','compact-tests.xml']){
 const xml=await fs.readFile(out+'/'+name,'utf8');const total=[...xml.matchAll(/<testcase\b/g)].length,failed=[...xml.matchAll(/<(?:failure|error)\b/g)].length,skipped=[...xml.matchAll(/<skipped\b/g)].length;
 suites.push({suite:name,total,passed:total-failed-skipped,failed,skipped});
}
check('Fresh documentation self-tests',suites.every(s=>s.failed===0&&s.skipped===0)&&suites.reduce((n,s)=>n+s.total,0)===30,suites);
const zip=JSON.parse(execFileSync('python',['-B',root+'/tools/check-v1-package.py'],{encoding:'utf8'}));
const packageResult=zip.package;
check('Candidate OOXML and image structure',packageResult.xml_parse_errors===0&&packageResult.embedded_images===19&&packageResult.images_missing_alt===0&&packageResult.chapter_headings===20,packageResult);
check('ZIP integrity candidate labelling and source-content consistency',zip.crc_bad_member===null&&zip.candidate_label_present&&zip.missing_source_text_records===0&&zip.embedded_image_hash_mismatches===0&&zip.source_file_stable_during_validation,zip);
check('No embedded macros OLE or remote relationships',packageResult.macro_or_ole_entries===0&&packageResult.remote_external_relationships===0,{macro_or_ole:packageResult.macro_or_ole_entries,remote:packageResult.remote_external_relationships});
check('No unverified acceptance promoted to PASS',book.edition==='1.0 candidate'&&assessment.counts.verified_accessible_pages===0&&assessment.counts.fresh_screenshots===0&&assessment.counts.fully_documented_verified_fields===0,{candidate:true,office_automation:false,current_ui_and_visual:'NOT VERIFIED'});
const result={classification:assessment.classification,checks,checks_passed:checks.filter(c=>c.status==='PASS').length,checks_failed:checks.filter(c=>c.status==='FAIL').length,suites,documentation_tests:{passed:suites.reduce((n,s)=>n+s.passed,0),failed:suites.reduce((n,s)=>n+s.failed,0),skipped:suites.reduce((n,s)=>n+s.skipped,0)},package:packageResult,zip,render:{status:'NOT VERIFIED',attempted:false,reason:'Managed dependency loader, document libraries and bundled isolated renderer unavailable. Native Word automation prohibited.',page_count:null,word_open_verified:false,toc_cached_values_verified:false},application_tests_executed:0};
await fs.writeFile(out+'/validation.json',JSON.stringify(result,null,2)+'\n');
try{await fs.writeFile(out+'/baseline-quality.json',JSON.stringify({metrics:JSON.parse(await fs.readFile(root+'/quality/metrics.json','utf8')),validation:JSON.parse(await fs.readFile(root+'/quality/validation.json','utf8'))},null,2)+'\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
await fs.writeFile(root+'/quality/metrics.json',JSON.stringify({...assessment.counts,edition:'1.0 candidate',render_status:'NOT VERIFIED',page_count:null,documentation_tests:result.documentation_tests,structural_checks:{passed:result.checks_passed,failed:result.checks_failed},application_tests_executed:0},null,2)+'\n');
await fs.writeFile(root+'/quality/validation.json',JSON.stringify(result,null,2)+'\n');
await fs.writeFile(root+'/quality/coverage-report.md',`# Handbook coverage and acceptance

Updated 16 November 2026. **V1.0 CANDIDATE — NOT A VERIFIED RELEASE.**

| Dimension | Actual result | Evidence boundary |
| --- | --- | --- |
| Chapters | 20 retained | Full reference structure, not the separate compact guide. |
| Route declarations | 150 page routes plus 6 redirects | Exact route and 131 component/template sources reconciled; not browser access. |
| Page families | 104 | Every family mapped; access prerequisites classified in page-register.md. |
| Indexed fields | 693 | Labels, source constraints, defaults/unknowns and action links recorded. |
| Source semantic reviews | 64 | 38 additional reviews; not complete runtime/API contract verification. |
| Fully documented/currently verified fields | 0 | Backend, dynamic-state and actual submission evidence still incomplete. |
| Verified accessible current pages | 0 | Safe authenticated browser environment not established. |
| Screenshots | 19 historical; 0 fresh | Bytes/provenance retained, never promoted to current-UI evidence. |
| Journeys | 6 authored; 0 newly completed/verified | Tutorials preserved without execution claims. |
| Example prompts | 24 preserved; 0 runtime-verified this update | Authored task briefs, not guaranteed planner capabilities. |
| Documentation tests | ${result.documentation_tests.passed} passed / ${result.documentation_tests.failed} failed / ${result.documentation_tests.skipped} skipped | 13 candidate, 11 retained-reference and 6 compact self-tests. No application tests. |
| Structural/preservation checks | ${result.checks_passed} passed / ${result.checks_failed} failed | Package/CRC/source checks, not visual rendering. |
| Word visual rendering and page count | NOT VERIFIED | Native Office prohibited; no safe isolated renderer or supported document-library runtime available. |

The older 21-field/9-self-test baseline was superseded by edition 0.9.1 with 26 field reviews/11 self-tests before this task. Historical quality receipts are retained in v1.0/baseline-quality.json; previous registers are in v1.0/previous-registers.json. No historical application certification result is changed.

See ../v1.0/assessment.json, ../v1.0/validation.json, documentation-gaps.md and ../v1.0/screenshot-capture-plan.json. Default values are initial source declarations only; context/loading may replace them. Conventional spec discovery is not execution or full test mapping.
`);
console.log(JSON.stringify({checks_passed:result.checks_passed,checks_failed:result.checks_failed,tests:result.documentation_tests,zip,classification:result.classification},null,2));
if(result.checks_failed)process.exitCode=1;
