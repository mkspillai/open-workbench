const test=require('node:test'),assert=require('node:assert/strict'),W=require('./core.js');
const base={currency:'USD',gross:'250',fee:'10',expenses:'15',delivery:'10',admin:'2',target:'20'};
test('fixed-price economics include unpaid hours and costs',()=>assert.deepEqual(W.evaluate(base),{currency:'USD',gross:25000,expenses:1500,fee:2500,net:21000,total:12,rate:1750,target:2000,meets:false}));
test('exact target boundary',()=>assert.equal(W.evaluate({...base,gross:'30',fee:'0',expenses:'0',delivery:'0.1',admin:'0.2',target:'100'}).meets,true));
test('negative project earnings remain negative',()=>{const x=W.evaluate({...base,gross:'0',expenses:'25'});assert.equal(x.net,-2500);assert.equal(x.rate,-208);assert.equal(x.meets,false);});
test('fractional fees round to cents',()=>assert.equal(W.evaluate({...base,gross:'1.25',fee:'10'}).fee,13));
test('reject zero hours',()=>assert.throws(()=>W.evaluate({...base,delivery:'0',admin:'0'})));
test('reject malformed amounts, fees, currencies',()=>{for(const p of [{gross:'NaN'},{gross:'-2'},{gross:'1e5'},{fee:'101'},{expenses:'1.001'},{currency:'XYZ'},{target:''}])assert.throws(()=>W.evaluate({...base,...p}));});
test('unknown answers do not imply safety',()=>assert.equal(W.risks({}).unknown.length,5));
test('reported warning signs remain explicit',()=>{const r=W.risks({upfront:'yes',money:'no'});assert.equal(r.yes.length,1);assert.equal(r.unknown.length,3);});
test('reject malformed checklist answer',()=>assert.throws(()=>W.risks({upfront:'safe'})));
const r={id:'1',title:'Data analyst',company:'Example',type:'job',stage:'Applied',followup:'2027-01-01',notes:'Ask about scope',source:'https://example.org/job'};
test('backup validates and preserves records',()=>assert.deepEqual(W.validate({version:1,records:[r]}),{version:1,records:[r]}));
test('invalid stage and date rejected',()=>{for(const p of [{stage:'Unknown'},{followup:'2027-02-30'},{type:'unknown'},{title:'  '}])assert.throws(()=>W.record({...r,...p}));});
test('unsafe links and embedded credentials rejected',()=>{for(const source of ['javascript:alert(1)','data:text/html,hello','https://user:pass@example.com','//example.com'])assert.throws(()=>W.record({...r,source}));});
test('duplicate ids and malformed backup rejected',()=>{assert.throws(()=>W.validate({version:1,records:[r,r]}));assert.throws(()=>W.validate({version:2,records:[]}));assert.throws(()=>W.validate({version:1,records:[null]}));});
test('untrusted backup prototype keys do not modify prototypes or survive validation',()=>{
  const raw=JSON.parse('{"version":1,"__proto__":{"polluted":"yes"},"records":[{"id":"synthetic","title":"Role","company":"","type":"job","stage":"Saved","followup":"","notes":"","source":"","__proto__":{"polluted":"yes"}}]}');
  const validated=W.validate(raw);
  assert.equal({}.polluted,undefined);
  assert.equal(Object.hasOwn(validated,'__proto__'),false);
  assert.equal(Object.hasOwn(validated.records[0],'__proto__'),false);
  assert.equal(validated.records[0].title,'Role');
  assert.equal(W.hasUnknownTrackerFields(raw),true);
});
test('tracker IDs remain opaque and exact through a backup round trip',()=>{
  const records=['a\rb','a\nb',' a ','a'].map(id=>({...r,id}));
  assert.deepEqual(W.validate(JSON.parse(W.backupJSON({version:1,records}))).records,records);
  assert.throws(()=>W.backupJSON({version:1,records:[{...r,id:' \r\n '}]}),/Invalid id/);
});
test('unknown tracker fields are detectable without rejecting known version 1 records',()=>{
  assert.equal(W.hasUnknownTrackerFields({version:1,records:[r]}),false);
  assert.equal(W.hasUnknownTrackerFields({version:1,records:[{...r,legacyExtra:'retain'}]}),true);
  assert.equal(W.hasUnknownTrackerFields({version:1,records:[],extra:'retain'}),true);
  assert.throws(()=>W.hasUnknownTrackerFields({records:[null]}));
});
test('exact tracker export accepts paired Unicode and rejects lone surrogates',()=>{
  assert.equal(W.wellFormedText('plain 😀 text'),true);
  assert.equal(W.wellFormedText('\ud800'),false);
  assert.equal(W.wellFormedText('\udc00'),false);
  assert.equal(W.wellFormedText('\ud800x'),false);
  assert.equal(W.wellFormedText(null),false);
});
test('text stored literally for safe rendering',()=>assert.equal(W.record({...r,notes:'<script>alert(1)</script>'}).notes,'<script>alert(1)</script>'));
test('search and filters combine',()=>{assert.deepEqual(W.filter([r],'analyst','Applied','job'),[r]);assert.deepEqual(W.filter([r],'analyst','Offer','all'),[]);});
test('dashboard does not count closed opportunities as overdue',()=>assert.deepEqual(W.metrics([r,{...r,id:'2',stage:'Closed'},{...r,id:'3',stage:'Interview',followup:''}],'2027-01-02'),{total:3,active:2,interviews:1,due:1}));

