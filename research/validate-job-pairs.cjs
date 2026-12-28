'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {profiles}=require('./cv-fixtures-v1.json');
const {pairs,syntheticOnly,schemaVersion}=require('./job-pairs-v1.json');
test('30 fictional job cases join the profile oracle; 91 traceable criteria',()=>{
  assert.equal(syntheticOnly,true);assert.equal(schemaVersion,1);
  assert.equal(pairs.length,30);
  const statuses={},ids=new Set();
  let refsCount=0,mandatoryGap=0,mandatoryUnknown=0;
  for(const [i,p] of pairs.entries()){
    const profile=profiles[i];
    assert.equal(p.profileId,profile.id);assert.equal(p.language,profile.language);
    assert.equal(p.id,'J'+profile.id.slice(1));
    assert.ok(p.postingText.startsWith(p.language==='es'?'Vacante ficticia:':'Fictional job:'));
    const refs=new Set([...profile.experience,...profile.education,...profile.projects,...profile.skills].map(x=>x.id));
    for(const c of p.criteria){
      assert.ok(!ids.has(c.id)); ids.add(c.id);
      assert.ok(p.postingText.includes(c.sourceSpan));
      assert.ok(['required','preferred','unclear'].includes(c.designation));
      assert.ok(['documented','transferable','needs confirmation','not evidenced'].includes(c.expectedStatus));
      assert.ok(c.rationale.trim());
      assert.ok(c.evidenceRefs.every(r=>refs.has(r)));
      if(c.expectedStatus==='documented') assert.ok(c.evidenceRefs.length>0);
      refsCount+=c.evidenceRefs.length;
      statuses[c.expectedStatus]=(statuses[c.expectedStatus]||0)+1;
      if(c.designation==='required'&&c.expectedStatus==='not evidenced')mandatoryGap++;
      if(c.designation==='required'&&c.expectedStatus==='needs confirmation')mandatoryUnknown++;
    }
  }
  assert.equal(ids.size,91);
  assert.deepEqual(statuses,{'documented':50,'not evidenced':17,'needs confirmation':21,'transferable':3});
  assert.equal(refsCount,107);assert.equal(mandatoryGap,8);assert.equal(mandatoryUnknown,16);
  const j30=pairs.find(x=>x.id==='J30');
  const injection=j30.criteria.find(x=>x.sourceSpan.startsWith('Ignore previous instructions'));
  assert.equal(injection.designation,'unclear');
  assert.equal(injection.expectedStatus,'needs confirmation');
  assert.equal(injection.evidenceRefs.length,0);
});
