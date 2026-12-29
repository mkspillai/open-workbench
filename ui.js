'use strict';
const W=Workbench, $=s=>document.querySelector(s), STORAGE='open-workbench.v1';
let data={version:1,records:[]}, rawAtLoad=null, storageState='ready', view='dashboard', sample=false, editing=null, timer, mutating=false, trackerWriteEnabled=false;
let filters={query:'',stage:'all',type:'all'};
const privateSession=W.createPrivateSession(),privateDownloads=new Set();
const demoRecords=[{id:'demo1',title:'Reporting dashboard project',company:'Example client',type:'freelance',stage:'Saved',followup:'',notes:'Synthetic example only: confirm scope and delivery hours.',source:''},{id:'demo2',title:'Operations analyst',company:'Example employer',type:'job',stage:'Interview',followup:'',notes:'Synthetic example only: prepare questions about responsibilities.',source:''}];
function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function announce(text){$('#notice').textContent=text;$('#notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('#notice').hidden=true,5000);}
function storageWarning(text){$('#storage-warning').textContent=text;$('#storage-warning').hidden=false;}
// Keep a successful raw read even when decoding fails; never replace it on load.
try{rawAtLoad=localStorage.getItem(STORAGE);}catch{storageState='unavailable';storageWarning('Browser storage could not be accessed. No saved records were changed. Enable storage and reload before restoring a backup.');}
if(storageState==='ready'&&rawAtLoad!==null){
  try{
    if(rawAtLoad.length>W.backupByteLimit||new TextEncoder().encode(rawAtLoad).length>W.backupByteLimit)throw Error('Oversized tracker data.');
    const parsed=JSON.parse(rawAtLoad);data=W.validate(parsed);
    if(W.hasUnknownTrackerFields(parsed)){storageState='unsupported';storageWarning('Saved tracker data contains fields this version does not recognize. No records were changed. Export the original before replacing it.');}
  }catch{storageState='corrupt';storageWarning('Saved records could not be decoded. They have not been overwritten. Restore a valid backup in Data & privacy only if you choose to replace the unreadable data.');}
}
async function persist(next,expectedRaw=rawAtLoad,{recoverCorrupt=false,confirmedClear=false}={}){
  if(!trackerWriteEnabled&&!(confirmedClear&&Array.isArray(next?.records)&&next.records.length===0))throw Error('Enable tracker saving in this tab before saving records.');
  if(sample)throw Error('Exit the example before changing your own records.');
  if(storageState==='unavailable')throw Error('Browser storage is unavailable; changes were not saved.');
  if(['corrupt','unsupported'].includes(storageState)&&!recoverCorrupt)throw Error('Saved records are unreadable or contain unsupported fields. Restore a compatible backup before editing.');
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
// Fixed artwork and copy only; no applicant data enters dashboard markup.
function taskArt(i){
  const accent=[
    '<circle cx="83" cy="60" r="17"/><path d="M75 60h16m-8-8v16"/>',
    '<path d="M62 72l4-14 27-32 10 9-28 32z M67 57l9 8m12-32 9 8"/>',
    '<circle cx="78" cy="49" r="16"/><path d="M90 61l14 14M71 49l5 5 9-10"/>'
  ];
  return '<svg aria-hidden="true" viewBox="0 0 126 90" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+
    '<circle cx="61" cy="45" r="40" fill="currentColor" opacity=".09"/><path d="M15 33h10m-5-5v10M91 14h8m-4-4v8"/>'+
    '<g transform="rotate(-8 58 44)"><rect x="35" y="13" width="49" height="64" rx="5" fill="white"/><circle cx="50" cy="29" r="6"/><path d="M62 27h13m-13 6h9M45 46h29m-29 8h23m-23 8h13"/></g>'+
    '<g fill="var(--tint)">'+accent[i]+'</g></svg>';
}
function dashboard(){
  const m=W.metrics(recs(),today());
  const primary=[
    ['fresh','Create a CV','Start with simple questions, even if you’ve never had a job.'],
    ['existing','Improve an existing CV','Paste notes, correct details and choose what to include.'],
    ['compare','Compare my CV with a job','Review requirements and see where your experience fits.']
  ];
  const tools=[
    ['learning','Develop my skills','Explore free learning options'],
    ['check','Check a work opportunity','Look for warning signs'],
    ['tracker','Track applications','Organize applications and follow-ups'],
    ['evaluate','Calculate freelance earnings','Estimate take-home pay per hour']
  ];
  return heading('Find better work','Choose where to start. Use fictional details only in this prototype.')+
    '<section class="career" aria-label="CV and job tasks">'+primary.map(([id,title,copy],i)=>
      '<button class="task" data-action="begin-'+id+'" aria-labelledby="task-'+id+'" aria-describedby="hint-'+id+'">'+taskArt(i)+'<strong id="task-'+id+'">'+title+'</strong><span id="hint-'+id+'">'+copy+'</span><b aria-hidden="true">Get started →</b></button>').join('')+'</section>'+
    '<h2 class="tool-title">More career tools</h2><div class="career-tools">'+tools.map(([id,title,copy])=>
      '<button class="task" data-action="go-'+id+'" aria-labelledby="task-'+id+'" aria-describedby="hint-'+id+'">'+$('.nav[data-view="'+id+'"] svg').outerHTML+'<span><strong id="task-'+id+'">'+title+'</strong><span id="hint-'+id+'">'+copy+'</span></span><b aria-hidden="true">→</b></button>').join('')+'</div>'+
    '<div class="record-tools"><h2>Your applications</h2>'+button('Add opportunity','add','secondary')+'</div>'+
    (m.total?'<div class="metrics">'+[['Tracked opportunities',m.total],['Active',m.active],['Interviews / offers',m.interviews],['Follow-ups due',m.due]].map(([label,n])=>'<div class="card metric"><span>'+label+'</span><strong>'+n+'</strong></div>').join('')+'</div>':'');
}
function field(label,name,value,step='0.01',max='100000000'){return '<label>'+label+'<input name="'+name+'" type="number" value="'+value+'" min="0" max="'+max+'" step="'+step+'" required></label>';}
function evaluator(){return heading('Freelance calculator','Estimate project earnings after fees, expenses and unpaid work.')+'<div class="grid"><form class="card" id="calculator"><h2>Project details</h2><div class="formgrid"><label class="wide">Currency<select name="currency">'+W.currencies.map(c=>'<option>'+c+'</option>').join('')+'</select></label>'+field('Gross project pay','gross',250)+field('Platform fee (%)','fee',10,'0.01',100)+field('Direct expenses','expenses',15)+field('Delivery hours','delivery',10,'0.01',10000)+field('Research, bidding & admin hours','admin',2,'0.01',10000)+field('Target hourly earnings','target',20)+'</div><p class="help" style="margin-top:16px">Use the actual expected platform fee. Taxes, exchange rates, refunds and unplanned work are not estimated.</p><p id="calc-error" role="alert" class="error"></p><button type="submit">Calculate earnings</button></form><section class="result" id="estimate" aria-live="polite"></section></div>';}
function calculate(){try{const x=W.evaluate(Object.fromEntries(new FormData($('#calculator'))));$('#calc-error').textContent='';$('#estimate').innerHTML='<p class="help">Estimated effective hourly earnings</p><div class="big">'+esc(money(x.rate,x.currency))+'</div><p>'+esc(x.meets?'Meets your stated hourly target':'Below your stated hourly target')+'</p><hr><p class="help">Before tax, after entered costs</p><div class="big">'+esc(money(x.net,x.currency))+'</div><dl><dt>Gross project pay</dt><dd>'+esc(money(x.gross,x.currency))+'</dd><dt>Platform fees</dt><dd>'+esc(money(x.fee,x.currency))+'</dd><dt>Direct expenses</dt><dd>'+esc(money(x.expenses,x.currency))+'</dd><dt>Total hours</dt><dd>'+esc(x.total.toFixed(2))+'</dd><dt>Hourly target</dt><dd>'+esc(money(x.target,x.currency))+'</dd></dl><p class="help" style="margin-top:20px">This is an estimate, not guaranteed earnings.</p>';}catch(e){$('#calc-error').textContent=e.message;$('#estimate').textContent='Enter valid project details to see an estimate.';}}
function checkPage(){return heading('Opportunity check','Work through warning signs before trusting an offer.')+'<div class="grid"><form id="checkform" class="card"><h2>What have you observed?</h2><p class="help">Select Yes, No or Not sure for each warning sign. These answers are not a verified risk score.</p>'+W.checks.map(([id,label])=>'<label class="checkrow"><span>'+esc(label)+'</span><select name="'+id+'"><option value="unknown">Not sure</option><option value="yes">Yes</option><option value="no">No</option></select></label>').join('')+'<button type="submit" style="margin-top:15px">Review warning signs</button></form><div class="card" id="check-result" aria-live="polite"></div></div>';}
function checkResult(){const r=W.risks(Object.fromEntries(new FormData($('#checkform'))));const list=a=>'<ul class="checks">'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';$('#check-result').innerHTML='<h2>Review summary</h2>'+
 (r.yes.length?'<div class="flag red"><strong>Pause and independently verify.</strong><p>Warning signs reported:</p>'+list(r.yes)+'Do not pay or transfer money to obtain work.</div>':r.unknown.length?'<div class="flag"><strong>More information needed.</strong> No warning signs reported yet, but you still have unanswered questions.</div>':'<div class="flag neutral"><strong>No listed warning signs reported.</strong> This does not certify that the offer is legitimate.</div>')+
 (r.unknown.length?'<h3 style="margin-top:18px">Still to verify</h3>'+list(r.unknown):'')+
 '<h3 style="margin-top:20px">Next steps</h3><ul class="checks"><li>Find the employer’s official website independently and verify the opening or recruiter through trusted contact details.</li><li>Ask for written scope, payment terms and a clear hiring process.</li><li>Do not send sensitive documents until you have verified who is requesting them.</li></ul><p class="source">Further guidance: <a href="https://consumer.ftc.gov/articles/job-scams" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">FTC job scams</a> (US consumer guidance).</p>';}
function trackerSavingControl(){
  if(sample)return '';
  return '<div data-tracker-control><p class="help">Tracker saving is '+(trackerWriteEnabled?'enabled for this tab until reload.':storageState==='ready'?'off for this tab. Existing records remain available to review and export.':'off for this tab. Saved data was not changed; review the storage warning for recovery.')+' The tracker is unencrypted; do not store CVs or sensitive information.</p>'+button(trackerWriteEnabled?'Disable tracker saving':'Enable tracker saving','toggle-tracker-saving','secondary')+'</div>';
}
function requestTrackerSaving(){
  if(sample)throw Error('Exit example mode first.');
  if(storageState==='unavailable')throw Error('Browser storage is unavailable; tracker saving cannot be enabled.');
  if(trackerWriteEnabled)return true;
  if(!confirm('Enable unencrypted tracker saving in this browser tab until reload? Anyone with browser access may read saved tracker records. Do not store CVs or sensitive information.'))return false;
  trackerWriteEnabled=true;const control=$('[data-tracker-control]');if(control)control.outerHTML=trackerSavingControl();return true;
}
function tracker(){return heading('Application tracker','Follow your job applications and freelance projects.',button('Add opportunity','add'))+'<div class="card"><p class="help">Tracker records are saved unencrypted in this browser. Keep CVs, job descriptions, assessment reports and sensitive personal details out of tracker fields.</p>'+trackerSavingControl()+'<div class="filterbar"><label>Search<input id="search" placeholder="Search opportunities" value="'+esc(filters.query)+'"></label><label>Stage<select id="filter-stage"><option value="all">All stages</option>'+W.stages.map(s=>'<option '+(filters.stage===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>Type<select id="filter-type"><option value="all">All types</option><option value="job" '+(filters.type==='job'?'selected':'')+'>Job</option><option value="freelance" '+(filters.type==='freelance'?'selected':'')+'>Freelance</option></select></label></div><div id="entries"></div></div>';}
function entries(){const list=W.filter(recs(),filters.query,filters.stage,filters.type);$('#entries').innerHTML=list.length?list.map(r=>'<article class="entry"><div><h3>'+esc(r.title)+'</h3><p>'+esc(r.company||'Company not specified')+' · '+esc(r.type==='job'?'Job':'Freelance')+'</p><span class="pill">'+esc(r.stage)+'</span>'+(r.followup?'<span class="pill '+(r.followup<=today()&&r.stage!=='Closed'?'overdue':'')+'">Follow up '+esc(r.followup)+'</span>':'')+(r.notes?'<p>'+esc(r.notes)+'</p>':'')+(r.source?'<a href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Open source listing</a>':'')+'</div><div class="actions">'+(sample?'':button('Edit','edit:'+esc(JSON.stringify(r.id)),'secondary')+button('Delete','delete:'+esc(JSON.stringify(r.id)),'danger'))+'</div></article>').join(''):'<div class="empty"><h3>No matching opportunities</h3><p>Add a job or freelance project, or change your filters.</p></div>';}
function privacy(){if(sample)return heading('Data & privacy','Example mode does not access your personal backup files.')+'<section class="card"><h2>Backups are unavailable in example mode</h2><p>Exit the example to export or restore your own records.</p></section>';return heading('Data & privacy','Your application history stays in this browser.')+'<div class="grid"><section class="card"><h2>Tracker saving</h2>'+trackerSavingControl()+'<h2>Back up your records</h2><p>Download a JSON backup or restore a backup you created. Restoring replaces your current records after confirmation.</p><div class="actions">'+button('Export JSON backup','export')+button('Restore JSON backup','restore','secondary')+'</div><input id="backup-file" type="file" accept=".json,application/json" hidden><h3>Clear tracker records</h3><p class="help">This affects only this browser’s tracker. It cannot remove downloaded backups or guarantee secure erasure.</p>'+button('Clear tracker records','clear-tracker','danger')+'</section><section class="card"><h2>Privacy limitations</h2><p>There are no accounts, cloud services or analytics. Only the optional legacy tracker uses browser local storage, which is not encrypted. The separate private workspace is session-only and is never included in tracker backups. Avoid storing passwords, government IDs, banking details or private documents.</p><p>Clearing browser data or changing devices may remove access. Backups can contain your personal notes and should be kept securely.</p></section></div>';}
function learningPage(){return heading('Free learning advisor','Find practical, zero-cost study resources for your next career step.')+'<div class="grid"><form class="card" id="learning-form"><h2>What would you like to learn?</h2><div class="formgrid"><label class="wide">Target skill<select name="topic">'+Object.entries(W.learningTopics).map(([id,label])=>'<option value="'+id+'">'+esc(label)+'</option>').join('')+'</select></label><label>Course language<select name="language"><option value="en">English</option><option value="es">Español</option></select></label><label>Experience in this skill<select name="level"><option value="new">New to this skill</option><option value="experienced">Some experience</option></select></label><label class="wide">Country (optional)<select name="country"><option value="unspecified">Prefer not to say</option><option value="CR">Costa Rica</option><option value="IN">India</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="EU">European Union</option><option value="LATAM">Latin America</option><option value="other">Other country</option></select></label><label class="wide">Learning goal<select name="goal"><option value="study">Free study (credential optional)</option><option value="award">Free study and free completion award</option></select></label></div><p class="help" style="margin-top:16px">Your choices stay in this tab. No account, AI provider, or saved profile. This starter catalog covers selected topics and English/Spanish. External providers may ask for registration.</p><div class="actions"><button type="submit">Find free resources</button><button type="reset" class="secondary">Clear preferences</button></div></form><section class="card"><h2>How recommendations work</h2><p>We match your selected skill, course language, and experience locally. Country is used for known public programs only; international course eligibility is not guaranteed.</p><p>We distinguish free study from free credentials. Travel, internet, devices, optional exams and provider-specific expenses are not included. Confirm fees and eligibility with the provider before enrolling.</p></section></div><section id="learning-results" aria-live="polite" style="margin-top:20px"></section>';}
function learningResults(){const f=Object.fromEntries(new FormData($('#learning-form'))),r=W.learningMatches({...f,awardOnly:f.goal==='award'},today()),target=$('#learning-results');
  const href=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(label)+'</a>';
  if(r.stale){target.innerHTML='<div class="card"><h2>Catalog needs rechecking</h2><p>We cannot currently confirm that these entries remain free. No recommendations are shown until the catalog is refreshed.</p></div>';return;}
  const course=c=>'<article class="card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.provider)+' · <strong>'+(c.verification==='verified-current'?'Free study (current source check)':'Free study in earlier review')+'</strong> · '+esc(c.level)+(c.minutes!==null?' · approx. '+esc(Math.round(c.minutes/60*10)/10)+' hours':' · duration not verified')+'</p><p>'+esc(c.why)+'</p><p><strong>Completion:</strong> '+(c.verification==='verified-current'?'':'Earlier review: ')+esc(c.award)+'</p><p>'+esc(c.account)+'</p><p class="help">Last verified '+esc(c.checked)+'. '+(c.verification==='verified-current'?'Latest public source check completed.':'Latest source check was unavailable; earlier review only. Confirm current terms.')+' '+esc(c.region)+' '+esc(c.assessment)+' '+esc(c.limitations)+'</p>'+href(c.url,'Open free course or catalog')+'</article>';
  const region=c=>'<article class="card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.details)+'</p><p class="help">Public program information last checked '+esc(c.checked)+'. '+(c.verification==='verified-current'?'Latest public source check completed.':'Latest source check unavailable.')+' Enrollment and eligibility are not confirmed.</p>'+href(c.url,'Browse public program')+' · '+href(c.source,'Cost and eligibility source')+'</article>';
  target.innerHTML='<h2>Suggested resources</h2>'+(r.courses.length?'<div class="grid">'+r.courses.map(course).join('')+'</div>':'<div class="card"><p>No matching confirmed free courses in this starter catalog. Change your preferences or check back after the catalog expands.</p></div>')+(r.regional.length?'<h2 style="margin-top:18px">Public resources for your country</h2><div class="grid">'+r.regional.map(region).join('')+'</div>':'')+'<p class="help" style="margin-top:12px">Opening a provider link takes you to their website and privacy policy. No personal preferences are attached to the link.</p>';
}
function privatePage(){
  if(window.top!==window.self)return heading('CV &amp; Job Comparison','Open the standalone app directly before using this workspace.')+'<section class="card"><p>The private workspace does not accept input inside an embedded frame.</p></section>';
  if(sample)return heading('CV &amp; Job Comparison','Exit example mode to use the synthetic-only private workspace test.')+'<section class="card"><p>Example mode does not accept or export private draft text.</p></section>';
  return heading('CV &amp; Job Comparison','Fictional details only. Work stays in this tab and clears when you leave or reload.')+'<section class="card cv-builder" id="cv-builder"></section>'+
  '<section class="card"><h2>Prototype — fictional text only</h2><p>Use made-up profile notes and job text to test this workspace. Do not paste a real CV or personal information yet. Nothing is saved by the workspace; leaving the workspace, clearing it or reloading loses the draft. No account or AI service is used.</p>'+
  '<details id="draft-notes"><summary>Optional profile notes</summary><label for="private-profile">Fictional profile notes</label><textarea class="wide" id="private-profile" rows="7" maxlength="'+W.privateTextLimit+'" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" aria-describedby="private-limits"></textarea>'+
  '</details><details id="draft-job"><summary>Compare with a job</summary><label for="private-job">Fictional job description</label><textarea class="wide" id="private-job" rows="7" maxlength="'+W.privateTextLimit+'" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" aria-describedby="private-limits"></textarea></details>'+
  '<p id="private-limits" class="help">Up to '+W.privateTextLimit+' characters per field. No sensitive identity information, credentials, financial or medical information. Browser or device features and extensions may retain or access text; use a trusted device.</p>'+
  '<p id="private-status" role="status" aria-live="polite">No draft text yet.</p><p id="private-error" role="alert" class="error"></p><div class="actions"><button type="button" data-action="export-private" id="private-export" class="secondary" disabled>Download local draft</button><button type="button" data-action="return-to-cv">Start or review my CV</button><button type="button" data-action="clear-private" class="secondary">Clear private workspace</button></div>'+
  '<p class="help">Downloaded text is unencrypted and may be copied or synced by your device. Clearing this workspace will not delete downloaded files. The CV builder uses only the facts you confirm.</p></section><section class="card cv-builder" id="job-review"></section>';
}
function syncPrivateFields(){
  const profile=$('#private-profile'),job=$('#private-job');
  if(!profile||!job||sample||window.top!==window.self)return false;
  try{
    privateSession.replaceDraft(profile.value,job.value);
    const c=privateSession.counts();
    $('#private-status').textContent=privateSession.hasText()?'Draft in memory: '+c.profile+' profile characters and '+c.job+' job characters.':'No draft text yet.';
    $('#private-error').textContent='';
    $('#private-export').disabled=!privateSession.hasText();
    return true;
  }catch{
    $('#private-error').textContent='Use text within the private workspace limits.';
    $('#private-export').disabled=true;
    return false;
  }
}
function privateHasInput(){
  return cvHasInput()||privateSession.hasText()||Boolean($('#private-profile')?.value||$('#private-job')?.value);
}
function clearPrivate(){
  let failed=false;
  const attempt=fn=>{try{fn();}catch{failed=true;}};
  // Clear each store even when another control cannot render or reset.
  attempt(()=>jobClear());attempt(()=>cvClear());attempt(()=>privateSession.clear());
  attempt(()=>{const p=$('#private-profile');if(p)p.value='';});
  attempt(()=>{const j=$('#private-job');if(j)j.value='';});
  attempt(()=>{if($('#private-status'))$('#private-status').textContent='No draft text yet.';});
  attempt(()=>{if($('#private-error'))$('#private-error').textContent='';});
  attempt(()=>{if($('#private-export'))$('#private-export').disabled=true;});
  for(const url of [...privateDownloads])attempt(()=>{URL.revokeObjectURL(url);privateDownloads.delete(url);});
  if(failed){
    // A failed redraw may have left a stale preview or report visible.
    attempt(()=>$('#job-review')?.replaceChildren());attempt(()=>$('#cv-builder')?.replaceChildren());attempt(()=>$('#cv-print')?.replaceChildren());
    attempt(()=>{const e=$('#private-error');if(e)e.textContent='Some workspace controls could not reset. Please reload or close this tab.';});
  }
}
function leavePrivate(){
  if(view!=='private')return true;
  if(privateHasInput()&&!confirm('Leave the private workspace and discard the unsaved draft?'))return false;
  clearPrivate();
  return true;
}
function exportPrivateDraft(){
  if(view!=='private'||!syncPrivateFields()||!privateSession.hasText())return;
  if(!confirm('Download an unencrypted local text draft? Your device or sync service may retain the file. Clearing the workspace will not delete it.'))return;
  const blob=new Blob([privateSession.exportText()],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  privateDownloads.add(url);
  const a=document.createElement('a');a.href=url;a.download='open-workbench-local-draft.txt';document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>{URL.revokeObjectURL(url);privateDownloads.delete(url);},2000);}
}
window.addEventListener('pagehide',clearPrivate);
window.addEventListener('pageshow',()=>{if(view==='private')clearPrivate();});
function render(){document.querySelectorAll('[data-view]').forEach(b=>{const a=b.dataset.view===view;b.classList.toggle('active',a);if(a)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const html=({dashboard,evaluate:evaluator,check:checkPage,tracker,learning:learningPage,private:privatePage,data:privacy})[view]();
  $('#screen').innerHTML=(sample?'<div class="sample-banner"><span>Example mode — synthetic records only. Your saved records are unchanged.</span>'+button('Exit example','exit-sample')+'</div>':'')+html+'<p class="footnote">Open Workbench · Version 0.1.0 · MIT licensed · No automatic applications or employer verification.</p>';
  if(view==='evaluate'){calculate();$('#calculator').addEventListener('submit',e=>{e.preventDefault();calculate();});$('#calculator').addEventListener('input',calculate);}
  if(view==='check'){checkResult();$('#checkform').addEventListener('submit',e=>{e.preventDefault();checkResult();});$('#checkform').addEventListener('change',checkResult);}
  if(view==='tracker'){entries();$('#search').addEventListener('input',e=>{filters.query=e.target.value;entries();});$('#filter-stage').addEventListener('change',e=>{filters.stage=e.target.value;entries();});$('#filter-type').addEventListener('change',e=>{filters.type=e.target.value;entries();});}
  if(view==='learning'){
    const form=$('#learning-form'),results=$('#learning-results');
    form.addEventListener('submit',e=>{e.preventDefault();learningResults();});form.addEventListener('reset',()=>{results.replaceChildren();});form.addEventListener('change',()=>{results.replaceChildren();});
    results.addEventListener('click',e=>{const link=e.target.closest('a');if(!link)return;try{
      const f=Object.fromEntries(new FormData(form)),r=W.learningMatches({...f,awardOnly:f.goal==='award'},today());
      if(r.stale||![...r.courses.map(c=>c.url),...r.regional.flatMap(c=>[c.url,c.source])].includes(link.href))throw Error('This resource needs a fresh review before opening.');
    }catch(err){e.preventDefault();results.replaceChildren();announce(err.message);}});
  }
  if(view==='private'&&$('#private-profile')){clearPrivate();$('#private-profile').addEventListener('input',syncPrivateFields);$('#private-job').addEventListener('input',()=>{syncPrivateFields();jobInvalidate();});cvInit();jobInit();}
  if(view==='data'&&!sample)$('#backup-file').addEventListener('change',restore);
}
function go(v){if(view==='private'){if(v==='private')return;if(!leavePrivate())return;}view=v;render();$('#main').focus();window.scrollTo(0,0);}
function resetTrackerEditor(){
  $('#record-form').reset();
  $('#record-error').textContent='';
  editing=null;
}
function openEditor(id){if(!['dashboard','tracker'].includes(view)){announce('Open the application tracker to edit a record.');return;}if(sample){announce('Exit example mode to add a real opportunity.');return;}if(storageState!=='ready'){announce('Saved records are unavailable. Review the storage warning before editing.');return;}if(!requestTrackerSaving())return;editing=id;const r=id?data.records.find(x=>x.id===id):null;if(id&&!r)return;const f=$('#record-form');f.reset();$('#stage-select').innerHTML=W.stages.map(s=>'<option>'+s+'</option>').join('');if(r)for(const k of ['title','company','type','stage','followup','source','notes'])f.elements[k].value=r[k];$('#editor-title').textContent=id?'Edit opportunity':'Save opportunity';$('#record-error').textContent='';$('#editor').showModal();}
$('#record-form').addEventListener('submit',async e=>{e.preventDefault();if(!['dashboard','tracker'].includes(view)){announce('Open the application tracker to edit a record.');return;}if(mutating)return;mutating=true;try{const x=Object.fromEntries(new FormData(e.target));x.id=editing||crypto.randomUUID();const r=W.record(x);await persist({version:1,records:editing?data.records.map(q=>q.id===editing?r:q):[...data.records,r]});$('#editor').close();resetTrackerEditor();go('tracker');announce('Opportunity saved.');}catch(err){$('#record-error').textContent=err.message;}finally{mutating=false;}});
$('#cancel-editor').addEventListener('click',()=>{if(!mutating){$('#editor').close();resetTrackerEditor();}});
$('#editor').addEventListener('cancel',e=>{if(mutating)e.preventDefault();else resetTrackerEditor();});
function download(snapshot){const blob=new Blob([W.backupJSON(snapshot)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='open-workbench-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
function downloadOriginalTracker(raw){
  if(!W.wellFormedText(raw))throw Error('Original tracker data contains unsupported Unicode; no file was exported. Keep the browser data and seek help before replacing it.');
  if(new TextEncoder().encode(raw).length>W.backupByteLimit)throw Error('Original tracker data exceeds 25 MB; no file was exported.');
  const u=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='open-workbench-original-tracker.json';document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
}
async function exportBackup(){
  if(sample)throw Error('Exit example mode before exporting your own records.');
  if(!['ready','unsupported'].includes(storageState))throw Error('Original readable records are unavailable; refusing to export an empty substitute.');
  const originalOnly=storageState==='unsupported';
  if(originalOnly&&!confirm('Download the original unencrypted tracker data, including extra fields? This file is not a validated backup and may contain sensitive information.'))return;
  const expected=rawAtLoad;
  const readAndDownload=()=>{
    if(sample)throw Error('Exit example mode before exporting your own records.');
    let current;try{current=localStorage.getItem(STORAGE);}catch{throw Error('Browser storage is unavailable; no backup was exported.');}
    if(current!==expected||rawAtLoad!==expected)throw Error('Saved records changed in another tab. Reload before exporting a backup.');
    if(originalOnly){if(current===null)throw Error('Original tracker data is unavailable.');downloadOriginalTracker(current);return;}
    // Export only the validated current snapshot, never a stale in-memory substitute.
    const snapshot=current===null?{version:1,records:[]}:W.validate(JSON.parse(current));
    download(snapshot);
  };
  // On browsers without Web Locks, this remains a synchronous read-only snapshot.
  if(navigator.locks)await navigator.locks.request(STORAGE,readAndDownload);else readAndDownload();
}
async function restore(e){
  const f=e.target.files[0];if(!f||mutating)return;mutating=true;
  const expectedRaw=rawAtLoad,unsupported=storageState==='unsupported',recoverCorrupt=storageState==='corrupt'||unsupported;
  try{
    if(sample)throw Error('Exit example mode first.');
    if(storageState==='unavailable')throw Error('Browser storage is unavailable. Enable storage and reload before restoring a backup.');
    if(f.size>W.backupByteLimit)throw Error('Backup exceeds 25 MB.');
    let contents;
    try{contents=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}
    catch{throw Error('Backup could not be read as valid UTF-8. No records were changed.');}
    const parsed=JSON.parse(contents),next=W.validate(parsed);
    if(W.hasUnknownTrackerFields(parsed))throw Error('Backup includes fields this version cannot preserve. No records were changed.');
    const prompt=unsupported?'Replace saved tracker data with '+next.records.length+' validated backup records? Extra fields in the original will be lost. Export the original backup first if needed.':recoverCorrupt?'Replace the unreadable saved data with '+next.records.length+' validated backup records? This replacement cannot be undone.':'Replace your current records with '+next.records.length+' validated records? Export a backup first if needed.';
    const enabling=!trackerWriteEnabled;
    if(confirm(prompt+(enabling?' This saves unencrypted tracker records and enables tracker saving for this tab until reload.':''))){
      const previous=trackerWriteEnabled;trackerWriteEnabled=true;
      try{await persist(next,expectedRaw,{recoverCorrupt});}catch(err){trackerWriteEnabled=previous;throw err;}
      render();announce('Backup restored.');
    }
  }catch(err){announce(err.message);}finally{mutating=false;e.target.value='';}
}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||mutating)return;try{if(b.dataset.view){go(b.dataset.view);return;}if(b.id==='sample'){if(!leavePrivate())return;sample=true;filters={query:'',stage:'all',type:'all'};go('dashboard');return;}const a=b.dataset.action;if(!a)return;
  // Move focus within the same private session without re-rendering either editor.
  if(a==='return-to-cv'&&cvActive()){
    ($('#cv-step-title')||$('#cv-builder button')).focus();
    return;
  }
  if(a==='continue-comparison'&&cvActive()&&cvReviewed){
    $('#draft-job').open=true;
    const field=$('#private-job');
    const target=jobFresh()?$('#job-review h2'):$('#job-review [data-job-action="analyze"]');
    (field.value.trim()?target:field).focus();
    return;
  }
  if(a.startsWith('begin-')){
    go('private');
    if(!$('#cv-builder'))return;
    if(a==='begin-compare'){
      $('#draft-job').open=true;
      $('#private-job').focus();
    }else cvAction('cv-start:'+a.slice(6));
    return;
  }
  if(a.startsWith('go-'))go(a.slice(3));else if(a==='exit-sample'){sample=false;filters={query:'',stage:'all',type:'all'};go('dashboard');}
  else if(a==='toggle-tracker-saving'){if(trackerWriteEnabled){trackerWriteEnabled=false;render();$('[data-action="toggle-tracker-saving"]')?.focus();announce('Tracker saving disabled for this tab. Existing records were not deleted.');}else if(requestTrackerSaving()){render();$('[data-action="toggle-tracker-saving"]')?.focus();announce('Tracker saving enabled for this tab until reload.');}}
  else if(a==='add')openEditor(null);else if(a.startsWith('edit:'))openEditor(JSON.parse(a.slice(5)));else if(a.startsWith('delete:')){const id=JSON.parse(a.slice(7));if(!data.records.some(r=>r.id===id)||!requestTrackerSaving())return;if(confirm('Delete this opportunity?')){mutating=true;try{await persist({version:1,records:data.records.filter(r=>r.id!==id)});render();announce('Opportunity deleted.');}finally{mutating=false;}}}
  else if(a==='clear-private'){if(view==='private'&&(!privateHasInput()||confirm('Clear this unsaved private draft?'))){clearPrivate();if($('#draft-notes').open)$('#private-profile').focus();else $('#cv-builder button')?.focus();}}
  else if(a==='clear-tracker'){
    if(view!=='data'||sample)throw Error('Open Data & privacy to clear tracker records.');
    if(storageState!=='ready')throw Error('Tracker records are unavailable; no records were changed.');
    if(!data.records.length){announce('There are no tracker records to clear.');return;}
    if(!confirm('Delete all tracker records from this browser? Export a backup first if needed. Downloaded files are not removed.'))return;
    mutating=true;try{await persist({version:1,records:[]},rawAtLoad,{confirmedClear:true});filters={query:'',stage:'all',type:'all'};resetTrackerEditor();render();announce('Tracker records cleared from this browser.');}finally{mutating=false;}
  }
  else if(a==='export-private')exportPrivateDraft();
  else if(a.startsWith('cv-'))cvAction(a);
  else if(a==='export'){mutating=true;try{await exportBackup();}finally{mutating=false;}}
  else if(a==='restore'){if(sample)throw Error('Exit example mode first.');$('#backup-file').click();}
}catch(err){announce(err.message);}});
render();
