'use strict';
// UI only. All candidate fields and approvals live in this document, never in the tracker.
const cvGroups={experience:'Work or volunteering',projects:'Projects or informal experience',education:'Education or training',skills:'Skills'};
const cvLayouts={A:'Experience first',B:'Education and projects first',C:'Skills and projects first'};
const cvStepTitles=['About your CV','Work and projects','Education and skills','Review and export'];
function cvEmpty(){return {language:'en',target:'',identity:{name:'',email:'',portfolio:'',locationPreference:''},experience:[],projects:[],education:[],skills:[],confirmed:false};}
let cvDraft=cvEmpty(),cvMode='',cvStep=0,cvContext='unspecified',cvVariant='A',cvSerial=0,cvReviewed=false,cvGuide=null;
const cvTextAttrs=' autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off"';
function cvActive(){return view==='private'&&!sample&&window.top===window.self&&Boolean($('#cv-builder'));}
function cvHasInput(){return cvMode!=='';}
function cvClear(){
  cvDraft=cvEmpty();cvMode='';cvStep=0;cvContext='unspecified';cvVariant='A';cvSerial=0;cvReviewed=false;cvGuide=null;
  $('#cv-print')?.replaceChildren();
  if($('#cv-builder'))cvRender();
}
function cvOption(value,label,current){return '<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';}
function cvInput(id,label,value,max=240,multi=false,placeholder='',describedBy=''){
  const attrs=' id="'+esc(id)+'" data-cv-field="'+esc(id)+'" maxlength="'+max+'"'+cvTextAttrs+(placeholder?' placeholder="'+esc(placeholder)+'"':'')+(describedBy?' aria-describedby="'+esc(describedBy)+'"':'');
  return '<div class="cv-field"><label for="'+esc(id)+'">'+esc(label)+'</label>'+(multi?'<textarea'+attrs+' rows="3">'+esc(value)+'</textarea>':'<input type="text"'+attrs+' value="'+esc(value)+'">')+'</div>';
}
function cvSelect(id,label,opts,current,describedBy=''){return '<div class="cv-field"><label for="'+esc(id)+'">'+esc(label)+'</label><select id="'+esc(id)+'" data-cv-field="'+esc(id)+'"'+(describedBy?' aria-describedby="'+esc(describedBy)+'"':'')+'>'+opts.map(([v,l])=>cvOption(v,l,current)).join('')+'</select></div>';}
function cvConfirm(id,label,checked){return '<label class="cv-check"><input type="checkbox" data-cv-confirm="'+esc(id)+'"'+(checked?' checked':'')+'><span>'+esc(label)+'</span></label>';}
function cvRow(group,r,index){
  const id=r.id,field=(k,...a)=>cvInput(id+'.'+k,...a),title=cvGroups[group]+' '+(index+1);
  let fields='';
  if(group==='skills')fields=field('text','Skill you can honestly describe',r.text,240,false,'e.g. spreadsheet formulas');
  else{
    fields=field('title',group==='education'?'Qualification or course title':'Role or project title',r.title,240,false,group==='education'?'e.g. Introduction to spreadsheets':'e.g. Volunteer event assistant')+field('organization','Organization (optional)',r.organization);
    if(group==='education')fields+=field('date','Date (YYYY or YYYY-MM; optional)',r.date,7)+cvSelect(id+'.status','Status',[['unknown','Not specified'],['completed','Completed'],['in-progress','In progress']],r.status);
    else fields+=field('start','Start (YYYY or YYYY-MM; optional)',r.start,7)+field('end','End (YYYY, YYYY-MM or present; optional)',r.end,7)+'<div class="wide">'+field('evidence','What did you actually do? Include tools, responsibilities or a result you know.',r.evidence,2000,true,'e.g. Prepared attendance lists for four events. If a result is unknown, leave it out.')+
      '<details class="cv-writing-help"><summary>Help me write a factual statement</summary><p class="help">Answer in short phrases. Only include what you did or can verify. The writing aid combines your answers without inventing results or qualifications.</p>'+
      field('actionText','What action did you take?',r.actionText,800,true,'e.g. Prepared weekly reports')+
      field('methodText','Tools or methods (optional)',r.methodText,400,true,'e.g. Excel and a shared checklist')+
      field('outcomeText','Known outcome (optional)',r.outcomeText,400,true,'e.g. Reports were reviewed by the team')+
      button('Use these facts in the CV entry','cv-suggest:'+id,'secondary')+'</details></div>';
  }
  return '<fieldset class="cv-record" data-cv-record="'+esc(id)+'"><legend>'+esc(title)+'</legend><div class="formgrid">'+fields+'</div>'+cvConfirm(id,'These facts are accurate and can appear in my CV.',r.confirmed)+'<div class="actions">'+
    (index>0?button('Move up','cv-up:'+id,'secondary'):'')+button('Remove this entry','cv-remove:'+id,'danger')+'</div></fieldset>';
}
function cvSection(group){
  return '<section class="cv-section"><h3>'+esc(cvGroups[group])+'</h3>'+cvDraft[group].map((r,i)=>cvRow(group,r,i)).join('')+
    button('Add '+({experience:'work or volunteer role',projects:'project',education:'education or training',skills:'skill'})[group],'cv-add:'+group,'secondary')+'</section>';
}
function cvDoc(plan){
  // plan is generated from validated fields, with no HTML/URL interpretation.
  return '<div class="cv-document" lang="'+esc(plan.language)+'">'+
    (plan.header.length?'<header>'+plan.header.map((s,i)=>i===0?'<h1>'+esc(s)+'</h1>':'<p>'+esc(s)+'</p>').join('')+'</header>':'')+
    plan.sections.map(s=>'<section><h2>'+esc(s.label)+'</h2>'+s.records.map(lines=>'<div class="cv-document-record">'+lines.map((line,i)=>'<p'+(i===0?' class="cv-primary"':'')+'>'+esc(line)+'</p>').join('')+'</div>').join('')+'</section>').join('')+'</div>';
}
function cvReview(){
  let plan;try{plan=CVModel.compileCV(cvDraft,cvVariant);}catch{
    return '<p class="flag">Before exporting, go back and confirm your details and each entry. Add at least one work, project, education or skill entry. Check date formats, field limits and unfinished entries; remove entries you do not want included.</p>';
  }
  const recommendation=CVModel.recommendTemplate(cvContext);
  const check=CVModel.inspectPlainText(plan);
  const optional=[];
  if(!cvDraft.identity.name)optional.push('You can add a name later if you want one on the CV.');
  if(!cvDraft.identity.email)optional.push('Contact details are optional; add a way to respond only if you choose.');
  if(!cvDraft.target)optional.push('A job goal is optional and can be added later.');
  return '<details class="cv-advice"><summary>Layout tips and optional details</summary>'+(optional.length?'<p class="help">'+esc(optional.join(' '))+'</p>':'')+'<p class="help">Suggested layout: '+esc(cvLayouts[recommendation])+'. All three use the same facts with different section order. Follow the employer’s requested format. No layout guarantees a hiring or screening result.</p></details>'+
    '<label for="cv-layout">CV layout<select id="cv-layout">'+Object.entries(cvLayouts).map(([v,l])=>cvOption(v,l,cvVariant)).join('')+'</select></label>'+
    '<section class="cv-preview" aria-label="CV preview">'+cvDoc(plan)+'</section>'+
    (cvGuide?'<div class="actions">'+button('Edit personal details','cv-guide-header','secondary')+button('Edit CV entries','cv-guide-hub','secondary')+'</div>':'')+
    '<details class="cv-advice"'+(check.inOrder?'':' open')+'><summary>Local text check and PDF tips</summary><p>Sections detected in the generated plain text: '+esc(check.detected.join(', ')||'none')+'. '+(check.inOrder?'These section headings appear in the selected order.':'Some headings are missing, repeated or out of order; inspect the text before exporting.')+'</p><p class="help">This checks the local plain text only. It does not inspect the saved PDF or predict how an employer’s software will read it.</p>'+
    '<p class="help">This preview is generated from your confirmed text. Choose Save as PDF and turn off browser headers and footers if available. Clipboard or device features may retain copies. We do not inspect your individual saved PDF or predict an ATS result; follow employer format instructions.</p></details>'+
    '<div class="cv-approval"><p class="help">Fictional data only. No layout guarantees a screening result. We cannot check your saved PDF.</p>'+
    cvConfirm('preview','I checked the preview and approve the content for export.',cvReviewed)+
    '<button type="button" data-action="continue-comparison" id="cv-compare"'+(cvReviewed?'':' disabled')+'>Continue to job comparison</button>'+
    '<p class="help">No download needed. Leaving or reloading clears this session.</p></div>'+
    '<p class="help">Optional exports are unencrypted. Your device or printer may keep or sync copies.</p>'+
    '<div class="actions"><button type="button" class="secondary" data-action="cv-download" id="cv-download"'+(cvReviewed?'':' disabled')+'>Download CV text</button><button type="button" class="secondary" data-action="cv-print" id="cv-print-button"'+(cvReviewed?'':' disabled')+'>Print / Save as PDF</button></div>'+
    '<p class="help">Check the saved file before clearing. Open PDFs in a trusted local viewer and check every page for clipping or blanks. Copy the text to a local text editor to check order and characters. PDF accessibility tags may be missing; check with a screen reader or use the text download.</p>';
}
function cvRender(){
  const root=$('#cv-builder');if(!root)return;
  if(!cvMode){root.innerHTML='<h2>Build a CV</h2><p>First, build or review your CV. Approve the preview to compare it with a job. Use only fictional details while testing. You do not need AI prompts, an existing CV or a paid account.</p><p class="help">Your answers stay in this tab and are lost when you leave, clear or reload. Downloaded files may remain on your device.</p><div class="actions">'+button('Start from scratch','cv-start:fresh')+button('Use existing CV notes','cv-start:existing','secondary')+'</div>';return;}
  if(cvGuide){cvGuideRender();return;}
  let body='';
  if(cvStep===0){
    body='<p>'+ (cvMode==='existing'?'Use the fictional notes in this workspace as a reference. Copy only the facts you want included; notes are not automatically parsed or copied.':'Choose a goal, or skip it if you are still exploring.')+'</p><div class="formgrid">'+
      cvInput('identity.name','Name (optional)',cvDraft.identity.name)+cvInput('identity.email','Contact email (optional)',cvDraft.identity.email)+
      cvInput('identity.locationPreference','Preferred work location (optional)',cvDraft.identity.locationPreference)+cvInput('identity.portfolio','Portfolio address as text (optional)',cvDraft.identity.portfolio)+
      cvInput('target','Target role or career goal (optional)',cvDraft.target)+
      cvSelect('language','CV heading language',[['en','English'],['es','Español']],cvDraft.language)+
      cvSelect('context','Which describes your situation?',[['unspecified','Not sure'],['early-career','First job or early career'],['experienced','Experienced, same field'],['transition','Moving to a different career']],cvContext)+
      '</div>'+cvConfirm('header','I confirm the details above; blank fields will be omitted.',cvDraft.confirmed);
  }else if(cvStep===1){
    body='<p>Start with your latest role first. Include paid work, volunteering, caregiving or independent projects only if you choose. Describe what you did, not what you wish you had done. You can skip this step.</p>'+cvSection('experience')+cvSection('projects');
  }else if(cvStep===2){
    body='<p>Include courses still in progress only with that status. List skills you can explain honestly; do not claim a professional credential just because you studied the topic. You can skip either section.</p>'+cvSection('education')+cvSection('skills');
  }else body=cvReview();
  root.innerHTML='<p class="help">Step '+(cvStep+1)+' of 4</p><h2 id="cv-step-title" tabindex="-1">'+esc(cvStepTitles[cvStep])+'</h2>'+body+
    '<p id="cv-feedback" role="alert" class="error"></p><div class="actions">'+(cvStep>0?button('Back','cv-back','secondary'):'')+(cvStep<3?button('Next','cv-next'):'')+'</div>';
}
function cvFind(id){
  for(const group of Object.keys(cvGroups)){const row=cvDraft[group].find(x=>x.id===id);if(row)return {group,row};}
  return null;
}
function cvSync(changed){
  if(!cvActive())return;
  const root=$('#cv-builder');
  // Read current visible fields; a changed field invalidates its prior approval.
  for(const el of root.querySelectorAll('[data-cv-field]')){
    const key=el.dataset.cvField,val=el.value;
    let dest,k,approval;
    if(key==='context'){if(cvContext!==val){cvContext=val;cvVariant=CVModel.recommendTemplate(val);cvDraft.confirmed=false;cvReviewed=false;const cb=root.querySelector('[data-cv-confirm="header"]');if(cb)cb.checked=false;}continue;}
    if(key==='language'||key==='target'){dest=cvDraft;k=key;approval='header';}
    else if(key.startsWith('identity.')){dest=cvDraft.identity;k=key.slice(9);approval='header';}
    else{const [id,name]=key.split('.');const found=cvFind(id);if(!found)continue;dest=found.row;k=name;approval=id;}
    if(!Object.hasOwn(dest,k)||dest[k]===val)continue;
    dest[k]=val;cvReviewed=false;
    if(approval==='header')cvDraft.confirmed=false;else dest.confirmed=false;
    const cb=root.querySelector('[data-cv-confirm="'+approval+'"]');if(cb)cb.checked=false;
  }
  if(changed?.matches('[data-cv-confirm]')){
    const id=changed.dataset.cvConfirm;
    if(id==='header')cvDraft.confirmed=changed.checked;
    else if(id==='preview'){cvReviewed=changed.checked;if(cvReviewed)$('#draft-job').open=true;$('#cv-compare').disabled=!cvReviewed;$('#cv-download').disabled=!cvReviewed;$('#cv-print-button').disabled=!cvReviewed;}
    else{const found=cvFind(id);if(found)found.row.confirmed=changed.checked;}
  }
  if(changed?.id==='cv-layout'){
    cvVariant=changed.value;cvReviewed=false;cvRender();$('#cv-layout')?.focus();
  }
}
function cvInit(){
  const root=$('#cv-builder');if(!root)return;
  root.addEventListener('input',e=>{
    const before=jobReviewState&&JSON.stringify(cvDraft);
    $('#cv-print')?.replaceChildren();cvGuideSync(e.target);cvSync(e.target);
    jobInvalidate(before!==null&&before!==JSON.stringify(cvDraft));
  });cvRender();
}
function cvDownload(plan){
  const blob=new Blob([plan.plainText],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);privateDownloads.add(url);
  const a=document.createElement('a');a.href=url;a.download='open-workbench-cv.txt';document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>{URL.revokeObjectURL(url);privateDownloads.delete(url);},2000);}
}
function cvExport(print){
  if(cvStep!==3||!cvReviewed)return;
  const layout=$('#cv-layout');
  if(!layout||layout.value!==cvVariant){cvReviewed=false;cvRender();return;}
  const plan=CVModel.compileCV(cvDraft,cvVariant);
  if(!confirm(print?'Open the local print dialog? A saved PDF or printed copy may be unencrypted and retained by your device or printer.':'Download an unencrypted CV text file? Your device or sync service may retain it.'))return;
  if(print){
    const target=$('#cv-print');target.innerHTML=cvDoc(plan);try{window.print();}catch{target.replaceChildren();throw Error('Printing could not start. Try downloading the text instead.');}
  }else cvDownload(plan);
}
window.addEventListener('afterprint',()=>$('#cv-print')?.replaceChildren());
function cvAction(action){
  if(!cvActive())return;
  const before=jobReviewState&&JSON.stringify(cvDraft);
  try{cvApplyAction(action);}
  finally{jobInvalidate(before!==null&&before!==JSON.stringify(cvDraft));}
}
function cvApplyAction(action){
  $('#cv-print')?.replaceChildren();cvSync();const [verb,arg]=action.split(':');
  if(verb==='cv-start'){
    if(cvMode||!['fresh','existing'].includes(arg))return;
    cvMode=arg;cvGuide=cvGuideStart(arg);cvRender();$('#cv-step-title')?.focus();return;
  }
  if(verb==='cv-download'||verb==='cv-print'){cvExport(verb==='cv-print');return;}
  if(verb.startsWith('cv-guide-')){cvGuideAction(verb,arg);return;}
  if(verb==='cv-next'||verb==='cv-back'){
    cvStep=Math.max(0,Math.min(3,cvStep+(verb==='cv-next'?1:-1)));cvReviewed=false;cvRender();$('#cv-step-title')?.focus();return;
  }
  if(verb==='cv-add'&&Object.hasOwn(cvGroups,arg)){
    if(Object.keys(cvGroups).reduce((n,k)=>n+cvDraft[k].length,0)>=30){$('#cv-feedback').textContent='The CV supports up to 30 entries. Remove an entry before adding another.';return;}
    const row={id:'cv'+(++cvSerial),confirmed:false};
    if(arg==='skills')row.text='';else{row.title='';row.organization='';if(arg==='education'){row.date='';row.status='unknown';}else{row.start='';row.end='';row.evidence='';row.actionText='';row.methodText='';row.outcomeText='';}}
    cvDraft[arg].push(row);cvReviewed=false;cvRender();$('#cv-builder').querySelector('[data-cv-record="'+row.id+'"] input')?.focus();return;
  }
  const found=cvFind(arg);if(!found)return;
  const {group,row}=found,list=cvDraft[group],index=list.indexOf(row);
  if(verb==='cv-suggest'&&['experience','projects'].includes(group)){
    let statement;try{statement=CVModel.factualStatement({action:row.actionText,method:row.methodText,outcome:row.outcomeText,language:cvDraft.language});}
    catch{$('#cv-feedback').textContent='Enter an action you actually took and keep your answers within the field limits.';return;}
    if(row.evidence&&row.evidence!==statement&&!confirm('Replace the existing CV statement with the answers you entered?'))return;
    row.evidence=statement;row.confirmed=false;cvReviewed=false;cvRender();document.getElementById(row.id+'.evidence')?.focus();return;
  }
  if(verb==='cv-remove'){if(!confirm('Remove this CV entry?'))return;list.splice(index,1);}
  else if(verb==='cv-up'&&index>0){[list[index-1],list[index]]=[list[index],list[index-1]];}else return;
  cvReviewed=false;cvRender();$('#cv-step-title')?.focus();
}
