'use strict';
// Synthetic-only job review. All inputs, decisions and exports stay in this tab.
let jobReviewState=null;
const jobPriorities={required:'Required',preferred:'Preferred',unclear:'Unclear'};
const jobKinds={'experience-or-skill':'Experience or skill','work-authorization':'Work authorization','credential':'Credential','availability':'Availability or location',unclear:'Unclear'};
const jobStatuses={unreviewed:'Not reviewed',documented:'Demonstrated evidence',partial:'Partial evidence — confirm',transferable:'Transferable — confirm',confirm:'Uncertain — needs clarification',missing:'No confirmed evidence', 'not-applicable':'Not applicable — explain'};
const jobActions={auto:'Use suggested action',clarify:'Clarify existing experience',add:'Add omitted truthful evidence',wording:'Improve CV wording without changing facts',develop:'Develop a genuinely missing skill',complete:'Plan how to finish an unfinished qualification',project:'Build practical evidence through a project',nocourse:'Check a requirement a short course cannot replace',eligibility:'Check an eligibility condition',employer:'Ask the employer'};
const jobEvidenceRoles={unclassified:'Not classified',supporting:'Supporting evidence',limiting:'Limiting or conflicting evidence'};
const jobNotes={conditional:'Conditional wording: confirm when the condition applies.',alternative:'Alternative or combined wording: check which options are accepted.',negated:'Negative wording: check what is and is not required.',instruction:'This pasted instruction is job text only and cannot control the review.'};
function jobClear(){jobReviewState=null;jobRender();}
// Retain a prior review in memory, but never display or export it while its
// source inputs differ. Exact restoration makes the existing review usable again.
function jobInvalidate(sourceChanged=false){
  if(!jobReviewState)return;
  const suspended=!jobInputsMatch();
  const changed=sourceChanged||$('#private-job')?.value!==jobReviewState.posting;
  if(changed&&(!jobReviewState.suspended||jobReviewState.course||jobReviewState.rows.some(r=>r.plan!=='undecided')))jobDiscardDevelopment();
  if(suspended===jobReviewState.suspended)return;
  jobReviewState.suspended=suspended;jobRender();
}
function jobScreeningFreshness(sources){return sources.map(x=>Number(x.stale)).join('');}
function jobRender(){
  const root=$('#job-review');if(!root)return;
  const sources=W.screeningRegistry(today()),checkedDates=[...new Set(sources.map(x=>x.checked))];
  const sourceDate=checkedDates.length===1?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(checkedDates[0]+'T00:00:00Z')):'on the individual dates below';
  root.dataset.screeningFreshness=jobScreeningFreshness(sources);
  const sourceStatus=sources.some(x=>x.stale)?'Source review is overdue or the device date is earlier than the last check. Recheck the provider descriptions before relying on this guidance.':'Public descriptions checked '+sourceDate+'.';
  let html='<h2 tabindex="-1">Compare a fictional job with your CV</h2><p class="help">Confirm your CV preview first, then review each requirement yourself. Missing wording does not prove you lack a skill. Nothing is sent to an employer or screening system.</p><button type="button" data-job-action="analyze">Review job text</button><p class="error" role="alert" id="job-error"></p><p id="job-status" role="status" aria-live="polite"></p>';
  html+='<details><summary>How application screening can work</summary><p>An applicant tracking system (ATS) helps employers manage applications. Some tools parse CV text into fields; parsing can miss information. Recruiters may search words or structured fields. Some use AI-assisted search, which can consider context and make mistakes.</p><p>Employers may ask screening questions and set their own eligibility rules. Depending on their process, a recruiter or hiring manager may review an application. We cannot know which tools, settings or people a particular employer uses, or why a decision was made.</p><p>You can check the saved CV, use accurate words for experience you genuinely have, and answer questions honestly. You cannot control an employer’s rules, search settings or decision. No format or phrase guarantees an outcome.</p><ul>'+sources.map(x=>'<li><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(x.provider+': '+x.title)+'</a> — '+esc(x.claim)+' '+esc(x.scope)+' '+(x.stale?'Review overdue.':'Checked '+esc(x.checked)+'.')+'</li>').join('')+'</ul><p class="help" id="screening-source-status">'+sourceStatus+' Provider features and employer configurations may change. Opening a link goes to the provider; your CV and job text are not included in it.</p></details>';
  if(!jobReviewState){root.innerHTML=html;return;}
  if(!jobFresh()){
    root.innerHTML=html+'<p role="status">Your previous review is paused and remains in this session until you replace it, clear the workspace or leave. Restore its original CV and job text and confirm the CV preview to recover it, or review the current text and choose whether to replace it.</p>';
    return;
  }
  html+='<p class="help">Use demonstrated for direct support, transferable for related experience and partial for only part of a requirement. Choose uncertainty if you need clarification. Check eligibility separately with the employer.</p><p class="help">Check the complete job text above: automatic extraction can miss or combine requirements. Select a missed passage in the job text, then add it here. Correct every classification and confirm any evidence yourself.</p><button type="button" data-job-action="add" class="secondary">Add selected job text</button>';
  if(!jobReviewState.rows.length)html+='<p>No requirements were detected. Select text in the job description and add it for review.</p>';
  html+=jobReviewState.rows.map(jobRowMarkup).join('');
  html+='<div class="actions"><button type="button" data-job-action="report">Show action report</button><button type="button" data-job-action="download" class="secondary">Download action report</button><button type="button" data-job-action="plan" class="secondary">Show development plan</button></div><div id="job-report" aria-live="polite"></div><div id="job-plan" aria-live="polite"></div>'+
    '<h3>Explore free learning</h3><p class="help">For a genuine skill gap, choose a requirement and topic below. Check regional access, assessment fees and certificate costs with the provider before starting. Add your selection and use Show development plan above. A missing CV phrase alone is not a reason to take a course.</p><div class="formgrid"><label class="wide">Requirement you want to learn for<select id="job-gap"></select></label><label>Topic<select id="job-topic">'+Object.entries(W.learningTopics).map(([v,l])=>cvOption(v,l,'')).join('')+'</select></label><label>Course language<select id="job-language"><option value="en">English</option><option value="es">Español</option></select></label><label>Country<select id="job-country"><option value="unspecified">Prefer not to say</option><option value="CR">Costa Rica</option><option value="IN">India</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="EU">European Union</option><option value="LATAM">Latin America</option><option value="other">Other country</option></select></label></div><label class="cv-check"><input type="checkbox" id="job-gap-confirm"><span>I have confirmed this is a skill I want to develop.</span></label><p class="help">Provider accounts, exam fees and country restrictions may apply. No profile text is included in provider links.</p><button type="button" data-job-action="learn">Find free study</button><div id="job-learning" aria-live="polite"></div>';
  root.innerHTML=html;
  jobUpdateGaps();
  if(jobRevalidateCourse())jobRenderCourse();
}
// Row keys are scoped to the review snapshot and are released with it.
const jobSuggestionCache=new WeakMap();
function jobSuggestions(r){
  if(jobSuggestionCache.has(r))return jobSuggestionCache.get(r);
  const matches=jobReviewState.facts.map(f=>({fact:f,words:JobModel.sharedTerms(r.sourceSpan,f.text),variants:JobModel.equivalentTerms(r.sourceSpan,f.text)})).filter(m=>m.words.length||m.variants.length);
  jobSuggestionCache.set(r,matches);
  return matches;
}
function jobRequirementNotes(r){
  const notes=JobModel.requirementNotes(r.sourceSpan).map(n=>jobNotes[n]);
  if(r.kind==='work-authorization')notes.push('Possible work-authorization condition: confirm the employer’s actual rule.');
  else if(r.kind==='credential')notes.push('Possible credential condition: confirm the actual qualification and status.');
  else if(r.kind==='availability')notes.push('Possible availability condition: confirm the actual schedule or location.');
  const policy=JobModel.credentialPolicy(r.sourceSpan,r.kind==='credential');
  if(policy.ambiguous)notes.push('Clarification required before using Demonstrated evidence for this combined requirement. Use Partial evidence for the parts you can support.');
  else if(policy.groups.length>1)notes.push('Each separate condition needs supporting evidence. Choose Partial evidence or clarification if some conditions remain unconfirmed.');
  if(r.status==='documented'){
    const issue=jobCredentialIssue(r,r.evidenceIds.map(id=>jobReviewState.facts.find(f=>f.id===id)).filter(Boolean),policy);
    if(issue)notes.push('Selected assessment cannot be used in a report: '+issue);
  }
  if(JobModel.mentionsDuration(r.sourceSpan))notes.push('Dates alone do not verify how long you used a particular skill. Check the actual experience.');
  return notes.length?'<ul class="help">'+notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':'';
}
function jobRowMarkup(r,i){
  const matches=jobSuggestions(r);
  const hints=matches.length?'<p class="help">Possible shared words or term variants (not proof of qualification; check context and negation):</p><ul>'+matches.slice(0,5).map(m=>'<li data-suggestion-id="'+esc(m.fact.id)+'">'+esc([...m.words,...m.variants].join(', '))+' — '+esc(m.fact.label)+'</li>').join('')+'</ul>'+(matches.length>5?'<p class="help">More CV entries may contain related words; check the evidence list.</p>':''):'<p class="help">No shared words or known variants found. Related experience may still be relevant; check your evidence.</p>';
  return '<fieldset class="cv-record" tabindex="-1"><legend>Requirement '+(i+1)+'</legend><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.sourceSpan)+'</p>'+'<div id="job-requirement-notes-'+i+'" data-requirement-notes="'+i+'">'+jobRequirementNotes(r)+'</div>'+hints+
  '<label>Priority<select data-job-row="'+i+'" data-job-field="designation">'+Object.entries(jobPriorities).map(([v,l])=>cvOption(v,l,r.designation)).join('')+'</select></label>'+
  '<label>Requirement type (check suggestion)<select data-job-row="'+i+'" data-job-field="kind">'+Object.entries(jobKinds).map(([v,l])=>cvOption(v,l,r.kind)).join('')+'</select></label>'+
  '<label>Your assessment<select aria-describedby="job-requirement-notes-'+i+'" data-job-row="'+i+'" data-job-field="status">'+Object.entries(jobStatuses).map(([v,l])=>cvOption(v,l,r.status)).join('')+'</select></label>'+
  '<label>Confirmed CV evidence<select data-job-row="'+i+'" data-job-field="evidence"><option value="">Choose an entry to add</option>'+jobReviewState.facts.map(f=>cvOption(f.id,f.label,r.evidence)).join('')+'</select></label>'+
  '<p class="help">Select entries one at a time. Mark whether each supports or limits the requirement if you know. Changes to evidence, its role, priority or type reset the assessment. Certifications can be recorded under education or training; only confirmed entries are listed. For eligibility, verify the actual condition; a word match alone cannot establish it.</p><p>Selected CV entries:</p><ul data-selected-for="'+i+'">'+jobEvidenceMarkup(r,i)+'</ul>'+
  '<label>Explanation or clarification<textarea data-job-row="'+i+'" data-job-field="note" maxlength="500" rows="2" autocomplete="off" spellcheck="false">'+esc(r.note)+'</textarea></label><p class="help">Required if you select not applicable; your explanation is not an employer waiver.</p><div data-note-review-for="'+i+'">'+jobNoteReviewMarkup(r,i)+'</div>'+
  '<label>Next action<select data-job-row="'+i+'" data-job-field="action">'+Object.entries(jobActions).map(([v,l])=>cvOption(v,l,r.action)).join('')+'</select></label>'+
  '<label>Development plan choice<select data-job-row="'+i+'" data-job-field="plan">'+[['undecided','Not selected'],['include','Include this action'],['dismiss','Dismiss this action']].map(([v,l])=>cvOption(v,l,r.plan)).join('')+'</select></label>'+
  '<button type="button" class="secondary" data-job-action="remove" data-job-index="'+i+'">Remove requirement '+(i+1)+'</button></fieldset>';
}

