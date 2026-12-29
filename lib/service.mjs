import {change,balance} from './core.mjs'
import {timingSafeEqual} from 'node:crypto'
const operatorRole='Vendedor / Estoque'
const profile=role=>['Estoque','Vendedor'].includes(role)?operatorRole:role
const encoder=new TextEncoder()
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
const digest=async v=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(v)))
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
async function hash(password,salt=random()){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256)
 return salt+'.'+hex(bits)
}
class Issue extends Error{constructor(msg,status){super(msg);this.status=status}}
function need(ok,msg='Acesso não autorizado.',status=403){if(!ok)throw new Issue(msg,status)}
function clean(s,max=65,optional=false){
 need(typeof s==='string'&&s.length<=max&&(optional||s.trim()),'Preencha os campos corretamente.',400)
 return s.trim()
}
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v)
function calendar(value){
 need(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='0001-01-01'&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value),'Data inválida.',400)
 return value
}
function amount(cents){
 need(Number.isSafeInteger(cents)&&cents>0&&cents<=1e10,'Informe um valor positivo em reais.',400)
 return cents
}
function command(input,user,now){
 const admin=user.role==='Administrador'
 need(admin||profile(user.role)===operatorRole)
 need(input&&uuid(input.id),'Identificador inválido.',400)
 const {kind,id}=input
 const today=new Date(now-10800000).toISOString().slice(0,10)
 if(kind==='expenses'){
  need(admin)
  const date=calendar(input.date)
  need(date<=today&&['Mercadorias','Frete','Combustível','Pessoal','Aluguel','Energia','Outras despesas','Outras retiradas'].includes(input.category),'Confira a data e a categoria do pagamento.',400)
  return {kind,id,date,category:input.category,description:clean(input.description),amount:amount(input.amount),time:now,operator:user.name}
 }
 if(kind==='receipts'){
  need(!admin)
  return {kind,id,payer:clean(input.payer),amount:amount(input.amount),time:now,operator:user.name}
 }
 if(kind==='payments'){
  need(admin)
  const {sale,source,expected,unassigned}=input
  need(uuid(sale)&&Number.isSafeInteger(expected)||sale===null&&uuid(source),'Venda inválida.',400)
  if(source!==undefined)need(uuid(source)&&Number.isSafeInteger(unassigned),'Recebimento inválido.',400)
  return {kind,id,sale,amount:amount(input.amount),expected,time:now,operator:user.name,...(source?{source,unassigned}:{})}
 }
 if(kind==='costs'){
  need(admin)
  need(typeof input.l==='string'&&Number.isSafeInteger(input.cost)&&input.cost>=0&&input.cost<=10000000,'Custo inválido.',400)
  return {kind,id,l:input.l,cost:input.cost}
 }
 if(kind){
  need(admin||kind==='suppliers')
  const name=clean(input.name)
  if(kind==='suppliers')return {kind,id,name,city:clean(input.city),phone:clean(input.phone,65,true)}
  need(kind==='products'&&[input.min,input.price].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e10),'Produto inválido.',400)
  return {kind,id,name,category:clean(input.category),variant:clean(input.variant,65,true),min:input.min,price:input.price}
 }
 const {sign,p,f,l,reason=sign===1?'Compra':'Venda',batch}=input
 const cost=admin?input.cost:null
 need(admin||!Object.hasOwn(input,'cost'),'Custo reservado à administração.')
 need(Array.isArray(batch)&&batch.length>0&&batch.length<=100&&[1,-1].includes(sign),'Pesagem inválida.',400)
 need(sign===1?reason==='Compra':['Saída','Venda','Devolução ao fornecedor','Avaria','Vencimento'].includes(reason))
 need(admin||['Compra','Saída','Venda'].includes(reason),'Somente a administração pode registrar perdas e devoluções.')
 if(sign===1){
  need(uuid(p)&&uuid(f)&&(!admin||(Number.isSafeInteger(cost)&&cost>=0&&cost<=10000000)),'Confira o produto, o fornecedor e o custo.',400)
 }else{
  need(uuid(p)&&!l&&Number.isSafeInteger(input.unitPrice)&&input.unitPrice>0&&input.unitPrice<=10000000,'Informe o produto e o preço por quilo.',400)
 }
 let credit
 if(input.credit!==undefined){
  need(sign===-1&&reason==='Venda'&&input.credit,'Fiado só pode ser registrado em vendas.',400)
  const c=input.credit,date=calendar(c.date),due=c.due?calendar(c.due):''
  need(date<=today&&(!due||due>=date),'Confira a data da venda e o vencimento.',400)
  credit={customer:clean(c.customer),amount:amount(c.amount),date,due}
 }
 return {id,sign,...(credit?{credit}:{}),...(sign===1?{p,f,cost}:{p,unitPrice:input.unitPrice}),reason,time:now,operator:user.name,note:'',
 batch:batch.map(r=>{
 need(r&&uuid(r.cycle)&&r.mode===batch[0].mode,'Captura inválida.',400)
 return {cycle:r.cycle,mode:r.mode,status:r.status,gross:r.gross,tare:r.tare,time:now}
 })}
}
function view(s,role){
 if(role==='Administrador'){
  for(const f of s.suppliers)delete f.code
  for(const e of s.events)delete e.receiptCode
  return s
 }
 // Saldos por lote, sem enviar lançamentos ou identificadores de vendas.
 const lots=s.lots.map(({id,p,date,expiry})=>({id,p,date,expiry,g:balance(s,id)})).filter(l=>l.g>0)
 return {
  products:s.products.map(({id,name,variant,category,min})=>({id,name,variant,category,min})),
  lots,events:lots.map(({id,g})=>({l:id,g,sign:1}))
 }
}
export async function handle(req,db,owner){
 let cookie=''
 function reply(body,status=200){
 const headers={'cache-control':'private, no-store','X-Content-Type-Options':'nosniff'}
 if(body.probe) {
  delete body.probe
  headers['set-cookie']='__Host-sg-check=1; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=600'
 }
 if(cookie)headers['set-cookie']='__Host-santana='+cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/'
 return Response.json(body,{status,headers})
 }
 try{
 need(db&&owner,'Banco ou proprietário não configurado.',503)

 need(req.method==='POST'&&req.headers.get('x-santana')==='1'&&req.headers.get('content-type')==='application/json'&&(!req.headers.get('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin'))
 const raw=await req.text()
 need(raw.length<50000,'Operação muito grande.',413)
 let b;try{b=JSON.parse(raw)}catch{throw new Issue('Requisição inválida.',400)}
 need(b&&typeof b.action==='string')
 const now=Date.now(),action=b.action
 const sql=(q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q)
 const cookies=req.headers.get('cookie')||''
 const browserToken=cookies.match(/(?:^|;\s*)__Host-santana=([a-f0-9]{64})(?:;|$)/)?.[1]
 const tabToken=typeof b.tabSession==='string'&&/^[a-f0-9]{64}$/.test(b.tabSession)?b.tabSession:null
 // Novo domínio de sessão: as credenciais da versão privada não são reaproveitadas.
 const sessionKey=value=>digest('gestao-v5:'+value)
 const token=await sessionKey(tabToken||browserToken||'')
 const supportsCookie=/(?:^|;\s*)__Host-sg-check=1(?:;|$)/.test(cookies)
 const session=tabToken||browserToken?await sql('SELECT f.* FROM sessions s JOIN staff f ON s.email=f.email WHERE s.token=? AND s.expires>? AND f.active=1 AND f.version=s.version AND f.password IS NOT NULL',token,now).first():null
 if(action==='begin')return reply({probe:!session,logged:!!session})
 if(action==='logout'){
  if(session)await db.batch([sql('DELETE FROM sessions WHERE token=?',token),sql("INSERT INTO audit(stamp,actor,action,target) VALUES(?,?,'Saída',?)",now,session.email,session.email)])
  cookie='; Max-Age=0';return reply({ok:true})
 }
 let u=session
 if(action==='setup'){
  need(typeof b.invite==='string'&&/^[a-f0-9]{64}$/.test(b.invite),'Use o link enviado pelo administrador.',403)
  u=await sql("SELECT * FROM staff WHERE invite=? AND invite_expires>? AND active=1 AND password IS NULL",await digest(b.invite),now).first()
  need(u&&u.email!==owner.trim().toLowerCase(),'Convite inválido, expirado ou já utilizado.',403)
 }else if(action==='login'||action==='recover'){
  const username=clean(b.username,32).toLowerCase()
  u=await sql('SELECT * FROM staff WHERE username=? AND password IS NOT NULL AND active=1',username).first()
  if(!u){
   if(action==='login')await hash('login indisponível')
   throw new Issue(action==='login'?'Login ou senha incorretos.':'Login ou código de recuperação inválido.',400)
  }
 }
 need(u,'Sessão encerrada. Entre novamente.',401)
 need(['Administrador',operatorRole].includes(profile(u.role)),'Perfil desativado. Procure o administrador.')
 const email=u.email,uid=u.uid||crypto.randomUUID()
 const log=(a,target=email)=>sql('INSERT INTO audit(stamp,actor,action,target) VALUES(?,?,?,?)',now,email,a,target)
 const admin=u.role==='Administrador'
 const primary=admin&&email===owner.trim().toLowerCase()

 const auth='SELECT 1 FROM sessions s JOIN staff f ON s.email=f.email WHERE s.token=? AND s.email=? AND s.expires>? AND f.active=1 AND f.version=s.version AND f.uid=? AND f.version=?'
 const args=[token,email,now,uid,u.version]
 const valid=!!session
 if(['login','setup','recover','password'].includes(action)){
  const setup=action==='setup',reset=action==='recover',update=action==='password'
  if(update)need(valid,'Entre novamente.',401)
  need(setup===!u.password,'Atualize a página e tente novamente.',409)
  const username=update?u.username:clean(b.username,32).toLowerCase()
  need(typeof username==='string'&&/^[a-z0-9._-]{3,32}$/.test(username),'Use de 3 a 32 letras sem acentos, números, ponto, traço ou sublinhado.',400)
  need(typeof b.password==='string'&&b.password.length<=128&&Array.from(b.password.trim()).length>=9,'Use pelo menos 9 caracteres.',400)
  const attempt=await sql('UPDATE staff SET attempts=CASE WHEN until<=? THEN 1 ELSE attempts+1 END, until=CASE WHEN until<=? THEN ? ELSE until END WHERE email=? AND version=? AND active=1 AND (until<=? OR attempts<5) RETURNING attempts',now,now,now+900000,email,u.version,now).first()
  need(attempt,'Limite de tentativas. Aguarde 15 minutos.',429)
  const equal=(x,y)=>!!y&&x.length===y.length&&timingSafeEqual(encoder.encode(x),encoder.encode(y))
  if(!setup){
   let match=false
   if(reset){
    const code=clean(b.code,100).replace(/[- ]/g,'').toLowerCase()
    match=equal(await digest(code),u.recovery)
   }else{
    const current=update?b.current:b.password
    need(typeof current==='string'&&current.length<=128,'Informe a senha atual.',400)
    match=equal(await hash(current,u.password.split('.')[0]),u.password)
   }
   if(!match||(u.username&&username!==u.username)){
    await log(reset?'Recuperação recusada':'Acesso recusado').run()
    throw new Issue(reset?'Login ou código de recuperação inválido.':'Login ou senha incorretos.',400)
   }
  }
  const reissue=setup||reset||update||!u.username
  const code=reissue?random().slice(0,32):null
  const pass=setup||reset||update?await hash(b.password):u.password
  const recovery=reissue?await digest(code):u.recovery
  const event=setup?'Criou login e senha':reset?'Recuperou a senha':update?'Alterou senha':'Entrada'
  const nextVersion=u.version+Number(reissue)
  const t=random(),key=await sessionKey(t)
  const ops=[
   sql('UPDATE OR IGNORE staff SET uid=?,username=?,password=?,recovery=?,invite=NULL,invite_expires=NULL,version=?,attempts=0,until=0 WHERE email=? AND version=? AND active=1 AND password IS ? AND (uid IS NULL OR uid=?)'+(setup?' AND invite=? AND invite_expires>?':'')+(update?' AND EXISTS ('+auth+')':''),uid,username,pass,recovery,nextVersion,email,u.version,u.password,uid,...(setup?[u.invite,now]:[]),...(update?args:[])),
   sql('INSERT INTO audit(stamp,actor,action,target) SELECT ?,?,?,? WHERE changes()=1',now,email,event,email)
  ]
  if(!reset&&!update)ops.push(sql('INSERT INTO sessions(token,email,version,expires) SELECT ?,email,version,? FROM staff WHERE email=? AND uid=? AND active=1 AND version=? AND password=? AND username=? AND recovery=?',key,now+28800000,email,uid,nextVersion,pass,username,recovery))
  ops.push(sql('DELETE FROM sessions WHERE expires<=? OR (email=? AND version<?)',now,email,nextVersion))
  const result=await db.batch(ops)
  need(result[0].meta.changes,'Login indisponível ou cadastro alterado. Confira e tente novamente.',409)
  if(reset||update){
   cookie='; Max-Age=0'
   return reply({ok:true,code})
  }
  need(result[2].meta.changes===1,'A sessão não foi criada. Tente novamente.',409)
  if(b.allowTab===true&&(!supportsCookie||b.cookieFailed===true)){
   cookie='; Max-Age=0'
   return reply({ok:true,code,tabSession:t})
  }
  cookie=t+'; Max-Age=28800'
  return reply({ok:true,code})
 }
 need(valid,'Sessão encerrada. Entre novamente.',401)
 if(action==='staff'){
 need(admin)
 const target=clean(b.email,160).toLowerCase()
 need(target!==email&&target!==owner.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target),'E-mail inválido ou protegido.',400)
 if(b.task==='delete'){
  need(b.confirmDelete===true&&Number.isSafeInteger(b.version)&&(b.uid===null||uuid(b.uid)),'Confirme a exclusão da conta bloqueada.',400)
  // O identificador e a versão impedem que uma tela antiga exclua uma conta recriada ou reativada.
  const eligible='email=? AND uid IS ? AND version=? AND active=0 AND (role<>? OR ?=1) AND EXISTS ('+auth+')'
  const values=[target,b.uid,b.version,'Administrador',Number(primary),...args]
  const archive='historico:'+crypto.randomUUID()
  const result=await db.batch([
   // O histórico exige uma referência válida. Preserve apenas uma chave interna sem acesso.
   sql("INSERT INTO staff(email,name,role,active) SELECT ?,'Funcionário excluído','Excluído',0 FROM staff WHERE "+eligible+" AND EXISTS (SELECT 1 FROM ledger WHERE email=?)",archive,...values,target),
   sql('UPDATE ledger SET email=? WHERE email=? AND EXISTS (SELECT 1 FROM staff WHERE email=?)',archive,target,archive),
   sql('DELETE FROM sessions WHERE email IN (SELECT email FROM staff WHERE '+eligible+')',...values),
   sql('DELETE FROM staff WHERE '+eligible,...values),
   sql("INSERT INTO audit(stamp,actor,action,target) SELECT ?,?,'Excluiu funcionário',? WHERE changes()=1",now,email,target)
  ])
  need(result[3].meta.changes===1,'Conta indisponível ou alterada. Atualize a equipe e confira se o acesso está bloqueado.',409)
  return reply({ok:true})
 }
 const grant=primary&&b.role==='Administrador'
 if(grant&&['role','create'].includes(b.task))need(b.confirmAdmin===true,'Confirme o acesso de administrador.')
 const limitAdmin=grant&&['create','role'].includes(b.task)?" AND (SELECT COUNT(*) FROM staff WHERE role='Administrador' AND email<>?)<2":''
 const limitArgs=limitAdmin?[target]:[]
 const invite=['create','reset'].includes(b.task)?random():null
 const inviteHash=invite?await digest(invite):null
 const deadline=invite?now+86400000:null
 let op,label
 if(b.task==='create'){
  need(grant||b.role===operatorRole)
  op=sql('INSERT OR IGNORE INTO staff(email,uid,name,role,invite,invite_expires) SELECT ?,?,?,?,?,? WHERE EXISTS ('+auth+')'+limitAdmin,target,crypto.randomUUID(),clean(b.name),b.role,inviteHash,deadline,...args,...limitArgs)
  label='Cadastrou • '+b.role
 }else{
  const edits={reset:'password=NULL,recovery=NULL,username=NULL,attempts=0,until=0,invite=?,invite_expires=?',block:'active=0,invite=NULL,invite_expires=NULL',enable:'active=1',role:'role=?'}
  need(typeof b.task==='string'&&Object.hasOwn(edits,b.task)&&(grant||b.role===operatorRole))
  const params=b.task==='reset'?[inviteHash,deadline]:b.task==='role'?[b.role]:[]
  op=sql('UPDATE staff SET version=version+1,'+edits[b.task]+' WHERE email=? AND (role<>? OR ?=1) '+(invite?'AND active=1 ':'')+'AND EXISTS ('+auth+')'+limitAdmin,...params,target,'Administrador',Number(primary),...args,...limitArgs)
  label={reset:'Gerou novo convite',block:'Bloqueou',enable:'Reativou',role:'Perfil • '+b.role}[b.task]
 }
 const res=await db.batch([op,sql('INSERT INTO audit(stamp,actor,action,target) SELECT ?,?,?,? WHERE changes()=1',now,email,label,target)])
 need(res[0].meta.changes,limitAdmin?'Cadastro indisponível ou limite de dois administradores atingido.':'Cadastro já existente ou conta indisponível.',409)
 return reply({ok:true,invite,deadline})

 }
 need(['read','write','findSupplier'].includes(action))
 const cmd=action==='write'?command(b.command,u,now):null
 for(let retry=0;retry<4;retry++){
 const rows=(await sql('SELECT payload FROM ledger ORDER BY seq').all()).results
 const s={products:[],suppliers:[],lots:[],events:[],payments:[],receipts:[],expenses:[]}
 for(const row of rows){
 const {kind,item,lot}=JSON.parse(row.payload)
 if(kind==='costs'){
  s.lots.find(v=>v.id===item.l).cost=item.cost
 }else{s[kind].push(item);if(lot)s.lots.push(lot)}
 }
 if(action==='findSupplier'){
  const normalize=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  const query=normalize(clean(b.query))
  need(query.length>0,'Digite o nome do fornecedor.',400)
  const names=s.suppliers.filter(f=>normalize(f.name).includes(query))
   .sort((a,b)=>Number(normalize(b.name)===query)-Number(normalize(a.name)===query)||a.name.localeCompare(b.name,'pt-BR'))
   .slice(0,8).map(({id,name})=>({id,name}))
  need(await sql(auth,...args).first(),'Sessão encerrada.',401)
  return reply({names})
 }
 if(cmd){
 if(cmd.kind==='expenses'){
  need(!s.expenses.some(x=>x.id===cmd.id),'Pagamento já registrado.',409)
  s.expenses.push(cmd)
 }else if(cmd.kind==='receipts'){
  need(!s.receipts.some(r=>r.id===cmd.id),'Recebimento já registrado.',409)
  s.receipts.push(cmd)
 }else if(cmd.kind==='payments'){
  if(cmd.source){
   const receipt=s.receipts.find(r=>r.id===cmd.source)
   need(receipt,'Recebimento não encontrado.',409)
   const available=receipt.amount-s.payments.reduce((n,r)=>n+(r.source===cmd.source?r.amount:0),0)
   need(available===cmd.unassigned&&cmd.amount<=available,'Recebimento atualizado. Confira o valor disponível.',409)
  }
  if(cmd.sale){
   const sale=s.events.find(e=>e.id===cmd.sale&&e.credit)
   need(sale,'Venda fiada não encontrada.',409)
   const paid=s.payments.reduce((v,r)=>r.sale===cmd.sale?v+r.amount:v,0)
   const remaining=sale.credit.amount-paid
   need(remaining===cmd.expected&&remaining>0,'Saldo atualizado. Confira os recebimentos antes de continuar.',409)
   need(cmd.amount<=remaining,'O valor supera o saldo em aberto.',400)
  }
  s.payments.push(cmd)
 }else if(cmd.kind==='costs'){
  const lot=s.lots.find(v=>v.id===cmd.l)
  need(lot&&lot.cost===null,'Lote inexistente ou custo já informado.',409)
  lot.cost=cmd.cost
 }else{
  const attempt={...cmd}
  if(cmd.kind==='suppliers'){
   need(!s.suppliers.some(f=>f.id===cmd.id),'Não foi possível cadastrar. Confira com o administrador.',409)
   if(!admin)need(!s.suppliers.some(f=>f.name.toLowerCase()===cmd.name.toLowerCase()),'Não foi possível cadastrar. Confira com o administrador.',409)
  }
  try{change(s,attempt)}catch(e){throw new Issue(e.message,409)}
 }
 const kind=cmd.kind||'events',payload=JSON.stringify({kind,item:kind==='costs'?cmd:s[kind].at(-1),lot:cmd.sign===1?s.lots.at(-1):undefined})
 const res=await sql('INSERT OR IGNORE INTO ledger(seq,id,email,stamp,payload) SELECT ?,?,?,?,? WHERE (SELECT COALESCE(MAX(seq),0) FROM ledger)=? AND EXISTS ('+auth+')',rows.length+1,cmd.id,email,now,payload,rows.length,...args).run()
 if(!res.meta.changes)continue
 }
 const extra=admin?{staff:(await sql('SELECT email,uid,version,name,role,active,password IS NOT NULL AS ready FROM staff WHERE role<>? ORDER BY name','Excluído').all()).results.map(row=>({...row,role:profile(row.role),owner:row.email===owner.trim().toLowerCase()})),audit:(await sql('SELECT * FROM audit ORDER BY seq DESC LIMIT 50').all()).results}:{}
 need(await sql(auth,...args).first(),'Sessão encerrada.',401)
 return reply({data:view(s,u.role),me:{email,primary,username:u.username,name:u.name,role:profile(u.role)},...(cmd?.sign===1?{entryLot:s.lots.at(-1).id}:{}),seq:rows.length+Number(!!cmd),...extra})
 }
 throw new Issue('Registro duplicado ou estoque alterado. Atualize e confira o histórico.',409)
 }catch(e){return reply({error:e instanceof Issue?e.message:'Não foi possível concluir. Confira o histórico antes de repetir.'},e instanceof Issue?e.status:500)}
}
