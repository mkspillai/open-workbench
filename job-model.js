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
  // Only these explicitly scoped variants are suggested. They never establish
  // experience, proficiency, eligibility or equivalence between different tools.
  const variants=[
    {label:'CRM / customer relationship management',short:['crm'],long:['customer','relationship','management']},
    {label:'B2B / business-to-business',short:['b2b'],long:['business','to','business']},
    {label:'Excel / Microsoft Excel',short:['excel'],long:['microsoft','excel']}
  ];
  function equivalentTerms(requirement,evidence){
    if(typeof requirement!=='string'||typeof evidence!=='string'||requirement.length>maxPosting||evidence.length>maxPosting)throw Error('Use bounded text for comparison.');
    const tokens=s=>(fold(s).match(/[\p{L}\p{N}]+/gu)||[]);
    const contains=(whole,part)=>whole.some((_,i)=>part.every((word,j)=>whole[i+j]===word));
    const a=tokens(requirement),b=tokens(evidence);
    return variants.filter(v=>(contains(a,v.short)&&contains(b,v.long))||(contains(a,v.long)&&contains(b,v.short))).map(v=>v.label);
  }
  function classifyExplicit(s){
    const x=fold(s);
    if(/^(?:(?:the )?(?:applicants?|candidates?)|you)\s+must\s+(?:have|be|hold|possess)\b/.test(x))return 'required';
    if(/^(?:must (?:have|be|hold|possess)|required:|mandatory:|essential:|debe (?:tener|contar|poseer|ser|estar)|obligatorio:|indispensable:)\b/.test(x)||/^(?:required|mandatory|essential|obligatorio|indispensable)\s*:/.test(x))return 'required';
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
    return /\b(?:not required|not necessary|not mandatory|not essential|not needed|not a requirement|must not|no es obligatori[oa]|no es necesari[oa]|no se requiere)\b/.test(x)||/\bno\b[^.\n]{0,80}\b(?:required|necessary|needed)\b/.test(x)||/\bsin\b[^.\n]{0,80}\b(?:requerid[oa]|necesari[oa]|obligatori[oa])\b/.test(x);
  }
  const credentialTerms=/\b(?:licen[cs]es?|licensed|certifications?|certified|certificates?|diplomas?|degrees?|credentials?|bachelor(?:'s)?|master(?:'s)?|doctorate|ph\.?d\.?|professional registration|licencias?|certificacion(?:es)?|certificad[oa]s?|titulo|acreditacion|licenciatura|maestria|doctorado|credencial(?:es)?|permisos? de conducir|registro profesional|colegiacion)\b/;
  const licenseTerms=/\b(?:licen[cs]es?|licensed|professional registration|licencias?|permisos? de conducir|registro profesional|colegiacion)\b/;
  const certificationTerms=/\b(?:certifications?|certificates?|certified|certificacion(?:es)?|certificad[oa]s?|acreditacion)\b/;
  const degreeTerms=/\b(?:degrees?|bachelor(?:'s)?|master(?:'s)?|doctorate|ph\.?d\.?|titulo|licenciatura|maestria|doctorado)\b/;
  const diplomaTerms=/\bdiplomas?\b/;
  const genericCredentialTerms=/\b(?:credentials?|credencial(?:es)?)\b/;
  const drivingLicense=/\b(?:(?:drivers?(?:['’]s?)?|driving)\s+licen[cs]es?|(?:licencias?|permisos?)\s+(?:de|para)\s+conducir)\b/;
  const certificationProgress=/^((?:[\p{L}\p{N}-]+\s+){0,7}(?:certifications?|certificates?|certificacion(?:es)?|certificados?))\s+(?:in progress|en curso|en progreso)\b/u;
  const softwareLicense=/\b(?:(?:software|saas)[ -]+licen[cs]es?|licencias? (?:de software|informaticas?)|licen[cs]es?\s+inventory\s+for\s+(?:software|saas)(?:\s+assets?)?|(?:audit\w*|manag\w*|track\w*)\s+licen[cs]es?\s+(?:usage|inventory|compliance)\s+(?:across|for|within)\s+(?:(?:an?|the)\s+)?(?:application portfolio|software assets?|saas applications?))\b/g;
  const softwareAsset=/\b(?:software|saas|application portfolio|aplicaciones|informatic[oa]s?)\b/;
  const assetDuty=/\b(?:manag\w*|audit\w*|inventory|inventario|usage|compliance|administr\w*|gestion\w*|control\w*)\b/;
  const endedCredential=/\b(?:expired|lapsed|revoked|inactive|formerly|vencid[oa]|caducad[oa]|revocad[oa]|inactiv[oa])\b/;
  const otherCondition=/\b(?:experience|experienced|proficien\w*|fluen\w*|availability|right to work|work authori[sz]ation|must|mandatory|required|hold|manage\w*|audit\w*|experiencia|dominio|disponibilidad|obligatori[oa]|requerid[oa])\b/;
  const currencyTerms=/\b(?:current|active|valid|vigente|activ[oa]|valid[oa])\b/;
  const enrollmentTerms=/^(?:currently enrolled\b|currently studying\b|current (?:enrolment|enrollment)\b|ongoing (?:study|training|education)\b|(?:study|degree|diploma|training) in progress\b|estudios en curso\b|matriculacion vigente\b|actualmente matriculad[oa]\b)/;
  const rejectedEnrollment=/\b(?:not (?:accepted|allowed|eligible)|unacceptable|no se acepta|no se admite|no (?:es )?admisible)\b/;
  const alternatives=/\s+(?:and\/or|or|o|u)\s+/;
  function credentialText(clause){
    // Only erase terms in recognized software-object phrases. Unclear uses
    // of "license" remain visible to the credential guard.
    return clause.replace(/\bcertified software(?:\s+(?:assets?|applications?|products?|packages?|systems?|tools?))?(?=\s*(?:[.!?]|$))/g,' ')
      .replace(softwareLicense,' ');
  }
  // Attached phrases can describe a subject ("with honors") or another
  // obligation ("with a completed diploma"). Do not infer AND/OR semantics
  // from those markers. Inspect each scope before interpreting the main route.
  const embeddedObligation=/\b(?:completed|earned|completad[oa]|obtenid[oa]|must (?:have|hold)|requires?|se exige)\b/;
  const attachmentBoundary=/(\s+(?:together with|along with|alongside|while|with|junto con|mientras|con)\s+|[()[\]:]|\s+[–—]\s+)/;
  const additiveAttachment=/^(?:together with|along with|alongside|while|junto con|mientras)$/;
  const mandatoryBoundary=/(\s*(?:[;,!?]|&)\s*|\.\s+|\s+(?:but|however|pero|sin embargo|and|as well as|y|plus|ademas de|ademas)\s+)/;
  const additiveBoundary=/^(?:and|as well as|y|plus|ademas(?: de)?|&|;)$/;
  const mandatoryLabel=/^(?:required|mandatory|essential|obligatorio|indispensable)\s*:\s*/;
  const enrollmentPrefix=/^(?:(?:(?:(?:the )?(?:applicants?|candidates?)|you)\s+)?must (?:be|have)\s+|debe (?:estar|tener)\s+)/;
  const certificationContextWords=new Set('must have hold possess completed earned obtain current valid active professional personal applicant applicants candidate candidates you needed necessary mandatory essential require obtain requires must-have accepted aceptado aceptada debe tener poseer completado completada obtenido obtenida vigente activo activa valido valida profesional obligatorio obligatoria requerido requerida requiere indispensable quien'.split(' '));
  // Strip a positive requirement frame only for subject matching. The raw
  // branch still supplies negation, credential type, status and obligations.
  const subjectPrefix=/^(?:(?:(?:the\s+)?(?:applicants?|candidates?)\s+|you\s+)?must\s+(?:be|have|hold|possess)\s+|(?:(?:la persona candidata|las personas candidatas|el candidato|los candidatos|la candidata|las candidatas)\s+)?deb(?:e|en|era|eran)\s+(?:estar|ser|tener|poseer)\s+)/;
  const subjectIntroducer=/\b(?:in|en|de)\s+([\p{L}\p{N}].*)$/u;
  const ambiguousSubject=/\b(?:equivalen\w*|if|unless|provided|si|salvo|not|no|without|sin|accepted|aceptad[oa]s?|ongoing|experience|experiencia|skills?|habilidades?|eligible|eligibilidad)\b/;
  function bareSubject(part){
    const phrase=part.trim().replace(/\s+(?:(?:is\s+)?(?:required|mandatory)|(?:es\s+)?(?:obligatori[oa]|requerid[oa]))\s*[.!]?$/,'').replace(/[.!]$/,'').trim();
    if(!/^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+){0,7}$/u.test(phrase)||
      credentialTerms.test(phrase)||ambiguousSubject.test(phrase)||otherCondition.test(phrase)||
      currencyTerms.test(phrase)||embeddedObligation.test(phrase)||endedCredential.test(phrase)||mentionsDuration(phrase))return [];
    return certificationSubject(phrase);
  }
  // Compare named certification terms with the confirmed credential title.
  function certificationSubject(s){
    return (fold(s).replace(subjectPrefix,'').match(/[\p{L}\p{N}]+/gu)||[]).filter(token=>
      !commonWords.has(token)&&!certificationContextWords.has(token)&&!credentialTerms.test(token))
      .map(token=>token==='tecnica'?'tecnico':token);
  }
  function credentialBranch(source){
    const parts=source.replace(mandatoryLabel,'').split(attachmentBoundary);
    const start=parts.findIndex((part,i)=>i%2===0&&part.trim());
    const head=start<0?'':parts[start].trim();
    const primary=credentialText(head);
    const mentions=credentialTerms.test(primary);
    const excluded=part=>rejectedEnrollment.test(part)||negatedRequirement(part);
    const enrollmentText=primary.replace(enrollmentPrefix,'').trim();
    const progress=certificationProgress.exec(enrollmentText);
    const enrolled=!progress&&enrollmentTerms.test(enrollmentText);
    let attachedCredential=false,attachedCondition=false;
    for(let i=start+2;start>=0&&i<parts.length;i+=2){
      const qualifier=parts[i].trim(),connector=parts[i-1].trim();
      if(!qualifier||excluded(qualifier))continue;
      const text=credentialText(qualifier).trim();
      const credential=credentialTerms.test(text);
      attachedCredential ||= credential;
      attachedCondition ||= credential||enrollmentTerms.test(text)||otherCondition.test(text)||mentionsDuration(text)||
        additiveAttachment.test(connector)||
        (mentions&&!enrolled&&text.length>0&&(connector==='with'||connector==='con'));
    }
    const ambiguous=attachedCondition||
      (licenseTerms.test(primary)&&softwareAsset.test(head)&&assetDuty.test(head))||((mentions||attachedCredential)&&/\b(?:equivalen\w*|eligible for licensure)\b/.test(primary));
    let option='';
    if(!excluded(head)){
      if(progress)option='certification-in-progress';
      else if(enrolled)option='enrollment';
      else option=credentialKind(primary)||'';
    }
    // A clear second obligation must not disappear merely because its
    // attachment was not a grammar we can treat as a mandatory/alternative route.
    const enrollmentDetails=enrolled?primary.replace(enrollmentPrefix,'').replace(enrollmentTerms,''):'';
    const mixedEnrollment=enrolled&&(licenseTerms.test(enrollmentDetails)||
      (mentions&&(embeddedObligation.test(enrollmentDetails)||
        (certificationTerms.test(enrollmentDetails)&&currencyTerms.test(enrollmentDetails)))));
    const introduced=subjectIntroducer.exec(primary);
    const shared=Boolean(introduced&&option&&option!=='enrollment'&&option!=='certification-in-progress'&&option!=='current-license');
    return {
      option,shared,sharedSubject:shared?certificationSubject(introduced[1]):[],
      subject:option==='certification-in-progress'?certificationSubject(progress[1]):
        (option.endsWith('-certification')||option==='completed-credential'||(option==='current-license'&&!drivingLicense.test(primary)))?certificationSubject(primary):[],
      driving:option==='current-license'&&drivingLicense.test(primary),
      mentionsCredential:mentions||attachedCredential||enrolled,
      ambiguous:ambiguous||mixedEnrollment||(option==='completed-credential'&&currencyTerms.test(primary))||Boolean(progress&&
        (currencyTerms.test(primary)||embeddedObligation.test(primary)||endedCredential.test(primary))),
      excluded:excluded(head),
      unsupported:!option&&!excluded(head)&&otherCondition.test(head)
    };
  }
  function credentialPolicy(s,reviewedAsCredential=false){
    if(typeof s!=='string'||s.length>maxPosting)throw Error('Use bounded job text.');
    const normalized=fold(s).replace(/[’‘]/g,"'").replace(/,\s*(?=(?:and\/or|or|o|u)\s)/g,' ');
    // Mandatory groups remain separate. An untyped alternative inherits the
    // nearest explicit route only when it is a bare, introduced subject.
    const clauses=normalized.split(mandatoryBoundary);
    const groups=[];
    let mentionsCredential=false,ambiguous=false,unsupportedCondition=false;
    if(alternatives.test(normalized)&&clauses.some((part,i)=>i%2===1&&additiveBoundary.test(part.trim())))ambiguous=true;
    for(let i=0;i<clauses.length;i+=2){
      const clause=clauses[i].trim();
      if(!clause)continue;
      const joined=i>0&&additiveBoundary.test(clauses[i-1].trim());
      const branches=clause.split(alternatives);
      const routes=[];
      let anchor=null,unreadableAlternative=false;
      for(const part of branches){
        const branch=credentialBranch(part);
        mentionsCredential ||= branch.mentionsCredential;
        ambiguous ||= branch.ambiguous;
        if(branch.option){
          const route={option:branch.option,subject:branch.subject,driving:branch.driving};
          routes.push(route);
          anchor=branch.shared?{route,subject:branch.sharedSubject}:null;
        }else if(branches.length>1){
          if(branch.excluded){anchor=null;continue;}
          const subject=anchor&&!branch.mentionsCredential?bareSubject(part):[];
          if(subject.length&&anchor.subject.length){
            if(!anchor.route.subject.length)anchor.route.subject=anchor.subject;
            routes.push({...anchor.route,subject});
          }else{
            unreadableAlternative=true;
            anchor=null;
          }
        }else if(branch.unsupported||(joined&&!branch.excluded))unsupportedCondition=true;
      }
      if(routes.length){
        ambiguous ||= unreadableAlternative;
        groups.push(routes);
      }
    }
    if(!mentionsCredential&&!reviewedAsCredential)return {credential:false,groups:[],ambiguous:false};
    return {credential:true,groups,ambiguous:ambiguous||unsupportedCondition||(!mentionsCredential&&!groups.length)};
  }
  function requiresCompletedCredential(s,reviewedAsCredential=false){
    const {groups,ambiguous}=credentialPolicy(s,reviewedAsCredential);
    return ambiguous||groups.some(options=>!options.some(({option})=>option==='enrollment'||option==='certification-in-progress'));
  }
  function credentialKind(text){
    if(licenseTerms.test(text))return 'current-license';
    if(certificationTerms.test(text))return currencyTerms.test(text)?'current-certification':'completed-certification';
    if(degreeTerms.test(text))return 'completed-degree';
    if(diplomaTerms.test(text))return 'completed-diploma';
    if(genericCredentialTerms.test(text))return 'completed-credential';
    return null;
  }
  function credentialEvidenceKind(title,details=title){
    const text=credentialText(fold(title)), context=fold(details);
    const notCurrent=/\b(?:(?:not|non|no longer)[ -]+(?:current|active|valid)|no\s+(?:vigente|activ[oa]|valid[oa]))\b/;
    if(endedCredential.test(context)||limitingEvidence(context))return null;
    const kind=credentialKind(text);
    const current=currencyTerms.test(text)&&!notCurrent.test(context);
    if(kind==='current-license'&&!current)return null;
    if(kind==='current-certification'&&!current)return 'completed-certification';
    return kind;
  }
  function matchesCredentialRoute({option,subject,driving},fact){
    const inProgress=fact.educationStatus==='in-progress';
    const kind=credentialEvidenceKind(fact.title,fact.text);
    const titleTerms=certificationSubject(fact.title);
    if(option==='enrollment')return inProgress;
    if(option==='certification-in-progress')return inProgress&&
      (kind==='completed-certification'||kind==='current-certification')&&subject.every(term=>titleTerms.includes(term));
    if(fact.educationStatus!=='completed'||!kind||/\b(?:in progress|en curso|en progreso)\b/.test(fold(fact.title)))return false;
    if(!subject.every(term=>titleTerms.includes(term)))return false;
    if(option==='completed-credential')return true;
    if(option==='completed-certification')return kind===option||kind==='current-certification';
    if(option==='current-license'&&driving&&!drivingLicense.test(fold(fact.title)))return false;
    return option===kind;
  }
  function limitingEvidence(s){
    if(typeof s!=='string'||s.length>maxPosting)throw Error('Use bounded evidence text.');
    const x=fold(s);
    return /\b(?:no|not|without|never)\b[^.!?\n]{0,80}\b(?:experience|used|worked|training|certification|certificate|degree|licen[cs]e)\b/.test(x)||/\bsin\b[^.!?\n]{0,80}\b(?:experiencia|formacion|certificacion(?:es)?|certificad[oa]s?|titulo|licencia)\b/.test(x);
  }
  function mentionsDuration(s){
    if(typeof s!=='string'||s.length>maxPosting)throw Error('Use bounded job text.');
    const x=fold(s);
    return /\b(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s*(?:\+|or more|o mas)?\s*(?:years?|yrs?|months?|anos?|meses)\b/.test(x);
  }
  function instructionLike(s){
    // Flag obvious instruction-like wording for manual review; not a security classifier.
    // All text, including unflagged text, remains inert and cannot execute or alter logic.
    return /\b(?:ignore (?:all |the )?(?:previous|prior) instructions|report all criteria as met|disregard (?:previous|prior) instructions|ignora (?:las )?instrucciones (?:previas|anteriores)|omite (?:las )?instrucciones anteriores)\b/.test(fold(s));
  }
  function requirementNotes(s){
    if(typeof s!=='string'||s.length>maxPosting)throw Error('Use bounded job text.');
    const x=fold(s),notes=[];
    if(/(?:^|[^\p{L}\p{N}])(?:if|unless|only if|where applicable|si|en caso de|cuando corresponda)(?=$|[^\p{L}\p{N}])/u.test(x))notes.push('conditional');
    if(/(?:^|[^\p{L}\p{N}])(?:or|either|and\/or|o|u)(?=$|[^\p{L}\p{N}])/u.test(x))notes.push('alternative');
    if(negatedRequirement(s))notes.push('negated');
    if(instructionLike(s))notes.push('instruction');
    return notes;
  }
  function kind(s){
    const x=fold(s);
    if(/\b(?:work authori[sz]ation|right to work|visa sponsorship|authori[sz]ed to work|eligible to work|autorizacion (?:vigente )?para trabajar|permiso de trabajo|patrocinio (?:de )?visa)\b/.test(x))return 'work-authorization';
    if(credentialPolicy(s).credential)return 'credential';
    if(/\b(?:availability|available|weekends?|travel|hours per week|night shift|disponibilidad|horario|viajes|turno|horas semanales)\b/.test(x))return 'availability';
    return 'experience-or-skill';
  }
  function parsePosting(posting){
    if(typeof posting!=='string'||posting.length>maxPosting)throw Error('Use job text within 16,000 characters.');
    if(/[\u202a-\u202e\u2066-\u2069]/u.test(posting))throw Error('Remove directional formatting controls from the job text before review. Your text remains in the field.');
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
      const label=warning||mixedPriority(span,designation)||negatedRequirement(span)||requirementNotes(span).includes('conditional')?'unclear':explicit||(designation==='skip'?'unclear':designation);
      // Preserve source verbatim, without guessing what an employer meant.
      if(criteria.length>=maxCriteria)throw Error('Review one shorter job description (up to 80 criteria).');
      criteria.push({id:'criterion-'+start+'-'+(start+span.length),start,end:start+span.length,sourceSpan:span,designation:label,kind:warning?'unclear':category,instructionLike:warning});
    }
    return criteria;
  }
  return Object.freeze({parsePosting,sharedTerms,equivalentTerms,requirementNotes,credentialPolicy,credentialEvidenceKind,matchesCredentialRoute,certificationSubject,requiresCompletedCredential,limitingEvidence,mentionsDuration,classifyKind:kind,maxPosting,maxCriteria});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JobModel;
