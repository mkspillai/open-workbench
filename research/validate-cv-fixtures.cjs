'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { profiles, syntheticOnly, schemaVersion } = require('./cv-fixtures-v1.json');
const date = /^\d{4}-(0[1-9]|1[0-2])$/;

test('30 ordered, uniquely named synthetic profiles and reserved contacts', () => {
  assert.equal(schemaVersion, 1);
  assert.equal(syntheticOnly, true);
  assert.equal(profiles.length, 30);
  for (let i=0;i<profiles.length;i++){
    const p=profiles[i], id='P'+String(i+1).padStart(2,'0');
    assert.equal(p.id,id);
    assert.equal(p.identity.email,id.toLowerCase()+'@example.invalid');
    assert.ok(p.identity.name.includes(id));
    assert.ok(p.identity.name.startsWith(p.language==='es'?'Candidato ficticio':'Fictional Candidate'));
    assert.ok(!Object.hasOwn(p.identity,'phone')&&!Object.hasOwn(p.identity,'address'));
    assert.equal(p.workAuthorization,'unknown');
  }
  assert.equal(profiles.filter(p=>p.language==='en').length,20);
  assert.equal(profiles.filter(p=>p.language==='es').length,10);
});

test('fact fields are stable, nonempty, unique; actual dates and chronology are coherent', () => {
  const ids=new Set();
  const unique = (id,s) => {
    assert.ok(typeof id==='string'&&id.startsWith(s+'.'));
    assert.ok(!ids.has(id)); ids.add(id);
  };
  for (const p of profiles){
    unique(p.identity.fieldId,p.id); unique(p.identity.emailFieldId,p.id);
    for (const role of [...p.experience,...p.projects]){
      unique(role.id,p.id);
      assert.match(role.start,date); assert.match(role.end,date);
      assert.ok(role.start<=role.end);
      for(const field of ['title','organization','evidence']) assert.ok(role[field].trim());
    }
    for(const [i,role] of p.experience.entries()) if(i) assert.ok(role.start<=p.experience[i-1].start);
    for (const e of p.education){
      unique(e.id,p.id); assert.match(e.date,date);
      assert.ok(e.title.trim()&&e.organization.trim());
      assert.ok(['completed','in-progress'].includes(e.status));
    }
    assert.ok(p.skills.length);
    for (const s of p.skills){unique(s.id,p.id);assert.ok(s.text.trim());}
  }
  assert.equal(profiles.reduce((n,p)=>n+p.experience.length,0),28);
  assert.equal(profiles.reduce((n,p)=>n+p.education.length,0),10);
  assert.equal(profiles.reduce((n,p)=>n+p.projects.length,0),21);
  assert.equal(profiles.reduce((n,p)=>n+p.skills.length,0),72);
});

test('regression and truth-constraint coverage',()=>{
  const p=id=>profiles.find(x=>x.id===id);
  assert.equal(p('P01').experience.length,0);
  assert.equal(p('P02').education[0].status,'in-progress');
  assert.equal(p('P03').experience.length,0);
  assert.equal(p('P09').experience[0].organization,p('P09').experience[1].organization);
  assert.notEqual(p('P09').experience[0].title,p('P09').experience[1].title);
  assert.match(p('P11').identity.name,/Á/);
  assert.ok(p('P15').skills.some(x=>x.text==='SQL: learning'));
  assert.ok(p('P17').truthConstraints.includes('No security certification'));
  assert.ok(p('P21').projects[1].start<p('P21').projects[0].end);
  assert.equal(p('P24').identity.portfolio,'https://example.invalid/p24');
  assert.ok(p('P25').truthConstraints.includes('Gap explanation not supplied'));
  assert.equal(p('P26').workAuthorization,'unknown');
  assert.ok(p('P28').truthConstraints.includes('Credential equivalence not confirmed'));
  assert.match(p('P29').experience[0].title,/Operations Analyst/);
  assert.ok(p('P30').experience.length>=5);
  assert.ok(p('P30').experience[0].title.length>50);
});
