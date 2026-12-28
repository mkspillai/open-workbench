'use strict';
// core.js is the single source of truth for runtime and distributable records.
const fs=require('node:fs');
const path=require('node:path');
const W=require('./core.js');
const BEGIN='<!-- canonical-learning-records:begin -->';
const END='<!-- canonical-learning-records:end -->';
function snapshot(){return {schemaVersion:1,exportedBy:'CodeRabbit Agent',source:'core.js',courses:W.learningRecords(),regional:W.learningRegions()};}
function render(){
  const x=snapshot(),out=[BEGIN];
  for(const c of x.courses){
    const links=Object.entries(c.links).map(([language,url])=>`[${language.toUpperCase()}](${url})`).join('; ');
    const duration=c.minutes==null?'unverified':`${c.minutes} minutes`;
    const translations=c.minutesByLanguage?'; language-specific: '+Object.entries(c.minutesByLanguage).map(([l,m])=>`${l} ${m} minutes`).join(', '):'';
    out.push(`### ${c.title} — ${c.provider}`,'',
      `- Official resource: ${links}. Topics: ${c.topics.join(', ')}; level: ${c.level}; duration: ${duration}${translations}.`,
      `- Prerequisites: ${c.prerequisites} Registration: ${c.account}`,
      `- Learning: ${c.learningAccess} Audit/trial: ${c.audit} Completion: ${c.completion} Assessment: ${c.assessment}`,
      `- Award/certificate: ${c.award} ${c.certificate}`,
      `- Region: ${c.region} Last verified: ${c.checked}; latest attempt: ${c.latestAttempt}; status: ${c.verification}. ${c.limitations}`,'');
  }
  out.push('### Regional directory leads','');
  for(const r of x.regional)out.push(`- [${r.title}](${r.url}) (${r.country}, ${r.language}): ${r.details} [Source](${r.source}). Last verified: ${r.checked}; latest attempt: ${r.latestAttempt}; status: ${r.verification}.`);
  return out.concat('',END).join('\n');
}
function check(doc){const start=doc.indexOf(BEGIN),end=doc.indexOf(END);return start>=0&&end>=start&&doc.indexOf(BEGIN,start+1)<0&&doc.indexOf(END,end+1)<0&&doc.slice(start,end+END.length)===render();}
if(require.main===module){
  const arg=process.argv[2]||'--markdown';
  if(arg==='--json')process.stdout.write(JSON.stringify(snapshot(),null,2)+'\n');
  else if(arg==='--markdown')process.stdout.write(render()+'\n');
  else if(arg==='--check'){
    const doc=fs.readFileSync(path.join(__dirname,'docs/verified-learning-resource-catalog.md'),'utf8');
    if(!check(doc)){console.error('Learning catalog documentation differs from core.js; regenerate and review it.');process.exitCode=1;}
    else console.log('Learning catalog matches canonical runtime records.');
  }else{console.error('Use --json, --markdown or --check.');process.exitCode=2;}
}
module.exports={snapshot,render,check};