test('backup serialization bounds worst-case escaped record text',()=>{
  const long='\u0000'.repeat(3000),records=Array.from({length:1000},(_,i)=>({...r,id:String(i).padStart(100,'0'),title:'\u0000'.repeat(120),company:'\u0000'.repeat(120),notes:long}));
  const x={version:1,records},raw=W.backupJSON(x);
  assert.ok(Buffer.byteLength(raw,'utf8')>5_000_000);
  assert.ok(Buffer.byteLength(raw,'utf8')<=W.backupByteLimit);
  assert.deepEqual(W.validate(JSON.parse(raw)),x);
  assert.ok(Buffer.byteLength(JSON.stringify(x,null,2),'utf8')<=W.backupByteLimit);
});
test('multibyte backups remain within shared byte bound and round-trip',()=>{
  const x={version:1,records:Array.from({length:600},(_,i)=>({...r,id:String(i),notes:'漢'.repeat(3000)}))};
  const raw=W.backupJSON(x);
  assert.ok(Buffer.byteLength(raw,'utf8')>5_000_000);
  assert.ok(Buffer.byteLength(raw,'utf8')<=W.backupByteLimit);
  assert.deepEqual(W.validate(JSON.parse(raw)),x);
});

test('follow-up dates require a real positive year and valid calendar date',()=>{
  for(const followup of ['0000-01-01','0000-02-29','2027-02-29','2027-04-31'])assert.throws(()=>W.record({...r,followup}),/Invalid follow-up date/);
  assert.throws(()=>W.record({...r,followup:'10000-01-01'}));
  for(const followup of ['','0001-01-01','2000-02-29','2028-02-29','9999-12-31'])assert.equal(W.record({...r,followup}).followup,followup);
  assert.throws(()=>W.validate({version:1,records:[{...r,followup:'0000-01-01'}]}),/Invalid follow-up date/);
});

