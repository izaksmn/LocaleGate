function audit(src,dst){
 function flatten(o){
 const m=new Map
 function walk(v,k){if(typeof v==='string')m.set(k,v);else if(v&&typeof v==='object')for(const [p,x] of Object.entries(v))walk(x,k+'/'+p.replaceAll('~','~0').replaceAll('/','~1'));else throw Error('Expected string at '+k)}
 if(!o||typeof o!=='object')throw Error('Expected JSON object')
 walk(o,'');if(!m.size)throw Error('Empty catalogue');return m}
 const a=flatten(src),b=flatten(dst),issues=[];let compared=0
 const token=/\{\{\s*[-\w.]+\s*\}\}|\{[\p{L}\p{N}_.-]+\}|%(?:\d+\$)?[sdif]/gu
 const nums=s=>s.normalize('NFKC').replace(token,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/٫/g,'.').replace(/٪/g,'%').replace(/\s+%/g,'%').match(/[-−]?\d+(?:[.,]\d+)*%?|[$€£¥₹]|\b(?:USD|GBP|EUR|JPY|BRL|INR|AUD|CAD)\b/g)||[]
 for(const [key,source] of a){
 const target=b.get(key),flag=(level,rule,detail)=>issues.push({level,key,rule,detail,source,target:target??''})
 if(target===undefined){flag('Review','Missing key','Check fallback or plural rules');continue}
 compared++
 if(!target.trim()&&source.trim()){flag('Block','Empty value','Translation is blank');continue}
 function check(x,y,level,name){let f=z=>z.sort().join(' · ')||'∅';let l=f(x),r=f(y);if(l!==r)flag(level,name,l+' → '+r)}
 const vars=s=>(s.match(token)||[]).map(x=>x.replace(/\s/g,''))
 check(vars(source),vars(target),/[{][^{}]*,/.test(source+target)?'Review':'Block','Placeholder')
 check(nums(source),nums(target),'Review',/price|pay|bill|cost|refund|trial|plan|checkout/i.test(key)?'Commercial value':'Number or currency')
 const tags=s=>s.match(/<\/?[\w-]+(?=[\s/>])/g)||[]
 check(tags(source),tags(target),'Review','Markup')
 }
 return {total:a.size,compared,issues}
}
module.exports=audit
if(require.main===module){
try{
const [src,...targets]=process.argv.slice(2),read=p=>JSON.parse(require('fs').readFileSync(p,'utf8').replace(/^\uFEFF/,''))
if(!targets.length)throw Error('node gate.cjs source.json translation.json [...]')
const base=read(src),reports=targets.map(file=>({file,...audit(base,read(file))}))
console.log(JSON.stringify(reports,null,2))
if(reports.some(r=>r.issues.some(x=>x.level==='Block')))process.exitCode=1
}catch(e){console.error(e.message);process.exitCode=2}}