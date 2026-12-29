function grams(v){return Number.isSafeInteger(v*10)?v*10*100:NaN}
const id=()=>crypto.randomUUID()
const day=t=>new Date(t-10800000).toISOString().slice(0,10)
function balance(s,l){
 return s.events.reduce((v,e)=>{
  if(l==null)return v+e.sign*e.g
  const grams=e.allocations?e.allocations.find(a=>a.l===l)?.g:(e.l===l?e.g:0)
  return v+e.sign*(grams||0)
 },0)
}
function saleTotal(g,cents){return Math.round(g*cents/1000)}
function lotsFor(s,p,f){
 return s.lots.filter(l=>l.p===p&&(f===undefined||l.f===f))
  .sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')||a.date-b.date)
  .map(l=>({l:l.id,g:balance(s,l.id)})).filter(a=>a.g>0)
}
function check(ok,msg){if(!ok)throw Error(msg)}
function validateReading(r){
 check(['Virtual','Manual'].includes(r.mode),'Modo indisponível')
 check(r.status==='Estável','Leitura bloqueada • '+r.status)
 check(r.gross<=300000,'Sobrecarga • máximo de 300 kg')
 check([r.gross,r.tare].every(n=>Number.isSafeInteger(n)&&n>=0&&n%100===0),'Use intervalos de 0,1 kg')
 check(r.tare===0,'A tara deve ser zero.')
 check(r.gross>0,'Informe um peso positivo.')
 return r.gross-r.tare
}
function capture(batch,r){
 const g=validateReading(r)
 check(!batch.some(x=>x.cycle===r.cycle),'Volte a zero antes de pesar novamente')
 batch.push({...r,g})
}
function change(s,c){
 if(c.kind){
 const list=s[c.kind]
 check(['products','suppliers'].includes(c.kind)&&c.name.trim(),'Informe o nome')
 check(!list.some(x=>[x.name,x.variant||''].join('|').toLowerCase()===[c.name,c.variant||''].join('|').toLowerCase()),'Cadastro já existente')
 list.push(c);return
 }
 check(!s.events.some(e=>e.id===c.id),'Operação já registrada')
 check([1,-1].includes(c.sign)&&c.batch.length,'Capture o peso')
 let batch=[]
 for(let r of c.batch){
 check(!s.events.some(e=>e.batch.some(b=>b.cycle===r.cycle)),'Pesagem já utilizada')
 capture(batch,r)
 }
 let g=batch.reduce((a,r)=>a+r.g,0)
 if(c.sign===1){
 check(s.products.some(p=>p.id===c.p)&&s.suppliers.some(f=>f.id===c.f),'Selecione produto e fornecedor')
 check(c.cost===null||(Number.isSafeInteger(c.cost)&&c.cost>=0),'Custo inválido')
 c.l='LS-'+String(s.lots.length+1).padStart(6,'0')
 s.lots.push({id:c.l,p:c.p,f:c.f,cost:c.cost,date:c.time,expiry:c.expiry||''})
 }else if(c.p&&!c.l){
 if(c.unitPrice!==undefined){
  c.saleTotal=saleTotal(g,c.unitPrice)
  check(c.saleTotal>0,'O total da venda precisa ser de pelo menos R$ 0,01.')
  check(!c.credit||c.credit.amount<=c.saleTotal,'O fiado não pode ultrapassar o valor da venda.')
 }
 let remaining=g
 const allocations=[]
 for(const lot of lotsFor(s,c.p,c.f)){
  const used=Math.min(lot.g,remaining)
  allocations.push({l:lot.l,g:used})
  remaining-=used
  if(!remaining)break
 }
 check(!remaining,'Saldo insuficiente para este produto.')
 c.l=allocations[0].l
 c.allocations=allocations
 }else{
 check(s.lots.some(l=>l.id===c.l),'Selecione um lote')
 check(balance(s,c.l)>=g,'Saldo insuficiente no lote. Saída bloqueada.')
 }
 s.events.push({...c,batch,g,operator:c.operator||'Operador demo',place:'Câmara fria'})
}
function seed(now=Date.now()){
 let products=['Muçarela','Queijo coalho','Queijo manteiga','Requeijão','Manteiga'].map((name,i)=>({id:'p'+i,name,category:i<3?'Queijos':'Derivados',min:30000}))
 let suppliers=['Fazenda Boa Vista','Sítio Santa Luzia','Fazenda São José'].map((name,i)=>({id:'f'+i,name,city:['Itabaiana','Ribeirópolis','Macambira'][i]}))
 let s={products,suppliers,lots:[],events:[]}
 function add(i,kg,d,min){
 let time=now-d*86400000-min*60000
 if(day(time)!==day(now-d*86400000))time=now-d*86400000
 change(s,{id:id(),time,sign:Math.sign(kg),l:s.lots[i]?.id,p:'p'+(i%5),f:'f'+(i%3),cost:[2650,2200,2840,1850,3100][i%5],reason:kg>0?'Compra':'Venda',batch:[{mode:'Virtual',cycle:id(),status:'Estável',gross:Math.abs(kg)*1000,tare:0,time}]})
 }
 ;[280,220,180,150,100].forEach((v,i)=>add(i,v,9-i,0))
 ;[[0,-80,6],[1,-60,5],[2,-110,4],[5,260,4],[3,-95,3],[6,210,3],[4,-40,2],[7,120,2],[0,-150,1],[8,240,1],[9,80,0],[1,-65,0],[10,180,0],[3,-35,0],[5,-45,0]].forEach(([i,v,d],j)=>add(i,v,d,160-j*11))
 return s
}
export {grams,change,capture,seed,balance}
