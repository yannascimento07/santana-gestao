function grams(v){return Number.isSafeInteger(v*10)?v*10*100:NaN}
const id=()=>crypto.randomUUID()
const day=t=>new Date(t-10800000).toISOString().slice(0,10)
const balance=(s,l)=>s.events.reduce((v,e)=>v+(l==null||e.l===l?e.sign*e.g:0),0)
function check(ok,msg){if(!ok)throw Error(msg)}
function validateReading(r){
 check(['Virtual','Manual'].includes(r.mode),'Modo indisponível')
 check(r.status==='Estável','Leitura bloqueada • '+r.status)
 check(r.gross<=300000,'Sobrecarga • máximo de 300 kg')
 check([r.gross,r.tare].every(n=>Number.isSafeInteger(n)&&n>=0&&n%100===0),'Use intervalos de 0,1 kg')
 check(r.gross-r.tare>=2000,'Peso líquido mínimo de 2 kg')
 return r.gross-r.tare
}
function capture(batch,r){
 const g=validateReading(r)
 check(!batch.some(x=>x.cycle===r.cycle),'Volte a zero antes de pesar novamente')
 batch.push({...r,g})
}
