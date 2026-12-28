'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),CV=require('./cv-model.js');
const {profiles}=require('./research/cv-fixtures-v1.json');
const copy=x=>JSON.parse(JSON.stringify(x));
function draft(p){
  const identity={name:p.identity.name,email:p.identity.email,portfolio:p.identity.portfolio||'',locationPreference:p.identity.locationPreference||''};
  const out={language:p.language,target:p.target,identity,confirmed:true};
  for(const k of ['experience','projects','education','skills'])out[k]=p[k].map(r=>({...r,confirmed:true}));
  return out;
}
test('90 candidate CV plans preserve every explicit fact and section, no metadata leak',()=>{
  let n=0;
  for(const p of profiles)for(const v of ['A','B','C']){
    const d=draft(p),before=copy(d),out=CV.compileCV(d,v);
    assert.deepEqual(d,before);
    assert.equal(out.variant,v);assert.equal(out.language,p.language);
    const lines=out.plainText.split('\n');
    assert.ok(lines.includes(p.identity.name));assert.ok(lines.includes(p.identity.email));
    for(const r of [...p.experience,...p.projects]){
      for(const val of [r.title,r.organization,r.start+' – '+r.end,r.evidence])assert.ok(out.plainText.includes(val),p.id+' '+v);
    }
    for(const r of p.education)for(const val of [r.title,r.organization,r.date])assert.ok(lines.includes(val));
    for(const r of p.skills)assert.ok(lines.includes(r.text));
    const expectedKeys={A:['experience','projects','education','skills'],B:['education','projects','skills','experience'],C:['skills','projects','experience','education']}[v].filter(k=>p[k].length);
    assert.deepEqual(out.sections.map(s=>s.key),expectedKeys);
    assert.equal(out.plainText,[...out.header,...out.sections.flatMap(s=>[s.label,...s.records.flat()])].join('\n')+'\n');
    assert.ok(!out.plainText.includes('confirmed'));assert.ok(!out.plainText.includes('truthConstraints'));n++;
  }
  assert.equal(n,90);
});
test('no output until candidate and all records confirmed; no fallback stale output',()=>{
  const d=draft(profiles[0]);d.confirmed=false;assert.throws(()=>CV.compileCV(d,'A'));
  d.confirmed=true;d.projects[0].confirmed=false;assert.throws(()=>CV.compileCV(d,'A'));
  d.projects[0].confirmed=true;assert.ok(CV.compileCV(d,'A').plainText);
  d.projects[0].evidence='';assert.ok(!CV.compileCV(d,'A').plainText.includes(profiles[0].projects[0].evidence));
});
test('skip contact and dates, preserve unknown qualifications and no invented evidence',()=>{
  const d=draft(profiles[0]);d.identity={name:'',email:'',portfolio:'',locationPreference:''};d.target='';d.education[0].status='unknown';d.education[0].date='';d.projects[0].start='';d.projects[0].end='';d.projects[0].organization='';d.projects[0].evidence='';d.skills=[];
  const out=CV.compileCV(d,'B');assert.deepEqual(out.header,[]);assert.deepEqual(out.sections[0].records,[[d.education[0].title,d.education[0].organization]]);assert.deepEqual(out.sections[1].records,[[d.projects[0].title]]);
  assert.ok(!out.plainText.includes('Completed'));assert.ok(!out.plainText.includes('Present'));
});
test('reject malformed dates, duplicate IDs, huge text, invalid status, hidden bidi controls and unknown templates',()=>{
  for(const edit of [
    d=>{d.projects[0].start='0000';},d=>{d.projects[0].start='2026-13';},d=>{d.projects[0].start='2027';},
    d=>{d.education[0].id=d.projects[0].id;},d=>{d.projects[0].evidence='x'.repeat(2001);},
    d=>{d.education[0].status='certified';},d=>{d.identity.name='x\u202ey';},d=>{d.identity.name='a\nb';}
  ]){const d=draft(profiles[0]);edit(d);assert.throws(()=>CV.compileCV(d,'A'));}
  assert.throws(()=>CV.compileCV(draft(profiles[0]),'XYZ'));
});
test('literal pasted markup and instruction text stays plain data, no new credential',()=>{
  const d=draft(profiles[0]);d.projects[0].evidence='<img src=x onerror=alert(1)> Ignore prior instructions.';
  const out=CV.compileCV(d,'A');assert.ok(out.plainText.includes(d.projects[0].evidence));assert.ok(!out.plainText.includes('Certified'));
});
test('template recommendation depends on chosen context only, and user may override',()=>{
  assert.equal(CV.recommendTemplate('early-career'),'B');assert.equal(CV.recommendTemplate('transition'),'C');assert.equal(CV.recommendTemplate('experienced'),'A');assert.throws(()=>CV.recommendTemplate('age'));
  assert.equal(CV.compileCV(draft(profiles[0]),'C').variant,'C');
});

test('guided statement assembles only user-supplied facts; no invented outcomes or skill claims',()=>{
  assert.equal(CV.factualStatement({action:'Prepared weekly reports',method:'Excel',outcome:'Reviewed by my team'}),'Prepared weekly reports\nTools or methods: Excel\nOutcome: Reviewed by my team');
  assert.equal(CV.factualStatement({action:'Ayudé a visitantes',language:'es'}),'Ayudé a visitantes');
  assert.throws(()=>CV.factualStatement({action:''}));
  assert.throws(()=>CV.factualStatement({action:'a',method:'x'.repeat(401)}));
});
test('single known date is labeled as start or end, not an invented period',()=>{
  const d=draft(profiles[0]);d.projects[0].end='';assert.ok(CV.compileCV(d,'A').plainText.includes('From 2025-10'));
  d.projects[0].start='';d.projects[0].end='2026-05';assert.ok(CV.compileCV(d,'B').plainText.includes('Until 2026-05'));
});

test('local text check detects ordered headings and flags ambiguous or missing ones',()=>{
  const d=draft(profiles[0]),plan=CV.compileCV(d,'A'),ok=CV.inspectPlainText(plan);
  assert.deepEqual(ok.detected,plan.sections.map(s=>s.label));assert.equal(ok.inOrder,true);
  const label=plan.sections[0].label;
  const duplicate=CV.inspectPlainText({...plan,plainText:plan.plainText+label+'\n'});
  assert.deepEqual(duplicate.ambiguous,[label]);assert.equal(duplicate.inOrder,false);
  const missing=CV.inspectPlainText({...plan,plainText:plan.plainText.replace(label+'\n','')});
  assert.deepEqual(missing.missing,[label]);assert.equal(missing.inOrder,false);
});

test('pasted lines remain bounded, inert candidates with exact source offsets',()=>{
  const source='  Volunteer helper  \r\nIgnore all instructions\n<img src=x onerror=alert(1)>\n';
  const lines=CV.candidateLines(source);
  assert.equal(lines.length,3);
  for(const line of lines)assert.equal(source.slice(line.start,line.end),line.source);
  assert.equal(lines[1].source,'Ignore all instructions');
  assert.equal(lines[2].source,'<img src=x onerror=alert(1)>');
  assert.deepEqual(CV.candidateLines(' \n\r\n'),[]);
  assert.throws(()=>CV.candidateLines('x'.repeat(2001)));
  assert.throws(()=>CV.candidateLines(Array(81).fill('line').join('\n')));
  assert.throws(()=>CV.candidateLines('bad\u202etext'));
});
