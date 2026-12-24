let me,staff=[],audit=[],seq=-1
const admin=()=>me.role==='Administrador'
const canWeigh=()=>admin()||me.role==='Estoque'
const allowed=i=>admin()||({Estoque:[1,2,3,4,5],Financeiro:[0,2,3,4,5],Vendedor:[2]}[me.role]||[]).includes(i)
const tabKey='santana.access.v4'
let tabSession='',cookieFailed=false
try{tabSession=sessionStorage.getItem(tabKey)||''}catch{}
function rememberTab(value=''){
 tabSession=value
 try{
  if(value)sessionStorage.setItem(tabKey,value)
  else sessionStorage.removeItem(tabKey)
 }catch{} // Se o armazenamento estiver bloqueado, a sessão fica só na memória.
}
async function api(action,fields={}){
 const credentials=action==='login'||action==='setup'
 const payload={...fields,action}
 if(credentials){payload.allowTab=true;payload.cookieFailed=cookieFailed}
 else if(tabSession)payload.tabSession=tabSession
 let res
 try{
 res=await fetch('/api/gestao',{method:'POST',cache:'no-store',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json','X-Santana':'1'},body:JSON.stringify(payload)})
 }catch{throw Error('Sem conexão. Confira o histórico antes de repetir uma operação.')}
 if(res.redirected||!res.headers.get('content-type')?.includes('application/json'))throw Error('Atualize a página para verificar seu acesso.')
 const body=await res.json()
 if(!res.ok){
 if(res.status===401){
  rememberTab()
  if(action==='read'&&!me){
   cookieFailed=true
   throw Error('O navegador não manteve a sessão. Clique em Entrar novamente para usar esta aba.')
  }
 }
 if(me&&[401,403].includes(res.status)&&action==='read')lock(body.error)
 throw Error(body.error)
 }
 if(credentials){
  rememberTab(body.tabSession)
  delete body.tabSession
 }else if(['logout','recover','password'].includes(action)||(action==='begin'&&!body.logged)){
  rememberTab()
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