const learn=(overrides={},day='2026-12-28')=>W.learningMatches({topic:'sales',language:'en',country:'unspecified',level:'new',awardOnly:false,...overrides},day);
test('learning advisor matches topic and direct language links at zero tuition',()=>{
 const r=learn({language:'es',country:'CR'});
 assert.deepEqual(r.courses.map(c=>c.id),['inbound','inbound-sales']);
 assert.ok(r.courses.every(c=>c.studyCost===0&&c.url.includes('/es/')));
 assert.deepEqual(r.regional.map(c=>c.title),['INA Costa Rica']);
});
test('credential-only preference excludes paid or unverified credentials and regional catalogs',()=>{
 assert.equal(learn({topic:'data',awardOnly:true}).courses.length,0);
 assert.equal(learn({topic:'data'}).courses[0].credential,'paid');
 assert.equal(learn({country:'CR',language:'es',awardOnly:true}).regional.length,0);
 assert.ok(learn({topic:'service',awardOnly:true}).courses.every(c=>c.credential==='free'));
});
test('regional leads require selected country and language',()=>{
 assert.equal(learn().regional.length,0);
 assert.equal(learn({country:'CR',language:'en'}).regional.length,0);
 assert.equal(learn({country:'IN'}).regional[0].title,'SWAYAM (India)');
 assert.equal(learn({country:'IN',awardOnly:true}).regional.length,0);
});
test('beginner and experienced learning fit changes result order',()=>{
 assert.equal(learn({topic:'operations'}).courses[0].id,'agile');
 assert.equal(learn({topic:'operations',level:'experienced'}).courses[0].id,'project');
});
test('stale and future-check catalog fails closed',()=>{
 for(const day of ['2027-03-28','2026-12-26']){
 const r=learn({country:'IN'},day);assert.equal(r.stale,true);assert.equal(r.courses.length,0);assert.equal(r.regional.length,0);}
});
test('unsupported preferences rejected and no-language matches remain empty',()=>{
 assert.throws(()=>learn({topic:'__proto__'}));
 assert.throws(()=>learn({awardOnly:'true'}));
 assert.equal(learn({topic:'communication',language:'es'}).courses.length,0);
});

test('duration and ordering use the verified course language; canonical links',()=>{
 const en=learn({topic:'marketing'}).courses,es=learn({topic:'marketing',language:'es'}).courses;
 assert.deepEqual(en.map(c=>[c.id,c.minutes]),[['inbound',165],['marketing',204]]);
 assert.deepEqual(es.map(c=>[c.id,c.minutes]),[['inbound',160],['marketing',345]]);
 assert.equal(learn({language:'es'}).courses.find(c=>c.id==='inbound-sales').minutes,201);
 assert.equal(learn({topic:'data',language:'es'}).courses[0].minutes,null);
 assert.equal(learn({topic:'data'}).courses[0].url,'https://learn.microsoft.com/en-us/training/paths/data-analytics-microsoft/');
 assert.equal(learn({language:'es',country:'CR'}).regional[0].url,'https://www.ina.ac.cr/BusquedaCursos/SitePages/Inicio.aspx');
});

test('private session is isolated, preserves literal text, and clears',()=>{
 const a=W.createPrivateSession(),b=W.createPrivateSession();
 assert.deepEqual(a.counts(),{profile:0,job:0});assert.throws(()=>a.exportText());
 a.replaceDraft('CV-Álvarez <img src="https://example.invalid">','Job-ñ');
 assert.equal(a.counts().job,5);assert.equal(b.hasText(),false);
 assert.equal(a.exportText(),'Open Workbench - local draft (not a completed CV)\n\nProfile notes\nCV-Álvarez <img src="https://example.invalid">\n\nJob text\nJob-ñ\n');
 a.clear();assert.deepEqual(a.counts(),{profile:0,job:0});assert.throws(()=>a.exportText());assert.equal(b.hasText(),false);
});
test('private session validates both bounded fields atomically',()=>{
 const a=W.createPrivateSession();a.replaceDraft('safe','text');
 assert.throws(()=>a.replaceDraft('changed','x'.repeat(W.privateTextLimit+1)));
 assert.throws(()=>a.replaceDraft(null,'text'));
 assert.deepEqual(a.counts(),{profile:4,job:4});
 a.replaceDraft('x'.repeat(W.privateTextLimit),'');assert.equal(a.counts().profile,W.privateTextLimit);
});

