const audit=require('./gate.cjs'),fs=require('fs'),git=(...args)=>require('child_process').execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4000000})
const dir=process.env.LOCALE_DIR||'locales',baseFile=process.env.LOCALE_BASE||'English.json'
if(!/^[\w-]+(?:\/[\w-]+)*$/.test(dir)||!/^[-\w.]+\.json$/.test(baseFile))throw Error('Invalid locale configuration')
const origin=dir+'/'+baseFile
function scan(ref){
 const paths=git('ls-tree','-r','--name-only',ref,'--',dir).trim().split('\n').filter(x=>x.startsWith(dir+'/')&&/^[^/]+\.json$/.test(x.slice(dir.length+1)))
 if(!paths.includes(origin)||paths.length<2)throw Error('Missing base file or targets')
 const read=p=>audit.parse(git('show',ref+':'+p).replace(/^\uFEFF/,''))
 const source=read(origin),issues=[]
 for(const file of paths.filter(f=>f!==origin)){
  const result=audit(source,read(file))
  for(const x of result.issues)issues.push({file,...x})
 }
 return {paths,issues}
}
function compare(a,b){
 const id=x=>JSON.stringify([x.file,x.key,x.rule,x.level,x.source,x.target])
 const old=new Set(a.issues.map(id))
 const fresh=b.issues.filter(x=>!old.has(id(x)))
 for(const file of a.paths.filter(p=>!b.paths.includes(p)))fresh.push({file,key:'/',rule:'Removed catalogue',level:'Block'})
 return {fresh,unchanged:b.issues.length-fresh.filter(x=>x.rule!=='Removed catalogue').length}
}
module.exports=compare
if(require.main===module)try{
 const refs=process.argv.slice(2)
 if(refs.length!==2||refs.some(r=>!/^[a-f0-9]{40}$/.test(r)))throw Error('Provide two full git commit IDs')
 const {fresh,unchanged}=compare(...refs.map(scan))
 const blocks=fresh.filter(x=>x.level==='Block').length
 const safe=s=>s.replace(/[^a-zA-Z0-9_./ -]/g,'?').slice(0,140)
 const report=['## LocaleGate',blocks+' blockers / '+(fresh.length-blocks)+' reviews / '+unchanged+' unchanged findings','',...fresh.slice(0,100).map(x=>'- '+x.level+' | '+safe(x.file)+' | '+safe(x.key)+' | '+x.rule),fresh.length>100?'Output capped at 100 findings.':''].join('\n')
 console.log(report)
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n')
 if(blocks)process.exitCode=1
}catch{console.error('Check failed. Verify commit IDs, readable files, JSON and catalogue layout.');process.exitCode=2}
