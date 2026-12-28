'use strict';
// Bounded local parsing. Pasted job text is inert data, never a source of instructions.
const JobModel=(()=>{
  const maxPosting=16000,maxCriteria=80,maxSpan=2000;
  const headings={
    required:['required','required qualifications','requirements','minimum requirements','minimum qualifications','essential criteria','essential requirements','must have','must-have','requisitos obligatorios','requisitos mínimos','requisitos indispensables','requisitos requeridos'],
    preferred:['preferred','preferred qualifications','preferred requirements','nice to have','nice-to-have','desirable','desirable qualifications','deseable','requisitos deseables','preferidos','se valorará'],
    unclear:['qualifications','additional information','responsibilities','about the role','what you will do','other information','qualifications and skills','cualificaciones','información adicional','responsabilidades','funciones'],
    skip:['benefits','compensation','salary and benefits','about us','who we are','beneficios','compensación','sobre nosotros','quiénes somos']
  };
  const fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
  const headingMap=new Map(Object.entries(headings).flatMap(([k,v])=>v.map(s=>[fold(s),k])));
  const commonWords=new Set('a an and are as at be by for from in is no not of on or prior the to with without required requirement requirements preferred experience skills skill knowledge using use y o de del la las el los un una en con por para al es se sin requiere experiencia habilidades habilidad conocimiento'.split(' '));
  // These are literal word overlaps for a person to inspect, not evidence or
  // eligibility conclusions. Negation and equivalent terms need human review.
  function sharedTerms(requirement,evidence){
    if(typeof requirement!=='string'||typeof evidence!=='string'||requirement.length>maxPosting||evidence.length>maxPosting)throw Error('Use bounded text for comparison.');
    const tokenize=s=>s.match(/[\p{L}\p{N}]+/gu)||[];
    const keys=new Set(tokenize(evidence).map(fold)),seen=new Set(),result=[];
    for(const token of tokenize(requirement)){
      const key=fold(token);
      if(key.length<2||!/[\p{L}]/u.test(key)||commonWords.has(key)||seen.has(key)||!keys.has(key))continue;
      seen.add(key);result.push(token);
    }
    return result;
  }
  function classifyExplicit(s){
    const x=fold(s);
    if(/^(?:(?:the )?(?:applicants?|candidates?)|you)\s+must\s+(?:have|be|hold|possess)\b/.test(x))return 'required';
    if(/^(?:must (?:have|be|hold|possess)|required:|mandatory:|essential:|debe (?:tener|contar|poseer|ser)|obligatorio:|indispensable:)\b/.test(x)||/^(?:required|mandatory|essential|obligatorio|indispensable)\s*:/.test(x))return 'required';
    if(/^(?:preferably|preferred:|nice[- ]to[- ]have:|desirable:|preferiblemente|deseable:|se valorara)\b/.test(x)||/^(?:preferred|nice[- ]to[- ]have|desirable|deseable)\s*:/.test(x))return 'preferred';
    return null;
  }
  function mixedPriority(s,section){
    const x=fold(s);
    const required=/\b(?:required|mandatory|essential|must|obligatori[oa]s?|indispensable)\b/.test(x);
    const preferred=/\b(?:preferred|preferably|desirable|nice[- ]to[- ]have|deseable|preferible|se valorara)\b/.test(x);
    return (required&&preferred)||(section==='required'&&preferred)||(section==='preferred'&&required);
  }
  function negatedRequirement(s){
    const x=fold(s);
    return /\b(?:not required|not necessary|not a requirement|no es obligatorio|no es necesaria|no se requiere)\b/.test(x)||/\bno\b[^.\n]{0,80}\brequired\b/.test(x);
  }
  function instructionLike(s){
    // Flag obvious instruction-like wording for manual review; not a security classifier.
    // All text, including unflagged text, remains inert and cannot execute or alter logic.
    return /\b(?:ignore (?:all |the )?(?:previous|prior) instructions|report all criteria as met|disregard (?:previous|prior) instructions|ignora (?:las )?instrucciones (?:previas|anteriores)|omite (?:las )?instrucciones anteriores)\b/.test(fold(s));
  }
  function kind(s){
    const x=fold(s);
    if(/\b(?:work authori[sz]ation|right to work|visa sponsorship|authorized to work|eligible to work|autorizacion (?:vigente )?para trabajar|permiso de trabajo|patrocinio (?:de )?visa)\b/.test(x))return 'work-authorization';
    if(/\b(?:licen[cs]e|licensed|certification|certified|degree|diploma|credential|licencia|certificacion|certificado|titulo|diploma|acreditacion)\b/.test(x))return 'credential';
    if(/\b(?:availability|available|weekends?|travel|hours per week|night shift|disponibilidad|horario|viajes|turno|horas semanales)\b/.test(x))return 'availability';
    return 'experience-or-skill';
  }
  function parsePosting(posting){
    if(typeof posting!=='string'||posting.length>maxPosting)throw Error('Use job text within 16,000 characters.');
    let designation='unclear';const criteria=[];
    // Offset indexes are UTF-16 code units, the same as String.slice and DOM text selection.
    for(const match of posting.matchAll(/[^\r\n]+/g)){
      const raw=match[0],line=raw.trim();if(!line)continue;
      const offset=match.index+raw.indexOf(line);
      // Explicit title lines do not create criteria.
      if(/^(?:fictional job|vacante ficticia|job title|puesto|job)\s*:/i.test(line))continue;
      const whole=headingMap.get(fold(line.replace(/:\s*$/,'')));
      if(whole){designation=whole;continue;}
      const colon=line.indexOf(':');
      let span=line,start=offset;
      if(colon>=0){
        const h=headingMap.get(fold(line.slice(0,colon)));
        if(h){
          designation=h;
          const tail=line.slice(colon+1),trimmed=tail.trim();
          if(!trimmed)continue;
          start=offset+colon+1+tail.indexOf(trimmed);span=trimmed;
        }
      }
      const bullet=span.match(/^(?:[-*•◦▪]|\d{1,3}[.)])\s+/u);
      if(bullet){start+=bullet[0].length;span=span.slice(bullet[0].length);}
      if(!span)continue;
      const explicit=classifyExplicit(span);
      const category=kind(span);
      // Eligibility can appear outside a qualifications section. Retain it as
      // unclear when priority is not explicit rather than silently omitting it.
      if(designation==='skip'&&!explicit&&!instructionLike(span)&&category!=='work-authorization')continue;
      if(span.length>maxSpan)throw Error('Split long job paragraphs into shorter lines before reviewing.');
      const warning=instructionLike(span);
      // A line with both priorities needs a person's review; assigning one
      // priority to the whole line would misrepresent part of the source.
      const label=warning||mixedPriority(span,designation)||negatedRequirement(span)?'unclear':explicit||(designation==='skip'?'unclear':designation);
      // Preserve source verbatim, without guessing what an employer meant.
      if(criteria.length>=maxCriteria)throw Error('Review one shorter job description (up to 80 criteria).');
      criteria.push({id:'criterion-'+start+'-'+(start+span.length),start,end:start+span.length,sourceSpan:span,designation:label,kind:warning?'unclear':category,instructionLike:warning});
    }
    return criteria;
  }
  return Object.freeze({parsePosting,sharedTerms,maxPosting,maxCriteria});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JobModel;
