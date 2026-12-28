'use strict';
const W=Workbench, $=s=>document.querySelector(s), STORAGE='open-workbench.v1';
let data={version:1,records:[]}, rawAtLoad=null, storageState='ready', view='dashboard', sample=false, editing=null, timer, mutating=false;
let filters={query:'',stage:'all',type:'all'};
const demoRecords=[{id:'demo1',title:'Reporting dashboard project',company:'Example client',type:'freelance',stage:'Saved',followup:'',notes:'Synthetic example only: confirm scope and delivery hours.',source:''},{id:'demo2',title:'Operations analyst',company:'Example employer',type:'job',stage:'Interview',followup:'',notes:'Synthetic example only: prepare questions about responsibilities.',source:''}];
function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function announce(text){$('#notice').textContent=text;$('#notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('#notice').hidden=true,5000);}
function storageWarning(text){$('#storage-warning').textContent=text;$('#storage-warning').hidden=false;}
// Keep a successful raw read even when decoding fails; never replace it on load.
try{rawAtLoad=localStorage.getItem(STORAGE);}catch{storageState='unavailable';storageWarning('Browser storage could not be accessed. No saved records were changed. Enable storage and reload before restoring a backup.');}
if(storageState==='ready'&&rawAtLoad!==null){
  try{data=W.validate(JSON.parse(rawAtLoad));}catch{storageState='corrupt';storageWarning('Saved records could not be decoded. They have not been overwritten. Restore a valid backup in Data & privacy only if you choose to replace the unreadable data.');}
}
async function persist(next,expectedRaw=rawAtLoad,{recoverCorrupt=false}={}){
  if(sample)throw Error('Exit the example before changing your own records.');
  if(storageState==='unavailable')throw Error('Browser storage is unavailable; changes were not saved.');
  if(storageState==='corrupt'&&!recoverCorrupt)throw Error('Saved records are unreadable. Restore a valid backup before editing.');
  if(!navigator.locks)throw Error('Safe record updates require a browser with Web Locks. Your existing readable records can still be exported.');
  const validated=W.validate(next),raw=W.backupJSON(validated);
  await navigator.locks.request(STORAGE,()=>{
    if(rawAtLoad!==expectedRaw||localStorage.getItem(STORAGE)!==expectedRaw)throw Error('Saved records changed in another tab. Reload before making changes.');
    // A failed setItem must leave the old value and in-memory recovery state intact.
    try{localStorage.setItem(STORAGE,raw);}catch(err){if(err.name==='QuotaExceededError')throw Error('Browser storage quota exceeded; prior records were not replaced. '+err.message);throw err;}
    rawAtLoad=raw;data=validated;storageState='ready';
    $('#storage-warning').hidden=true;
  });
}
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
const recs=()=>sample?demoRecords:data.records;
const money=(c,currency)=>new Intl.NumberFormat(undefined,{style:'currency',currency,currencyDisplay:'code',minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
function heading(title,description,action=''){return '<div class="heading"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+action+'</div>';}
const button=(text,action,cls='')=>'<button type="button" data-action="'+action+'" class="'+cls+'">'+text+'</button>';
function dashboard(){const m=W.metrics(recs(),today());return heading('Find better work','Evaluate opportunities before you commit time or money.',button('Add opportunity','add'))+
  '<div class="metrics">'+[['Tracked opportunities',m.total],['Active',m.active],['Interviews / offers',m.interviews],['Follow-ups due',m.due]].map(([label,n])=>'<div class="card metric"><span>'+label+'</span><strong>'+n+'</strong></div>').join('')+'</div>'+
  '<section class="hero"><h2>Make every application count.</h2><p>Check an opportunity for warning signs, estimate what a freelance project really pays, and keep your next steps in one place.</p><div class="actions">'+button('Evaluate a project','go-evaluate')+button('Check an opportunity','go-check','secondary')+'</div></section>'+
  '<div class="grid"><section class="card tool-card"><h2>Application tracker</h2><p>Bring job applications and freelance proposals into one private workspace, from discovery to offer.</p>'+button('View opportunities','go-tracker','secondary')+'</section><section class="card tool-card"><h2>Protect your time and information</h2><p>Use the checklist to identify warning signs. Verify the employer or client independently before paying, sharing documents or committing.</p>'+button('Open checklist','go-check','secondary')+'</section></div>';
}
function field(label,name,value,step='0.01',max='100000000'){return '<label>'+label+'<input name="'+name+'" type="number" value="'+value+'" min="0" max="'+max+'" step="'+step+'" required></label>';}
function evaluator(){return heading('Freelance calculator','Estimate project earnings after fees, expenses and unpaid work.')+'<div class="grid"><form class="card" id="calculator"><h2>Project details</h2><div class="formgrid"><label class="wide">Currency<select name="currency">'+W.currencies.map(c=>'<option>'+c+'</option>').join('')+'</select></label>'+field('Gross project pay','gross',250)+field('Platform fee (%)','fee',10,'0.01',100)+field('Direct expenses','expenses',15)+field('Delivery hours','delivery',10,'0.01',10000)+field('Research, bidding & admin hours','admin',2,'0.01',10000)+field('Target hourly earnings','target',20)+'</div><p class="help" style="margin-top:16px">Use the actual expected platform fee. Taxes, exchange rates, refunds and unplanned work are not estimated.</p><p id="calc-error" role="alert" class="error"></p><button type="submit">Calculate earnings</button></form><section class="result" id="estimate" aria-live="polite"></section></div>';}
function calculate(){try{const x=W.evaluate(Object.fromEntries(new FormData($('#calculator'))));$('#calc-error').textContent='';$('#estimate').innerHTML='<p class="help">Estimated effective hourly earnings</p><div class="big">'+esc(money(x.rate,x.currency))+'</div><p>'+esc(x.meets?'Meets your stated hourly target':'Below your stated hourly target')+'</p><hr><p class="help">Before tax, after entered costs</p><div class="big">'+esc(money(x.net,x.currency))+'</div><dl><dt>Gross project pay</dt><dd>'+esc(money(x.gross,x.currency))+'</dd><dt>Platform fees</dt><dd>'+esc(money(x.fee,x.currency))+'</dd><dt>Direct expenses</dt><dd>'+esc(money(x.expenses,x.currency))+'</dd><dt>Total hours</dt><dd>'+esc(x.total.toFixed(2))+'</dd><dt>Hourly target</dt><dd>'+esc(money(x.target,x.currency))+'</dd></dl><p class="help" style="margin-top:20px">This is an estimate, not guaranteed earnings.</p>';}catch(e){$('#calc-error').textContent=e.message;$('#estimate').textContent='Enter valid project details to see an estimate.';}}
function checkPage(){return heading('Opportunity check','Work through warning signs before trusting an offer.')+'<div class="grid"><form id="checkform" class="card"><h2>What have you observed?</h2><p class="help">Select Yes, No or Not sure for each warning sign. These answers are not a verified risk score.</p>'+W.checks.map(([id,label])=>'<label class="checkrow"><span>'+esc(label)+'</span><select name="'+id+'"><option value="unknown">Not sure</option><option value="yes">Yes</option><option value="no">No</option></select></label>').join('')+'<button type="submit" style="margin-top:15px">Review warning signs</button></form><div class="card" id="check-result" aria-live="polite"></div></div>';}
function checkResult(){const r=W.risks(Object.fromEntries(new FormData($('#checkform'))));const list=a=>'<ul class="checks">'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';$('#check-result').innerHTML='<h2>Review summary</h2>'+
 (r.yes.length?'<div class="flag red"><strong>Pause and independently verify.</strong><p>Warning signs reported:</p>'+list(r.yes)+'Do not pay or transfer money to obtain work.</div>':r.unknown.length?'<div class="flag"><strong>More information needed.</strong> No warning signs reported yet, but you still have unanswered questions.</div>':'<div class="flag neutral"><strong>No listed warning signs reported.</strong> This does not certify that the offer is legitimate.</div>')+
 (r.unknown.length?'<h3 style="margin-top:18px">Still to verify</h3>'+list(r.unknown):'')+
 '<h3 style="margin-top:20px">Next steps</h3><ul class="checks"><li>Find the employer’s official website independently and verify the opening or recruiter through trusted contact details.</li><li>Ask for written scope, payment terms and a clear hiring process.</li><li>Do not send sensitive documents until you have verified who is requesting them.</li></ul><p class="source">Further guidance: <a href="https://consumer.ftc.gov/articles/job-scams" target="_blank" rel="noopener noreferrer">FTC job scams</a> (US consumer guidance).</p>';}
function tracker(){return heading('Application tracker','Follow your job applications and freelance projects.',button('Add opportunity','add'))+'<div class="card"><div class="filterbar"><label>Search<input id="search" placeholder="Search opportunities" value="'+esc(filters.query)+'"></label><label>Stage<select id="filter-stage"><option value="all">All stages</option>'+W.stages.map(s=>'<option '+(filters.stage===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>Type<select id="filter-type"><option value="all">All types</option><option value="job" '+(filters.type==='job'?'selected':'')+'>Job</option><option value="freelance" '+(filters.type==='freelance'?'selected':'')+'>Freelance</option></select></label></div><div id="entries"></div></div>';}
function entries(){const list=W.filter(recs(),filters.query,filters.stage,filters.type);$('#entries').innerHTML=list.length?list.map(r=>'<article class="entry"><div><h3>'+esc(r.title)+'</h3><p>'+esc(r.company||'Company not specified')+' · '+esc(r.type==='job'?'Job':'Freelance')+'</p><span class="pill">'+esc(r.stage)+'</span>'+(r.followup?'<span class="pill '+(r.followup<=today()&&r.stage!=='Closed'?'overdue':'')+'">Follow up '+esc(r.followup)+'</span>':'')+(r.notes?'<p>'+esc(r.notes)+'</p>':'')+(r.source?'<a href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer">Open source listing</a>':'')+'</div><div class="actions">'+(sample?'':button('Edit','edit:'+esc(r.id),'secondary')+button('Delete','delete:'+esc(r.id),'danger'))+'</div></article>').join(''):'<div class="empty"><h3>No matching opportunities</h3><p>Add a job or freelance project, or change your filters.</p></div>';}
function privacy(){if(sample)return heading('Data & privacy','Example mode does not access your personal backup files.')+'<section class="card"><h2>Backups are unavailable in example mode</h2><p>Exit the example to export or restore your own records.</p></section>';return heading('Data & privacy','Your application history stays in this browser.')+'<div class="grid"><section class="card"><h2>Back up your records</h2><p>Download a JSON backup or restore a backup you created. Restoring replaces your current records after confirmation.</p><div class="actions">'+button('Export JSON backup','export')+button('Restore JSON backup','restore','secondary')+'</div><input id="backup-file" type="file" accept=".json,application/json" hidden></section><section class="card"><h2>Privacy limitations</h2><p>There are no accounts, cloud services or analytics. Data is stored using browser local storage, which is not encrypted. Avoid storing passwords, government IDs, banking details or private documents.</p><p>Clearing browser data or changing devices may remove access. Backups can contain your personal notes and should be kept securely.</p></section></div>';}
function render(){document.querySelectorAll('[data-view]').forEach(b=>{const a=b.dataset.view===view;b.classList.toggle('active',a);if(a)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const html=({dashboard,evaluate:evaluator,check:checkPage,tracker,data:privacy})[view]();
  $('#screen').innerHTML=(sample?'<div class="sample-banner"><span>Example mode — synthetic records only. Your saved records are unchanged.</span>'+button('Exit example','exit-sample')+'</div>':'')+html+'<p class="footnote">Open Workbench · Version 0.1.0 · MIT licensed · No automatic applications or employer verification.</p>';
  if(view==='evaluate'){calculate();$('#calculator').addEventListener('submit',e=>{e.preventDefault();calculate();});$('#calculator').addEventListener('input',calculate);}
  if(view==='check'){checkResult();$('#checkform').addEventListener('submit',e=>{e.preventDefault();checkResult();});$('#checkform').addEventListener('change',checkResult);}
  if(view==='tracker'){entries();$('#search').addEventListener('input',e=>{filters.query=e.target.value;entries();});$('#filter-stage').addEventListener('change',e=>{filters.stage=e.target.value;entries();});$('#filter-type').addEventListener('change',e=>{filters.type=e.target.value;entries();});}
  if(view==='data'&&!sample)$('#backup-file').addEventListener('change',restore);
}
function go(v){view=v;render();$('#main').focus();window.scrollTo(0,0);}
function openEditor(id){if(sample){announce('Exit example mode to add a real opportunity.');return;}if(storageState!=='ready'){announce('Saved records are unavailable. Review the storage warning before editing.');return;}editing=id;const r=id?data.records.find(x=>x.id===id):null;if(id&&!r)return;const f=$('#record-form');f.reset();$('#stage-select').innerHTML=W.stages.map(s=>'<option>'+s+'</option>').join('');if(r)for(const k of ['title','company','type','stage','followup','source','notes'])f.elements[k].value=r[k];$('#editor-title').textContent=id?'Edit opportunity':'Save opportunity';$('#record-error').textContent='';$('#editor').showModal();}
$('#record-form').addEventListener('submit',async e=>{e.preventDefault();if(mutating)return;mutating=true;try{const x=Object.fromEntries(new FormData(e.target));x.id=editing||crypto.randomUUID();const r=W.record(x);await persist({version:1,records:editing?data.records.map(q=>q.id===editing?r:q):[...data.records,r]});$('#editor').close();go('tracker');announce('Opportunity saved.');}catch(err){$('#record-error').textContent=err.message;}finally{mutating=false;}});
$('#cancel-editor').addEventListener('click',()=>{if(!mutating)$('#editor').close();});
$('#editor').addEventListener('cancel',e=>{if(mutating)e.preventDefault();});
function download(snapshot){const blob=new Blob([W.backupJSON(snapshot)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='open-workbench-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
async function exportBackup(){
  if(sample)throw Error('Exit example mode before exporting your own records.');
  if(storageState!=='ready')throw Error('Original readable records are unavailable; refusing to export an empty substitute.');
  const expected=rawAtLoad;
  const readAndDownload=()=>{
    if(sample)throw Error('Exit example mode before exporting your own records.');
    let current;try{current=localStorage.getItem(STORAGE);}catch{throw Error('Browser storage is unavailable; no backup was exported.');}
    if(current!==expected||rawAtLoad!==expected)throw Error('Saved records changed in another tab. Reload before exporting a backup.');
    // Export only the validated current snapshot, never a stale in-memory substitute.
    const snapshot=current===null?{version:1,records:[]}:W.validate(JSON.parse(current));
    download(snapshot);
  };
  // On browsers without Web Locks, this remains a synchronous read-only snapshot.
  if(navigator.locks)await navigator.locks.request(STORAGE,readAndDownload);else readAndDownload();
}
async function restore(e){
  const f=e.target.files[0];if(!f||mutating)return;mutating=true;
  const expectedRaw=rawAtLoad,recoverCorrupt=storageState==='corrupt';
  try{
    if(sample)throw Error('Exit example mode first.');
    if(storageState==='unavailable')throw Error('Browser storage is unavailable. Enable storage and reload before restoring a backup.');
    if(f.size>W.backupByteLimit)throw Error('Backup exceeds 25 MB.');
    const next=W.validate(JSON.parse(await f.text()));
    const prompt=recoverCorrupt?'Replace the unreadable saved data with '+next.records.length+' validated backup records? This replacement cannot be undone.':'Replace your current records with '+next.records.length+' validated records? Export a backup first if needed.';
    if(confirm(prompt)){await persist(next,expectedRaw,{recoverCorrupt});render();announce('Backup restored.');}
  }catch(err){announce(err.message);}finally{mutating=false;e.target.value='';}
}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||mutating)return;try{if(b.dataset.view){go(b.dataset.view);return;}if(b.id==='sample'){sample=true;filters={query:'',stage:'all',type:'all'};go('dashboard');return;}const a=b.dataset.action;if(!a)return;
  if(a.startsWith('go-'))go(a.slice(3));else if(a==='exit-sample'){sample=false;filters={query:'',stage:'all',type:'all'};go('dashboard');}
  else if(a==='add')openEditor(null);else if(a.startsWith('edit:'))openEditor(a.slice(5));else if(a.startsWith('delete:')){if(confirm('Delete this opportunity?')){mutating=true;try{await persist({version:1,records:data.records.filter(r=>r.id!==a.slice(7))});render();announce('Opportunity deleted.');}finally{mutating=false;}}}
  else if(a==='export'){mutating=true;try{await exportBackup();}finally{mutating=false;}}
  else if(a==='restore'){if(sample)throw Error('Exit example mode first.');$('#backup-file').click();}
}catch(err){announce(err.message);}});
render();
