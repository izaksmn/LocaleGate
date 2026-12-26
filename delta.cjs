const audit=require('./gate.cjs'),fs=require('fs'),git=(...args)=>require('child_process').execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4000000})
const dir=process.env.LOCALE_DIR||'locales',baseFile=process.env.LOCALE_BASE||'English.json',mode=process.env.FAIL_ON||'block',scope=process.env.CHECK||'changes',exceptionFile=process.env.LOCALE_EXCEPTIONS||'localegate.exceptions.json'
const invalid=!/^[\w-]+(?:\/[\w-]+)*$/.test(dir)||!/^\w[-\w]*(?:\.[-\w]+)*$/.test(baseFile)||!['block','commercial','review'].includes(mode)||!['changes','all'].includes(scope)||!/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*\.json$/.test(exceptionFile)
// "en.json" means one file per language. "en" means one folder per language, as in locales/en/common.json.
const nested=!baseFile.endsWith('.json'),origin=dir+'/'+baseFile
const sourceOf=path=>nested?origin+'/'+path.slice(dir.length+1).split('/').slice(1).join('/'):origin
const fields=['file','key','rule','source','target'],EXPIRING=14
// Messages marked shown contain no translated text, so they are safe to print in a public log.
const stop=message=>Object.assign(Error(message),{shown:true})
const safe=s=>String(s).replace(/[^\p{L}\p{N}_./ -]/gu,'?').slice(0,140)
// A broken file in the base commit must not stop the pull request that repairs it, so the base is read leniently.
function scan(ref,lenient){
 const paths=git('ls-tree','-r','--name-only',ref,'--',dir).trim().split('\n').filter(x=>x.startsWith(dir+'/')&&(nested?/^[^/]+\/.+\.json$/:/^[^/]+\.json$/).test(x.slice(dir.length+1)))
 const files=new Map,lines=new Map,notes=[]
 for(const path of paths){
  const at=new Map
  try{files.set(path.slice(dir.length+1),audit.parse(git('show',ref+':'+path),at));lines.set(path,at)}
  catch(e){if(!lenient)throw stop('Cannot read '+safe(path)+'. '+(/^Duplicate/.test(e.message)?'It has a duplicate key.':'Check commas, quotes and brackets.'));notes.push('Base version of '+safe(path)+' is unreadable, so its findings count as new.')}
 }
 let result
 try{result=audit.folder(files,baseFile)}
 catch(e){if(!lenient)throw stop('Cannot compare '+safe(dir)+' with source '+safe(baseFile)+'. '+(/^(Source|No translations|Empty)/.test(e.message)?e.message:'Check the catalogue layout.'));result={issues:[]};notes.push('No comparable catalogues in the base commit, so every finding counts as new.')}
 return {paths,issues:result.issues.map(x=>({...x,file:dir+'/'+x.file})),lines,notes}
}
// Approvals come from StringPact Team or are written by hand. They match one exact file and exact text.
function readExceptions(ref,lenient){
 if(!git('ls-tree','--name-only',ref,'--',exceptionFile).trim())return []
 let data
 try{data=audit.parse(git('show',ref+':'+exceptionFile))}catch{if(lenient)return [];throw stop('The approvals file is not valid JSON.')}
 const list=Array.isArray(data?.exceptions)?data.exceptions:[]
 if(lenient)return list.filter(e=>e&&fields.every(k=>typeof e[k]==='string'))
 if(data?.version!==1||!Array.isArray(data.exceptions))throw stop('The approvals file needs version 1 and an exceptions list.')
 const seen=new Set
 list.forEach((e,i)=>{
  const at='Approval '+(i+1)+' '
  if(!e||![...fields,'owner','note','until'].every(k=>typeof e[k]==='string'))throw stop(at+'is missing a field.')
  if(!/^[^/]+(?:\/[^/]+)+\.json$/.test(e.file)||e.file.split('/').some(p=>p==='.'||p==='..'))throw stop(at+'must name the full file path, such as locales/de/shop.json.')
  if(!e.owner.trim()||!e.note.trim())throw stop(at+'needs an owner and a reason.')
  if(!audit.realDate(e.until))throw stop(at+'has an expiry date that does not exist.')
  const id=JSON.stringify(fields.map(k=>e[k]))
  if(seen.has(id))throw stop(at+'repeats an earlier one. Keep one approval for each finding.')
  seen.add(id)
 })
 return list
}
// open: needs attention. accepted: covered by one live approval. An approval never carries over to another file.
function settle(before,after,exceptions,today,earlier=[],all=false){
 const {fresh}=compare(before,after),covers=(list,x)=>list.filter(e=>fields.every(k=>x[k]===e[k])),known=new Set(all?after.issues:fresh)
 const open=fresh.filter(x=>x.rule==='Removed catalogue'),accepted=[];let unchanged=0
 for(const x of after.issues){
  const now=covers(exceptions,x)
  if(now.length===1&&audit.realDate(now[0].until)&&now[0].until>=today)accepted.push({...x,until:now[0].until,owner:now[0].owner,added:!covers(earlier,x).length})
  else if(now.length)open.push({...x,why:now.length>1?'more than one approval':audit.realDate(now[0].until)?'approval expired '+now[0].until+' - owner '+now[0].owner:'approval date is not valid'})
  else if(covers(earlier,x).length)open.push({...x,why:'approval withdrawn - owner was '+covers(earlier,x)[0].owner})
  else if(known.has(x))open.push(x)
  else unchanged++
 }
 return {open,accepted,unchanged}
}
function compare(a,b){
 const id=x=>JSON.stringify([x.file,x.key,x.rule,x.level,x.source,x.target])
 const old=new Set(a.issues.map(id))
 const fresh=b.issues.filter(x=>!old.has(id(x)))
 for(const file of a.paths.filter(p=>!b.paths.includes(p)))fresh.push({file,key:'/',rule:'Removed catalogue',level:nested&&!b.paths.includes(sourceOf(file))?'Review':'Block'})
 return {fresh,unchanged:b.issues.length-fresh.filter(x=>x.rule!=='Removed catalogue').length}
}
module.exports=compare
compare.settle=settle
if(require.main===module)try{
 const refs=process.argv.slice(2)
 if(invalid)throw stop('Invalid configuration. Check directory, source, fail-on, check and exceptions.')
 if(refs.length!==2||refs.some(r=>!/^[a-f0-9]{40}$/.test(r)))throw stop('Provide two full git commit IDs.')
 const before=scan(refs[0],true),after=scan(refs[1]),approvals=readExceptions(refs[1]),today=new Date().toISOString().slice(0,10),soon=new Date(Date.now()+EXPIRING*864e5).toISOString().slice(0,10)
 const {open,accepted,unchanged}=settle(before,after,approvals,today,readExceptions(refs[0],true),scope==='all')
 const fails=x=>audit.fails(x,mode),row=x=>safe(x.file)+' | '+safe(x.key)+' | '+x.rule,list=(title,rows)=>rows.length?['','### '+title,...rows.slice(0,100).map(x=>'- '+x),...(rows.length>100?['- '+(rows.length-100)+' more']:[])]:[]
 const blocks=open.filter(x=>x.level==='Block').length,mine=approvals.filter(e=>e.file.startsWith(dir+'/')),unused=mine.filter(e=>!after.issues.some(x=>fields.every(k=>x[k]===e[k])))
 const report=['## StringPact',blocks+' blockers / '+(open.length-blocks)+' reviews / '+(scope==='all'?'checked everything':unchanged+' unchanged findings')+' / '+accepted.length+' accepted',
  ...list('Needs a decision',open.sort((a,b)=>fails(b)-fails(a)).map(x=>(fails(x)?'FAILS':x.level)+' | '+row(x)+(x.why?' | '+safe(x.why):''))),
  ...list('Approvals added in this change',accepted.filter(x=>x.added).map(x=>row(x)+' | owner '+safe(x.owner)+', until '+x.until)),
  ...list('Approvals expiring within '+EXPIRING+' days',accepted.filter(x=>x.until<=soon).map(x=>row(x)+' | owner '+safe(x.owner)+', until '+x.until)),
  ...list('Approvals that match nothing and can be deleted',unused.map(row)),
  ...list('Notes',before.notes)].join('\n')
 console.log(report)
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n')
 // GitHub shows these on the changed line in the pull request.
 if(process.env.GITHUB_ACTIONS==='true')for(const x of open.slice(0,20))console.log('::'+(fails(x)?'error':'warning')+' file='+safe(x.file)+',line='+(after.lines.get(x.file)?.get(x.key)||1)+',title=StringPact '+x.rule+'::'+safe(x.key)+(x.why?' '+safe(x.why):'')+'. Compare this text with the source.')
 if(open.some(fails))process.exitCode=1
}catch(e){console.error(e.shown?'Check failed. '+e.message:'Check failed. Verify commit IDs, readable files, JSON and catalogue layout.');process.exitCode=2}
