import test from 'node:test'
import {pbkdf2Sync,createHash} from 'node:crypto'
import a from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {handle} from './lib/service.mjs'
import {balance} from './lib/core.mjs'
const unified='Vendedor / Estoque'
const admin='owner@example.invalid',pwd=crypto.randomUUID(),uuid=()=>crypto.randomUUID()
function database(){
 // Emula a conta proprietária já existente da versão privada, sem mecanismo de cadastro público.

 const db=new DatabaseSync(':memory:')
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'))
 const salt=uuid(),pass=salt+'.'+pbkdf2Sync(pwd,salt,100000,32,'sha256').toString('hex')
 db.prepare('INSERT INTO staff(email,uid,name,role,username,password,recovery) VALUES(?,?,?,?,?,?,?)').run(admin,uuid(),'Proprietário','Administrador','owner',pass,createHash('sha256').update(uuid()).digest('hex'))
 return {prepare(q){
 const p=db.prepare(q)
 let args=[]
 return {bind(...values){args=values;return this},first(){return p.get(...args)??null},run(){return {meta:p.run(...args)}},all(){return {results:p.all(...args)}}}
 },batch(list){db.exec('BEGIN');try{const r=list.map(x=>x.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}
}
function client(db,email){
 let cookie=''
 return async(action,fields={},status=200)=>{
 const r=await handle(new Request('https://example.invalid/api/gestao',{method:'POST',headers:{cookie,'content-type':'application/json','x-santana':'1'},body:JSON.stringify({action,username:email?.split('@')[0],...fields})}),db,admin)
 const v=await r.json()
 a.equal(r.status,status,action+' '+(v.error||''))
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return v
 }
}
async function init(){
 const db=database(),owner=client(db,admin)
 a.equal((await owner('begin')).logged,false)
 await owner('login',{password:pwd})
 return {db,owner,async add(role){
 const email=role.toLowerCase()+'@example.invalid',user=client(db,email)
 const {invite}=await owner('staff',{task:'create',email,role:unified,name:role})
 await user('setup',{password:pwd,invite})
 return user
 }}
}
test('acesso individual, senha pessoal, bloqueio de palpites e saída',async()=>{
 const {db,owner}=await init()
 const guest=client(db,null)
 a.deepEqual(await guest('begin'),{logged:false})
 for(const action of ['read','write','staff','password'])await guest(action,{email:admin,role:'Administrador'},401)
 await guest('setup',{username:'owner',password:pwd},403)
 await guest('login',{username:'inexistente',password:pwd},400)
 await owner('logout');await owner('read',{},401)
 await owner('login',{password:pwd});await owner('password',{current:pwd,password:pwd+'a'})
 await owner('read',{},401)
 for(let i=0;i<5;i++)await owner('login',{password:pwd},400)
 await owner('login',{password:pwd},429)
})
test('perfis e revogação em duas sessões, redefinição e auditoria',async()=>{
 const {db,owner,add}=await init()
 const first=await add('Estoque'),email='Estoque@example.invalid'.toLowerCase(),second=client(db,email)
 await second('login',{password:pwd})
 await first('staff',{task:'create'},403)
 await owner('staff',{email,task:'role',role:unified})
 await first('read',{},401);await second('read',{},401)
 await first('login',{password:pwd})
 await first('write',{command:{kind:'products',id:uuid()}},403)
 await owner('staff',{email,task:'block',role:unified})
 await first('read',{},401)
 await owner('staff',{email,task:'enable',role:unified})
 await first('read',{},401)
 const replacement=await owner('staff',{email,task:'reset',role:unified})
 a.equal((await first('begin')).logged,false)
 await first('setup',{password:pwd+'1',invite:replacement.invite})
 a.ok((await owner('read')).audit.some(x=>x.action==='Bloqueou'))
})
test('estoque compartilhado, dados filtrados, duplicidade e concorrência',async()=>{
 const {owner,add}=await init()
 const op=await add('Estoque'),seller=await add('Vendedor')
 const p=uuid(),f=uuid(),product={id:p,kind:'products',name:'Muçarela',category:'Queijo',variant:'',min:0,price:4000}
 await op('write',{command:product},403)
 await owner('write',{command:product})
 await owner('write',{command:{id:f,kind:'suppliers',name:'Fazenda',phone:'1234',city:'Cidade'}})
 const weight=gross=>[{gross,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]
 const cmd={id:uuid(),sign:1,reason:'Compra',p,f,batch:weight(120000),cost:2500,note:'',operator:'Falso'}
 await op('write',{command:cmd},403)
 delete cmd.cost
 await op('write',{command:cmd});await op('write',{command:cmd},409)
 const st=await owner('read'),l=st.data.lots[0].id
 a.equal(st.data.events[0].operator,'Estoque')
 a.equal((await op('read')).data.lots[0].cost,undefined)
 a.equal(st.data.lots[0].cost,null)
 const cost={kind:'costs',id:uuid(),l,cost:2500}
 await op('write',{command:cost},403)
 await owner('write',{command:cost})
 await owner('write',{command:{...cost,id:uuid()}},409)
 a.equal((await owner('read')).data.lots[0].cost,2500)
 a.equal((await seller('read')).data.lots[0].cost,undefined)
 a.equal((await seller('read')).data.suppliers,undefined)
 a.equal(st.data.suppliers[0].name,'Fazenda')
 const out=()=>({id:uuid(),sign:-1,p,unitPrice:3500,reason:'Venda',batch:weight(80000),note:''})
 await op('write',{command:{...out(),reason:'Avaria'}},403)
 const results=await Promise.allSettled([owner('write',{command:out()}),op('write',{command:out()})])
 a.equal(results.filter(x=>x.status==='fulfilled').length,1)
 a.equal(balance((await seller('read')).data,l),40000)
 await op('write',{command:out()},409)
})
test('login próprio, senha de nove caracteres e recuperação de uso único',async()=>{
 const {db,owner:boss}=await init()
 const email='example@example.invalid',owner=client(db,email),another=client(db,email)
 const {invite}=await boss('staff',{task:'create',email,name:'Teste',role:unified})
 await owner('begin')
 const username='Meu.Login',password=uuid().slice(0,9)
 await owner('setup',{invite,username,password:password.slice(0,8)},400)
 const {code}=await owner('setup',{invite,username,password})
 a.equal(code.length,32)
 a.equal((await owner('read')).me.username,'meu.login')
 await another('login',{username:'outra',password},400)
 await another('login',{username,password})
 await owner('password',{current:'invalida',password:pwd},400)
 await owner('recover',{username,code:'invalido',password:pwd},400)
 const result=await owner('recover',{username,code:code.match(/.{4}/g).join('-'),password:pwd})
 a.notEqual(result.code,code)
 await another('read',{},401)
 await owner('recover',{username,code,password},400)
 await owner('login',{username,password},400)
 await owner('login',{username,password:pwd})
 const data=await owner('read')
 a.ok(!JSON.stringify(data).includes(result.code))
 a.ok(!JSON.stringify(data).includes(pwd))
})
test('convites exclusivos, temporários e de uso único, sem criação de proprietário',async()=>{
 const {owner,db}=await init(),email='teste@example.invalid',user=client(db,email)
 const fields={task:'create',email,role:unified,name:'Teste'}
 await owner('staff',{...fields,role:'Administrador'},403)
 const original=await owner('staff',fields)
 const setup=invite=>({password:pwd,invite})
 db.prepare('UPDATE staff SET invite_expires=0 WHERE email=?').bind(email).run()
 await user('setup',setup(original.invite),403)
 const fresh=await owner('staff',{...fields,task:'reset'})
 await user('setup',setup(original.invite),403)
 await user('setup',setup(fresh.invite))
 await user('setup',setup(fresh.invite),403)
 a.equal((await user('read')).me.role,unified)
 a.equal(JSON.stringify(await owner('read')).includes(fresh.invite),false)
 await owner('staff',{...fields,task:'reset'})
 await user('read',{},401)
 await user('login',{password:pwd},400)
})
test('login exclusivo por conta e recuperação bloqueada após suspensão',async()=>{
 const {db,owner}=await init(),email='novo@example.invalid',user=client(db,email)
 const {invite}=await owner('staff',{task:'create',email,role:unified,name:'Teste'})
 await user('setup',{username:'OWNER',password:pwd,invite},409)
 const {code}=await user('setup',{password:pwd,invite})
 await owner('staff',{task:'block',email,role:unified})
 await user('recover',{code,password:uuid()},400)
})

import {runInNewContext} from 'node:vm'
// Executa o mesmo cliente que a página usa, com um transporte que pode descartar cookies.
function browserClient(db,mode){
 const jar=new Map(),storage=new Map()
 const sessionStorage={
  getItem:k=>storage.get(k),
  setItem(k,v){if(mode==='memory')throw Error('bloqueado');storage.set(k,v)},
  removeItem:k=>storage.delete(k)
 }
 const fetch=async(path,options)=>{
  const headers=new Headers(options.headers)
  headers.set('cookie',[...jar].map(([k,v])=>k+'='+v).join('; '))
  const req=new Request('https://example.invalid'+path,{...options,headers})
  const response=await handle(req,db,admin)
  const set=response.headers.get('set-cookie')
  if(set&&(mode==='cookies'||(mode==='probe'&&set.startsWith('__Host-sg-check=')))){
   const [k,v]=set.split(';')[0].split('=')
   if(v)jar.set(k,v);else jar.delete(k)
  }
  return response
 }
 return {storage,reload:()=>runInNewContext(readFileSync('public/storage.js','utf8')+'\n;({api,transaction})',{fetch,sessionStorage,lock:()=>{}})}
}
for(const mode of ['cookies','blocked','memory','probe']){
 test('login e abertura do painel com transporte '+mode,async()=>{
  const {db}=await init()
  const browser=browserClient(db,mode)
  let app=browser.reload()
  a.equal((await app.api('begin')).logged,false)
  const login=()=>app.api('login',{username:'owner',password:pwd})
  await login()
  if(mode==='probe'){
   await a.rejects(app.transaction(),/navegador/)
   await login()
  }
  a.ok((await app.transaction()).events)
  a.equal(browser.storage.size,0)
  if(mode==='cookies'){
   app=browser.reload()
   a.equal((await app.api('begin')).logged,true)
   a.ok((await app.transaction()).products)
  }
  if(mode!=='cookies')a.equal((await browser.reload().api('begin')).logged,false)
  await app.api('logout')
  a.equal(browser.storage.size,0)
  a.equal((await app.api('begin')).logged,false)

 })
}
test('primeiro acesso sem cookies e revogação após recuperação',async()=>{
 const {db,owner}=await init(),app=browserClient(db,'blocked').reload()
 const {invite}=await owner('staff',{task:'create',email:'op@example.invalid',role:unified,name:'Teste'})
 await app.api('begin')
 const {code}=await app.api('setup',{username:'teste',password:pwd,invite})
 a.ok((await app.transaction()).events)
 await client(db,admin)('recover',{username:'teste',code,password:uuid()})
 await a.rejects(app.transaction(),/Sessão encerrada/)
})
test('duas ativações simultâneas só criam uma sessão e o perfil é o autorizado',async()=>{
 const {db,owner}=await init()
 const email='ativacao@example.invalid'
 const {invite}=await owner('staff',{task:'create',name:'Teste',role:unified,email})
 const accounts=[client(db,email),client(db,email)]
 const results=await Promise.allSettled(accounts.map((request,i)=>request('setup',{invite,username:'teste'+i,password:uuid(),role:'Administrador'})))
 a.equal(results.filter(r=>r.status==='fulfilled').length,1)
 a.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE email=?').bind(email).first().n,1)
 const winner=accounts[results.findIndex(r=>r.status==='fulfilled')]
 a.equal((await winner('read')).me.role,unified)
 await winner('staff',{task:'create'},403)
})
test('sessões antigas, ausentes e expiradas não liberam os dados',async()=>{
 const {db,owner}=await init()
 const token=uuid().replaceAll('-','').repeat(2)
 db.prepare('INSERT INTO sessions(token,email,version,expires) VALUES(?,?,0,?)').bind(createHash('sha256').update(token).digest('hex'),admin,Date.now()+10000).run()
 await client(db,null)('read',{tabSession:token},401)
 db.prepare('UPDATE sessions SET expires=0').run()
 await owner('read',{},401)
 await owner('staff',{task:'create'},401)
})
test('segundo administrador, custos e saída automática em dois lotes',async()=>{
 const {db,owner,add}=await init(),email='segundo@example.invalid',second=client(db,email)
 const request={task:'create',email,role:'Administrador',name:'Segundo',confirmAdmin:true}
 const {invite}=await owner('staff',request)
 await second('setup',{invite,password:pwd})
 a.equal((await second('read')).me.primary,false)
 await second('staff',{...request,email:'terceiro@example.invalid'},403)
 await second('staff',{...request,email:admin,task:'block'},400)
 const op=await add('Estoque'),p=uuid(),f=uuid()
 await second('write',{command:{id:p,kind:'products',name:'Queijo',category:'Queijo',variant:'',min:0,price:0}})
 await second('write',{command:{id:f,kind:'suppliers',name:'Fazenda',phone:'',city:'Cidade'}})
 const move=(sign,gross)=>({id:uuid(),sign,p,f,batch:[{gross,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]})
 for(let i=0;i<2;i++)await second('write',{command:{...move(1,500),cost:3000}})
 a.equal((await owner('read')).data.lots[0].cost,3000)
 a.equal((await op('read')).data.events[0].cost,undefined)
 const command={...move(-1,900),unitPrice:3500}
 await op('write',{command})
 await op('write',{command},409)
 const s=(await second('read')).data
 a.deepEqual(s.events.at(-1).allocations.map(x=>x.g),[500,400])
 a.equal(balance(s,s.lots[1].id),100)
 await op('write',{command:{...move(-1,200),unitPrice:3500}},409)
 await owner('staff',{...request,task:'block'})
 await second('read',{},401)
})
test('fiado e baixa atômicos, recebimentos parciais, quitação e privacidade',async()=>{
 const {owner,add}=await init(),op=await add('Estoque'),seller=await add('Vendedor')
 const p=uuid(),f=uuid()
 const write=(command,status=200)=>owner('write',{command},status)
 await write({id:p,kind:'products',name:'Queijo',category:'Queijo',variant:'',min:0,price:0})
 await write({id:f,kind:'suppliers',name:'Fazenda',phone:'',city:'Cidade'})
 const move=(sign,gross)=>({id:uuid(),sign,p,f,batch:[{gross,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]})
 await write({...move(1,5000),cost:1500})
 const credit={customer:'Cliente Teste',amount:8999,date:'2026-01-01',due:'2026-01-10'}
 const sale={...move(-1,2000),unitPrice:4500,reason:'Venda',credit}
 for(const invalid of [{customer:'  '},{amount:0},{amount:1.2},{date:'2026-02-30'},{due:'2025-12-31'},{date:'2999-01-01'}]){
  await write({...sale,credit:{...credit,...invalid}},400)
 }
 await write({...sale,sign:1,reason:'Compra',cost:100},400)
 await write({...sale,...move(-1,6000)},409)
 a.equal((await owner('read')).data.events.length,1)
 await op('write',{command:sale})
 await write(sale,409)
 const payment={id:uuid(),kind:'payments',amount:3999,expected:8999,sale:sale.id}
 await op('write',{command:payment},403)
 await write({...payment,amount:9000},400)
 await write({...payment,amount:-1},400)
 const results=await Promise.allSettled([write(payment),write({...payment,id:uuid()})])
 a.equal(results.filter(r=>r.status==='fulfilled').length,1)
 await write(payment,409)
 const rest={...payment,id:uuid(),amount:5000,expected:5000}
 await write(rest)
 await write({...rest,id:uuid()},409)
 const s=(await owner('read')).data
 a.deepEqual(s.events[1].credit,credit)
 a.deepEqual(s.payments.map(r=>r.amount),[3999,5000])
 a.equal(balance(s),3000)
 for(const user of [op,seller]){
  const {data}=await user('read')
  a.equal(data.payments,undefined)
  a.ok(!JSON.stringify(data).includes(credit.customer))
 }
})
test('excluir exige bloqueio atual e confirmação, preserva estoque e permite novo convite',async()=>{
 const {db,owner,add}=await init()
 const op=await add('Estoque'),email='estoque@example.invalid',role=unified
 const p=uuid(),f=uuid()
 await owner('write',{command:{id:p,kind:'products',name:'Queijo',category:'Queijo',variant:'',min:0,price:0}})
 await owner('write',{command:{id:f,kind:'suppliers',name:'Fazenda',phone:'',city:'Cidade'}})
 await op('write',{command:{id:uuid(),sign:1,p,f,batch:[{gross:500,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]}})
 const request=async()=>{
  const {uid,version}=(await owner('read')).staff.find(u=>u.email===email)
  return {task:'delete',email,uid,version,confirmDelete:true}
 }
 const edit=task=>owner('staff',{task,email,role})
 await owner('staff',await request(),409)
 await op('staff',await request(),403)
 await edit('block')
 const stale=await request()
 await owner('staff',{...stale,confirmDelete:false},400)
 await edit('enable')
 await owner('staff',stale,409)
 await edit('block')
 await owner('staff',stale,409)
 const remove=await request()
 await owner('staff',remove)
 await owner('staff',remove,409)
 const after=await owner('read')
 a.equal(after.staff.length,1)
 a.equal(after.audit.filter(r=>r.action==='Excluiu funcionário'&&r.target===email).length,1)
 a.equal(balance(after.data),500)
 a.equal(after.data.events[0].operator,'Estoque')
 a.equal(db.prepare('SELECT * FROM sessions WHERE email=?').bind(email).first(),null)
 a.equal(db.prepare('SELECT * FROM staff WHERE email=?').bind(email).first(),null)
 a.deepEqual(db.prepare('PRAGMA foreign_key_check').bind().all().results,[])
 await add('Estoque')
 await op('read',{},401)
 await edit('block')
 await owner('staff',stale,409)
 await owner('staff',await request())
})
test('proprietário protegido e administrador secundário sem poder de excluir outro administrador',async()=>{
 const {db,owner}=await init()
 const create=async name=>{
  const email=name+'@example.invalid',user=client(db,email)
  const {invite}=await owner('staff',{task:'create',email,role:'Administrador',name,confirmAdmin:true})
  await user('setup',{invite,password:pwd})
  return user
 }
 const second=await create('segundo')
 await owner('staff',{task:'create',email:'terceiro@example.invalid',role:'Administrador',name:'Terceiro',confirmAdmin:true},409)
 // Simula um terceiro administrador legado para testar a proteção.
 db.prepare('INSERT INTO staff(email,uid,name,role) VALUES(?,?,?,?)').bind('terceiro@example.invalid',uuid(),'Terceiro','Administrador').run()
 const email='terceiro@example.invalid'
 await owner('staff',{task:'block',email,role:'Administrador'})
 const {uid,version}=(await owner('read')).staff.find(u=>u.email===email)
 const remove={task:'delete',uid,version,email,confirmDelete:true,role:unified}
 await second('staff',{...remove,email:admin},400)
 await second('staff',remove,409)
 await owner('staff',remove)
})
test('perfil unificado, limites administrativos e contas antigas',async()=>{
 const {db,owner,add}=await init()
 const op=await add('Estoque'),email='estoque@example.invalid'
 for(const role of ['Estoque','Vendedor','Financeiro']){
  await owner('staff',{task:'create',role,name:'Teste',email:'teste@example.invalid'},403)
  db.prepare('UPDATE staff SET role=? WHERE email=?').bind(role,email).run()
  if(role==='Financeiro')await op('read',{},403)
  else a.equal((await op('read')).me.role,unified)
 }
 await owner('staff',{task:'role',role:unified,email})
 await owner('staff',{task:'create',name:'Segundo',email:'segundo@example.invalid',role:'Administrador',confirmAdmin:true})
 await owner('staff',{task:'role',email,role:'Administrador',confirmAdmin:true},409)
})
test('funcionário registra dinheiro sem consultar dívidas e administrador confere sem duplicar',async()=>{
 const {owner,add}=await init(),op=await add('Estoque'),p=uuid(),f=uuid()
 await owner('write',{command:{id:p,kind:'products',name:'Queijo',category:'Queijo',variant:'',min:0,price:4999}})
 const {data}=await op('write',{command:{id:f,kind:'suppliers',name:'Fazenda',phone:'1234',city:'Cidade'}})
 a.equal(data.suppliers,undefined)
 const move=sign=>({id:uuid(),sign,p,f,batch:[{gross:200,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]})
 const entry=await op('write',{command:{...move(1),batch:[{...move(1).batch[0],gross:500}]}})
 a.equal(entry.entryLot,entry.data.lots[0].id)
 a.equal(entry.data.lots[0].f,undefined)
 await op('write',{command:{...move(1),f:undefined}},400)
 const sale={...move(-1),unitPrice:45000,reason:'Venda',credit:{customer:'Cliente privado',amount:9000,date:'2026-01-01'}}
 const created=await op('write',{command:sale})
 a.equal(created.receiptCode,undefined)
 a.equal((await owner('read')).data.events.at(-1).receiptCode,undefined)
 const payment={kind:'receipts',id:uuid(),payer:'Quem pagou',amount:10000,operator:'Falso',sale:sale.id}
 await op('write',{command:{...payment,payer:'  '}},400)
 await op('write',{command:{...payment,amount:0}},400)
 const registered=await op('write',{command:payment})
 await op('write',{command:payment},409)
 const other=await op('write',{command:{kind:'receipts',id:uuid(),payer:sale.credit.customer,amount:100}})
 a.deepEqual(other.data,registered.data)
 const view=await op('read')
 a.equal(balance(view.data),300)
 a.deepEqual(Object.keys(view.data.events[0]).sort(),['g','l','sign'])
 for(const result of [registered,other,view]){
  for(const privateValue of [f,'Fazenda','Cidade',payment.payer,payment.id,sale.id,sale.credit.customer,'operator','receipts','payments','price','phone','cost','audit','batch'])a.ok(!JSON.stringify(result).includes(privateValue))
 }
 const before=(await owner('read')).data
 a.equal(before.payments.length,0)
 a.equal(before.receipts.length,2)
 a.equal(before.receipts[0].operator,'Estoque')
 a.equal(before.receipts[0].payer,payment.payer)
 a.equal(before.receipts[0].sale,undefined)
 const allocation={kind:'payments',source:payment.id,id:uuid(),unassigned:10000,sale:sale.id,expected:9000,amount:9000}
 await op('write',{command:allocation},403)
 await owner('write',{command:{...allocation,amount:9001}},400)
 await owner('write',{command:allocation})
 const rest={...allocation,id:uuid(),sale:null,amount:1000}
 await owner('write',{command:rest},409)
 await owner('write',{command:{...rest,unassigned:1000}})
 await owner('write',{command:{...rest,id:uuid(),unassigned:1000}},409)
 const after=await op('write',{command:{kind:'receipts',id:uuid(),payer:sale.credit.customer,amount:555}})
 a.deepEqual(after.data,registered.data)
 const adminData=(await owner('read')).data
 a.deepEqual(adminData.payments.map(r=>r.amount),[9000,1000])
 a.equal(adminData.payments[1].sale,null)
 a.equal(balance(adminData),300)
})
test('fornecedor anterior à mudança continua disponível só para administrador e pesagem por nome',async()=>{
 const {db,owner,add}=await init(),op=await add('Estoque'),p=uuid(),f=uuid()
 const item={kind:'suppliers',id:f,name:'Origem privada',city:'Cidade antiga',phone:'111'}
 db.prepare('INSERT INTO ledger(seq,id,email,stamp,payload) VALUES(?,?,?,?,?)').bind(1,f,admin,Date.now(),JSON.stringify({kind:item.kind,item})).run()
 const {data}=await owner('write',{command:{id:p,kind:'products',name:'Queijo',category:'Queijo',variant:'',min:0,price:0}})
 const entry=await op('write',{command:{id:uuid(),sign:1,p,f,batch:[{gross:1000,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]}})
 a.equal(entry.data.suppliers,undefined)
 a.equal(entry.data.lots[0].f,undefined)
 const full=(await owner('read')).data
 a.equal(full.lots[0].f,f)
 a.equal(full.suppliers[0].name,item.name)
 a.equal(full.suppliers[0].code,undefined)
})
test('entrada por nome e venda de 10 kg sem fornecedor, com preço e total no histórico',async()=>{
 const {owner,add}=await init(),op=await add('Estoque'),p=uuid()
 await owner('write',{command:{kind:'products',id:p,name:'Muçarela',category:'Queijo',variant:'',price:0,min:0}})
 const move=(sign,gross)=>({id:uuid(),sign,p,batch:[{gross,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]})
 for(const name of ['Sítio Azul','Sítio Verde']){
  const id=uuid()
  await op('write',{command:{kind:'suppliers',id,name,city:'Cidade',phone:'999'}})
  const {names}=await op('findSupplier',{query:name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()})
  a.deepEqual(names,[{id,name}])
  await op('write',{command:{...move(1,6000),f:names[0].id}})
 }
 await op('findSupplier',{query:''},400)
 const sale=move(-1,10000)
 for(const unitPrice of [undefined,0,-50,1.5])await op('write',{command:{...sale,unitPrice}},400)
 await op('write',{command:{...sale,unitPrice:3250,saleTotal:1,credit:{customer:'Teste',amount:32501,date:'2026-01-01'}}},409)
 const {data}=await op('write',{command:{...sale,unitPrice:3250,saleTotal:1}})
 a.equal(balance(data),2000)
 a.equal(data.events[0].unitPrice,undefined)
 const full=(await owner('read')).data,e=full.events.at(-1)
 a.equal(e.unitPrice,3250)
 a.equal(e.saleTotal,32500)
 a.equal(e.operator,'Estoque')
 a.equal(e.credit,undefined)
 a.equal(e.f,undefined)
 a.deepEqual(e.allocations.map(a=>a.g),[6000,4000])
 await op('write',{command:{...move(-1,500),unitPrice:3299}})
 a.equal((await owner('read')).data.events.at(-1).saleTotal,1650)
})

test('pagamentos de despesas restritos ao administrador, persistidos sem duplicar',async()=>{
 const {owner,add}=await init(),staff=await add('Estoque')
 const expense={kind:'expenses',id:uuid(),category:'Outras despesas',amount:2450,date:'2026-01-10',operator:'Outro'}
 await staff('write',{command:expense},403)
 for(const invalid of [{amount:0},{amount:1.5},{category:'Inválida'},{date:'2026-02-31'},{date:'2999-01-01'},{category:'Frete'},{category:''}]){
  await owner('write',{command:{...expense,...invalid}},400)
 }
 await owner('write',{command:expense})
 await owner('write',{command:expense},409)
 const s=(await owner('read')).data
 a.equal(s.expenses.length,1)
 a.equal(s.expenses[0].amount,2450)
 a.equal(s.expenses[0].operator,'Proprietário')
 a.equal(balance(s),0)
 const view=(await staff('read')).data
 a.equal(view.expenses,undefined)
 a.ok(!JSON.stringify(view).includes(expense.id))
 for(const category of ['Pagamento de mercadoria','Pagamento de funcionário']){
  await owner('write',{command:{...expense,id:uuid(),category}})
 }
 const data=(await owner('read')).data
 a.equal(data.expenses.length,3)
 a.ok(data.expenses.every(x=>!Object.hasOwn(x,'description')))
 const summary=runInNewContext(['core','finance'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n')+'\nfinanceSummary')
 const report=summary(data,'all')
 a.equal(report.purchases,2450)
 a.equal(report.operating,4900)
 a.equal(report.outgoing,7350)
 a.equal(report.result,-4900)
 a.deepEqual(Array.from(report.entries,x=>x.description).sort(),data.expenses.map(x=>x.category).sort())
})

test('caixa, lucro por lote, fiado parcial, recebimento conferido e períodos locais',()=>{
 const summary=runInNewContext(['core','finance'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n')+'\nfinanceSummary',{sum:(list,fn)=>list.reduce((n,x)=>n+fn(x),0)})
 const time=Date.parse('2026-03-01T03:10:00Z'),date='2026-03-01'
 const s={products:[{id:'p',name:'Queijo'}],lots:[{id:'a',cost:2000,p:'p'},{id:'b',cost:2500,p:'p'}],
 events:[{sign:1,time,g:20000},{sign:-1,time,reason:'Venda',l:'a',saleTotal:35000,credit:{amount:15000,date},allocations:[{l:'a',g:6000},{l:'b',g:4000}]},
 {sign:-1,time:time-3600000,reason:'Venda',l:'b',saleTotal:3000,g:1000}],
 receipts:[{id:'r',time,amount:3000,payer:'Teste'}],
 payments:[{time,amount:2000,source:'r',sale:'v'},{time,amount:1000,source:'r',sale:null},{time,amount:1000,sale:'v'}],
 expenses:[{date,amount:11000,category:'Mercadorias'},{date,amount:2500,category:'Frete'},{date,amount:1000,category:'Outras retiradas'}]}
 const f=summary(s,'month',time)
 a.equal(f.incoming,24000)
 a.equal(f.outgoing,14500)
 a.equal(f.net,9500)
 a.equal(f.cost,22000)
 a.equal(f.result,10500)
 a.equal(f.entries.reduce((total,x)=>total+x.amount,0),f.net)
 a.equal(summary(s,'previous',time).result,500)
 a.equal(summary(s,'today',time).incoming,24000)
 a.equal(summary(s,'all',time).result,11000)
 s.lots[0].cost=null
 a.equal(summary(s,'month',time).result,null)
 a.equal(summary(s,'month',time).incoming,24000)
 delete s.events[1].saleTotal
 a.equal(summary(s,'month',time).missingPrice,1)
 a.equal(summary(s,'month',time).result,null)
})
