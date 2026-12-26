const assert=require('assert')
let passed=0
const count=f=>(...x)=>{f(...x);passed++}
const a=require('./gate.cjs'),eq=count(assert.strict.deepEqual),ok=count(assert),throws=count(assert.throws)
const check=(s,t,r)=>eq(a({v:s},{v:t}).issues.map(i=>i.rule),r)
check('{{item}} has been downloaded','Model {{modelId}} został pobrany.',['Placeholder'])
check('Downloaded model "{{modelId}}" successfully. Verifying integrity...','Scaricato',['Placeholder'])
check('Explore {destinationName}','അടുത്തറിയുക {ലക്ഷ്യസ്ഥാനത്തിന്റെ പേര്}',['Placeholder'])
check('€49 at 20%','€٤٩ ٢٠٪',[])
check('20%','25%',['Number or currency'])
check('<b>A</b>','A',['Markup'])
check('A',' ',['Empty value'])
check('A {x} {y}','{y} {x}',[])
check('{{name}} {{name}}','{{name}}',['Placeholder'])
eq(a({a:'1'},{b:'1'}).issues[0].rule,'Missing key')
eq(a({a:5,price:49,on:true,none:null},{a:5,price:59,on:true,none:null}).issues.map(x=>x.rule),['Commercial value'])
eq(a({a:5},{a:'5'}).issues[0].rule,'Value changed')
check('14 days','14 meses',['Time unit'])
check('14 days','14 giorni',[])
check('https://shop.test','https://other.test',['Link destination'])
eq(a({v:'a'},{}).issues[0].rule,'Missing key')
eq(a({v:'a'},{v:'a',old:'b'}).issues[0].rule,'Extra key')
throws(()=>a.parse('{"a":1,"\\u0061":2}'),/Duplicate/)
eq(a.parse('{"a":{"v":"ok"},"b":{"v":"ok"}}').a.v,'ok')
throws(()=>a.parse('{'),/Invalid/)
const diff=require('./delta.cjs'),snapshot={paths:['a','b'],issues:[]}
eq(diff(snapshot,{paths:['a'],issues:[]}).fresh[0].level,'Block')
eq(diff(snapshot,snapshot).fresh,[])
const fs=require('fs')
ok(fs.readFileSync(__dirname+'/index.html','utf8').includes(fs.readFileSync(__dirname+'/gate.cjs','utf8').split('module.exports')[0]),'Browser and CLI engines differ')
function policy(s,t,r){eq(a({checkout:s},{checkout:t}).issues.map(x=>x.rule),r)}
policy('Monthly','Jährlich',['Billing frequency'])
policy('Refunds available','Sin reembolso',['Policy wording'])
policy('Non-refundable','Não reembolsável',[])
policy('Monthly','月額',[])
policy('2 years','2 meses',['Time unit'])
policy('Yearly','mensal',['Billing frequency'])
policy('Refunds available','返金不可',['Policy wording'])
policy('14 days','14 dias',[])
// Hyphenated trials, the wording used in our own headline
policy('14-day free trial','14 Monate kostenlos testen',['Time unit'])
policy('14-day free trial','14-tägige Testphase',[])
policy('14-day free trial','14 Tage kostenlos testen',[])
// Same numbers, wrong plan
const plans=(s,t,r)=>eq(a({plans:s},{plans:t}).issues.map(x=>x.rule),r)
plans('Basic €19, Pro €49','Basic €49, Pro €19',['Swapped value'])
plans('Basic €19, Pro €49','Pro €49, Basic €19',[])
plans('Basic €19, Pro €49','Basic 19 €, Pro 49 €',[])
plans('Basic €19.50 and Pro €49.00','Basic 49,00 € und Pro 19,50 €',['Swapped value'])
plans('Basic: 5 users; Pro: 20 users','Basic: 20 Nutzer; Pro: 5 Nutzer',['Swapped value'])
plans('Pay €49 for 12 months','12 Monate für 49 €',[])
plans('Was €99, now €49','Jetzt 49 €, vorher 99 €',[])
// Correct local number formats stay quiet, wrong amounts do not
policy('€19.99','19,99 €',[])
policy('€1,000','1.000 €',[])
policy('€1,234.50','1\u202f234,50 €',[])
policy('€49','49,00 €',[])
policy('€49','49 Euro',[])
policy('GBP 49','£49',[])
policy('€19.99','19,90 €',['Commercial value'])
policy('€1.50','150 €',['Commercial value'])
policy('€1,000','1,00 €',['Commercial value'])
policy('7-14 days','7 bis 14 Tage',[])
policy('Balance -5','Saldo 5',['Commercial value'])
// Billing intervals
policy('£49/month','49 £ pro Monat',[])
policy('Monthly billing','Monatliche Abrechnung',[])
policy('Billed monthly','Facturation mensuelle',[])
policy('Billed yearly','Facturé mensuellement',['Billing frequency'])
policy('Billed monthly','Fatturazione annuale',['Billing frequency'])
policy('Get a month free','1 Monat gratis',['Commercial value'])
eq(a({pricing:{note:'£49 monthly'}},{pricing:{note:'£49 jährlich'}}).issues.map(x=>x.rule),['Billing frequency'])
eq(a({faq:'Billed monthly'},{faq:'Jährlich abgerechnet'}).issues.map(x=>x.rule),['Billing frequency'])
// Refund wording
policy('Refunds available','Aucun remboursement',['Policy wording'])
policy('Refunds available','Nessun rimborso',['Policy wording'])
policy('Refund within 30 days','Reembolso no prazo de 30 dias',[])
policy('Refunds available','Reembolso não disponível',['Policy wording'])
// What fails a build
const f=(rule,level,mode)=>a.fails({rule,level},mode)
eq([f('Policy wording','Review'),f('Policy wording','Review','commercial'),f('Missing key','Review','commercial'),f('Missing key','Review','review'),f('Placeholder','Block')],[false,true,false,true,true])
// Exceptions: exact match only, and expiry brings an old finding back
const issue={file:'locales/de.json',key:'/warranty',rule:'Time unit',level:'Review',source:'2 years',target:'2 Monate'},after={paths:['locales/en.json','locales/de.json'],issues:[issue]},before={...after,issues:[]}
const exception={file:'locales/de.json',key:'/warranty',rule:'Time unit',source:'2 years',target:'2 Monate',owner:'Dana',note:'Local plan',until:'2027-01-31'}
eq(diff.settle(before,after,[exception],'2027-01-31').open.length,0)
eq(diff.settle(after,after,[],'2027-02-01').open.length,0)
eq(diff.settle(after,after,[exception],'2027-02-01').open.map(x=>x.why),['approval expired 2027-01-31 - owner Dana'])
eq(diff.settle(before,after,[{...exception,target:'3 Monate'}],'2027-01-01').open.length,1)
eq(diff.settle(before,after,[{...exception,file:'e.json'}],'2027-01-01').open.length,1)
// Release blocker 1: one approval covers one exact file
const shop=lang=>({...issue,file:'locales/'+lang+'/shop.json'}),two={paths:[],issues:[shop('de'),shop('fr')]},none={paths:[],issues:[]}
for(const file of ['shop.json','de/shop.json','cales/de/shop.json'])eq(diff.settle(none,two,[{...exception,file}],'2027-01-01').accepted.length,0)
eq(diff.settle(none,two,[{...exception,file:'locales/de/shop.json'}],'2027-01-01').accepted.map(x=>x.file),['locales/de/shop.json'])
eq(diff.settle(none,two,[{...exception,file:'locales/de/shop.json'}],'2027-01-01').open.map(x=>x.file),['locales/fr/shop.json'])
eq(diff.settle(before,after,[exception,exception],'2027-01-01').accepted.length,0)
// Release blocker 2: only real dates count, and the last day is included
for(const [d,real] of [['2099-99-99',false],['2027-02-29',false],['2028-02-29',true],['2100-02-29',false],['2000-02-29',true],['2027-04-31',false],['2027-00-10',false],['2027-1-5',false],['',false],['2027-12-31',true]])eq(a.realDate(d),real)
eq(diff.settle(before,after,[{...exception,until:'2099-99-99'}],'2027-01-01').accepted.length,0)
eq(diff.settle(before,after,[{...exception,until:'2028-02-29'}],'2028-02-29').accepted.length,1)
eq(diff.settle(before,after,[{...exception,until:'2028-02-29'}],'2028-03-01').accepted.length,0)
// Release blocker 3: withdrawing an approval reopens the finding, even an expired one
eq(diff.settle(after,after,[],'2027-01-01',[exception]).open.map(x=>x.why),['approval withdrawn - owner was Dana'])
eq(diff.settle(after,after,[],'2027-03-01',[exception]).open.length,1)
eq(diff.settle(after,after,[],'2027-01-01',[{...exception,target:'other'}]).open.length,0)
eq(diff.settle(after,before,[],'2027-01-01',[exception]).open.length,0)
eq(diff.settle(after,after,[],'2027-01-01',[],true).open.length,1)
// Commercial meanings reported by Line, plus their neighbours
const rule=(key,s,t,r)=>eq(a({[key]:s},{[key]:t}).issues.map(x=>x.rule),r)
rule('refund','Refunds are allowed','Rückerstattungen ausgeschlossen',['Policy wording'])
rule('refund','Refunds are not excluded','Rückerstattungen sind nicht ausgeschlossen',[])
rule('refund','Refunds unavailable','Keine Rückerstattung',[])
rule('refund','Refund within 5 business days','Reembolso en 5 días naturales',['Day type'])
rule('refund','Refund within 5 business days','Rückerstattung innerhalb von 5 Werktagen',[])
rule('checkout','£15 per seat','£15 por equipo',['Price basis'])
rule('checkout','£15 per seat','£15 por usuario',[])
rule('checkout','Up to €100','Mindestens 100 €',['Limit'])
rule('checkout','Up to €100','Hasta 100 €',[])
rule('checkout','No more than 5 users','Höchstens 5 Nutzer',[])
rule('price','€99 excluding VAT','99 € inkl. MwSt.',['Tax'])
rule('price','€99 excluding VAT','99 € zzgl. MwSt.',[])
rule('terms','Full refund','Teilweise Rückerstattung',['Refund extent'])
rule('refund','Refunds end after 30 days','Rückerstattung innerhalb von 30 Tagen',['Deadline'])
rule('cancel','Cancel at any time','Kündigung nur zum Jahresende',['Cancellation'])
rule('cancel','Cancel anytime without charge','Jederzeit kostenlos kündbar',[])
rule('cancel','No cancellation fee','Se aplica una tarifa de cancelación',['Policy wording'])
rule('subscription','Renews monthly unless cancelled','Verlängert sich monatlich, sofern nicht gekündigt',[])
rule('billing','Annual fee €240','Jahresgebühr 240 €',[])
rule('billing','Pay quarterly','Monatliche Zahlung',['Billing frequency'])
rule('price','$5 per user per month','5 $ pro Nutzer und Monat',[])
rule('price','€1,234.56','1 234,56 €',[])
eq(a({terms:'a '.repeat(1500)},{terms:'b '.repeat(1500)}).issues.map(x=>x.rule),['Long text'])
// Folder comparison shared by the Action and Team
const folder=o=>a.folder(new Map(Object.entries(o)),'en')
eq(folder({'en/shop.json':{refund:'Refunds available'},'de/shop.json':{refund:'Keine Rückerstattung'},'fr/shop.json':{refund:'Remboursement possible'}}).issues.map(x=>x.file),['de/shop.json'])
eq(folder({'en/a.json':{x:'A'},'en/b.json':{x:'B'},'de/a.json':{x:'A'}}).issues.map(x=>x.file+' '+x.rule),['de/b.json Missing catalogue'])
const at=new Map;a.parse('{\n "a": {\n  "b~/c": "x",\n  "d": ["\\"e\\":"]\n },\n "f": "y"\n}',at)
eq([...at],[['/a',2],['/a/b~0~1c',3],['/a/d',4],['/f',6]])
for(const key of 'pricing subscription discount offer purchase terms delivery shipping refund price checkout bill pay cost tariff renewal warranty policy trial plan payment cancellation'.split(' ')){
 for(const [src,dst] of [['USD 65','USD 75'],[65,75]]){
  const issues=a({[key]:src},{[key]:dst}).issues
  eq(issues.some(x=>a.fails(x,'commercial')),true)
  eq(issues.some(x=>a.fails(x,'block')),false)
 }
}
for(const key of ['chapter','version','planet','plant','display','index']){
 const issues=a({[key]:'65'},{[key]:'75'}).issues
 eq(issues.some(x=>a.fails(x,'commercial')),false)
 eq(issues.some(x=>a.fails(x,'review')),true)
}
eq(a({pricing:'USD 65'},{pricing:'USD 75'}).issues[0].rule,'Number or currency')
for(const [s,t,expected] of [
 ['Monthly payment','Un paiement mensuel',false],['Payment by card','Un pago con tarjeta',false],
 ['Payment successful','Un paiement réussi',false],['One payment per month','Pago mensual',false],
 ['One-time payment','Un pago único',false],['Two payments','Deux paiements',false],
 ['Automatic renewal','Renovación automática',false],['Free shipping','Livraison gratuite',false],
 ['50 GB','50 Go',false],['Shipping extra','Versand extra',false],
 ['Automatic renewal','Renovación manual',true],['10GB','10To',true],
 ['Shipping extra','Envío incluido',true],['Per user','Por grupo',true],
 ['Three payments','Dos pagos',true],['Store credit','Sur votre carte',true]
]){
 eq(a({checkout:s},{checkout:t}).issues.some(x=>a.fails(x,'commercial')),expected,s)
}
console.log(passed+' passed')
