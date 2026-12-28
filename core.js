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
    const id=str(x,'id',100,true), title=str(x,'title',120,true), company=str(x,'company',120), type=str(x,'type',20,true), stage=str(x,'stage',20,true);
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
  return {currencies,stages,checks,evaluate,risks,record,validate,backupJSON,backupByteLimit,filter,metrics};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Workbench;
