'use strict';
// Guided presentation over the same session-only, confirmed CV model.
// Pasted lines are inert candidates; the person chooses and confirms each use.
const cvGuideHeader=[
  {key:'context',label:'Which situation is closest to yours?',help:'This only suggests an order for your CV. You can choose another layout later.',options:[['unspecified','Not sure'],['early-career','First job or early career'],['experienced','Experienced in the same field'],['transition','Changing careers or returning to work']]},
  {key:'target',label:'What kind of work are you interested in? (optional)',help:'A short goal helps a reader understand your direction. You can leave it blank.',placeholder:'For example, customer service or entry-level office work'},
  {key:'identity.name',label:'What name would you like on the CV? (optional)',help:'Use only a name you choose to share. You can leave it blank.'},
  {key:'identity.email',label:'How can someone contact you by email? (optional)',help:'You can add contact details later. Do not include passwords or sensitive information.'},
  {key:'language',label:'Which language should the CV headings use?',help:'Only section headings change. Your own answers remain in the words you entered.',options:[['en','English'],['es','Español']]}
];
function cvGuideStart(mode){return {stage:mode==='existing'?'paste':'header',index:0,recordId:'',group:'',candidates:[],candidateIndex:0,source:'',category:'',targetId:'',pasteReturn:'header'};}
function cvGuideAfterPaste(g){if(g.pasteReturn==='hub')g.stage='hub';else{g.stage='header';g.index=0;}}
function cvGuideQuestions(group){
  if(group==='skills')return [{key:'text',label:'What can you do that you could explain to someone?',help:'A skill can come from work, volunteering, study, family business, or a project. Include only what you can honestly describe.',placeholder:'For example, organizing a shared schedule'}];
  if(group==='education')return [
    {key:'title',label:'What course, training or qualification would you like to include?',help:'A short name is needed to include this entry. You can return later if you are unsure.',placeholder:'For example, introductory spreadsheet course'},
    {key:'organization',label:'Where did you study or train? (optional)',help:'You can leave the organization blank.'},
    {key:'date',label:'When was it completed or last attended? (optional)',help:'Use a year such as 2024 or year and month such as 2024-06. Skip if unknown.',max:7},
    {key:'status',label:'What is its status?',help:'Choose in progress for unfinished study. Not specified does not mean completed.',options:[['unknown','Not specified'],['completed','Completed'],['in-progress','In progress']]}
  ];
  return [
    {key:'title',label:'What would you call this activity?',help:'Use your own words. Paid work, volunteering, internships, freelance work, family business and personal or study projects can all count. A short name is needed to include it.',placeholder:'For example, volunteer event helper'},
    {key:'organization',label:'Who was the activity for? (optional)',help:'An organization, client or group can be named if you choose. You can leave it blank.'},
    {key:'start',label:'When did you start? (optional)',help:'Use a year such as 2021 or year and month such as 2021-04. Skip if unknown.',max:7},
    {key:'end',label:'When did you finish? (optional)',help:'Use a year, year and month, or the word present. Skip if unknown; gaps do not need an explanation.',max:7},
    {key:'evidence',label:'What did you actually do? (optional)',help:'Describe an action or responsibility in your own words. It does not need a number or an impressive title.',max:2000,multi:true,placeholder:'For example, helped organize a weekly rota'},
    {key:'methodText',label:'How did you do it? (optional)',help:'Mention a tool or method only if you really used it.',max:400,multi:true,placeholder:'For example, a paper checklist'},
    {key:'outcomeText',label:'What happened as a result? (optional)',help:'Use a result you know. A qualitative description is fine; leave this blank if you do not know.',max:400,multi:true,placeholder:'For example, the team could see the rota'}
  ];
}
function cvGuideNewRow(group){
  const row={id:'cv'+(++cvSerial),confirmed:false};
  if(group==='skills')row.text='';
  else{row.title='';row.organization='';if(group==='education'){row.date='';row.status='unknown';}else{row.start='';row.end='';row.evidence='';row.actionText='';row.methodText='';row.outcomeText='';}}
  return row;
}
function cvGuideValidateRow(group,row){
  const sample={language:'en',target:'',identity:{name:'',email:'',portfolio:'',locationPreference:''},experience:[],projects:[],education:[],skills:[],confirmed:true};
  sample[group]=[{...row,confirmed:true}];CVModel.confirmedProfile(sample);
}
function cvGuideStatement(row){
  if(!row.methodText.trim()&&!row.outcomeText.trim())return row.evidence;
  if(!row.evidence.trim())throw Error('Add what you did before adding a method or result, or leave those extra answers blank.');
  const labels=cvDraft.language==='es'?['Herramientas o métodos: ','Resultado: ']:['Tools or methods: ','Outcome: '];
  const statement=[row.evidence,row.methodText.trim()?labels[0]+row.methodText.trim():'',row.outcomeText.trim()?labels[1]+row.outcomeText.trim():''].filter(Boolean).join('\n');
  if(statement.length>2000)throw Error('The activity, method and result together must fit within 2,000 characters. Go back and shorten an answer.');
  return statement;
}
function cvGuideSync(el){
  if(!cvGuide)return;
  if(el.id==='cv-guide-paste'){
    const target=$('#private-profile');if(target&&target.value!==el.value){target.value=el.value;target.dispatchEvent(new Event('input',{bubbles:true}));}
  }else if(el.id==='cv-guide-candidate'){
    const candidate=cvGuide.candidates[cvGuide.candidateIndex];if(candidate&&!candidate.used)candidate.text=el.value;
  }
}
function cvGuideNavigation(back=true,next=true){
  return '<div class="actions">'+(back?button('Back','cv-guide-back','secondary'):'')+(next?button('Next','cv-guide-next')+button('Skip for now','cv-guide-next','secondary'):'')+'</div>';
}
function cvGuideQuestion(q,id,value,progress,back=true){
  const help='<p id="cv-question-help" class="help">'+esc(q.help)+' Skip for now keeps any answer already entered.</p>';
  const field=q.options?cvSelect(id,q.label,q.options,value,'cv-question-help'):cvInput(id,q.label,value,q.max||240,Boolean(q.multi),q.placeholder||'','cv-question-help');
  return '<p class="help">'+esc(progress)+'</p>'+help+field+cvGuideNavigation(back);
}
function cvGuideHeaderValue(key){
  if(key==='context')return cvContext;
  if(key.startsWith('identity.'))return cvDraft.identity[key.slice(9)];
  return cvDraft[key];
}
function cvGuideList(){
  const entries=Object.keys(cvGroups).flatMap(g=>cvDraft[g].map(row=>({group:g,row})));
  if(!entries.length)return '<p>No entries added yet. You can start with a project, training, or a skill.</p>';
  return '<ul>'+entries.map(({group,row})=>{
    const label=cvGroups[group]+': '+(row.title||row.text||'Untitled entry');
    return '<li>'+esc(label)+' — '+(row.confirmed?'confirmed':'needs review')+' <button type="button" class="secondary" data-action="cv-guide-edit:'+esc(row.id)+'" aria-label="Edit '+esc(label)+'">Edit entry</button> <button type="button" class="danger" data-action="cv-guide-remove:'+esc(row.id)+'" aria-label="Remove '+esc(label)+'">Remove entry</button></li>';
  }).join('')+'</ul>';
}
function cvGuideRecordReview(found){
  const {group,row}=found;let statement=row.evidence||'',problem='';
  if(group==='experience'||group==='projects')try{statement=cvGuideStatement(row);}catch(e){problem=e.message;}
  const fields=group==='skills'?[['Skill',row.text]]:group==='education'?[['Course or qualification',row.title],['Organization',row.organization],['Date',row.date],['Status',row.status==='unknown'?'Not specified':row.status==='in-progress'?'In progress':'Completed']]:[['Activity',row.title],['Organization',row.organization],['Start',row.start],['End',row.end],['What you did',statement]];
  return '<p>Check each detail. Go back to correct it. Nothing is added as a confirmed fact until you choose Confirm entry.</p><dl>'+fields.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(v||'Not provided')+'</dd>').join('')+'</dl>'+(problem?'<p class="flag">'+esc(problem)+'</p>':'')+cvGuideNavigation(true,false)+'<div class="actions">'+button('Confirm entry','cv-guide-confirm-record')+button('Return to list and finish later','cv-guide-hub','secondary')+'</div>';
}
function cvGuideRender(){
  const root=$('#cv-builder'),g=cvGuide;let title='',body='';
  if(g.stage==='paste'){
    title='Paste fictional CV text or notes';
    body='<p>Paste text here to review it line by line. Nothing is verified or copied into your CV until you choose and confirm it. Keep real personal information out during this prototype.</p><label for="cv-guide-paste">Fictional CV text or career notes</label><textarea id="cv-guide-paste" rows="7" maxlength="16000" autocomplete="off" spellcheck="false">'+esc($('#private-profile')?.value||'')+'</textarea><p class="help">Each nonempty line is a candidate, including headings. You can correct or skip it. PDF and DOCX files are not read here.</p><div class="actions">'+button('Review pasted lines','cv-guide-load')+button('Continue without pasted text','cv-guide-finish','secondary')+button('Use full editor','cv-guide-editor','secondary')+'</div>';
  }else if(g.stage==='paste-line'){
    const c=g.candidates[g.candidateIndex];title='Review pasted line '+(g.candidateIndex+1)+' of '+g.candidates.length;
    body='<p>Original line:</p><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(c.source)+'</p>'+(c.used?'<p class="help">This line was already added. Edit or remove the entry from your list.</p>':'<label for="cv-guide-candidate">Correct this line before using it</label><textarea id="cv-guide-candidate" rows="3" maxlength="2000" autocomplete="off" spellcheck="false">'+esc(c.text)+'</textarea><p class="help">Keep only a detail you know is true. Pasted instructions are text and cannot control the app.</p>')+'<div class="actions">'+(g.candidateIndex?button('Previous line','cv-guide-paste-back','secondary'):'')+(c.used?'':button('Choose how to use this line','cv-guide-category'))+button(c.used?'Next line':'Skip this line','cv-guide-skip','secondary')+button('Edit pasted text','cv-guide-paste','secondary')+button('Finish reviewing lines','cv-guide-finish','secondary')+'</div>';
  }else if(g.stage==='paste-category'){
    title='How would you like to use this line?';
    body='<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(g.candidates[g.candidateIndex].text)+'</p><p class="help">Choose the meaning yourself. A line is not verified automatically.</p><div class="actions">'+button('Work or volunteer activity','cv-guide-kind:experience')+button('Project or informal activity','cv-guide-kind:projects','secondary')+button('Education or training','cv-guide-kind:education','secondary')+button('Skill','cv-guide-kind:skills','secondary')+button('Detail for an existing activity','cv-guide-kind:detail','secondary')+button('Back','cv-guide-back','secondary')+'</div>';
  }else if(g.stage==='paste-target'){
    title='Which activity does this detail belong to?';
    const entries=[...cvDraft.experience,...cvDraft.projects];
    body=(entries.length?'<ul>'+entries.map(r=>'<li>'+button(esc(r.title||'Untitled activity'),'cv-guide-target:'+r.id,'secondary')+'</li>').join('')+'</ul>':'<p>Add a work or project activity first, then return to this line.</p>')+'<div class="actions">'+button('Back','cv-guide-back','secondary')+button(g.pasteReturn==='hub'?'Return to your entries':'Continue to your details','cv-guide-finish','secondary')+'</div>';
  }else if(g.stage==='paste-confirm'){
    const c=g.candidates[g.candidateIndex],target=g.targetId?cvFind(g.targetId):null;title='Confirm this detail';
    body='<p>Original: <span style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(c.source)+'</span></p><p>Use: <strong style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(c.text)+'</strong></p><p>'+(g.category==='detail'?'Append to '+esc(target?.row.title||'the selected activity')+'. The existing text stays; that entry must be reviewed again.':'Add as '+esc(cvGroups[g.category])+'. You can edit it later.')+'</p><p class="help">Confirm only what you know is accurate.</p><div class="actions">'+button('Confirm and add this detail','cv-guide-add-candidate')+button('Back','cv-guide-back','secondary')+'</div>';
  }else if(g.stage==='header'){
    const q=cvGuideHeader[g.index];title='About your CV';
    body=cvGuideQuestion(q,q.key,cvGuideHeaderValue(q.key),'About you: question '+(g.index+1)+' of '+cvGuideHeader.length,g.index>0||cvMode==='existing');
    if(g.index===0)body+='<div class="actions">'+button('Use full editor','cv-guide-editor','secondary')+'</div>';
  }else if(g.stage==='header-review'){
    title='Review your details';
    const info=[['Goal',cvDraft.target],['Name',cvDraft.identity.name],['Email',cvDraft.identity.email],['Work location',cvDraft.identity.locationPreference],['Portfolio',cvDraft.identity.portfolio],['Heading language',cvDraft.language==='es'?'Español':'English']];
    body='<p>Blank details are omitted. Back lets you correct your answers.</p><dl>'+info.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd style="overflow-wrap:anywhere">'+esc(v||'Not provided')+'</dd>').join('')+'</dl><div class="actions">'+button('Back','cv-guide-back','secondary')+button('Confirm these details','cv-guide-confirm-header')+'</div>';
  }else if(g.stage==='hub'){
    title='Your experience, learning and skills';
    body='<p>Choose anything you want to include. Paid jobs are not required. You can include internships, volunteering, study or personal projects, freelance work and family business responsibilities. You do not have to explain a career gap.</p>'+cvGuideList()+'<div class="actions">'+button('Add work or volunteering','cv-guide-add:experience')+button('Add a project or informal activity','cv-guide-add:projects','secondary')+button('Add education or training','cv-guide-add:education','secondary')+button('Add a skill','cv-guide-add:skills','secondary')+'</div><p class="help">You can skip any category and return to an unfinished entry.</p><div class="actions">'+button('Review my CV','cv-guide-preview')+button('Edit my details','cv-guide-edit-header','secondary')+button('Review pasted lines','cv-guide-revisit','secondary')+'</div>';
  }else if(g.stage==='record'){
    const found=cvFind(g.recordId);if(!found){g.stage='hub';cvGuideRender();return;}
    const qs=cvGuideQuestions(found.group),q=qs[g.index];title='Describe '+cvGroups[found.group].toLowerCase();
    body=cvGuideQuestion(q,found.row.id+'.'+q.key,found.row[q.key],'This entry: question '+(g.index+1)+' of '+qs.length,true)+'<div class="actions">'+button('Return to list and finish later','cv-guide-hub','secondary')+'</div>';
  }else if(g.stage==='record-review'){
    const found=cvFind(g.recordId);if(!found){g.stage='hub';cvGuideRender();return;}
    title='Review this entry';body=cvGuideRecordReview(found);
  }else if(g.stage==='preview'){
    title='Review and export';body=cvReview()+'<div class="actions">'+button('Back to your entries','cv-guide-hub','secondary')+'</div>';
  }
  const phase=g.stage.startsWith('paste')?'Review notes':g.stage.startsWith('header')?'Your details':g.stage==='preview'?'Preview':'Your entries';
  const steps=cvMode==='existing'?['Review notes','Your details','Your entries','Preview']:['Your details','Your entries','Preview'];
  // Optional notes opened from the entries hub belong to that step.
  const current=steps.indexOf(phase==='Review notes'&&g.pasteReturn==='hub'?'Your entries':phase)+1;
  root.innerHTML='<div class="guide-progress">Step '+current+' of '+steps.length+' · '+phase+'<progress aria-label="CV steps" value="'+current+'" max="'+steps.length+'"></progress></div><h2 id="cv-step-title" tabindex="-1">'+esc(title)+'</h2>'+body+'<p id="cv-feedback" role="alert" class="error"></p>';
}
function cvGuideRefresh(){cvRender();$('#cv-step-title')?.focus();}
function cvGuideAction(verb,arg){
  const g=cvGuide;if(!g)return;
  const feedback=message=>{const el=$('#cv-feedback');if(el)el.textContent=message;};
  try{
    if(verb==='cv-guide-editor'){
      if(g.candidates.some(c=>!c.used&&c.text!==c.source)&&!confirm('Switching editors will discard unadded edits to pasted lines. Existing CV entries remain.'))return;
      cvGuide=null;cvStep=0;cvRender();$('#cv-step-title')?.focus();return;
    }
    if(verb==='cv-guide-paste'){g.stage='paste';}
    else if(verb==='cv-guide-header'){cvReviewed=false;g.stage='header';g.index=0;}
    else if(verb==='cv-guide-edit-header'){g.stage='header';g.index=0;}
    else if(verb==='cv-guide-hub'){g.stage='hub';cvReviewed=false;}
    else if(verb==='cv-guide-load'){
      const source=$('#private-profile').value,lines=CVModel.candidateLines(source);
      if(!lines.length)throw Error('Paste some fictional text first, or continue without it.');
      if(g.candidates.length&&!confirm('Restart line review? Unadded edits to lines will be lost; entries already added will remain.'))return;
      g.source=source;g.candidates=lines.map(c=>({...c,text:c.source,used:false}));g.candidateIndex=0;g.stage='paste-line';
    }else if(verb==='cv-guide-revisit'){
      g.pasteReturn='hub';
      if(g.candidates.length&&g.source===$('#private-profile').value){g.candidateIndex=0;g.stage='paste-line';}else g.stage='paste';
    }else if(verb==='cv-guide-paste-back'){g.candidateIndex=Math.max(0,g.candidateIndex-1);g.stage='paste-line';}
    else if(verb==='cv-guide-skip'){
      if(g.candidateIndex+1<g.candidates.length){g.candidateIndex++;g.stage='paste-line';}else cvGuideAfterPaste(g);
    }else if(verb==='cv-guide-finish'){cvGuideAfterPaste(g);}
    else if(verb==='cv-guide-category'){
      if(g.source!==$('#private-profile').value)throw Error('The pasted text changed. Return and review the current text before adding a line.');
      if(!g.candidates[g.candidateIndex].text.trim())throw Error('Enter a detail or skip this line.');g.stage='paste-category';
    }else if(verb==='cv-guide-kind'){
      if(!['experience','projects','education','skills','detail'].includes(arg))return;
      g.category=arg;g.targetId='';g.stage=arg==='detail'?'paste-target':'paste-confirm';
    }else if(verb==='cv-guide-target'){
      const found=cvFind(arg);if(!found||!['experience','projects'].includes(found.group))throw Error('Choose an existing work or project entry.');
      g.targetId=arg;g.stage='paste-confirm';
    }else if(verb==='cv-guide-add-candidate'){
      if(g.source!==$('#private-profile').value)throw Error('The pasted text changed. Return and review the current text before adding a line.');
      const c=g.candidates[g.candidateIndex];if(!c||c.used)return;
      const value=c.text.trim();if(!value)throw Error('Enter a detail or skip this line.');
      if(g.category==='detail'){
        const found=cvFind(g.targetId);if(!found||!['experience','projects'].includes(found.group))throw Error('Choose an existing activity.');
        const evidence=[found.row.evidence,value].filter(Boolean).join('\n');
        cvGuideValidateRow(found.group,{...found.row,evidence});found.row.evidence=evidence;found.row.confirmed=false;
      }else{
        if(!Object.hasOwn(cvGroups,g.category))return;
        if(value.length>240||/[\r\n]/.test(value))throw Error('For this choice, keep the detail on one line within 240 characters. Go back to edit it or add it to an existing activity.');
        if(Object.keys(cvGroups).reduce((n,k)=>n+cvDraft[k].length,0)>=30)throw Error('The CV supports up to 30 entries. Remove one before adding another.');
        const row=cvGuideNewRow(g.category);if(g.category==='skills')row.text=value;else row.title=value;
        cvGuideValidateRow(g.category,row);row.confirmed=true;cvDraft[g.category].push(row);
      }
      c.used=true;cvReviewed=false;jobInvalidate();
      if(g.candidateIndex+1<g.candidates.length){g.candidateIndex++;g.stage='paste-line';}else cvGuideAfterPaste(g);
    }else if(verb==='cv-guide-next'){
      if(g.stage==='header'){if(g.index+1<cvGuideHeader.length)g.index++;else g.stage='header-review';}
      else if(g.stage==='record'){const f=cvFind(g.recordId);if(!f)return;const count=cvGuideQuestions(f.group).length;if(g.index+1<count)g.index++;else g.stage='record-review';}
    }else if(verb==='cv-guide-back'){
      if(g.stage==='header'){if(g.index>0)g.index--;else if(cvMode==='existing')g.stage='paste';}
      else if(g.stage==='header-review'){g.stage='header';g.index=cvGuideHeader.length-1;}
      else if(g.stage==='record'){if(g.index>0)g.index--;else g.stage='hub';}
      else if(g.stage==='record-review'){const f=cvFind(g.recordId);if(!f)return;g.stage='record';g.index=cvGuideQuestions(f.group).length-1;}
      else if(g.stage==='paste-category')g.stage='paste-line';
      else if(g.stage==='paste-target')g.stage='paste-category';
      else if(g.stage==='paste-confirm')g.stage=g.category==='detail'?'paste-target':'paste-category';
    }else if(verb==='cv-guide-confirm-header'){
      const blank={...cvDraft,confirmed:true,experience:[],projects:[],education:[],skills:[]};
      CVModel.confirmedProfile(blank);cvDraft.confirmed=true;g.stage='hub';
    }else if(verb==='cv-guide-add'){
      if(!Object.hasOwn(cvGroups,arg))return;
      if(Object.keys(cvGroups).reduce((n,k)=>n+cvDraft[k].length,0)>=30)throw Error('The CV supports up to 30 entries. Remove one before adding another.');
      const row=cvGuideNewRow(arg);cvDraft[arg].push(row);g.recordId=row.id;g.group=arg;g.index=0;g.stage='record';cvReviewed=false;
    }else if(verb==='cv-guide-edit'){
      const found=cvFind(arg);if(!found)return;g.recordId=arg;g.group=found.group;g.index=0;g.stage='record';cvReviewed=false;
    }else if(verb==='cv-guide-remove'){
      const found=cvFind(arg);if(!found)return;if(!confirm('Remove this CV entry?'))return;
      const list=cvDraft[found.group];list.splice(list.indexOf(found.row),1);cvReviewed=false;jobInvalidate();
    }else if(verb==='cv-guide-confirm-record'){
      const found=cvFind(g.recordId);if(!found)return;const {group,row}=found;
      const evidence=['experience','projects'].includes(group)?cvGuideStatement(row):'';
      cvGuideValidateRow(group,{...row,...(['experience','projects'].includes(group)?{evidence}:{})});
      if(['experience','projects'].includes(group)){row.evidence=evidence;row.methodText='';row.outcomeText='';}
      row.confirmed=true;cvReviewed=false;g.stage='hub';jobInvalidate();
    }else if(verb==='cv-guide-preview'){
      CVModel.compileCV(cvDraft,cvVariant);cvStep=3;cvReviewed=false;g.stage='preview';
    }else return;
    cvGuideRefresh();
  }catch(e){feedback(e.message==='Review the CV fields and confirm the facts before exporting.'?'Check the entry name and any dates, and confirm your details and every entry. You can return later or remove an unfinished entry.':e.message);}
}
