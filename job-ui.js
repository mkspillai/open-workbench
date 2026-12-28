'use strict';
// Synthetic-only job review. All inputs, decisions and exports stay in this tab.
let jobReviewState=null;
const jobPriorities={required:'Required',preferred:'Preferred',unclear:'Unclear'};
const jobStatuses={unreviewed:'Not reviewed',documented:'Documented',partial:'Partial evidence — confirm',transferable:'Transferable — confirm',confirm:'Needs confirmation',missing:'Not evidenced'};
function jobClear(){jobReviewState=null;jobRender();}
// Retain a prior review in memory, but never display or export it while its
// source inputs differ. Exact restoration makes the existing review usable again.
function jobInvalidate(){if(jobReviewState){jobReviewState.suspended=!jobInputsMatch();jobRender();}}
function jobSuspend(){if(jobReviewState){jobReviewState.suspended=true;jobRender();}}
function jobRender(){
  const root=$('#job-review');if(!root)return;
  const sourceDays=(Date.parse(today())-Date.parse('2026-12-28'))/86400000;
  const sourceStatus=Number.isFinite(sourceDays)&&sourceDays>=0&&sourceDays<=31?'Public descriptions checked 28 December 2026.':'Source review is overdue or the device date is earlier than the last check. Recheck the provider descriptions before relying on this guidance.';
  let html='<h2 tabindex="-1">Compare a fictional job with your CV</h2><p class="help">Confirm your CV preview first, then review each requirement yourself. Missing wording does not prove you lack a skill. Nothing is sent to an employer or screening system.</p><button type="button" data-job-action="analyze">Review job text</button><p class="error" role="alert" id="job-error"></p>';
  html+='<details><summary>How application screening can work</summary><p>Some systems extract CV text into fields, while recruiters may search for skills or use AI-assisted search. Employers can also configure application questions. Their tools and decisions vary; no format or phrase guarantees a result.</p><p><a href="https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Greenhouse: parsing limitations</a> · <a href="https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Greenhouse: application rules</a> · <a href="https://www.linkedin.com/help/recruiter/answer/a9655028" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">LinkedIn: AI-assisted search</a></p><p class="help" id="screening-source-status">'+sourceStatus+' Provider features and employer configurations may change. Opening a link goes to the provider; your CV and job text are not included in it.</p></details>';
  if(!jobReviewState){root.innerHTML=html;return;}
  if(!jobFresh()){
    root.innerHTML=html+'<p role="status">Your previous review is paused and remains in this session until you replace it, clear the workspace or leave. Restore its original CV and job text and confirm the CV preview to recover it, or review the current text and choose whether to replace it.</p>';
    return;
  }
  html+='<p class="help">Check the complete job text above: automatic extraction can miss or combine requirements. Select a missed passage in the job text, then add it here. Correct every classification and confirm any evidence yourself.</p><button type="button" data-job-action="add" class="secondary">Add selected job text</button>';
  if(!jobReviewState.rows.length)html+='<p>No requirements were detected. Select text in the job description and add it for review.</p>';
  html+=jobReviewState.rows.map((r,i)=>{
    const matches=jobReviewState.facts.map(f=>({fact:f,words:JobModel.sharedTerms(r.sourceSpan,f.text)})).filter(m=>m.words.length);
    const hints=matches.length?'<p class="help">Possible shared words (not proof of qualification; check context and negation):</p><ul>'+matches.slice(0,5).map(m=>'<li>'+esc(m.words.join(', '))+' — '+esc(m.fact.text)+'</li>').join('')+'</ul>'+(matches.length>5?'<p class="help">More CV entries also contain shared words; check the evidence list.</p>':''):'<p class="help">No exact shared words found. Related experience may still be relevant; check your evidence.</p>';
    return '<fieldset class="cv-record" tabindex="-1"><legend>Requirement '+(i+1)+'</legend><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.sourceSpan)+'</p>'+hints+
    '<label>Priority<select data-job-row="'+i+'" data-job-field="designation">'+Object.entries(jobPriorities).map(([v,l])=>cvOption(v,l,r.designation)).join('')+'</select></label>'+
    '<label>Your assessment<select data-job-row="'+i+'" data-job-field="status">'+Object.entries(jobStatuses).map(([v,l])=>cvOption(v,l,r.status)).join('')+'</select></label>'+
    '<label>Confirmed CV evidence<select data-job-row="'+i+'" data-job-field="evidence"><option value="">No CV evidence selected</option>'+jobReviewState.facts.map(f=>cvOption(f.id,f.text,r.evidence)).join('')+'</select></label>'+
    '<p class="help">Choose a confirmed CV entry for documented, partial or transferable evidence. For work authorization, licenses or availability, verify the actual condition; a word match alone cannot establish eligibility.</p><button type="button" class="secondary" data-job-action="remove" data-job-index="'+i+'">Remove requirement '+(i+1)+'</button></fieldset>';}).join('');
  html+='<div class="actions"><button type="button" data-job-action="report">Show action report</button><button type="button" data-job-action="download" class="secondary">Download action report</button></div><div id="job-report" aria-live="polite"></div>'+
    '<h3>Explore free learning</h3><p class="help">If you have confirmed a genuine learning need, choose a topic. A missing CV phrase alone is not a reason to take a course.</p><div class="formgrid"><label class="wide">Requirement you want to learn for<select id="job-gap"></select></label><label>Topic<select id="job-topic">'+Object.entries(W.learningTopics).map(([v,l])=>cvOption(v,l,'')).join('')+'</select></label><label>Course language<select id="job-language"><option value="en">English</option><option value="es">Español</option></select></label><label>Country<select id="job-country"><option value="unspecified">Prefer not to say</option><option value="CR">Costa Rica</option><option value="IN">India</option><option value="other">Other country</option></select></label></div><label class="cv-check"><input type="checkbox" id="job-gap-confirm"><span>I have confirmed this is a skill I want to develop.</span></label><p class="help">Provider accounts, exam fees and country restrictions may apply. No profile text is included in provider links.</p><button type="button" data-job-action="learn">Find free study</button><div id="job-learning" aria-live="polite"></div>';
  root.innerHTML=html;
  jobUpdateGaps();
}
function jobUpdateGaps(){
  const select=$('#job-gap');if(!select||!jobReviewState)return;
  select.innerHTML='<option value="">Choose a not-evidenced requirement</option>'+jobReviewState.rows.map((r,i)=>r.status==='missing'?cvOption(String(i),r.sourceSpan,''):'').join('');
  const confirmed=$('#job-gap-confirm');if(confirmed)confirmed.checked=false;
  $('#job-learning')?.replaceChildren();
}
function jobError(message){const el=$('#job-error');if(el)el.textContent=message;}
function jobInputsMatch(){
  try{return Boolean(jobReviewState&&cvReviewed&&$('#private-job').value===jobReviewState.posting&&JSON.stringify(CVModel.confirmedProfile(cvDraft))===jobReviewState.profile);}
  catch{return false;}
}
function jobFresh(){return Boolean(jobReviewState&&!jobReviewState.suspended&&jobInputsMatch());}
function jobAnalyze(){
  if(!syncPrivateFields()||!cvReviewed)throw Error('Confirm the CV preview and enter a fictional job description first.');
  const profile=CVModel.confirmedProfile(cvDraft),posting=$('#private-job').value;
  if(!posting.trim())throw Error('Enter a fictional job description first.');
  const facts=[];
  for(const group of ['experience','projects','education','skills'])for(const row of profile[group]){
    const period=[row.start?'From '+row.start:'',row.end?'Until '+row.end:''].filter(Boolean).join(' ');
    const text=[row.title||row.text,row.organization,period,row.date?'Date: '+row.date:'',row.evidence,row.status&&row.status!=='unknown'?row.status:''].filter(Boolean).join(' — ');
    facts.push({id:row.id,text:group+': '+text});
  }
  const rows=JobModel.parsePosting(posting).map(r=>({...r,status:'unreviewed',evidence:''}));
  const snapshot=JSON.stringify(profile);
  if(jobReviewState&&jobReviewState.posting===posting&&jobReviewState.profile===snapshot){jobReviewState.suspended=false;jobRender();$('#job-review h2')?.focus();return;}
  if(jobReviewState&&!confirm('Replace the previous unsaved job review? Its assessments will be discarded.'))return;
  jobReviewState={posting,profile:snapshot,facts,rows,suspended:false};jobRender();$('#job-review h2')?.focus();
}
function jobAdd(){
  const field=$('#private-job'),selected=field.value.slice(field.selectionStart,field.selectionEnd),text=selected.trim();
  if(!text||text.length>2000)throw Error('Select up to 2,000 characters in the job description first.');
  const start=field.selectionStart+selected.indexOf(text),end=start+text.length;
  if(jobReviewState.rows.length>=JobModel.maxCriteria)throw Error('Review at most 80 requirements.');
  if(jobReviewState.rows.some(r=>r.start===start&&r.end===end))throw Error('That passage is already included.');
  jobReviewState.rows.push({start,end,sourceSpan:text,designation:'unclear',status:'unreviewed',evidence:''});jobRender();$('#job-review fieldset:last-of-type')?.focus();
}
function jobReport(){
  if(!jobReviewState.rows.length)throw Error('Add at least one job requirement first.');
  const rows=[...jobReviewState.rows].sort((a,b)=>({required:0,unclear:1,preferred:2})[a.designation]-({required:0,unclear:1,preferred:2})[b.designation]);
  const reviewed=rows.filter(r=>r.status!=='unreviewed').length;
  const lines=['Open Workbench — local action report','Fictional testing only. This is not an eligibility decision or a hiring prediction.',`Reviewed: ${reviewed} of ${rows.length} requirements.`, 'Required items appear first; confirm uncertain eligibility with the employer.',''];
  for(const r of rows){
    const fact=jobReviewState.facts.find(f=>f.id===r.evidence);
    if(['documented','partial','transferable'].includes(r.status)&&!fact)throw Error('Select confirmed CV evidence for each documented, partial or transferable assessment.');
    const action={unreviewed:'Review this requirement.',documented:'Check that the evidence is relevant and accurately worded.',partial:'Review which parts the evidence supports and clarify what remains uncertain.',transferable:'Confirm whether this experience applies to the role.',confirm:'Clarify the requirement or your evidence.',missing:'Decide whether to clarify, apply with existing evidence, or build the missing evidence.'}[r.status];
    lines.push('Requirement: '+r.sourceSpan,'Priority: '+jobPriorities[r.designation],'Your assessment: '+jobStatuses[r.status],...(fact?['Selected CV evidence: '+fact.text]:[]),'Next action: '+action,'');
  }
  return lines.join('\n');
}
function jobLearn(){
  const index=$('#job-gap').value;
  if(index===''||!jobReviewState.rows[Number(index)]||jobReviewState.rows[Number(index)].status!=='missing'||!$('#job-gap-confirm').checked)throw Error('Choose a not-evidenced requirement and confirm that you want to develop it.');
  const r=W.learningMatches({topic:$('#job-topic').value,language:$('#job-language').value,level:'new',country:$('#job-country').value,awardOnly:false},today());
  const out=$('#job-learning');
  if(r.stale){out.textContent='The catalog needs rechecking before it can recommend courses.';return;}
  out.innerHTML=r.courses.length?'<ul>'+r.courses.map(c=>'<li><a href="'+esc(c.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(c.title)+'</a> — '+esc(c.award)+' '+esc(c.account)+' Checked '+esc(c.checked)+'.</li>').join('')+'</ul>':'<p>No confirmed free study found for these preferences. Check provider terms and eligibility.</p>';
}
function jobInit(){
  const root=$('#job-review');if(!root)return;
  root.addEventListener('change',e=>{
    const el=e.target;if(!jobFresh())return;
    if(['job-gap','job-topic','job-language','job-country','job-gap-confirm'].includes(el.id)){
      if(el.id==='job-gap'||el.id==='job-topic')$('#job-gap-confirm').checked=false;
      $('#job-learning')?.replaceChildren();return;
    }
    if(!el.matches('[data-job-row][data-job-field]'))return;
    const row=jobReviewState.rows[Number(el.dataset.jobRow)],field=el.dataset.jobField;
    if(!row||!['designation','status','evidence'].includes(field))return;
    if(field==='designation'&&!Object.hasOwn(jobPriorities,el.value))return;
    if(field==='status'&&!Object.hasOwn(jobStatuses,el.value))return;
    if(field==='evidence'&&el.value&&!jobReviewState.facts.some(f=>f.id===el.value))return;
    row[field]=el.value;$('#job-report').replaceChildren();if(field==='status')jobUpdateGaps();
  });
  root.addEventListener('click',e=>{
    const button=e.target.closest('[data-job-action]'),action=button?.dataset.jobAction;if(!action)return;
    try{
      jobError('');
      if(action==='analyze'){jobAnalyze();return;}
      if(!jobFresh()){jobInvalidate();throw Error('The CV or job text changed. Confirm the CV and review the job again.');}
      if(action==='add'){jobAdd();return;}
      if(action==='remove'){
        const index=Number(button.dataset.jobIndex);
        if(!Number.isInteger(index)||index<0||index>=jobReviewState.rows.length)throw Error('Requirement not found.');
        jobReviewState.rows.splice(index,1);jobRender();(root.querySelectorAll('fieldset')[Math.min(index,jobReviewState.rows.length-1)]||root.querySelector('[data-job-action="analyze"]'))?.focus();return;
      }
      if(action==='learn'){jobLearn();return;}
      if(action==='report'||action==='download'){
        const report=jobReport();
        if(action==='report'){$('#job-report').textContent=report;$('#job-report').style.whiteSpace='pre-wrap';return;}
        if(!confirm('Download an unencrypted action report? Your device or sync service may retain the file.'))return;
        const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));privateDownloads.add(url);
        const a=document.createElement('a');a.href=url;a.download='open-workbench-action-report.txt';document.body.append(a);
        try{a.click();}finally{a.remove();setTimeout(()=>{URL.revokeObjectURL(url);privateDownloads.delete(url);},2000);}
      }
    }catch(err){jobError(err.message);}
  });
  jobRender();
}
