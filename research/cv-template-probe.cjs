'use strict';
// Research-only: render exactly the fictional ground-truth fixtures. No network or storage.
const {syntheticOnly,profiles}=require('./cv-fixtures-v1.json');
const labels={
  en:{objective:'Career objective',location:'Work location preference',portfolio:'Portfolio',experience:'Experience',projects:'Project experience',education:'Education',skills:'Skills',completed:'Completed',ongoing:'In progress'},
  es:{objective:'Objetivo profesional',location:'Preferencia de ubicación laboral',portfolio:'Portafolio',experience:'Experiencia',projects:'Experiencia de proyectos',education:'Educación',skills:'Habilidades',completed:'Completado',ongoing:'En curso'}
};
const order={A:['experience','projects','education','skills'],B:['education','projects','skills','experience'],C:['skills','projects','experience','education']};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function groups(p){
  const l=labels[p.language];
  return {
    experience:p.experience.map(x=>[x.title,x.organization,x.start+' – '+x.end,x.evidence]),
    projects:p.projects.map(x=>[x.title,x.organization,x.start+' – '+x.end,x.evidence]),
    education:p.education.map(x=>[x.title,x.organization,x.date,x.status==='completed'?l.completed:l.ongoing]),
    skills:p.skills.map(x=>[x.text])
  };
}
function renderFixture(p,variant){
  if(!syntheticOnly||!p||!/^P(0[1-9]|[12]\d|30)$/.test(p.id)||p.identity?.email!==p.id.toLowerCase()+'@example.invalid'||!Object.hasOwn(labels,p.language)||!Object.hasOwn(order,variant))throw Error('Use synthetic fixture and known template only.');
  const l=labels[p.language],g=groups(p);
  const header=[p.identity.name,p.identity.email,l.objective+': '+p.target];
  if(p.identity.locationPreference)header.push(l.location+': '+p.identity.locationPreference);
  if(p.identity.portfolio)header.push(l.portfolio+': '+p.identity.portfolio);
  const sequence=[...header];
  const parts=order[variant].filter(k=>g[k].length).map(k=>{
    sequence.push(l[k]);
    const blocks=g[k].map(lines=>{sequence.push(...lines);return '<div class="record">'+lines.map((line,i)=>'<p class="'+(i===0?'primary':'fact')+'">'+esc(line)+'</p>').join('')+'</div>';});
    return '<section><h2>'+esc(l[k])+'</h2>'+blocks.join('')+'</section>';
  });
  const html='<!doctype html><html lang="'+p.language+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Open Workbench synthetic CV</title><style>'+
  '@page{size:A4;margin:16mm 17mm}*{box-sizing:border-box}html,body{margin:0;padding:0;color:#172820;background:white}body{font:11pt/1.36 Arial,sans-serif;overflow-wrap:anywhere}main{max-width:175mm;margin:auto}header{margin-bottom:13pt}h1{font-size:19pt;line-height:1.16;margin:0 0 6pt}header p{margin:0 0 3pt}h2{font-size:13pt;line-height:1.2;margin:13pt 0 6pt;border-bottom:0.7pt solid #62746a;padding-bottom:3pt;break-after:avoid}p{margin:0 0 3pt}.record{margin-bottom:8pt;break-inside:avoid;page-break-inside:avoid}.record .primary{font-weight:700}.record .fact{font-weight:400}section{margin:0}'+
  '</style></head><body><main><header><h1>'+esc(header[0])+'</h1>'+header.slice(1).map(x=>'<p>'+esc(x)+'</p>').join('')+'</header>'+parts.join('')+'</main></body></html>';
  return {id:p.id,variant,html,plainText:sequence.join('\n')+'\n'};
}
if(require.main===module)process.stdout.write(JSON.stringify(profiles.flatMap(p=>['A','B','C'].map(v=>renderFixture(p,v)))));
module.exports={renderFixture};