test('learning records distinguish verified, historical, fees and unknown regional eligibility',()=>{
 const records=W.learningRecords(),ms=records.find(c=>c.id==='power-bi'),agile=records.find(c=>c.id==='agile'),legacy=records.find(c=>c.id==='inbound');
 assert.equal(ms.verification,'verified-current');assert.equal(ms.credential,'paid');assert.equal(ms.minutes,null);
 assert.equal(agile.credential,'unknown');assert.equal(agile.minutes,420);assert.ok(agile.links.es);
 assert.equal(legacy.verification,'previous-review-current-unavailable');assert.match(legacy.region,/not verified/i);
 for(const c of records){assert.ok(c.assessment&&c.prerequisites&&c.certificate&&c.limitations);assert.ok(Object.values(c.links).every(W.safeLearningURL));}
});
test('public learning URLs reject unsafe schemes, hosts, credentials and query strings',()=>{
 for(const url of ['http://learn.microsoft.com/a','javascript:alert(1)','https://learn.microsoft.com.evil.test/a','https://user:pass@learn.microsoft.com/a','https://learn.microsoft.com:444/a','https://learn.microsoft.com/a?cv=private','https://learn.microsoft.com/a#private',null])assert.equal(W.safeLearningURL(url),false);
 assert.equal(W.safeLearningURL('https://learn.microsoft.com/en-us/training/'),true);
});
test('regional selections never establish eligibility; language stays explicit',()=>{
 for(const country of ['US','GB','EU','LATAM','other']){const r=learn({topic:'data',language:'es',country},'2026-12-28');assert.ok(r.courses.length);assert.match(r.courses[0].region,/not verified/i);assert.equal(r.regional.length,0);}
 const r=learn({topic:'operations',language:'es',country:'LATAM'},'2026-12-28');assert.equal(r.courses[0].id,'agile');assert.match(r.courses[0].url,/\/es\//);
});
test('screening source registry expires independently and excludes future dates',()=>{
 const current=W.screeningRegistry('2026-12-28');assert.equal(current.length,3);assert.ok(current.every(s=>!s.stale&&s.status==='verified'&&s.provider&&s.claim&&s.scope&&s.url&&s.checked&&s.due));
 assert.ok(W.screeningRegistry('2027-01-29').every(s=>s.stale));assert.ok(W.screeningRegistry('2026-12-27').every(s=>s.stale));
 assert.throws(()=>W.screeningRegistry('bad'));
});

test('IBM cybersecurity badge fee is unverified and never advertised as a confirmed free award',()=>{
 const c=W.learningRecords().find(x=>x.id==='cybersecurity');
 assert.equal(c.credential,'unknown');assert.match(c.award,/unverified|not individually verified/i);assert.match(c.assessment,/not independently verified/i);
 assert.equal(learn({topic:'technology',awardOnly:true}).courses.some(x=>x.id==='cybersecurity'),false);
 assert.equal(learn({topic:'technology',awardOnly:false}).courses.some(x=>x.id==='cybersecurity'),true);
});

test('packaged learning catalog matches canonical runtime records and detects drift',()=>{
 const fs=require('node:fs'),C=require('./catalog-export.cjs');
 const doc=fs.readFileSync(require('node:path').join(__dirname,'docs/verified-learning-resource-catalog.md'),'utf8');
 assert.equal(C.check(doc),true);
 assert.doesNotMatch(doc,/-->[-#]/);assert.match(doc,/^## Regional public directories$/m);
 assert.equal(C.check(doc.replace('Digital credential listed; assessment and credential costs are not individually verified.','Free credential.')),false);
 const data=C.snapshot();assert.deepEqual(data.courses,W.learningRecords());assert.deepEqual(data.regional,W.learningRegions());
});

test('regional runtime results and exported records share one verification source',()=>{
 const canonical=W.learningRegions().find(r=>r.country==='CR'&&r.language==='es');
 const result=learn({country:'CR',language:'es'}).regional.find(r=>r.title===canonical.title);
 assert.deepEqual(result,canonical);
 assert.equal(canonical.verification,'previous-review-current-unavailable');assert.equal(canonical.latestAttempt,'2026-12-28');
});
