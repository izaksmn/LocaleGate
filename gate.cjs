function parseCatalogue(raw,lines){
 const text=raw.replace(/^\uFEFF/,'')
 let value
 try{value=JSON.parse(text)}catch{throw Error('Invalid JSON. Check commas, quotes and brackets.')}
 const stack=[]
 let line=1,seen=0
 for(const match of text.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}[\]]/g)){
  const token=match[0]
  if(lines){for(;seen<match.index;seen++)if(text[seen]==='\n')line++}
  if(token==='{'||token==='['){const up=stack.at(-1);stack.push({keys:new Set,path:up?up.path+(up.key===undefined?'':'/'+up.key):''});if(stack.length>100)throw Error('Too many nested levels')}
  else if(token==='}'||token===']')stack.pop()
  else if(token.endsWith(':')){
   const key=JSON.parse(token.slice(0,-1)),top=stack.at(-1)
   if(top.keys.has(key))throw Error('Duplicate JSON key '+key.slice(0,80))
   top.keys.add(key);top.key=key.replaceAll('~','~0').replaceAll('/','~1')
   if(lines)lines.set(top.path+'/'+top.key,line)
  }
 }
 return value
}
// True only for dates that exist. 2099-99-99 and 2027-02-29 do not.
const realDate=d=>{if(!/^\d{4}-\d\d-\d\d$/.test(d))return false;const t=new Date(d+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===d}
const PLACEHOLDER=/\{\{\s*[\p{L}\p{N}_.-]+\s*\}\}|\{[\p{L}\p{N}_.-]+\}|%(?:\d+\$)?[sdif]/gu
const COMMERCIAL_KEY=/refund|return|warrant|guarantee|cancel|billing|price|plan|subscription|checkout|renew|trial|payment|discount|offer|purchase|pricing|tariff|terms|policy|shipping|delivery/i
const phrase=(list,flags='iu')=>new RegExp('(?<!\\p{L})(?:'+list+')(?!\\p{L})',flags)
const tidy=s=>s.normalize('NFC').replace(/[’ʼ]/g,"'").replace(/[\s\u00a0\u202f]+/g,' ')
// Each family lists meanings that must not turn into one another. Languages: English, German, Spanish,
// Portuguese, French, Italian, Dutch and Polish, with Japanese where it can be matched safely.
const FAMILIES=[
 ['Delivery charge',[
  ['included',phrase('(?:delivery|shipping) (?:included|free)|free (?:delivery|shipping)|livraison (?:incluse|gratuite)|versand (?:inklusive|kostenlos)|envío (?:incluido|gratis)')],
  ['extra',phrase('(?:delivery|shipping) (?:extra|charged separately)|livraison (?:en supplément|payante)|versand (?:extra|kostenpflichtig)|envío (?:aparte|adicional)')]]],
 ['Refund method',[
  ['card',phrase('(?:to|on) (?:your |the |original )*(?:credit |debit )?card|sur (?:votre |la )?carte|sulla (?:tua )?carta|a (?:tu |la )?tarjeta')],
  ['credit',phrase('store credit|crédit en magasin|credito in negozio|crédito (?:en|de) tienda')]]],
 ['Renewal method',[
  ['automatic',phrase('(?:auto[- ]?renew(?:al|s)?|automatic renewal|renew(?:s|ed)? automatically|renouvellement automatique|renovación automática|rinnovo automatico)')],
  ['manual',phrase('manual renewal|renew(?:s|ed)? manually|renouvellement manuel|renovación manual|rinnovo manuale')]]],
 ['Storage unit',['kb','mb','gb','tb','kib','mib','gib','tib'].map(unit=>[unit,new RegExp('[0-9] *'+unit.slice(0,-1)+'[bo](?![a-z])','i')])],
 ['Payment count',[
  ['one',phrase('(?:one|single) (?:payment|instalments?)|un pago|pago único|pagamento único|paiement unique|un paiement')],
  ['two',phrase('two (?:payments|instalments)|dos pagos|dois pagamentos|deux paiements')],
  ['three',phrase('three (?:payments|instalments)|tres pagos|três pagamentos|trois paiements')]]],
 ['Price basis',(()=>{const per='(?:per|/|pro|je|jede[nrs]?|por|par|cada|chaque|ogni|each|every|za) ?'
  return [['user','(?:active |aktive[nmr]? )?(?:seats?|users?|members?|persons?|licen[cs]es?|nutzer(?:in)?|benutzer|mitglied|person|platz|arbeitsplatz|sitzplatz|lizenz|mitarbeiter|usuarios?|miembros?|persona|puesto|asiento|licencia|usuários?|membros?|pessoa|assento|licença|utilisateurs?|membres?|personne|siège|poste|licence|utenti?|membri?|postazione|licenza|gebruiker|persoon|użytkownika|osobę)'],
   ['team','(?:groups?|groupes?|grupos?|gruppen?|teams?|equipos?|equipes?|équipes?|squadr[ae]|zespół)'],
   ['organisation','(?:compan(?:y|ies)|organi[sz]ations?|workspaces?|accounts?|unternehmen|firma|organisation|konto|empresa|organización|cuenta|organização|conta|entreprise|compte|azienda|organizzazione|bedrijf|firmę)'],
   ['device','(?:devices?|gerät|dispositivos?|appareil|apparaat|urządzenie)'],
   ['location','(?:locations?|stores?|sites?|branch|standort|filiale|tienda|sede|sucursal|loja|magasin|negozio|vestiging)'],
   ['order','(?:orders?|transactions?|bookings?|bestellung|transaktion|buchung|pedidos?|transacción|transação|reserva|commande|réservation|ordine|transazione|prenotazione)']
  ].map(([k,v])=>[k,new RegExp('(?<!\\p{L})'+per+v+'(?!\\p{L})','iu')])})()],
 ['Limit',(()=>{const amount=' ?(?:[$€£¥₹]|USD|EUR|GBP|R\\$)? ?\\d'
  return [['at most',new RegExp('(?<!\\p{L})(?:up to|at most|maximum|maximal|max\\.?|(?:no|not) more than|capped at|bis zu|bis|höchstens|nicht mehr als|máxim[oa]|como máximo|hasta|no más de|até|não mais (?:de|do que)|jusqu.à|au (?:maximum|plus)|maximale?|pas plus de|fino a|massimo|al massimo|non più di|tot|maximaal|hoogstens|do|maksymalnie)(?:(?: \\p{L}+){0,2}?)'+amount,'iu'),/\d+[^\d.!?]{0,14}(?<!\p{L})(?:máximo|or less|or fewer|maximum|au maximum|al massimo)(?!\p{L})/iu],
   ['at least',new RegExp('(?<!\\p{L})(?:at least|minimum|minimal|min\\.|no (?:less|fewer) than|starting (?:at|from)|from|over|more than|mindestens|ab|über|mehr als|nicht weniger als|mínim[oa]|como mínimo|al menos|desde|a partir de|más de|pelo menos|mais de|au (?:minimum|moins)|minimale?|dès|à partir de|plus de|minimo|almeno|a partire da|più di|oltre|minimaal|vanaf|od|co najmniej)(?:(?: \\p{L}+){0,2}?)'+amount,'iu'),/\d+[^\d.!?]{0,14}(?<!\p{L})(?:mínimo|or more|and up|minimum|au minimum|oder mehr|o más|ou mais|ou plus|o più)(?!\p{L})/iu]]})()],
 ['Refund extent',[['full',phrase('(?:full|complete|100 ?% ?) ?(?:refund|money)|(?:volle|vollständige|komplette)[nrs]? (?:rück\\p{L}+|erstattung)|(?:reembolso|reintegro|devolución) (?:completo|completa|íntegro|íntegra|total|integral)|remboursement (?:complet|intégral|total)|rimborso (?:completo|totale|integrale)|volledige (?:terugbetaling|restitutie)|pełny zwrot')],
  ['partial',phrase('partial(?:ly)? (?:refund|refunded)|(?:teilweise|anteilige|teil)[nrs]? ?-?(?:rück\\p{L}+|erstattung)|(?:reembolso|reintegro|devolución) parcial|remboursement partiel|rimborso parziale|gedeeltelijke (?:terugbetaling|restitutie)|częściowy zwrot')]]],
 ['Tax',[['excluded',phrase('(?:excl(?:uding|usive|\\.)?|plus|before|without|not includ(?:ing|ed)) ?(?:of )?(?:vat|tax(?:es)?|gst|sales tax)|(?:vat|tax(?:es)?|gst) (?:is |are )?(?:not included|excluded|extra)|(?:zzgl\\.?|zuzüglich|exkl\\.?|ohne|plus) (?:der )?(?:gesetzl\\.? |gesetzlicher )?(?:mwst|mehrwertsteuer|ust|steuern?)|(?:iva|impuestos|impostos) (?:no|não) incluid[oa]s?|(?:sin|más|sem|mais|hors|iva esclusa|\\+) (?:iva|impuestos|impostos|taxes?|tva)|iva (?:esclusa|excluido)|h\\.?t\\.?|excl\\.? btw|netto')],
  ['included',phrase('(?:incl(?:uding|usive|\\.)?|with|after) ?(?:of )?(?:vat|tax(?:es)?|gst|sales tax)|(?:vat|tax(?:es)?|gst) (?:is |are )?included|(?:inkl\\.?|inklusive|einschließlich) (?:der )?(?:gesetzl\\.? |gesetzlicher )?(?:mwst|mehrwertsteuer|ust|steuern?)|(?:iva|impuestos|impostos|taxes|tva) (?:incluid[oa]s?|incluso|inclusos|inclusi?|comprises?|incluses?|inclusa)|(?:con|com) (?:iva|impuestos|impostos)|ttc|incl\\.? btw|brutto')]]],
 ['Deadline',(()=>{const n='(?: (?:the |first |den |die |ersten |los |las |primeros |les |i |os )*)?\\d+[ -]?(?!%)\\p{L}'
  return [['after',new RegExp('(?<!\\p{L})(?:after|nach|después de|tras|depois de|após|après|dopo|na|po) ?'+n,'iu')],
   ['within or before',new RegExp('(?<!\\p{L})(?:within|before|in the first|during the first|innerhalb von|innerhalb der|binnen|vor|in den ersten|dentro de|en un plazo de|antes de|no prazo de|em até|dans les|sous|avant|entro|prima di|binnen|voor|w ciągu|przed) ?'+n,'iu')]]})()],
 ['Cancellation',[['any time',phrase("(?:at )?any ?time|whenever you (?:want|like)|jederzeit|en cualquier momento|cuando quieras|a qualquer momento|quando quiser|à tout moment|quand vous voulez|in qualsiasi momento|quando vuoi|op elk moment|altijd|w dowolnym momencie|いつでも")],
  ['restricted',phrase('only|nur|erst|solo|sólo|solamente|únicamente|apenas|somente|seulement|uniquement|solamente|soltanto|alleen|tylko|at the end of|zum (?:monats|jahres|laufzeit|quartals)ende')]]],
]
const DAY=/\d+[ -]*(?:(?:calendar|consecutive|kalender) ?)?(?:days?|tagen?|tage|días?|dias?|jours?|giorni|giorno|dagen|dni)(?: (?:naturales|corridos|calendaires?|consecutivi|kalendarzowych))?(?!\p{L})/iu
const WORKDAY=phrase('(?:business|working|work|week)[ -]?days?|werktagen?|werktage|arbeitstagen?|arbeitstage|geschäftstagen?|geschäftstage|bankarbeitstagen?|días? (?:hábil(?:es)?|laborables?)|dias? út(?:il|eis)|jours? (?:ouvrés?|ouvrables?)|giorni (?:lavorativi|feriali)|werkdagen|dni robocz\\p{L}+|営業日')
const CADENCE=[
 ['monthly',"monthly|(?:per|each|every) month|(?<=\\d )a month|/ ?(?:month|mo|monat|mois|mes|mês|mese)|monatlich(?:e[nmrs]?)?|(?:pro|im) monat|jeden monat|monats(?:gebühr|abo|preis|plan|tarif|beitrag|rate|zahlung|lizenz)\\p{L}*|mensual(?:es|mente)?|(?:al|por|cada) mes|mensal(?:mente)?|mensais|(?:por|ao) mês|mensuel(?:le)?(?:s|ment)?|(?:par|chaque) mois|mensil[ei]|mensilmente|al mese|ogni mese|maandelijks(?:e)?|per maand|miesięczn(?:ie|y|a|e|ą|ej)|(?<=(?:per|pro|je|por|par) \\p{L}+ (?:and|und|y|e|et|en) )(?:month|monat|mes|mês|mois|mese|maand)",/毎月|月額|月払い/u],
 ['quarterly','quarterly|(?:per|each|every) quarter|every three months|vierteljährlich(?:e[nmrs]?)?|quartalsweise|pro quartal|quartals(?:gebühr|abo|preis|plan|beitrag)\\p{L}*|alle drei monate|trimestral(?:es|mente)?|trimestrais|(?:por|cada|al) trimestre|cada tres meses|trimestriel(?:le)?(?:s|ment)?|(?:par|chaque) trimestre|trimestral[ei]|trimestralmente|ogni tre mesi|per kwartaal|kwartaaln(?:ie|y|a)',/四半期/u],
 ['twice a year','semi-?annual(?:ly)?|twice a year|every six months|halbjährlich(?:e[nmrs]?)?|semestral(?:es|mente)?|semestrais|semestriel(?:le)?(?:s|ment)?|semestral[ei]|halfjaarlijks(?:e)?',/半年/u],
 ['annual',"annual(?:ly)?|yearly|(?:per|each|every) year|(?<=\\d )a year|/ ?(?:year|yr|jahr|an|año|ano|anno)|jährlich(?:e[nmrs]?)?|(?:pro jahr|im jahr(?! ?\\d))|jedes jahr|jahres(?:gebühr|abo|preis|plan|tarif|beitrag|zahlung|lizenz|vertrag|paket)\\p{L}*|anual(?:es|mente)?|(?:al|por|cada) año|anuais|(?:por|ao) ano|annuel(?:le)?(?:s|ment)?|par an|chaque année|annual[ei]|annualmente|all.anno|ogni anno|jaarlijks(?:e)?|per jaar|roczn(?:ie|y|a|e|ą|ej)|(?<=(?:per|pro|je|por|par) \\p{L}+ (?:and|und|y|e|et|en) )(?:year|jahr|año|ano|an|anno|jaar)",/毎年|年額|年払い/u],
 ['weekly','weekly|(?:per|each|every) week|(?<=\\d )a week|wöchentlich(?:e[nmrs]?)?|pro woche|semanal(?:mente)?|por semana|hebdomadaires?|par semaine|settimanal[ei]|a settimana|wekelijks(?:e)?|per week|tygodniow(?:o|y|a|e)',/毎週/u],
 ['once','(?:one|single) payment(?! (?:per|each|every|a) )|one[- ]time|einmalig(?:e[nmrs]?)?|pago único|pagamento único|paiement unique|una tantum|eenmalig(?:e)?|jednorazow(?:o|y|a|e)',/買い切り/u],
].map(([k,latin,cjk])=>[k,phrase(latin),cjk])
const NOT="not?|never|non|without|cannot|\\p{L}+n't|kein(?:e[nrms]?|s)?|nicht|nie|niemals|ohne|sin|não|sem|nenhuma?|ning[úu]na?|nunca|aucune?|pas|sans|jamais|nessun[oa]?|senza|geen|niet|zonder|bez|brak|nigdy"
const DENIED="cartão dispensado|excluded|unavailable|ineligible|forbidden|prohibited|nonrefundable|ausgeschlossen|unzulässig|unmöglich|excluid[oa]s?|excluíd[oa]s?|exclue?s?|esclus[oie]|uitgesloten|wykluczon\\p{L}+"
const FREE_BY_NOT="(?:at )?(?:no|without(?: any)?|zero)(?: (?:extra|additional|hidden|setup|set-up|cancellation|booking|upfront|added))* (?:costs?|charges?|fees?)|(?:ohne|keine?[nrms]?)(?: (?:zusätzliche|versteckte|weitere|extra)[nrms]?)* (?:\\p{L}*gebühr(?:en)?|\\p{L}*kosten|aufpreis)|(?:sin|sem)(?: \\p{L}+)? (?:costes?|costos?|cargos?|comisi(?:ón|ones)|tarifas?|custos?|taxas?|encargos?)(?: \\p{L}+| de \\p{L}+)?|(?:sans|aucun)(?: \\p{L}+)? frais(?: \\p{L}+| de \\p{L}+| d'\\p{L}+)?|(?:senza|nessun)(?: \\p{L}+)? cost[oi](?: \\p{L}+)?"
const FREE="free|kostenlos(?:e[nmrs]?)?|kostenfrei(?:e[nmrs]?)?|gebührenfrei(?:e[nmrs]?)?|gratis|gratuit(?:e|o|a|os|as|s|es|i|ement|amente)?|bezpłatn\\p{L}+|無料"
// Wording that contains a negative word without denying anything.
const HARMLESS="unless|(?:if|wenn|sofern|falls|solange|soweit) (?:not|nicht)|(?:no|not) (?:more|less|fewer) than|nicht (?:mehr|weniger) als|(?:no|não) (?:más|mais|menos) (?:de|do que|que)|(?:pas|non) (?:plus|più|meno) (?:de|di)|à moins que|a menos que no|no (?:prazo|plano|seu|mês|ano|cartão|final|momento|primeiro|período|valor|total|site|app|caso|dia|máximo|mínimo)|not only|nicht nur|no solo|não só"
const strip=(s,list)=>s.replace(phrase(list,'giu'),' ')
const denies=s=>{s=strip(s,HARMLESS+'|'+FREE_BY_NOT+"|(?:not|nicht|no|não|non|pas|niet|nie)(?: \\p{L}+)? (?:"+DENIED+')');return phrase(NOT+'|'+DENIED).test(s)||/不可|できません|なし|対象外/u.test(s)}
const freeByNot=s=>phrase(FREE_BY_NOT).test(s),free=s=>phrase(FREE+'|'+FREE_BY_NOT).test(s)
function audit(src,dst){
 function flatten(o){
 const m=new Map
 function walk(v,k){if(v&&typeof v==='object')for(const [p,x] of Object.entries(v))walk(x,k+'/'+p.replaceAll('~','~0').replaceAll('/','~1'));else m.set(k,v)}
 if(!o||typeof o!=='object')throw Error('Expected JSON object')
 walk(o,'');if(!m.size&&o===src)throw Error('Empty catalogue');return m}
 const a=flatten(src),b=flatten(dst),issues=[];let compared=0
 const token=PLACEHOLDER
 // 19.99 and 19,99 are the same price. So are 1,000 and 1.000, or €49 and 49,00 €.
 const plain=n=>{
  const unit=n.endsWith('%')?'%':'',sign=/^[-−]/.test(n)?'-':'',raw=n.replace(/^[-−]|%$/g,'')
  const grouped=/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*(?:(?!\1)[.,]\d{1,2})?$/.test(raw),simple=/^\d+(?:[.,]\d{1,2})?$/.test(raw)
  if(!grouped&&!simple)return n
  const cut=raw.match(/[.,](\d{1,2})$/),whole=(cut?raw.slice(0,-cut[0].length):raw).replace(/[.,]/g,''),part=(cut?.[1]||'').replace(/0+$/,'')
  return sign+whole+(part?'.'+part:'')+unit
 }
 const money={EUR:'€',GBP:'£',JPY:'¥',INR:'₹','円':'¥'}
 // "1 000 €" with an ordinary space is one amount when money follows or the last group has decimals.
 const nums=s=>(s.replace(/(?<=\d)[\u00a0\u202f](?=\d{3}(?!\d))/g,'').replace(/(?<![\d.,])(\d{1,3}) (?=\d{3}(?:,\d{1,2})? ?(?:€|zł|kr|EUR|PLN|SEK))/g,'$1').normalize('NFKC').replace(token,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/٫/g,'.').replace(/٪/g,'%').replace(/\s+%/g,'%').replace(/(?<=\d\s?)euros?(?!\p{L})/giu,'€').match(/(?:(?<![\p{L}\d]|\d\s)[-−])?\d+(?:[.,]\d+)*%?|[$€£¥₹円]|\b(?:USD|GBP|EUR|JPY|BRL|INR|AUD|CAD)\b/gu)||[]).map(x=>money[x]||plain(x))
 // Values attached to labels that stay the same in both languages, such as Basic and Pro.
 const labelled=s=>{
  const parts=s.replace(token,'').split(/[;|\n•·]|,(?!\d)|\.\s|(?<!\p{L})(?:and|und|y|e|et|i|or|oder|o|ou)(?!\p{L})/iu),seen=new Map
  parts.forEach(part=>{const values=nums(part).sort().join(' ');if(/\d/.test(values))for(const word of new Set(part.toLowerCase().match(/\p{L}{2,}/gu)||[]))seen.set(word,seen.has(word)?null:values)})
  return seen
 }
 const duration=s=>{
  const unitGroups=[
   ['day','days','jour','jours','día','días','dia','dias','日間','giorno','giorni','tag','tage','tagen','tägig','tägige','tägigen','tägiger','tägiges','dag','dagen','dni','dnia','дней','يوم','يوما','أيام','日','天'],
   ['month','months','mois','mes','meses','mês','カ月','か月間','mese','mesi','monat','monate','monaten','monatig','monatige','monatigen','monatiger','monatiges','maand','maanden','miesiąc','miesiące','miesięcy','شهر','شهرا','أشهر','か月','ヶ月','个月'],
   ['year','years','an','ans','année','années','año','años','ano','anos','年間','anno','anni','jahr','jahre','jahren','jährig','jährige','jährigen','jähriger','jähriges','jaar','rok','lata','lat','سنة','年'],
   ['week','weeks','semaine','semaines','semana','semanas','settimana','settimane','woche','wochen','weken','tydzień','tygodnie','tygodni','أسبوع','週間','周']]
  return [...s.toLowerCase().normalize('NFKC').replace(/\p{M}/gu,'').matchAll(/\p{Nd}+[\s\-‐‑]*(\p{L}+)/gu)].map(m=>unitGroups.find(a=>a.includes(m[1]))?.[0]).filter(Boolean)
 }
 for(const [key,rawSource] of a){
 const source=typeof rawSource==='string'?rawSource:JSON.stringify(rawSource)
 const rawTarget=b.get(key),target=typeof rawTarget==='string'||rawTarget===undefined?rawTarget:JSON.stringify(rawTarget),flag=(level,rule,detail)=>issues.push({level,key,rule,detail,source,target:target??''})
 if(target===undefined){flag('Review','Missing key','Check fallback or plural rules');continue}
 compared++
 const commercial=COMMERCIAL_KEY.test(key)
 if(typeof rawSource!=='string'||typeof rawTarget!=='string'){
  if(rawSource!==rawTarget)flag('Review',commercial?'Commercial value':'Value changed',source+' → '+target+(typeof rawSource!==typeof rawTarget?' (type differs)':''))
  continue
 }
 if(!target.trim()&&source.trim()){flag('Block','Empty value','Translation is blank');continue}
 function check(x,y,level,name){let f=z=>z.sort().join(' · ')||'∅';let l=f(x),r=f(y);if(l!==r)flag(level,name,l+' → '+r)}
 const vars=s=>(s.match(token)||[]).map(x=>x.replace(/\s/g,''))
 check(vars(source),vars(target),/[{][^{}]*,/.test(source+target)?'Review':'Block','Placeholder')
 check(nums(source),nums(target),'Review',/price|pay|bill|cost|refund|trial|plan|checkout/i.test(key)?'Commercial value':'Number or currency')
 const was=labelled(source),now=labelled(target),moved=[...was].filter(([word,value])=>value&&now.get(word)&&now.get(word)!==value)
 if(moved.length>1&&nums(source).sort().join()===nums(target).sort().join())flag('Review','Swapped value',moved.map(([word,value])=>word+': '+value+' → '+now.get(word)).join(' · '))
 const left=duration(source),right=duration(target)
 if(left.length&&right.length)check(left,right,'Review','Time unit')
 // Wording rules read product copy, not whole documents. The limit keeps hostile input from stalling a build.
 const readable=source.length<=2000&&target.length<=2000,s=readable?tidy(source):'',t=readable?tidy(target):''
 if(!readable&&commercial)flag('Review','Long text','Over 2,000 characters. Numbers and variables were compared, wording was not.')
 const cadence=x=>CADENCE.filter(([,latin,cjk])=>latin.test(x)||cjk.test(x)).map(([k])=>k),l=cadence(s),r=cadence(t)
 if(readable&&(commercial?l.length||r.length:l.length&&r.length)){
  if(l.length&&r.length)check(l,r,'Review','Billing frequency')
  else flag('Review','Billing frequency',l.length?l.join(' · ')+' in source, interval not recognised in translation':r.join(' · ')+' in translation, interval not recognised in source')
 }
 if(readable&&(commercial||/[$€£¥₹]|\d ?%/.test(source)||/refund|cancel/i.test(source)&&source.length<=120)){
  // Reported only when both sides use wording we know, so an unknown phrase stays quiet instead of guessing.
  for(const [rule,meanings] of FAMILIES){
   const find=text=>{const x=rule==='Limit'?text.replace(/\d+ ?(?:to|bis|a|à|até|al|do|tot|-|–) ?(?=\d)/giu,''):text;return meanings.filter(([,...tests])=>tests.some(re=>re.test(x))).map(([k])=>k)},x=find(s),y=find(t)
   if(x.length===1&&y.length===1&&x[0]!==y[0])flag('Review',rule,x[0]+' → '+y[0])
  }
  const work=[WORKDAY.test(s),WORKDAY.test(t)]
  if(work[0]!==work[1]&&DAY.test(work[0]?t:s))flag('Review','Day type',work[0]?'working days → calendar days':'calendar days → working days')
  if(denies(s)!==denies(t))flag('Review','Policy wording','Negative wording differs. Verify the promise manually.')
  else if(freeByNot(s)&&!free(t)||freeByNot(t)&&!free(s))flag('Review','Policy wording','One side promises no charge. The other does not say so in words we recognise.')
 }
 const links=s=>s.match(/https?:\/\/[^\s<>"']+/gi)||[]
 check(links(source),links(target),'Review','Link destination')
 const tags=s=>s.match(/<\/?[\w-]+(?=[\s/>])/g)||[]
 check(tags(source),tags(target),'Review','Markup')
 }
 for(const [key,target] of b)if(!a.has(key))issues.push({level:'Review',rule:'Extra key',key,detail:'Absent from source. Check plural variants.',source:'',target:typeof target==='string'?target:JSON.stringify(target)})
 return {total:a.size,compared,issues}
}
// files maps a path inside the translation folder to its parsed JSON. source is "en.json" when each language is
// one file, or "en" when each language is a folder. Both the Action and the Team app use this function.
function auditFolder(files,source){
 const nested=!source.endsWith('.json'),paths=[...files.keys()].filter(p=>nested?p.includes('/'):!p.includes('/')),isSource=p=>nested?p.startsWith(source+'/'):p===source
 const sources=paths.filter(isSource),targets=paths.filter(p=>!isSource(p)),issues=[];let compared=0
 if(!sources.length)throw Error('Source not found. Choose the source file or language folder.')
 if(!targets.length)throw Error('No translations found next to the source.')
 const whole=(file,rule,detail)=>issues.push({file,key:'/',level:'Review',rule,detail,source:'',target:''})
 for(const file of targets){
  const from=nested?source+file.slice(file.indexOf('/')):source
  if(!files.has(from)){whole(file,'Extra catalogue','No matching source file.');continue}
  const result=audit(files.get(from),files.get(file));compared+=result.compared
  for(const x of result.issues)issues.push({file,...x})
 }
 if(nested)for(const language of new Set(targets.map(p=>p.split('/')[0])))for(const p of sources){const file=language+p.slice(source.length);if(!files.has(file))whole(file,'Missing catalogue','This language has no such file.')}
 return {issues,compared,sources,targets}
}
module.exports=audit
audit.parse=parseCatalogue
audit.folder=auditFolder
audit.realDate=realDate
audit.commercial=new Set(['Delivery charge','Refund method','Renewal method','Storage unit','Payment count','Commercial value','Billing frequency','Policy wording','Time unit','Swapped value','Price basis','Limit','Refund extent','Tax','Deadline','Cancellation','Day type'])
// Rule labels are part of the saved approval signature. Keep them stable.
// Enforce changes to numbers and typed values under the same commercial keys.
function commercialDelta({rule,key=''}) {
 if(!['Commercial value','Number or currency','Value changed'].includes(rule))return audit.commercial.has(rule)
 const words=key.replace(/([a-z])([A-Z])/g,'$1 $2').split(/[^a-zA-Z]+/)
 return words.some(w=>COMMERCIAL_KEY.test(w.replace(/plan(?=et|t|e(?!d)|ning|ation)/gi,'')) || /^(?:costs?|pay|bills?)$/i.test(w) || /price|pay|bill|cost|refund|trial|checkout/i.test(w))
}
audit.fails=(issue,mode='block')=>issue.level==='Block'||mode==='review'||mode==='commercial'&&commercialDelta(issue)
if(require.main===module){
try{
const args=process.argv.slice(2),mode=(args.find(a=>a.startsWith('--fail-on='))||'--fail-on=block').slice(10),[src,...targets]=args.filter(a=>!a.startsWith('--fail-on=')),read=p=>parseCatalogue(require('fs').readFileSync(p,'utf8'))
if(!targets.length||!['block','commercial','review'].includes(mode))throw Error('node gate.cjs [--fail-on=block|commercial|review] source.json translation.json [...]')
const base=read(src),reports=targets.map(file=>({file,...audit(base,read(file))}))
console.log(JSON.stringify(reports,null,2))
if(reports.some(r=>r.issues.some(x=>audit.fails(x,mode))))process.exitCode=1
}catch(e){console.error(e.message);process.exitCode=2}}
