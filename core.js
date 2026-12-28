'use strict';
const Workbench = (() => {
  // 1000 records × at most 3890 input UTF-16 code units × 6 JSON bytes,
  // plus field names, delimiters and legacy pretty-print overhead: below 25 MB.
  const backupByteLimit=25_000_000;
  const currencies = ['USD','EUR','GBP','CAD','AUD','CRC','INR'];
  const stages = ['Saved','Applied','Interview','Offer','Closed'];
  const checks = [
    ['upfront','Asked to pay to get the job or unlock earnings'],
    ['money','Asked to deposit a check, forward money, buy crypto or reship goods'],
    ['identity','Recruiter or client cannot be independently verified'],
    ['documents','Asked for sensitive identity or banking details before verification'],
    ['pressure','Pressure to accept immediately or unusually high pay for little work']
  ];
  function decimal(value, name, max, places=2) {
    const s=String(value??'').trim();
    if(!new RegExp('^\\d{1,9}(?:\\.\\d{1,'+places+'})?$').test(s)) throw Error(name+' must be a non-negative number with up to '+places+' decimal places.');
    const n=Number(s); if(!Number.isFinite(n)||n>max) throw Error(name+' exceeds supported limit.');
    return n;
  }
  function cents(value,name){return Math.round(decimal(value,name,100000000)*100);}
  function hours(value,name){return decimal(value,name,10000);}
  function evaluate(x) {
    if(!currencies.includes(x.currency)) throw Error('Choose a supported currency.');
    const gross=cents(x.gross,'Gross project pay'), expenses=cents(x.expenses,'Expenses');
    const feeBps=Math.round(decimal(x.fee,'Platform fee',100)*100);
    const delivery=hours(x.delivery,'Delivery hours'), admin=hours(x.admin,'Other hours');
    const totalHundredths=Math.round(delivery*100)+Math.round(admin*100),total=totalHundredths/100;
    if(total<=0) throw Error('Enter more than zero total hours.');
    const target=cents(x.target,'Target hourly pay');
    // Integer cents; gross * basis points is within Number safe range.
    const fee=Math.round(gross*feeBps/10000), net=gross-fee-expenses;
    return {currency:x.currency,gross,expenses,fee,net,total,rate:Math.sign(net)*Math.round(Math.abs(net)*100/totalHundredths),target,meets:net*100>=target*totalHundredths};
  }
  function risks(values) {
    const yes=[], unknown=[];
    for(const [id,label] of checks){
      const answer=values?.[id]??'unknown';
      if(!['yes','no','unknown'].includes(answer)) throw Error('Invalid checklist answer.');
      if(answer==='yes')yes.push(label); if(answer==='unknown')unknown.push(label);
    }
    return {yes,unknown};
  }
  function str(x,key,max,required=false){
    const v=x[key]??''; if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw Error('Invalid '+key+'.');
    return v.trim();
  }
  function date(x){
    if(x==='')return x;
    if(x.startsWith('0000-')||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)throw Error('Invalid follow-up date.');
    return x;
  }
  function record(x){
    if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid opportunity.');
    // Identifiers are opaque, not display text. Validate without trimming.
    const id=x.id;
    if(typeof id!=='string'||id.length>100||!id.trim())throw Error('Invalid id.');
    const title=str(x,'title',120,true), company=str(x,'company',120), type=str(x,'type',20,true), stage=str(x,'stage',20,true);
    if(!['job','freelance'].includes(type)||!stages.includes(stage))throw Error('Invalid opportunity type or stage.');
    const followup=date(str(x,'followup',10)), notes=str(x,'notes',3000), source=str(x,'source',500);
    if(source){let u;try{u=new URL(source);}catch{throw Error('Source must be an absolute HTTP or HTTPS URL.');}
      if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Source must be an HTTP or HTTPS URL without credentials.');
    }
    return {id,title,company,type,stage,followup,notes,source};
  }
  function validate(raw){
    if(!raw||raw.version!==1||!Array.isArray(raw.records)||raw.records.length>1000)throw Error('Invalid or oversized version 1 backup.');
    const records=raw.records.map(record);
    if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('Duplicate opportunity IDs.');
    return {version:1,records};
  }
  // Detect fields that normalization cannot preserve, before any write or export.
  function hasUnknownTrackerFields(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(raw.records))throw Error('Invalid tracker data.');
    const top=new Set(['version','records']),fields=new Set(['id','title','company','type','stage','followup','notes','source']);
    return Object.keys(raw).some(k=>!top.has(k))||raw.records.some(r=>{
      if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Invalid tracker data.');
      return Object.keys(r).some(k=>!fields.has(k));
    });
  }
  function wellFormedText(s){
    if(typeof s!=='string')return false;
    for(let i=0;i<s.length;i++){
      const c=s.charCodeAt(i);
      if(c>=0xd800&&c<=0xdbff){const next=s.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))return false;}
      else if(c>=0xdc00&&c<=0xdfff)return false;
    }
    return true;
  }
  function backupJSON(input){
    const raw=JSON.stringify(validate(input));
    if(new TextEncoder().encode(raw).length>backupByteLimit)throw Error('Backup exceeds 25 MB.');
    return raw;
  }
  function filter(records,query,stage,type){
    const q=String(query??'').trim().toLowerCase();
    return records.filter(r=>(stage==='all'||r.stage===stage)&&(type==='all'||r.type===type)&&(!q||[r.title,r.company,r.notes].some(v=>v.toLowerCase().includes(q))));
  }
  function metrics(records,today){return {total:records.length,active:records.filter(r=>r.stage!=='Closed').length,interviews:records.filter(r=>r.stage==='Interview'||r.stage==='Offer').length,due:records.filter(r=>r.stage!=='Closed'&&r.followup&&r.followup<=today).length};}
  // Curated public links, never linked to private profiles or fetched at runtime.
  const learningTopics={sales:'Sales & business development',service:'Customer support',marketing:'Digital marketing',data:'Data & reporting',operations:'Project coordination',technology:'Technology & cybersecurity',communication:'Workplace communication'};
  const checked='2026-12-27';
  const learningCatalog=[
    {id:'inbound-sales',provider:'HubSpot Academy',title:'Inbound Sales',topics:['sales'],level:'intro',minutes:186,minutesByLanguage:{es:201},credential:'free',award:'Free course certification; complete assessment.',links:{en:'https://academy.hubspot.com/courses/inbound-sales',es:'https://academy.hubspot.com/es/courses/inbound-sales'},why:'Practice prospecting, discovery and sales presentations.',account:'Free provider account required for certification.'},
    {id:'inbound',provider:'HubSpot Academy',title:'Inbound',topics:['sales','marketing','service'],level:'intro',minutes:165,minutesByLanguage:{es:160},credential:'free',award:'Free course certification; complete assessment.',links:{en:'https://academy.hubspot.com/courses/inbound',es:'https://academy.hubspot.com/es/courses/inbound'},why:'Connect customer needs, sales, service and marketing.',account:'Free provider account required for certification.'},
    {id:'support',provider:'HubSpot Academy',title:'Delivering Exceptional Customer Support',topics:['service'],level:'intro',minutes:64,credential:'unknown',award:'Free training; no free credential verified.',links:{en:'https://academy.hubspot.com/courses/delivering-exceptional-customer-support'},why:'Practice troubleshooting, empathetic support and service metrics.',account:'Free provider account may be needed.'},
    {id:'marketing',provider:'HubSpot Academy',title:'Digital Marketing',topics:['marketing'],level:'intro',minutes:204,minutesByLanguage:{es:345},credential:'free',award:'Free course certification; complete assessment.',links:{en:'https://academy.hubspot.com/courses/digital-marketing',es:'https://academy.hubspot.com/es/courses/digital-marketing'},why:'Learn SEO, online content, social and email marketing.',account:'Free provider account required for certification.'},
    {id:'power-bi',provider:'Microsoft Learn',title:'Get started with Microsoft data analytics',topics:['data'],level:'intermediate',minutes:null,credential:'paid',award:'Free learning path; separate professional certification exam has a fee and is not included.',links:{en:'https://learn.microsoft.com/en-us/training/paths/data-analytics-microsoft/',es:'https://learn.microsoft.com/es-es/training/paths/data-analytics-microsoft/'},why:'Explore analytics and dashboards; no prerequisite listed. Use only free study content, not paid labs or subscriptions.',account:'Training can be read without an account.'},
    {id:'communication',provider:'OpenLearn (The Open University)',title:'Effective communication in the workplace',topics:['communication','service','sales','operations'],level:'intro',minutes:1440,credential:'free',award:'Free statement and eligible digital badge, not academic credit.',links:{en:'https://www.open.edu/openlearn/money-business/effective-communication-the-workplace'},why:'Work on clear communication, difficult conversations and professional relationships.',account:'Free account needed to claim the award.'},
    {id:'project',provider:'OpenLearn (The Open University)',title:'Project management: the start of the project journey',topics:['operations'],level:'advanced',minutes:2100,credential:'free',award:'Free statement of participation, not a professional certification or academic credit.',links:{en:'https://www.open.edu/openlearn/money-business/leadership-management/project-management-the-start-the-project-journey'},why:'Explore feasibility, risk, planning and project lifecycles.',account:'Free account needed to claim the award.'},
    {id:'agile',provider:'IBM SkillsBuild',title:'Agile Explorer',topics:['operations'],level:'intro',minutes:420,credential:'unknown',award:'Digital badge listed; assessment and credential fees not individually verified.',links:{en:'https://www.skillsbuild.org/digital-credentials',es:'https://www.skillsbuild.org/es/digital-credentials'},why:'Explore foundational project coordination and agile practices.',account:'A provider account is required for the learning activity; accepting a badge requires a Credly account.'},
    {id:'cybersecurity',provider:'IBM SkillsBuild',title:'Cybersecurity Fundamentals',topics:['technology'],level:'intro',minutes:450,credential:'unknown',award:'Digital credential listed; assessment and credential costs are not individually verified.',links:{en:'https://www.skillsbuild.org/digital-credentials',es:'https://www.skillsbuild.org/es/digital-credentials'},why:'Find Cybersecurity Fundamentals in the credential catalog to explore security basics.',account:'Free account and completion requirements apply.'}
  ].map(c=>({
    ...c,checked:['power-bi','cybersecurity','agile'].includes(c.id)?'2026-12-28':checked,
    latestAttempt:'2026-12-28',verification:['power-bi','cybersecurity','agile'].includes(c.id)?'verified-current':'previous-review-current-unavailable',
    studyCost:0,learningAccess:'Free learning content; check device, internet and optional software costs.',
    audit:'Audit or trial restrictions are unverified; a free trial is not evidence of permanently free study.',completion:'Completion conditions vary; check the provider.',
    assessment:'Assessment cost and availability not independently verified.',
    prerequisites:c.id==='power-bi'?'Provider lists no prerequisites.':'Not independently verified; check the provider.',
    region:'Country availability and individual eligibility are not verified.',
    certificate:c.credential==='paid'?'Separate professional exam or certification has a fee.':c.credential==='free'?'Previously reviewed free completion award; check conditions and any changes.':'Certificate or badge cost is unverified.',
    limitations:'Course completion does not replace professional experience, a degree, a license or an employer-required credential.'
  }));
  const regionalResources=[
    {country:'CR',language:'es',title:'INA Costa Rica',url:'https://www.ina.ac.cr/BusquedaCursos/SitePages/Inicio.aspx',details:'Public vocational training; INA states its courses are free. Check course prerequisites, enrollment dates, places, and eligibility. Financial assistance may be available.',source:'https://www.ina.ac.cr/SitePages/Faq.aspx',checked,verification:'previous-review-current-unavailable',latestAttempt:'2026-12-28'},
    {country:'IN',language:'en',title:'SWAYAM (India)',url:'https://swayam.gov.in/',details:'Free online course study; exams for certificates generally have a fee. Check course eligibility and dates. Use free study only if your budget is zero.',source:'https://swayam.gov.in/about',checked,verification:'previous-review-current-unavailable',latestAttempt:'2026-12-28'}
  ];
  // Immutable public destinations only; private inputs are never added to links.
  function safeLearningURL(value){
    if(typeof value!=='string')return false;
    try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['academy.hubspot.com','learn.microsoft.com','www.open.edu','www.skillsbuild.org','www.ina.ac.cr','swayam.gov.in'].includes(u.hostname);}
    catch{return false;}
  }
  const screeningSources=Object.freeze([
    {provider:'Greenhouse',title:'Unsuccessful resume parse',url:'https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse',claim:'Imported resumes can be parsed into candidate-profile fields, and parsing can fail.',scope:'Greenhouse Recruiting, when an organization uses the import feature; not evidence of every employer workflow.',checked:'2026-12-28',due:'2027-01-28',status:'verified'},
    {provider:'Greenhouse',title:'Auto-reject',url:'https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject',claim:'An organization can configure automatic rejection based on answers to application questions.',scope:'Optional organization-configured Greenhouse feature; the employer decides whether and how to use it.',checked:'2026-12-28',due:'2027-01-28',status:'verified'},
    {provider:'LinkedIn',title:'Advanced AI Search in Recruiter',url:'https://www.linkedin.com/help/recruiter/answer/a9655028',claim:'Recruiters can search with role requirements, filters and AI-assisted qualification summaries.',scope:'Specific LinkedIn Recruiter products and English settings; describes recruiter search of LinkedIn profiles, not a universal CV screening rule.',checked:'2026-12-28',due:'2027-01-28',status:'verified'}
  ].map(Object.freeze));
  function screeningRegistry(now){
    if(typeof now!=='string'||date(now)==='')throw Error('A valid review date is needed.');
    return screeningSources.map(s=>({...s,stale:now<s.checked||now>s.due}));
  }
  function learningRecords(){return learningCatalog.map(c=>({...c,topics:[...c.topics],links:{...c.links},...(c.minutesByLanguage?{minutesByLanguage:{...c.minutesByLanguage}}:{})}));}
  function learningRegions(){return regionalResources.map(r=>({...r}));}
  function learningMatches(profile,now){
    const {topic,language,level,country,awardOnly}=profile||{};
    if(!Object.hasOwn(learningTopics,topic)||!['en','es'].includes(language)||!['new','experienced'].includes(level)||!['CR','IN','US','GB','EU','LATAM','other','unspecified'].includes(country)||typeof awardOnly!=='boolean')throw Error('Choose valid learning preferences.');
    if(typeof now!=='string'||date(now)==='')throw Error('A valid review date is needed.');
    const fresh=c=>{const days=(Date.parse(now)-Date.parse(c.checked))/86400000;return days>=0&&days<=90;};
    const candidates=learningCatalog.filter(c=>c.studyCost===0&&c.topics.includes(topic)&&Object.hasOwn(c.links,language)&&safeLearningURL(c.links[language])&&(!awardOnly||c.credential==='free'));
    const matches=candidates.filter(fresh).map(c=>({...c,minutes:c.minutesByLanguage?.[language]??c.minutes,url:c.links[language]}));
    const priority=c=>level==='new'?({intro:0,intermediate:1,advanced:2})[c.level]:({intermediate:0,advanced:1,intro:2})[c.level];
    matches.sort((a,b)=>priority(a)-priority(b)||(a.minutes??Infinity)-(b.minutes??Infinity)||a.id.localeCompare(b.id));
    const regionalCandidates=regionalResources.filter(c=>c.country===country&&c.language===language&&!awardOnly&&safeLearningURL(c.url)&&safeLearningURL(c.source));
    return {courses:matches,regional:regionalCandidates.filter(fresh).map(c=>({...c})),stale:(candidates.length+regionalCandidates.length)>0&&![...candidates,...regionalCandidates].some(fresh)};
  }
  // This closure intentionally has no dependency on browser storage, network or DOM.
  const privateTextLimit=16000;
  function createPrivateSession(){
    let profile='',job='';
    function replaceDraft(nextProfile,nextJob){
      if(typeof nextProfile!=='string'||typeof nextJob!=='string'||nextProfile.length>privateTextLimit||nextJob.length>privateTextLimit)throw Error('Use text within the private workspace limits.');
      profile=nextProfile;job=nextJob;
    }
    function counts(){return {profile:profile.length,job:job.length};}
    function hasText(){return profile.length>0||job.length>0;}
    function clear(){profile='';job='';}
    function exportText(){
      if(!hasText())throw Error('There is no private draft to export.');
      return 'Open Workbench - local draft (not a completed CV)\n\nProfile notes\n'+profile+'\n\nJob text\n'+job+'\n';
    }
    return Object.freeze({replaceDraft,counts,hasText,clear,exportText});
  }
  return {currencies,stages,checks,evaluate,risks,record,validate,hasUnknownTrackerFields,wellFormedText,backupJSON,backupByteLimit,filter,metrics,learningTopics,learningMatches,learningRecords,learningRegions,safeLearningURL,screeningRegistry,privateTextLimit,createPrivateSession};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Workbench;
