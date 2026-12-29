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
