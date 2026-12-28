'use strict';
// Synthetic-only job review. All inputs, decisions and exports stay in this tab.
let jobReviewState=null;
const jobPriorities={required:'Required',preferred:'Preferred',unclear:'Unclear'};
const jobKinds={'experience-or-skill':'Experience or skill','work-authorization':'Work authorization','credential':'Credential','availability':'Availability or location',unclear:'Unclear'};
const jobStatuses={unreviewed:'Not reviewed',documented:'Demonstrated evidence',partial:'Partial evidence — confirm',transferable:'Transferable — confirm',confirm:'Uncertain — needs clarification',missing:'No confirmed evidence', 'not-applicable':'Not applicable — explain'};
const jobActions={auto:'Use suggested action',clarify:'Clarify existing experience',add:'Add omitted truthful evidence',wording:'Improve CV wording without changing facts',develop:'Develop a genuinely missing skill',eligibility:'Check an eligibility condition',employer:'Ask the employer'};
const jobEvidenceRoles={unclassified:'Not classified',supporting:'Supporting evidence',limiting:'Limiting or conflicting evidence'};
const jobNotes={conditional:'Conditional wording: confirm when the condition applies.',alternative:'Alternative or combined wording: check which options are accepted.',negated:'Negative wording: check what is and is not required.',instruction:'This pasted instruction is job text only and cannot control the review.'};
function jobClear(){jobReviewState=null;jobRender();}
// Retain a prior review in memory, but never display or export it while its
// source inputs differ. Exact restoration makes the existing review usable again.
function jobInvalidate(){if(jobReviewState){jobReviewState.suspended=!jobInputsMatch();jobRender();}}
function jobSuspend(){if(jobReviewState){jobReviewState.suspended=true;jobRender();}}
function jobRender(){
  const root=$('#job-review');if(!root)return;
  const sourceDays=(Date.parse(today())-Date.parse('2026-12-28'))/86400000;
  const sourceStatus=Number.isFinite(sourceDays)&&sourceDays>=0&&sourceDays<=31?'Public descriptions checked 28 December 2026.':'Source review is overdue or the device date is earlier than the last check. Recheck the provider descriptions before relying on this guidance.';
  let html='<h2 tabindex="-1">Compare a fictional job with your CV</h2><p class="help">Confirm your CV preview first, then review each requirement yourself. Missing wording does not prove you lack a skill. Nothing is sent to an employer or screening system.</p><button type="button" data-job-action="analyze">Review job text</button><p class="error" role="alert" id="job-error"></p><p id="job-status" role="status" aria-live="polite"></p>';
  html+='<details><summary>How application screening can work</summary><p>Some systems extract CV text into fields, while recruiters may search for skills or use AI-assisted search. Employers can also configure application questions. Their tools and decisions vary; no format or phrase guarantees a result.</p><p><a href="https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Greenhouse: parsing limitations</a> · <a href="https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Greenhouse: application rules</a> · <a href="https://www.linkedin.com/help/recruiter/answer/a9655028" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">LinkedIn: AI-assisted search</a></p><p class="help" id="screening-source-status">'+sourceStatus+' Provider features and employer configurations may change. Opening a link goes to the provider; your CV and job text are not included in it.</p></details>';
  if(!jobReviewState){root.innerHTML=html;return;}
  if(!jobFresh()){
    root.innerHTML=html+'<p role="status">Your previous review is paused and remains in this session until you replace it, clear the workspace or leave. Restore its original CV and job text and confirm the CV preview to recover it, or review the current text and choose whether to replace it.</p>';
    return;
  }
  html+='<p class="help">Check the complete job text above: automatic extraction can miss or combine requirements. Select a missed passage in the job text, then add it here. Correct every classification and confirm any evidence yourself.</p><button type="button" data-job-action="add" class="secondary">Add selected job text</button>';
  if(!jobReviewState.rows.length)html+='<p>No requirements were detected. Select text in the job description and add it for review.</p>';
  html+=jobReviewState.rows.map((r,i)=>{
    const matches=jobReviewState.facts.map(f=>({fact:f,words:JobModel.sharedTerms(r.sourceSpan,f.text),variants:JobModel.equivalentTerms(r.sourceSpan,f.text)})).filter(m=>m.words.length||m.variants.length);
    const hints=matches.length?'<p class="help">Possible shared words or term variants (not proof of qualification; check context and negation):</p><ul>'+matches.slice(0,5).map(m=>'<li data-suggestion-id="'+esc(m.fact.id)+'">'+esc([...m.words,...m.variants].join(', '))+' — '+esc(m.fact.text)+'</li>').join('')+'</ul>'+(matches.length>5?'<p class="help">More CV entries may contain related words; check the evidence list.</p>':''):'<p class="help">No shared words or known variants found. Related experience may still be relevant; check your evidence.</p>';
    const notes=JobModel.requirementNotes(r.sourceSpan).map(n=>jobNotes[n]);
    if(r.kind==='work-authorization')notes.push('Possible work-authorization condition: confirm the employer’s actual rule.');
    else if(r.kind==='credential')notes.push('Possible credential condition: confirm the actual qualification and status.');
    else if(r.kind==='availability')notes.push('Possible availability condition: confirm the actual schedule or location.');
    if(JobModel.mentionsDuration(r.sourceSpan))notes.push('Dates alone do not verify how long you used a particular skill. Check the actual experience.');
    const noteHtml=notes.length?'<ul class="help">'+notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':'';
    return '<fieldset class="cv-record" tabindex="-1"><legend>Requirement '+(i+1)+'</legend><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.sourceSpan)+'</p>'+noteHtml+hints+
    '<label>Priority<select data-job-row="'+i+'" data-job-field="designation">'+Object.entries(jobPriorities).map(([v,l])=>cvOption(v,l,r.designation)).join('')+'</select></label>'+
    '<label>Requirement type (check suggestion)<select data-job-row="'+i+'" data-job-field="kind">'+Object.entries(jobKinds).map(([v,l])=>cvOption(v,l,r.kind)).join('')+'</select></label>'+
    '<label>Your assessment<select data-job-row="'+i+'" data-job-field="status">'+Object.entries(jobStatuses).map(([v,l])=>cvOption(v,l,r.status)).join('')+'</select></label>'+
    '<label>Confirmed CV evidence<select data-job-row="'+i+'" data-job-field="evidence"><option value="">Choose an entry to add</option>'+jobReviewState.facts.map(f=>cvOption(f.id,f.text,r.evidence)).join('')+'</select></label>'+
    '<p class="help">Select entries one at a time. Mark whether each supports or limits the requirement if you know. Changes to evidence, its role, priority or type reset the assessment. Certifications can be recorded under education or training; only confirmed entries are listed. For eligibility, verify the actual condition; a word match alone cannot establish it.</p><p>Selected CV entries:</p><ul data-selected-for="'+i+'">'+jobEvidenceMarkup(r,i)+'</ul>'+
    '<label>Explanation or clarification<textarea data-job-row="'+i+'" data-job-field="note" maxlength="500" rows="2" autocomplete="off" spellcheck="false">'+esc(r.note)+'</textarea></label><p class="help">Required if you select not applicable; your explanation is not an employer waiver.</p><div data-note-review-for="'+i+'">'+jobNoteReviewMarkup(r,i)+'</div>'+
    '<label>Next action<select data-job-row="'+i+'" data-job-field="action">'+Object.entries(jobActions).map(([v,l])=>cvOption(v,l,r.action)).join('')+'</select></label>'+
    '<button type="button" class="secondary" data-job-action="remove" data-job-index="'+i+'">Remove requirement '+(i+1)+'</button></fieldset>';}).join('');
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
function jobStatus(message){const el=$('#job-status');if(el)el.textContent=message;}
function jobNoteReviewMarkup(row,index){
  return row.noteNeedsReview?'<label class="cv-check"><input type="checkbox" data-job-row="'+index+'" data-job-field="note-reviewed"><span>I reviewed this explanation after changing the requirement or evidence.</span></label>':'';
}
function jobEvidenceMarkup(row,index){
  return row.evidenceIds.map((id,i)=>{
    const fact=jobReviewState.facts.find(f=>f.id===id);
    return fact?'<li>'+esc(fact.text)+' <label>Role of selected entry '+(i+1)+'<select data-job-row="'+index+'" data-job-evidence-role="'+esc(id)+'">'+Object.entries(jobEvidenceRoles).map(([v,l])=>cvOption(v,l,row.evidenceRoles[id]||'unclassified')).join('')+'</select></label> <button type="button" class="secondary" data-job-action="remove-evidence" data-job-index="'+index+'" data-evidence-index="'+i+'">Remove evidence '+(i+1)+' from requirement '+(index+1)+'</button></li>':'';
  }).join('');
}
function jobResetAssessment(row,index){
  row.status='unreviewed';row.action='auto';row.noteNeedsReview=Boolean(row.note.trim());
  const root=$('#job-review');
  const status=root.querySelector('[data-job-row="'+index+'"][data-job-field="status"]');if(status)status.value='unreviewed';
  const action=root.querySelector('[data-job-row="'+index+'"][data-job-field="action"]');if(action)action.value='auto';
  const noteReview=root.querySelector('[data-note-review-for="'+index+'"]');if(noteReview)noteReview.innerHTML=jobNoteReviewMarkup(row,index);
  $('#job-report')?.replaceChildren();jobUpdateGaps();jobStatus('Assessment reset. Review it again after changing the requirement or evidence.');
}
function jobNewRow(row){return {...row,status:'unreviewed',evidence:'',evidenceIds:[],evidenceRoles:Object.create(null),note:'',noteNeedsReview:false,action:'auto'};}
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
    facts.push({id:row.id,group,educationStatus:group==='education'?row.status:'',text:group+': '+text});
  }
  const rows=JobModel.parsePosting(posting).map(jobNewRow);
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
  const kind=JobModel.requirementNotes(text).includes('instruction')?'unclear':JobModel.classifyKind(text);
  jobReviewState.rows.push(jobNewRow({start,end,sourceSpan:text,designation:'unclear',kind}));jobRender();$('#job-review fieldset:last-of-type')?.focus();
}
function jobReport(){
  if(!jobReviewState.rows.length)throw Error('Add at least one job requirement first.');
  const rows=[...jobReviewState.rows].sort((a,b)=>({required:0,unclear:1,preferred:2})[a.designation]-({required:0,unclear:1,preferred:2})[b.designation]);
  const reviewed=rows.filter(r=>r.status!=='unreviewed').length;
  const lines=['Open Workbench — local action report','Fictional testing only. This is not an eligibility decision or a hiring prediction.',`Reviewed: ${reviewed} of ${rows.length} requirements.`, 'Required items appear first; confirm uncertain eligibility with the employer.',''];
  for(const r of rows){
    const facts=r.evidenceIds.map(id=>jobReviewState.facts.find(f=>f.id===id));
    if(facts.some(f=>!f))throw Error('A selected CV entry is no longer available. Review the job again.');
    if(['documented','partial','transferable'].includes(r.status)&&!facts.length)throw Error('Select confirmed CV evidence for each documented, partial or transferable assessment.');
    if(facts.some(f=>!Object.hasOwn(jobEvidenceRoles,r.evidenceRoles[f.id]||'unclassified')))throw Error('Review the role of each selected CV entry.');
    if(r.status==='documented'&&facts.length&&facts.every(f=>r.evidenceRoles[f.id]==='limiting'))throw Error('Only limiting evidence is selected. Choose a different assessment or add supporting evidence.');
    if(r.status==='documented'&&JobModel.requiresCompletedCredential(r.sourceSpan)&&facts.length&&facts.every(f=>f.group==='education'&&f.educationStatus==='in-progress'))throw Error('In-progress study alone cannot confirm a completed credential. Choose partial evidence or clarify.');
    if(typeof r.note!=='string'||r.note.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(r.note))throw Error('Keep explanations within 500 characters and remove unsupported control characters.');
    if(r.status==='not-applicable'&&!r.note.trim())throw Error('Explain why the requirement is not applicable before producing the report.');
    if(r.status!=='unreviewed'&&r.noteNeedsReview)throw Error('Review the previous explanation after the requirement or evidence changed, or clear it.');
    const uncertainty={unreviewed:'Not reviewed; no conclusion.',documented:'Your assessment is not independently verified.',partial:'Only part of the requirement may be supported; confirm the rest.',transferable:'Confirm whether the selected experience applies.',confirm:'The condition or evidence needs clarification.',missing:'No confirmed evidence is selected as sufficient; this does not prove absence of the skill.','not-applicable':'This is your explanation, not a verified waiver.'}[r.status];
    const automatic={unreviewed:'Review this requirement.',documented:'Check that the evidence is relevant and accurately worded.',partial:'Review which parts the evidence supports and clarify what remains uncertain.',transferable:'Confirm whether this experience applies to the role.',confirm:'Clarify the requirement or your evidence.',missing:'Decide whether to clarify, apply with existing evidence, or build the missing evidence.','not-applicable':'Verify any applicable condition with the employer.'}[r.status];
    const eligibility=['work-authorization','credential','availability'].includes(r.kind);
    const action=r.action==='auto'&&eligibility&&['confirm','missing','partial','unreviewed'].includes(r.status)?'Check the exact condition with the employer; do not assume eligibility.':r.action==='auto'?automatic:jobActions[r.action];
    const studyWarning=(r.kind==='credential'||JobModel.classifyKind(r.sourceSpan)==='credential')&&facts.some(f=>f.educationStatus==='in-progress')?'Selected education includes in-progress study; this does not establish a completed credential.':'';
    const limitWarning=facts.some(f=>JobModel.limitingEvidence(f.text))?'Selected evidence may contain limiting or conflicting wording; check it before treating it as support.':'';
    const roleWarning=facts.some(f=>r.evidenceRoles[f.id]==='limiting')?'You marked an entry as limiting; check for conflicting evidence before treating the requirement as supported.':'';
    const durationWarning=JobModel.mentionsDuration(r.sourceSpan)?'Dates alone do not verify how long you used a particular skill. Check the actual experience.':'';
    lines.push('Requirement: '+r.sourceSpan,'Source offsets (UTF-16): '+r.start+'–'+r.end,'Priority: '+jobPriorities[r.designation],'Requirement type: '+jobKinds[r.kind],'Your assessment: '+jobStatuses[r.status],'Uncertainty: '+uncertainty,...(studyWarning?[studyWarning]:[]),...(limitWarning?[limitWarning]:[]),...(roleWarning?[roleWarning]:[]),...(durationWarning?[durationWarning]:[]),...(r.status!=='unreviewed'&&r.note.trim()?['Your explanation: '+r.note.trim()]:[]),...facts.map(f=>'Selected CV evidence ['+f.id+']: '+f.text+' (Role: '+(r.evidenceRoles[f.id]||'unclassified')+')'),'Next action: '+action,'');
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
  root.addEventListener('input',e=>{
    const el=e.target;if(!jobFresh()||!el.matches('[data-job-row][data-job-field="note"]'))return;
    const row=jobReviewState.rows[Number(el.dataset.jobRow)];if(!row)return;
    row.note=el.value;
    if(!row.note.trim()){row.noteNeedsReview=false;root.querySelector('[data-note-review-for="'+el.dataset.jobRow+'"]')?.replaceChildren();}
    $('#job-report')?.replaceChildren();
  });
  root.addEventListener('change',e=>{
    const el=e.target;if(!jobFresh())return;
    if(['job-gap','job-topic','job-language','job-country','job-gap-confirm'].includes(el.id)){
      if(el.id==='job-gap'||el.id==='job-topic')$('#job-gap-confirm').checked=false;
      $('#job-learning')?.replaceChildren();return;
    }
    if(el.matches('[data-job-evidence-role]')){
      const index=Number(el.dataset.jobRow),row=jobReviewState.rows[index],id=el.dataset.jobEvidenceRole;
      if(!row||!row.evidenceIds.includes(id)||!Object.hasOwn(jobEvidenceRoles,el.value))return;
      if(row.evidenceRoles[id]!==el.value){row.evidenceRoles[id]=el.value;jobResetAssessment(row,index);}return;
    }
    if(!el.matches('[data-job-row][data-job-field]'))return;
    const row=jobReviewState.rows[Number(el.dataset.jobRow)],field=el.dataset.jobField;
    if(row&&field==='note-reviewed'&&el.type==='checkbox'){row.noteNeedsReview=!el.checked;$('#job-report')?.replaceChildren();return;}
    if(!row||!['designation','kind','status','evidence','action'].includes(field))return;
    if(field==='designation'&&!Object.hasOwn(jobPriorities,el.value))return;
    if(field==='status'&&!Object.hasOwn(jobStatuses,el.value))return;
    if(field==='action'&&!Object.hasOwn(jobActions,el.value))return;
    if(field==='kind'&&!Object.hasOwn(jobKinds,el.value))return;
    if(field==='evidence'&&el.value&&!jobReviewState.facts.some(f=>f.id===el.value))return;
    if(field==='evidence'){
      row.evidence=el.value;
      if(el.value&&!row.evidenceIds.includes(el.value)){
        row.evidenceIds.push(el.value);row.evidenceRoles[el.value]='unclassified';jobResetAssessment(row,Number(el.dataset.jobRow));
        root.querySelector('[data-selected-for="'+el.dataset.jobRow+'"]').innerHTML=jobEvidenceMarkup(row,Number(el.dataset.jobRow));
      }
      return;
    }
    if((field==='designation'||field==='kind')&&row[field]!==el.value){
      const index=Number(el.dataset.jobRow);row[field]=el.value;jobResetAssessment(row,index);
      if(field==='kind'){jobRender();jobStatus('Assessment reset. Review it again after changing the requirement or evidence.');root.querySelector('[data-job-row="'+index+'"][data-job-field="kind"]')?.focus();}
      return;
    }
    row[field]=el.value;$('#job-report').replaceChildren();if(field==='status')jobUpdateGaps();
  });
  root.addEventListener('click',e=>{
    const button=e.target.closest('[data-job-action]'),action=button?.dataset.jobAction;if(!action)return;
    try{
      jobError('');
      if(action==='analyze'){jobAnalyze();return;}
      if(!jobFresh()){jobInvalidate();throw Error('The CV or job text changed. Confirm the CV and review the job again.');}
      if(action==='add'){jobAdd();return;}
      if(action==='remove-evidence'){
        const index=Number(button.dataset.jobIndex),evidenceIndex=Number(button.dataset.evidenceIndex),row=jobReviewState.rows[index];
        if(!Number.isInteger(index)||!row||!Number.isInteger(evidenceIndex)||evidenceIndex<0||evidenceIndex>=row.evidenceIds.length)throw Error('Evidence entry not found.');
        const removed=row.evidenceIds.splice(evidenceIndex,1)[0];delete row.evidenceRoles[removed];if(row.evidence===removed)row.evidence='';
        jobResetAssessment(row,index);jobRender();jobStatus('Assessment reset. Review it again after changing the requirement or evidence.');root.querySelector('[data-job-row="'+index+'"][data-job-field="evidence"]')?.focus();return;
      }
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
