function parseCatalogue(raw){
 const text=raw.replace(/^\uFEFF/,'')
 let value
 try{value=JSON.parse(text)}catch{throw Error('Invalid JSON. Check commas, quotes and brackets.')}
 const stack=[]
 for(const match of text.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}[\]]/g)){
  const token=match[0]
  if(token==='{'||token==='['){stack.push(new Set);if(stack.length>100)throw Error('Too many nested levels')}
  else if(token==='}'||token===']')stack.pop()
  else if(token.endsWith(':')){
   const key=JSON.parse(token.slice(0,-1)),keys=stack.at(-1)
   if(keys.has(key))throw Error('Duplicate JSON key '+key.slice(0,80))
   keys.add(key)
  }
 }
 return value
}
function audit(src,dst){
 function flatten(o){
 const m=new Map
 function walk(v,k){if(typeof v==='string')m.set(k,v);else if(v&&typeof v==='object')for(const [p,x] of Object.entries(v))walk(x,k+'/'+p.replaceAll('~','~0').replaceAll('/','~1'));else throw Error('Expected string at '+k)}
 if(!o||typeof o!=='object')throw Error('Expected JSON object')
 walk(o,'');if(!m.size&&o===src)throw Error('Empty catalogue');return m}
 const a=flatten(src),b=flatten(dst),issues=[];let compared=0
 const token=/\{\{\s*[\p{L}\p{N}_.-]+\s*\}\}|\{[\p{L}\p{N}_.-]+\}|%(?:\d+\$)?[sdif]/gu
 const nums=s=>s.normalize('NFKC').replace(token,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/٫/g,'.').replace(/٪/g,'%').replace(/\s+%/g,'%').match(/[-−]?\d+(?:[.,]\d+)*%?|[$€£¥₹]|\b(?:USD|GBP|EUR|JPY|BRL|INR|AUD|CAD)\b/g)||[]
 const duration=s=>{
  const unitGroups=[
   ['day','days','jour','jours','día','días','dia','dias','日間','giorno','giorni','tag','tage','tagen','dni','dnia','дней','يوم','يوما','أيام','日','天'],
   ['month','months','mois','mes','meses','mês','カ月','か月間','mese','mesi','monat','monate','monaten','miesięcy','شهر','شهرا','أشهر','か月','ヶ月','个月'],
   ['year','years','an','ans','año','años','ano','anos','年間','anno','anni','jahr','jahre','lat','سنة','年'],
   ['week','weeks','semaine','semaines','semana','semanas','settimana','settimane','woche','wochen','tygodni','أسبوع','週間','周']]
  return [...s.toLowerCase().normalize('NFKC').replace(/\p{M}/gu,'').matchAll(/\p{Nd}+\s*(\p{L}+)/gu)].map(m=>unitGroups.find(a=>a.includes(m[1]))?.[0]).filter(Boolean)
 }
 for(const [key,source] of a){
 const target=b.get(key),flag=(level,rule,detail)=>issues.push({level,key,rule,detail,source,target:target??''})
 if(target===undefined){flag('Review','Missing key','Check fallback or plural rules');continue}
 compared++
 if(!target.trim()&&source.trim()){flag('Block','Empty value','Translation is blank');continue}
 function check(x,y,level,name){let f=z=>z.sort().join(' · ')||'∅';let l=f(x),r=f(y);if(l!==r)flag(level,name,l+' → '+r)}
 const vars=s=>(s.match(token)||[]).map(x=>x.replace(/\s/g,''))
 check(vars(source),vars(target),/[{][^{}]*,/.test(source+target)?'Review':'Block','Placeholder')
 check(nums(source),nums(target),'Review',/price|pay|bill|cost|refund|trial|plan|checkout/i.test(key)?'Commercial value':'Number or currency')
 const left=duration(source),right=duration(target)
 if(left.length&&right.length)check(left,right,'Review','Time unit')
 const commercial=/refund|return|warrant|guarantee|cancel|billing|price|plan|subscription|checkout|renew|trial|payment|discount|offer|purchase/i.test(key)
 if(commercial){
  const cadence=s=>[
   ['monthly',/\b(monthly|per month|monatlich|pro monat|mensual|al mes|mensal|por mês)\b|毎月|月額/iu],
   ['annual',/\b(annual(?:ly)?|yearly|per year|jährlich|pro jahr|anual|al año|por ano)\b|毎年|年額/iu],
   ['weekly',/\b(weekly|per week|wöchentlich|semanal|por semana)\b|毎週/iu],
   ['once',/\b(one[- ]time|einmalig|pago único|pagamento único)\b|買い切り/iu]
  ].filter(([,re])=>re.test(s)).map(([k])=>k)
  const negated=s=>/\b(no|not|never|non|without|cannot|kein(?:e|en|er|em|es)?|nicht|ohne|sin|não|sem|nenhum|ningún)\b|不可|できません|なし|対象外/iu.test(s.normalize('NFC').replace(/não/giu,'nao').replace(/\bnao\b/gi,'not'))
  if(negated(source)!==negated(target))flag('Review','Policy wording','Negative wording differs. Verify the promise manually.')
  const l=cadence(source),r=cadence(target)
  if(l.length||r.length)check(l,r,'Review','Billing frequency')
 }
 const links=s=>s.match(/https?:\/\/[^\s<>"']+/gi)||[]
 check(links(source),links(target),'Review','Link destination')
 const tags=s=>s.match(/<\/?[\w-]+(?=[\s/>])/g)||[]
 check(tags(source),tags(target),'Review','Markup')
 }
 for(const [key,target] of b)if(!a.has(key))issues.push({level:'Review',rule:'Extra key',key,detail:'Absent from source. Check plural variants.',source:'',target})
 return {total:a.size,compared,issues}
}
module.exports=audit
audit.parse=parseCatalogue
if(require.main===module){
try{
const [src,...targets]=process.argv.slice(2),read=p=>parseCatalogue(require('fs').readFileSync(p,'utf8').replace(/^\uFEFF/,''))
if(!targets.length)throw Error('node gate.cjs source.json translation.json [...]')
const base=read(src),reports=targets.map(file=>({file,...audit(base,read(file))}))
console.log(JSON.stringify(reports,null,2))
if(reports.some(r=>r.issues.some(x=>x.level==='Block')))process.exitCode=1
}catch(e){console.error(e.message);process.exitCode=2}}