let me,staff=[],audit=[],seq=-1
const admin=()=>me.role==='Administrador'
const canWeigh=()=>admin()||me.role==='Estoque'
const allowed=i=>admin()||({Estoque:[1,2,3,4,5],Financeiro:[0,2,3,4,5],Vendedor:[2]}[me.role]||[]).includes(i)
async function api(action,fields={}){
 let res
 try{
 res=await fetch('/api/gestao',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Santana':'1'},body:JSON.stringify({action,...fields})})
 }catch{throw Error('Sem conexão. Confira o histórico antes de repetir uma operação.')}
 if(res.redirected||!res.headers.get('content-type')?.includes('application/json'))throw Error('Atualize a página para verificar seu acesso.')
 const body=await res.json()
 if(!res.ok){
 if(me&&[401,403].includes(res.status)&&action==='read')lock(body.error)
 throw Error(body.error)
 }
 return body
}
async function transaction(command){
 const response=await api(command?'write':'read',command?{command}:{})
 if(response.seq<seq)return S
 me=response.me;staff=response.staff||[];audit=response.audit||[];seq=response.seq
 if(command?.sign===1)command.l=response.data.events.find(e=>e.id===command.id)?.l
 return response.data
}