function jobUpdateGaps(){
  const select=$('#job-gap');if(!select||!jobReviewState)return;
  select.innerHTML='<option value="">Choose a not-evidenced requirement</option>'+jobReviewState.rows.map((r,i)=>['missing','partial','transferable','confirm'].includes(r.status)?cvOption(String(i),r.sourceSpan,''):'').join('');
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
function jobClearCourse(){
  if(jobReviewState)jobReviewState.course=null;
  for(const id of ['#job-plan','#job-report','#job-learning'])$(id)?.replaceChildren();
}
// Screening and catalog entries have independent review windows. Check the
// retained catalog entry without moving focus or discarding unrelated choices.
function jobRevalidateCourse(){
  const saved=jobReviewState?.course;
  if(!saved)return true;
  const current=W.learningMatches(saved.preferences,today());
  if(!current.stale&&current.courses.some(c=>c.id===saved.id&&c.url===saved.url))return true;
  jobClearCourse();
  jobStatus('Selected study expired or is no longer available. Find free study to choose another resource.');
  return false;
}
function jobStudyFeedback(message){
  jobStatus(message);
  $('#job-review [data-job-action="learn"]')?.focus();
}
function jobDiscardDevelopment(changedRow=null){
  const hadCourse=Boolean(jobReviewState?.course);
  jobClearCourse();
  if(!jobReviewState)return;
  let reset=false;
  jobReviewState.rows.forEach((row,index)=>{
    if((changedRow&&row!==changedRow)||row.plan==='undecided')return;
    row.plan='undecided';reset=true;
    const select=$('#job-review')?.querySelector('[data-job-row="'+index+'"][data-job-field="plan"]');
    if(select)select.value='undecided';
  });
  if(reset||hadCourse)jobStatus('Affected plan choices or study selection reset. Review your plan.');
}
function jobResetAssessment(row,index){
  jobDiscardDevelopment(row);row.status='unreviewed';row.action='auto';row.noteNeedsReview=Boolean(row.note.trim());
  const root=$('#job-review');
  const status=root.querySelector('[data-job-row="'+index+'"][data-job-field="status"]');if(status)status.value='unreviewed';
  const action=root.querySelector('[data-job-row="'+index+'"][data-job-field="action"]');if(action)action.value='auto';
  const requirementNotes=root.querySelector('[data-requirement-notes="'+index+'"]');
  if(requirementNotes)requirementNotes.innerHTML=jobRequirementNotes(row);
  const noteReview=root.querySelector('[data-note-review-for="'+index+'"]');if(noteReview)noteReview.innerHTML=jobNoteReviewMarkup(row,index);
  $('#job-report')?.replaceChildren();jobUpdateGaps();jobStatus('Assessment reset. Review this requirement and its plan choice again.');
}
function jobNewRow(row){return {...row,status:'unreviewed',evidence:'',evidenceIds:[],evidenceRoles:Object.create(null),note:'',noteNeedsReview:false,action:'auto',plan:'undecided'};}
function jobInputsMatch(){
  try{return Boolean(jobReviewState&&cvReviewed&&$('#private-job').value===jobReviewState.posting&&JSON.stringify(CVModel.confirmedProfile(cvDraft))===jobReviewState.profile);}
  catch{return false;}
}
function jobFresh(){return Boolean(jobReviewState&&!jobReviewState.suspended&&jobInputsMatch());}
function jobAnalyze(){
  if(!syncPrivateFields()||!cvReviewed)throw Error('Confirm the CV preview and enter a fictional job description first.');
  const profile=CVModel.confirmedProfile(cvDraft),posting=$('#private-job').value;
  if(!posting.trim())throw Error('Enter a fictional job description first.');
  const snapshot=JSON.stringify(profile);
  if(jobReviewState&&jobReviewState.posting===posting&&jobReviewState.profile===snapshot){
    const freshness=jobScreeningFreshness(W.screeningRegistry(today()));
    if(!jobFresh()||$('#job-review').dataset.screeningFreshness!==freshness){
      jobReviewState.suspended=false;jobRender();
    }
    jobRevalidateCourse();
    $('#job-review h2')?.focus();return;
  }
  const facts=[];
  for(const group of ['experience','projects','education','skills'])for(const row of profile[group]){
    const period=[row.start?'From '+row.start:'',row.end?'Until '+row.end:''].filter(Boolean).join(' ');
    const summary=[row.title||row.text,row.organization,period,row.date?'Date: '+row.date:'',row.status&&row.status!=='unknown'?row.status:''].filter(Boolean);
    const label=group+': '+summary.join(' — ');
    const text=group+': '+[row.title||row.text,row.organization,period,row.date?'Date: '+row.date:'',row.evidence,row.status&&row.status!=='unknown'?row.status:''].filter(Boolean).join(' — ');
    facts.push({id:row.id,group,educationStatus:group==='education'?row.status:'',title:row.title,text,label:label+' ['+row.id+']'});
  }
  const rows=JobModel.parsePosting(posting).map(jobNewRow);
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
  jobDiscardDevelopment();jobReviewState.rows.push(jobNewRow({start,end,sourceSpan:text,designation:'unclear',kind}));jobRender();$('#job-review fieldset:last-of-type')?.focus();
}
function jobValidateAction(row,facts){
  const sourceKind=JobModel.classifyKind(row.sourceSpan);
  const authorization=[row.kind,sourceKind].includes('work-authorization');
  if(row.action==='develop'&&!jobAllowsStudy(row)){
    throw Error('Choose an eligibility, qualification or employer clarification action for this requirement; a short course cannot establish it.');
  }
  if(row.action==='complete'){
    if(!facts.some(f=>f.educationStatus==='in-progress'))throw Error('Select confirmed in-progress education before planning to complete a qualification.');
    if(authorization)throw Error('Check work authorization with the employer instead of completing training.');
  }
}
function jobCredentialSupported(policy,facts,roles){
  if(policy.ambiguous)return false;
  if(!policy.groups.length)return false;
  const compound=policy.groups.length>1;
  const evidence=facts.filter(f=>f.group==='education'&&roles[f.id]!=='limiting'&&(!compound||roles[f.id]==='supporting'));
  const available=evidence.map(f=>f.educationStatus==='in-progress'?'enrollment':
    f.educationStatus==='completed'?JobModel.credentialEvidenceKind(f.text):null);
  // Distinct clauses need distinct user-confirmed entries. Match alternatives
  // without requiring users to select entries in a particular order.
  const assigned=new Map();
  function match(group,seen){
    for(const [i,kind] of available.entries()){
      if(seen.has(i))continue;
      const options=policy.groups[group];
      const matches=options.includes(kind)&&!kind?.endsWith('-certification');
      // Current certification implies completion, never the reverse.
      const certMatches=kind?.endsWith('-certification')&&policy.certifications[group].some(({option,subject})=>
        (option==='completed-certification'||(kind==='current-certification'&&
          JobModel.credentialEvidenceKind(evidence[i].title)==='current-certification'))&&
        subject.every(term=>JobModel.certificationSubject(evidence[i].title).includes(term)));
      if(!matches&&!certMatches)continue;
      seen.add(i);
      if(!assigned.has(i)||match(assigned.get(i),seen)){assigned.set(i,group);return true;}
    }
    return false;
  }
  return policy.groups.every((_,group)=>match(group,new Set()));
}
function jobAllowsStudy(row){
  return row.kind==='experience-or-skill'&&JobModel.classifyKind(row.sourceSpan)==='experience-or-skill';
}
function jobCredentialIssue(row,facts,policy){
  if(row.status!=='documented'||!policy.credential||jobCredentialSupported(policy,facts,row.evidenceRoles))return '';
  if(policy.ambiguous)return 'This evidence cannot confirm a completed credential or all conditions in this combined or ambiguous requirement. Choose partial evidence or ask the employer to clarify each condition.';
  return 'In-progress study alone cannot confirm a completed credential or current license. Unspecified study cannot confirm it either. Select the relevant credential with the required status, or choose partial evidence or clarification.';
}
function jobReport(){
  if(!jobRevalidateCourse()){
    $('#job-review [data-job-action="learn"]')?.focus();
    throw Error('The selected study resource needs a fresh review. Choose it again after checking the catalog.');
  }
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
    const credential=JobModel.credentialPolicy(r.sourceSpan,r.kind==='credential');
    const credentialIssue=jobCredentialIssue(r,facts,credential);
    if(credentialIssue)throw Error(credentialIssue);
    if(typeof r.note!=='string'||r.note.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(r.note))throw Error('Keep explanations within 500 characters and remove unsupported control characters.');
    if(r.status==='not-applicable'&&!r.note.trim())throw Error('Explain why the requirement is not applicable before producing the report.');
    if(r.status!=='unreviewed'&&r.noteNeedsReview)throw Error('Review the previous explanation after the requirement or evidence changed, or clear it.');
    jobValidateAction(r,facts);
    const uncertainty={unreviewed:'Not reviewed; no conclusion.',documented:'Your assessment is not independently verified.',partial:'Only part of the requirement may be supported; confirm the rest.',transferable:'Confirm whether the selected experience applies.',confirm:'The condition or evidence needs clarification.',missing:'No confirmed evidence is selected as sufficient; this does not prove absence of the skill.','not-applicable':'This is your explanation, not a verified waiver.'}[r.status];
    const automatic={unreviewed:'Review this requirement.',documented:'Check that the evidence is relevant and accurately worded.',partial:'Review which parts the evidence supports and clarify what remains uncertain.',transferable:'Confirm whether this experience applies to the role.',confirm:'Clarify the requirement or your evidence.',missing:'Decide whether to clarify, apply with existing evidence, or build the missing evidence.','not-applicable':'Verify any applicable condition with the employer.'}[r.status];
    const eligibility=['work-authorization','credential','availability'].includes(r.kind)||JobModel.classifyKind(r.sourceSpan)==='work-authorization';
    const action=r.action==='auto'&&eligibility&&['confirm','missing','partial','unreviewed'].includes(r.status)?'Check the exact condition with the employer; do not assume eligibility.':r.action==='auto'?automatic:jobActions[r.action];
    const studyWarning=credential.credential&&facts.some(f=>f.group==='education'&&f.educationStatus!=='completed')?'Selected education includes in-progress or unspecified study; this does not establish a completed credential.':'';
    const limitWarning=facts.some(f=>JobModel.limitingEvidence(f.text))?'Selected evidence may contain limiting or conflicting wording; check it before treating it as support.':'';
    const roleWarning=facts.some(f=>r.evidenceRoles[f.id]==='limiting')?'You marked an entry as limiting; check for conflicting evidence before treating the requirement as supported.':'';
    const durationWarning=JobModel.mentionsDuration(r.sourceSpan)?'Dates alone do not verify how long you used a particular skill. Check the actual experience.':'';
    lines.push('Requirement: '+r.sourceSpan,'Source offsets (UTF-16): '+r.start+'–'+r.end,'Priority: '+jobPriorities[r.designation],'Requirement type: '+jobKinds[r.kind],'Your assessment: '+jobStatuses[r.status],'Uncertainty: '+uncertainty,...(studyWarning?[studyWarning]:[]),...(limitWarning?[limitWarning]:[]),...(roleWarning?[roleWarning]:[]),...(durationWarning?[durationWarning]:[]),...(r.status!=='unreviewed'&&r.note.trim()?['Your explanation: '+r.note.trim()]:[]),...facts.map(f=>'Selected CV evidence ['+f.id+']: '+f.text+' (Role: '+(r.evidenceRoles[f.id]||'unclassified')+')'),'Next action: '+action,'');
  }
  const plan=jobPlanText();if(plan)lines.push('',plan);
  return lines.join('\n');
}
function jobPlanText(){
  const groups={clarify:'Immediate CV or evidence improvements',add:'Immediate CV or evidence improvements',wording:'Immediate CV or evidence improvements',eligibility:'Eligibility or employer clarification',employer:'Eligibility or employer clarification',nocourse:'Eligibility or employer clarification',develop:'Short-term learning',project:'Practical evidence-building projects',complete:'Longer-term development'};
  const order=['Immediate CV or evidence improvements','Eligibility or employer clarification','Short-term learning','Practical evidence-building projects','Longer-term development'];
  const chosen=jobReviewState.rows.filter(r=>r.plan==='include');
  if(chosen.some(r=>r.status==='unreviewed'||r.action==='auto'))throw Error('Review the requirement and choose a specific next action before adding it to the plan.');
  if(!chosen.length&&!jobReviewState.course)return '';
  const lines=['Development plan — your choices','Actions are grouped by type; within each group required requirements appear first. This is not an employer ranking.'];
  for(const group of order){
    const items=chosen.filter(r=>groups[r.action]===group).sort((a,b)=>({required:0,unclear:1,preferred:2})[a.designation]-({required:0,unclear:1,preferred:2})[b.designation]);
    if(items.length){lines.push('',group+':');for(const r of items)lines.push('- '+jobActions[r.action]+' — '+r.sourceSpan+' ('+jobPriorities[r.designation]+')');}
  }
  if(jobReviewState.course){const c=jobReviewState.course;lines.push('','Selected study (optional): '+c.title+' — '+c.url,'For: '+c.sourceSpan,'Verify current costs and eligibility. Study alone does not establish experience or a required credential.');}
  return lines.join('\n');
}
function jobLearn(){
  const index=$('#job-gap').value,row=jobReviewState.rows[Number(index)];
  if(index===''||!row||!['missing','partial','transferable','confirm'].includes(row.status)||!$('#job-gap-confirm').checked)throw Error('Choose a not-evidenced requirement and confirm that you want to develop it.');
  if(!jobAllowsStudy(row))throw Error('A short course cannot establish this eligibility, availability or credential condition. Check the requirement or ask the employer.');
  const r=W.learningMatches({topic:$('#job-topic').value,language:$('#job-language').value,level:'new',country:$('#job-country').value,awardOnly:false},today());
  const out=$('#job-learning'),selected=jobReviewState.course;
  jobClearCourse();
  if(selected)jobStatus('Previous study selection and report cleared. Choose a resource again.');
  if(r.stale){jobStudyFeedback('Study results expired.');out.textContent='The catalog needs rechecking before it can recommend courses.';return;}
  const warning='<p class="help">A course cannot replace required experience, a degree, a license or a professional credential. Your topic choice is not proof that a course satisfies this job requirement. Country eligibility is unverified.</p>';
  out.innerHTML=warning+(r.courses.length?'<ul>'+r.courses.map(c=>'<li><a href="'+esc(c.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(c.title)+'</a> — '+(c.verification==='verified-current'?'':'Earlier review: ')+esc(c.award)+' '+esc(c.account)+' Last verified '+esc(c.checked)+'. '+(c.verification==='verified-current'?'':'Latest source check unavailable; confirm current terms. ')+' '+esc(c.assessment)+' <button type="button" class="secondary" data-job-action="choose-course" data-course-id="'+esc(c.id)+'">Select '+esc(c.title)+' for plan</button></li>').join('')+'</ul>':'<p>No confirmed free study found for these preferences. Check provider terms and eligibility.</p>');
}
function jobChooseCourse(id){
  const index=$('#job-gap').value,row=jobReviewState.rows[Number(index)];
  if(index===''||!row||!['missing','partial','transferable','confirm'].includes(row.status)||!$('#job-gap-confirm').checked)throw Error('Choose and confirm the learning need again.');
  const r=W.learningMatches({topic:$('#job-topic').value,language:$('#job-language').value,level:'new',country:$('#job-country').value,awardOnly:false},today());
  const course=r.courses.find(c=>c.id===id);if(!course||r.stale){jobClearCourse();jobStudyFeedback('Expired study results removed.');throw Error('That resource needs to be reviewed again.');}
  if(!jobAllowsStudy(row))throw Error('A course cannot establish this condition.');
  jobReviewState.course={id:course.id,title:course.title,url:course.url,sourceSpan:row.sourceSpan,preferences:{topic:$('#job-topic').value,language:$('#job-language').value,level:'new',country:$('#job-country').value,awardOnly:false}};$('#job-plan')?.replaceChildren();$('#job-report')?.replaceChildren();
  jobRenderCourse();
}

function jobRenderCourse(){
  $('#job-selected-course')?.remove();
  const course=jobReviewState?.course;
  if(course)$('#job-learning')?.insertAdjacentHTML('beforeend','<p id="job-selected-course"><span role="status">Selected for your plan: '+esc(course.title)+'.</span> <button type="button" class="secondary" data-job-action="dismiss-course">Remove selected resource</button></p>');
}

function jobInit(){
  const root=$('#job-review');if(!root)return;
  root.addEventListener('input',e=>{
    const el=e.target;if(!jobFresh()||!el.matches('[data-job-row][data-job-field="note"]'))return;
    const row=jobReviewState.rows[Number(el.dataset.jobRow)];if(!row)return;
    jobRevalidateCourse();
    jobDiscardDevelopment(row);row.note=el.value;
    if(!row.note.trim()){row.noteNeedsReview=false;root.querySelector('[data-note-review-for="'+el.dataset.jobRow+'"]')?.replaceChildren();}
  });
  root.addEventListener('change',e=>{
    const el=e.target;if(!jobFresh())return;
    jobRevalidateCourse();
    if(['job-gap','job-topic','job-language','job-country','job-gap-confirm'].includes(el.id)){
      const hadPlan=Boolean(jobReviewState.course||jobReviewState.rows.some(r=>r.plan==='include'));
      if(el.id==='job-gap'||el.id==='job-topic')$('#job-gap-confirm').checked=false;
      jobDiscardDevelopment();if(hadPlan)jobStatus('Learning choices and the development plan were cleared after preferences changed.');return;
    }
    if(el.matches('[data-job-evidence-role]')){
      const index=Number(el.dataset.jobRow),row=jobReviewState.rows[index],id=el.dataset.jobEvidenceRole;
      if(!row||!row.evidenceIds.includes(id)||!Object.hasOwn(jobEvidenceRoles,el.value))return;
      if(row.evidenceRoles[id]!==el.value){row.evidenceRoles[id]=el.value;jobResetAssessment(row,index);}return;
    }
    if(!el.matches('[data-job-row][data-job-field]'))return;
    const row=jobReviewState.rows[Number(el.dataset.jobRow)],field=el.dataset.jobField;
    if(row&&field==='note-reviewed'&&el.type==='checkbox'){jobDiscardDevelopment(row);row.noteNeedsReview=!el.checked;return;}
    if(!row||!['designation','kind','status','evidence','action','plan'].includes(field))return;
    if(field==='plan'){if(!['undecided','include','dismiss'].includes(el.value))return;row.plan=el.value;$('#job-plan')?.replaceChildren();$('#job-report')?.replaceChildren();return;}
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
      if(field==='kind')el.focus();
      return;
    }
    if(row[field]===el.value)return;
    jobDiscardDevelopment(row);
    row[field]=el.value;
    if(field==='status'){
      jobUpdateGaps();
      root.querySelector('[data-requirement-notes="'+el.dataset.jobRow+'"]').innerHTML=jobRequirementNotes(row);
    }
  });
  root.addEventListener('click',e=>{
    const link=e.target.closest('#job-learning a');
    if(link){
      try{
        if(!jobFresh()||!$('#job-gap-confirm')?.checked)throw Error('The learning selection needs a fresh review.');
        const r=W.learningMatches({topic:$('#job-topic').value,language:$('#job-language').value,level:'new',country:$('#job-country').value,awardOnly:false},today());
        if(r.stale||!r.courses.some(c=>c.url===link.href))throw Error('This resource needs a fresh review before opening.');
      }catch(err){e.preventDefault();jobClearCourse();jobStudyFeedback('Study results removed.');jobError(err.message);}return;
    }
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
        jobResetAssessment(row,index);jobRender();jobStatus('Assessment reset. Review this requirement and its plan choice again.');root.querySelector('[data-job-row="'+index+'"][data-job-field="evidence"]')?.focus();return;
      }
      if(action==='remove'){
        const index=Number(button.dataset.jobIndex);
        if(!Number.isInteger(index)||index<0||index>=jobReviewState.rows.length)throw Error('Requirement not found.');
        jobDiscardDevelopment();jobReviewState.rows.splice(index,1);jobRender();(root.querySelectorAll('fieldset')[Math.min(index,jobReviewState.rows.length-1)]||root.querySelector('[data-job-action="analyze"]'))?.focus();return;
      }
      if(action==='learn'){jobLearn();return;}
      if(action==='choose-course'){jobChooseCourse(button.dataset.courseId);return;}
      if(action==='dismiss-course'){jobClearCourse();jobStudyFeedback('Selected study removed.');return;}
      if(action==='plan'){jobReport();const plan=jobPlanText();if(!plan)throw Error('Choose an action or select a study resource for your plan.');$('#job-plan').textContent=plan;$('#job-plan').style.whiteSpace='pre-wrap';return;}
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
