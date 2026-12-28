'use strict';
// Pure, dependency-free CV transformation. No network, storage, HTML or inference.
const CVModel=(()=>{
  const labels={
    en:{objective:'Career objective',location:'Work location preference',portfolio:'Portfolio',experience:'Experience',projects:'Project experience',education:'Education',skills:'Skills',completed:'Completed','in-progress':'In progress',present:'Present'},
    es:{objective:'Objetivo profesional',location:'Preferencia de ubicación laboral',portfolio:'Portafolio',experience:'Experiencia',projects:'Experiencia de proyectos',education:'Educación',skills:'Habilidades',completed:'Completado','in-progress':'En curso',present:'Actualidad'}
  };
  const order={A:['experience','projects','education','skills'],B:['education','projects','skills','experience'],C:['skills','projects','experience','education']};
  const maxRecords=30, maxTotal=16000;
  const error=()=>{throw new Error('Review the CV fields and confirm the facts before exporting.');};
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  function text(x,max=240,required=false,multiline=false){
    if(typeof x!=='string'||x.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(x))error();
    if(!multiline&&/[\r\n]/.test(x))error();
    const s=x.replace(/\r\n?/g,'\n').trim();
    if(required&&!s)error();
    return s;
  }
  function period(x,present=false){
    const s=text(x,7);
    if(s===''||(present&&s==='present')||/^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/.test(s))return s;
    error();
  }
  function recommendTemplate(context){
    if(context==='early-career')return 'B';
    if(context==='transition')return 'C';
    if(context==='experienced'||context==='unspecified')return 'A';
    error();
  }
  function confirmedProfile(p){
    if(!obj(p)||p.confirmed!==true||!Object.hasOwn(labels,p.language)||!obj(p.identity))error();
    const identity={name:text(p.identity.name),email:text(p.identity.email),portfolio:text(p.identity.portfolio),locationPreference:text(p.identity.locationPreference)};
    const target=text(p.target);
    const ids=new Set();
    let count=0;
    function rows(key,mapper){
      const arr=p[key];
      if(!Array.isArray(arr)||arr.length>maxRecords)error();
      return arr.map(r=>{
        if(!obj(r)||r.confirmed!==true||typeof r.id!=='string'||!(/^[A-Za-z0-9._-]{1,80}$/).test(r.id)||ids.has(r.id))error();
        count++;if(count>maxRecords)error();ids.add(r.id);
        return {id:r.id,...mapper(r)};
      });
    }
    const work=r=>{
      const start=period(r.start),end=period(r.end,true);
      // Reject an unambiguously reversed period; a year-only date remains imprecise.
      if(start&&end&&end!=='present'&&(start.slice(0,4)>end.slice(0,4)||(start.length===7&&end.length===7&&start>end)))error();
      return {title:text(r.title,240,true),organization:text(r.organization),start,end,evidence:text(r.evidence,2000,false,true)};
    };
    const experience=rows('experience',work),projects=rows('projects',work);
    const education=rows('education',r=>{
      if(!['completed','in-progress','unknown'].includes(r.status))error();
      return {title:text(r.title,240,true),organization:text(r.organization),date:period(r.date),status:r.status};
    });
    const skills=rows('skills',r=>({text:text(r.text,240,true)}));
    const out={language:p.language,identity,target,experience,projects,education,skills};
    if(JSON.stringify(out).length>maxTotal)error();
    return out;
  }
  // Optional writing aid: only reassemble words supplied by the candidate.
  function factualStatement({action,method='',outcome='',language='en'}={}){
    if(!Object.hasOwn(labels,language))error();
    const a=text(action,800,true,true),m=text(method,400,false,true),o=text(outcome,400,false,true);
    const l=language==='es'?['Herramientas o métodos: ','Resultado: ']:['Tools or methods: ','Outcome: '];
    return [a,m?l[0]+m:'',o?l[1]+o:''].filter(Boolean).join('\n');
  }
  // Split pasted text into reviewable source lines only. No line is interpreted
  // as a fact, classification, qualification or instruction by this function.
  function candidateLines(source){
    if(typeof source!=='string'||source.length>maxTotal||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(source))error();
    const lines=[];
    for(const m of source.matchAll(/[^\r\n]+/g)){
      const line=m[0].trim();if(!line)continue;
      if(line.length>2000||lines.length>=80)throw Error('Review no more than 80 short lines at a time; split longer lines first.');
      const start=m.index+m[0].indexOf(line);
      lines.push({source:line,start,end:start+line.length});
    }
    return lines;
  }
  function compileCV(draft,variant){
    if(!Object.hasOwn(order,variant))error();
    const p=confirmedProfile(draft),l=labels[p.language];
    function range(r){
      if(r.start&&r.end)return r.start+' – '+(r.end==='present'?l.present:r.end);
      return r.start?(p.language==='es'?'Desde ':'From ')+r.start:r.end?(p.language==='es'?'Hasta ':'Until ')+(r.end==='present'?l.present:r.end):'';
    }
    const work=r=>[r.title,r.organization,range(r),r.evidence].filter(Boolean);
    const g={
      experience:p.experience.map(work),projects:p.projects.map(work),
      education:p.education.map(r=>[r.title,r.organization,r.date,l[r.status]||''].filter(Boolean)),
      skills:p.skills.map(r=>[r.text])
    };
    const header=[p.identity.name,p.identity.email,p.target?l.objective+': '+p.target:'',p.identity.locationPreference?l.location+': '+p.identity.locationPreference:'',p.identity.portfolio?l.portfolio+': '+p.identity.portfolio:''].filter(Boolean);
    const sections=order[variant].filter(k=>g[k].length).map(k=>({key:k,label:l[k],records:g[k]}));
    if(!sections.length)error();
    const sequence=[...header,...sections.flatMap(s=>[s.label,...s.records.flat()])];
    return {language:p.language,variant,header,sections,plainText:sequence.join('\n')+'\n'};
  }
  // Inspect the actual local text, without making claims about a saved PDF or ATS.
  function inspectPlainText(plan){
    if(!obj(plan)||typeof plan.plainText!=='string'||!Array.isArray(plan.sections))error();
    const lines=plan.plainText.split('\n'),detected=[],ambiguous=[],missing=[],positions=[];
    for(const section of plan.sections){
      if(!obj(section)||typeof section.label!=='string')error();
      const hits=[];for(let i=0;i<lines.length;i++)if(lines[i]===section.label)hits.push(i);
      if(hits.length===0)missing.push(section.label);
      else if(hits.length>1)ambiguous.push(section.label);
      else{detected.push(section.label);positions.push(hits[0]);}
    }
    return {detected,ambiguous,missing,inOrder:!ambiguous.length&&!missing.length&&positions.every((p,i)=>i===0||positions[i-1]<p)};
  }
  return Object.freeze({compileCV,confirmedProfile,recommendTemplate,factualStatement,candidateLines,inspectPlainText});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CVModel;
