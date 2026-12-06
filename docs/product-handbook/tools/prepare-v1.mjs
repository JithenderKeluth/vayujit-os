// Documentation only: static source and retained evidence. No app imports or runtime calls.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import {guidance,fieldOverrides} from '../source/page-guidance.mjs';
import {reviews,pageInstructions} from '../source/v1-field-reviews.mjs';
const root='docs/product-handbook',out=root+'/v1.0';
const read=async p=>JSON.parse(await fs.readFile(root+'/'+p,'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
const md=s=>clean(typeof s==='string'?s:JSON.stringify(s)).replaceAll('|','\\|');
const table=(heads,rows)=>'| '+heads.join(' | ')+' |\n| '+heads.map(()=> '---').join(' | ')+' |\n'+rows.map(r=>'| '+r.map(md).join(' | ')+' |').join('\n')+'\n';
const date='16 November 2026';
await fs.mkdir(out,{recursive:true});
const protectedPaths=(await fs.readdir(root)).filter(p=>p.endsWith('.docx')).map(p=>root+'/'+p).filter(p=>!p.endsWith('_v1.0.docx'));
protectedPaths.push(root+'/source/book.json',root+'/source/handbook.md',root+'/source/ui-inventory.json',root+'/source/editorial.mjs',root+'/source/page-guidance.mjs');
const preservation=Object.fromEntries(await Promise.all(protectedPaths.map(async p=>[p,sha(await fs.readFile(p))])));
try{await fs.writeFile(out+'/preservation-baseline.json',JSON.stringify(preservation,null,2)+'\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
if(JSON.stringify(await read('v1.0/preservation-baseline.json'))!==JSON.stringify(preservation))throw Error('PRESERVED_DOCUMENTATION_CHANGED');
const inventory=await read('source/ui-inventory.json'),oldBook=await read('source/book.json'),oldFields=await read('source/field-guides.json');
const screenshots=await read('inventory/screenshot-register.json');
try{await fs.writeFile(out+'/previous-registers.json',JSON.stringify(Object.fromEntries(await Promise.all(['inventory/page-register.md','inventory/field-register.md','inventory/feature-status.md','inventory/screenshot-register.md','inventory/screenshot-register.json','quality/coverage-report.md','quality/documentation-gaps.md'].map(async p=>[p,await fs.readFile(root+'/'+p,'utf8')]))),null,2)+'\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
let revision='UNKNOWN';try{revision=execFileSync('git',['-c','safe.directory='+process.cwd().replaceAll('\\','/'),'rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
const routeHash=sha(await fs.readFile('apps/web/src/app/app.routes.ts'));
if(routeHash!==inventory.route_sha256)throw Error('ROUTE_CHANGED_REQUIRES_NEW_CENSUS');
const sourceChecks=[];const defaults=new Map();
function primitive(node){
 if(!node)return undefined;
 if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))return node.text.length<=100?node.text:undefined;
 if(ts.isNumericLiteral(node))return Number(node.text);
 if(node.kind===ts.SyntaxKind.TrueKeyword)return true;if(node.kind===ts.SyntaxKind.FalseKeyword)return false;
 return undefined;
}
for(const p of [...inventory.pages,...inventory.shared_components]){
 const source=await fs.readFile(p.file,'utf8');const sourceHash=sha(source);
 const templateHash=p.template_file===p.file?p.template_sha256:sha(await fs.readFile(p.template_file));
 if(sourceHash!==p.source_sha256||templateHash!==p.template_sha256)throw Error('COMPONENT_CHANGED_REQUIRES_NEW_CENSUS:'+p.file);
 const ast=ts.createSourceFile(p.file,source,ts.ScriptTarget.Latest,true);const values={};
 function walk(node){
  if(ts.isPropertyDeclaration(node)&&node.name&&node.initializer){const value=primitive(node.initializer);if(value!==undefined)values[node.name.getText(ast)]=value;}
  if(ts.isPropertyAssignment(node)&&ts.isArrayLiteralExpression(node.initializer)){
   let parent=node.parent;while(parent&&!ts.isPropertyDeclaration(parent))parent=parent.parent;
   if(parent&&/form/i.test(parent.name.getText(ast))){const value=primitive(node.initializer.elements[0]);if(value!==undefined)values[node.name.getText(ast).replace(/^['"]|['"]$/g,'')]=value;}
  }
  ts.forEachChild(node,walk);
 }
 walk(ast);defaults.set(p.file,values);
 const spec=p.file.replace(/\.ts$/,'.spec.ts');let specExists=false;try{await fs.access(spec);specExists=true;}catch{}
 sourceChecks.push({file:p.file,source_sha256:sourceHash,template_file:p.template_file,template_sha256:templateHash,unchanged_from_baseline:true,conventional_spec:specExists?spec:null,test_execution:'NOT EXECUTED',test_mapping_limit:'Same-name spec lookup only; absence is not proof of no test coverage.'});
}
const routes=inventory.routes.map(r=>({...r,source_evidence:'apps/web/src/app/app.routes.ts',route_sha256:routeHash,verification:r.kind==='REDIRECT'?'Not verified':r.route.includes(':')?'Dynamic route requiring a specific record':r.protected?'Requires authentication or special context':'Not verified',source_reviewed:true,browser_observed:false,test_execution:'NOT EXECUTED',reason:r.kind==='REDIRECT'?'Redirect declaration, not a distinct user-facing page.':r.route.includes(':')?'Requires legitimate owned persisted identifiers; no current authorized synthetic session.':r.protected?'authGuard declared; access and rendering not exercised.':'Guest/setup or unprotected route branch; not opened in a verified safe environment.'}));
const families=inventory.pages.map(p=>({page_id:p.page_id,name:guidance[p.page_id][0],routes:routes.filter(r=>r.chapter===p.page_id),source:p.file,source_sha256:p.source_sha256,template_sha256:p.template_sha256,verification:'Not verified',source_reviewed:true,current_ui_verified:false,fields:p.fields.length,actions:p.actions.length,walkthrough_reviewed:!!pageInstructions[p.page_id]}));
const rawFields=[...inventory.pages.flatMap(p=>p.fields.map(f=>({...f,page_id:p.page_id}))),...inventory.shared_components.flatMap(p=>p.fields.map(f=>({...f,page_id:'SHARED'})))];
const fields=rawFields.map(f=>{
 const old=oldFields.find(q=>q.id===f.id);if(!old)throw Error('MISSING_PREVIOUS_FIELD:'+f.id);
 const review=reviews[f.id];const key=f.model??f.attributes.formControlName??f.name;
 const value=/password|token|secret|credential|api.?key/i.test(f.label??'')?undefined:defaults.get(f.component)?.[key];
 const defaultValue=value===undefined?'UNVERIFIED: initial value not safely resolved from a literal declaration.':value===''?'Empty in the initial source declaration; context/loading may replace it.':JSON.stringify(value)+' in the initial source declaration; runtime context may replace it.';
 const clientRules=[];
 if(f.client_validation){
  if(f.client_validation.includes('Validators.required'))clientRules.push('Client requires this input, possibly conditionally by page mode.');
  if(f.client_validation.includes('Validators.email'))clientRules.push('Client checks email format.');
  for(const m of f.client_validation.matchAll(/Validators\.(minLength|maxLength|min|max)\((\d+)\)/g))clientRules.push(({minLength:'Minimum characters',maxLength:'Maximum characters',min:'Minimum value',max:'Maximum value'})[m[1]]+': '+m[2]+'.');
  if(f.client_validation.includes('Validators.pattern'))clientRules.push('A client pattern restriction applies; inspect the documented accepted form and current validation message.');
 }
 const valid=clientRules.length?clientRules.join(' ')+' Backend validation remains authoritative and NOT fully reviewed.':old.validation;
 return {...old,page_id:f.page_id,exact_label_source:f.label,label_basis:f.label_basis,section_source:f.form||'No enclosing form extracted; section/runtime placement NOT VERIFIED.',default_value:defaultValue,declared_dropdown_choices:f.options,dropdown_runtime_choices:'NOT VERIFIED; declared options may be conditional, dynamic or placeholders.',client_validation_source:f.client_validation,validation:valid,required:old.required,purpose:review?.[0]??old.purpose,example:review?.[1]??old.example,mistake:review?.[2]??old.mistake,related_action_source:f.form||'No enclosing submit handler; inspect page action register.',submission_effect:review?'The enclosing action is source-declared only. Submission was not executed; backend validation, persistence and side effects remain NOT VERIFIED.':old.effect,source_semantically_reviewed:!!review||!!fieldOverrides[f.id],evidence_basis:'APPLICATION SOURCE ONLY / NOT CURRENTLY OBSERVED',current_availability:'Requires the matching permitted page/context; NOT VERIFIED in current UI.',fully_documented_and_verified:false,backend_validation:'NOT FULLY REVIEWED',runtime_observed:false,source:f.template_file+':'+f.template_line};
});
for(const id of Object.keys(reviews))if(!fields.some(f=>f.id===id))throw Error('REVIEW_ID_MISSING:'+id);
const historicalScreens=[];
for(const s of screenshots){if(sha(await fs.readFile(s.path))!==s.sha256||sha(await fs.readFile(s.source))!==s.sha256)throw Error('SCREENSHOT_INTEGRITY_FAILURE');historicalScreens.push({...s,current_ui_verified:false,fresh_capture:false,verification_date:null,evidence_scope:'Historical synthetic capture only; not current-UI verification.'});}
const priority=['P010','P014','P005','P004','P009','P003','P008','P007','P026','P104','P025','P006'];
const capturePlan=priority.map(id=>{const p=inventory.pages.find(p=>p.page_id===id);return {page_id:id,name:guidance[id][0],routes:p.routes,states:id==='P010'?['Empty login without autofilled credentials','Required-field instructions without submission']:['Safe collection or empty state','Existing owned synthetic context/detail','Available form and declared dropdowns without saving','Existing result/UNKNOWN/blocked state where already persisted'],source:p.file,required_context:p.routes.some(r=>r.includes(':'))?'Legitimate prepared synthetic record reference':'Approved existing synthetic environment and normal authentication where required',prohibited:['No create/save/ingest/analyze/discover/approve/confirm actions','No credentials, cookies, tokens or business/customer data in captures'],status:'BLOCKED / SAFE CURRENT SESSION NOT ESTABLISHED'};});
const actions=inventory.pages.map(p=>({page_id:p.page_id,source:p.file,actions:p.actions.map(a=>({...a,evidence_basis:'SOURCE DECLARATION; NOT EXECUTED',effect:'UNVERIFIED unless explained in the source-backed walkthrough; labels/disabled bindings do not prove permission.'}))}));
const sourceReviewed=fields.filter(f=>f.source_semantically_reviewed).length;
const counts={chapters:oldBook.blocks.filter(b=>b.kind==='heading'&&b.level===1).length,page_families:families.length,page_routes:routes.filter(r=>r.kind==='PAGE').length,redirects:routes.filter(r=>r.kind==='REDIRECT').length,declared_routes:routes.length,indexed_fields:fields.length,source_semantic_reviews:sourceReviewed,fully_documented_verified_fields:0,verified_accessible_pages:0,fresh_screenshots:0,historical_screenshots:historicalScreens.length,authored_journeys:6,currently_completed_verified_journeys:0,preserved_example_prompts:24,currently_verified_example_prompts:0};
const summary={edition:'1.0 candidate',date,revision,baseline_edition:'0.9.1',baseline_report_reconciled:{older_semantic_reviews:21,reconciled_semantic_reviews:26,older_self_tests:9,reconciled_self_tests:11},counts,classification:'V1.0 CANDIDATE / CURRENT UI SCREENSHOTS AND VISUAL VERIFICATION INCOMPLETE',browser:{inventory_checked:true,browser_access_host:'UNAVAILABLE',native_desktop_app:'Running but synthetic provenance not established; not opened or captured.',fresh_capture_attempted:false},office:{automation_used:false,rendering:'NOT VERIFIED',file_based_builder:'Existing native OOXML file-package library; no Word process or COM. Managed document dependencies and python-docx unavailable; no installation performed.'},application_tests_executed:0,source_snapshot:sourceChecks,route_sha256:routeHash,lock_unchanged:sha(await fs.readFile('package-lock.json'))===inventory.lock_sha256};
await fs.writeFile(out+'/assessment.json',JSON.stringify(summary,null,2)+'\n');
await fs.writeFile(out+'/route-verification.json',JSON.stringify(routes,null,2)+'\n');
await fs.writeFile(out+'/page-verification.json',JSON.stringify(families,null,2)+'\n');
await fs.writeFile(out+'/field-verification.json',JSON.stringify(fields,null,2)+'\n');
await fs.writeFile(out+'/action-verification.json',JSON.stringify(actions,null,2)+'\n');
await fs.writeFile(out+'/screenshot-capture-plan.json',JSON.stringify(capturePlan,null,2)+'\n');
await fs.writeFile(root+'/inventory/page-register.md','# Page register\n\nUpdated '+date+'. '+counts.page_routes+' page-route declarations share '+counts.page_families+' families; six redirects are not pages. All source files and route hashes were reconciled. No current route was browser-verified; no application tests were executed. Dynamic/context classifications describe access prerequisites, not successful access. No route was labelled unavailable or planned merely because it was not opened.\n\n'+table(['Route','Kind','Family','Classification','Exact evidence and limitation'],routes.map(r=>[r.route,r.kind,r.chapter??'Redirect',r.verification,r.source_evidence+'; '+r.component+'; '+r.reason])));
await fs.writeFile(root+'/inventory/field-register.md','# Field register\n\nUpdated '+date+'. '+fields.length+' source-indexed fields; '+sourceReviewed+' source semantic reviews; zero fully documented/currently verified field contracts. Full records with exact labels, defaults, declared options, purpose, examples, source form/action, submission limits, availability and evidence are in ../v1.0/field-verification.json. All runtime dropdowns and backend constraints remain distinct from source declarations. Technical expressions below are maintenance evidence, not text to enter into the UI.\n\n'+table(['Stable ID','Page','Source label','Type and requiredness','Initial default','Declared options','Purpose and example','Validation and submit/action limit','Source'],fields.map(f=>[f.id,f.page_id,f.exact_label_source??'UNKNOWN',f.type+'; '+f.required,f.default_value,f.declared_dropdown_choices,f.purpose+' Example: '+f.example,f.validation+' Action: '+f.related_action_source+' Effect: '+f.submission_effect,f.source])));
await fs.writeFile(root+'/inventory/feature-status.md','# Feature status\n\nUpdated '+date+'. Source presence is not current access, complete workflow execution or live integration certification. Same-name spec candidates are recorded separately; none was executed. No historical test result is promoted to a current whole-page PASS.\n\n'+table(['Family','Feature','Source evidence','Current access and prerequisite'],families.map(p=>[p.page_id,p.name,p.source+'; unchanged baseline component/template hashes',p.routes.map(r=>r.route+': '+r.verification).join('; ')])));
await fs.writeFile(root+'/inventory/screenshot-register.json',JSON.stringify(historicalScreens,null,2)+'\n');
await fs.writeFile(root+'/inventory/screenshot-register.md','# Screenshot register\n\nUpdated '+date+'. Nineteen historical synthetic captures remain unchanged. Zero fresh captures; none proves the current UI. Browser access host unavailable; current desktop synthetic provenance not established. Capture plan: ../v1.0/screenshot-capture-plan.json. No retired origin was reopened.\n\n'+table(['Figure','Family','File','Capture date','Evidence','SHA256'],historicalScreens.map(s=>[s.figure,s.page_id,s.path,s.capture_date,s.evidence_scope,s.sha256])));
const blocks=structuredClone(oldBook.blocks);
for(const [id,instructions]of Object.entries(pageInstructions)){
 const start=blocks.findIndex(b=>b.kind==='heading'&&b.level===2&&b.text.startsWith(id+' '));if(start<0)throw Error('FAMILY_SECTION_MISSING');
 let end=blocks.findIndex((b,i)=>i>start&&b.kind==='heading'&&b.level<=2);if(end<0)end=blocks.length;
 const g=blocks.findIndex((b,i)=>i>start&&i<end&&b.kind==='heading'&&b.text==='G. Step-by-step usage');
 const next=blocks.findIndex((b,i)=>i>g&&b.kind==='heading');
 blocks.splice(g+1,next-g-1,...instructions.map((text,i)=>({kind:'paragraph',text:(i+1)+'. SOURCE-BACKED INSTRUCTIONS: '+text})));
}
// Replace only the source-reviewed rows, retaining the full reference structure.
for(const b of blocks.filter(b=>b.kind==='table'))for(const row of b.rows){
 const id=String(row[0]).match(/\[([^\]]+-F\d{3})\]/)?.[1];const f=fields.find(f=>f.id===id);
 if(!f?.source_semantically_reviewed)continue;
 if(row.length===3){row[1]=f.type+'. '+f.required+' '+f.accepted+' Initial default: '+f.default_value+' Validation: '+f.validation;row[2]=f.purpose+' Example: '+f.example+' Action: '+f.related_action_source+' Effect: '+f.submission_effect+' Avoid: '+f.mistake;}
}
const journeyHeading=blocks.findIndex(b=>b.kind==='heading'&&b.level===1&&b.text==='Six worked beginner journeys');
blocks.splice(journeyHeading+1,0,{kind:'paragraph',text:'Connected business journey: Research Goal and Business Agent plan > Product Opportunity > relevant Trend, Competitor and Review evidence > Winning Product Assessment > Supplier Research > Due Diligence > Sourcing Scenario and economics > Product Preparation > Content and Media > Marketplace Preparation > Campaigns > Operations and Monitoring. Evidence sources are used where supported, not mandatory invented steps. The six tutorials below are authored examples, not six newly executed journeys.'},{kind:'table',headers:['Stage','Available source-defined direction','Evidence boundary'],widths:[24,41,35],rows:[['Goal and opportunities','Review saved goal, permitted plan/run and matching candidate.','Fresh product results depend on permitted sources; not guaranteed.'],['Trend competitor review and assessment','Inspect matching saved contexts, observations, analyses and eligibility.','Source-backed controls documented; no current execution or inferred sales forecast.'],['Suppliers due diligence and sourcing','Preserve identity into verification, compatible scenarios and current economics.','Claims are not verified quotes; gaps and stale inputs remain explicit.'],['Product content and marketplace preparation','Use seller-authored records, private assets and reviewed local drafts.','Generation/provider operations and live publication require separate scope.'],['Campaigns and operations','Review dependencies, schedules, history, warnings and authorized recovery.','No execution/spend permission; local status is not proof of remote outcome.']]});
for(const b of blocks){
 if(b.kind==='paragraph'&&b.text.startsWith('Edition 0.9.1 '))b.text='Edition 1.0 candidate. Updated '+date+'. Existing edition 0.9.1 content retained; current application source revision '+revision+'. No authenticated route or fresh screenshot is verified in this update.';
 if(b.kind==='paragraph'&&b.text.startsWith('Coverage: '))b.text='Coverage: 156 route declarations, including six redirects; 150 page routes across 104 page families; 693 indexed fields with '+sourceReviewed+' source semantic reviews; 19 retained historical screenshots; six authored journeys and 24 preserved task prompts. Current browser-verified pages, fully verified field contracts, fresh screenshots, newly executed journeys and runtime-verified prompts are all zero. Source/reference representation is not application or current-UI coverage.';
}
const maintenance=blocks.findIndex(b=>b.kind==='heading'&&b.level===1&&b.text==='Edition evidence and maintenance');
blocks.splice(maintenance+1,0,{kind:'paragraph',text:'V1.0 CANDIDATE NOT A VERIFIED RELEASE. This update reconciles all 150 page routes, 104 families and 693 fields, expands source semantic reviews to '+sourceReviewed+', and retains 19 labelled historical synthetic screenshots. Current accessible pages, fully verified field contracts, fresh screenshots, newly completed journeys and runtime-verified prompts are all zero. Existing authored journeys/prompts are preserved, not re-certified.'},{kind:'paragraph',text:'Current verification limitation: no already available authorized synthetic browser environment was established. No database, application/provider action or Office session was started or modified. Managed document dependencies and safe isolated rendering are unavailable; native Word automation is prohibited. Total pages, rendered layout, Word-open and TOC cached values remain NOT VERIFIED.'},{kind:'paragraph',text:'Revision history addition: 16 November 2026, 1.0 candidate. Page/field/action/status/screenshot registers and capture plan updated from unchanged source hashes. Detailed v0.9 drafts and the compact guide remain separate and unchanged. Do not call this a verified v1.0 release until safe current-page, field, screenshot and visual-render acceptance gates are met.'});
const candidate={...oldBook,edition:'1.0 candidate',editionName:'Beginner reference with explicit verification gaps',date,blocks,metrics:{...oldBook.metrics,edition:'1.0 candidate',manually_reviewed_semantic_overrides:sourceReviewed,fresh_current_ui_pages:0,render_status:'NOT VERIFIED',page_count:null,completeness:'V1_CANDIDATE_ACCEPTANCE_INCOMPLETE'}};
await fs.writeFile(out+'/book.json',JSON.stringify(candidate,null,2)+'\n');
console.log(JSON.stringify({counts,source_components_reconciled:sourceChecks.length,status:summary.classification},null,2));
