import test from 'node:test'
import a from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {handle} from './lib/service.mjs'
import {balance} from './lib/core.mjs'
const admin='owner@example.invalid',pwd=crypto.randomUUID(),uuid=()=>crypto.randomUUID()
function database(){
 const db=new DatabaseSync(':memory:')
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'))
 return {prepare(q){
 const p=db.prepare(q)
 let args=[]
 return {bind(...values){args=values;return this},first(){return p.get(...args)??null},run(){return {meta:p.run(...args)}},all(){return {results:p.all(...args)}}}
 },batch(list){db.exec('BEGIN');try{const r=list.map(x=>x.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}
}
function client(db,email,uid=email){
 let cookie=''
 return async(action,fields={},status=200)=>{
 const r=await handle(new Request('https://example.invalid/api/gestao',{method:'POST',headers:{cookie,'content-type':'application/json','x-santana':'1'},body:JSON.stringify({action,username:email?.split('@')[0],...fields})}),db,email?{email,userId:uid}:null,admin)
 const v=await r.json()
 a.equal(r.status,status,action+' '+(v.error||''))
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return v
 }
}
async function init(){
 const db=database(),owner=client(db,admin)
 a.ok((await owner('begin')).setup)
 await owner('setup',{password:pwd})
 return {db,owner,async add(role){
 const email=role.toLowerCase()+'@example.invalid',user=client(db,email)
 await owner('staff',{task:'create',email,role,name:role})
 await user('setup',{password:pwd})
 return user
 }}
}
test('acesso privado, senha pessoal, bloqueio de palpites e saída',async()=>{
 const {db,owner}=await init()
 await client(db,null)('begin',{},401)
 await client(db,'x@example.invalid')('begin',{},403)
 await client(db,admin,'another')('begin',{},403)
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
 await owner('staff',{email,task:'role',role:'Vendedor'})
 await first('read',{},401);await second('read',{},401)
 await first('login',{password:pwd})
 await first('write',{command:{}},403)
 await owner('staff',{email,task:'block',role:'Vendedor'})
 await first('read',{},403)
 await owner('staff',{email,task:'enable',role:'Vendedor'})
 await first('read',{},401)
 await owner('staff',{email,task:'reset',role:'Vendedor'})
 a.ok((await first('begin')).setup)
 await first('setup',{password:pwd+'1'})
 a.ok((await owner('read')).audit.some(x=>x.action==='Bloqueou'))
})
test('estoque compartilhado, dados filtrados, duplicidade e concorrência',async()=>{
 const {owner,add}=await init()
 const op=await add('Estoque'),seller=await add('Vendedor'),fin=await add('Financeiro')
 const p=uuid(),f=uuid(),product={id:p,kind:'products',name:'Muçarela',category:'Queijo',variant:'',min:0,price:4000}
 await op('write',{command:product},403)
 await owner('write',{command:product})
 await owner('write',{command:{id:f,kind:'suppliers',name:'Fazenda',phone:'1234',city:'Cidade'}})
 const weight=gross=>[{gross,tare:0,mode:'Manual',cycle:uuid(),status:'Estável'}]
 const cmd={id:uuid(),sign:1,reason:'Compra',p,f,batch:weight(120000),cost:2500,note:'',operator:'Falso'}
 await fin('write',{command:cmd},403)
 await op('write',{command:cmd});await op('write',{command:cmd},409)
 const st=await owner('read'),l=st.data.lots[0].id
 a.equal(st.data.events[0].operator,'Estoque')
 a.equal((await op('read')).data.lots[0].cost,undefined)
 a.equal((await fin('read')).data.lots[0].cost,2500)
 a.equal((await seller('read')).data.suppliers[0].name,'—')
 const out=()=>({id:uuid(),sign:-1,l,reason:'Venda',batch:weight(80000),note:''})
 await op('write',{command:{...out(),reason:'Avaria'}},403)
 const results=await Promise.allSettled([owner('write',{command:out()}),op('write',{command:out()})])
 a.equal(results.filter(x=>x.status==='fulfilled').length,1)
 a.equal(balance((await fin('read')).data,l),40000)
 await op('write',{command:out()},409)
})
test('login próprio, senha de nove caracteres e recuperação de uso único',async()=>{
 const db=database(),owner=client(db,admin),another=client(db,admin)
 await owner('begin')
 const username='Meu.Login',password=uuid().slice(0,9)
 await owner('setup',{username,password:password.slice(0,8)},400)
 const {code}=await owner('setup',{username,password})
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
test('reinício exclusivo do proprietário da versão 0.2 preserva cadastros e impede reutilizar sessão',async()=>{
 const {db,owner,add}=await init()
 const op=await add('Estoque')
 await owner('write',{command:{id:uuid(),kind:'suppliers',name:'Teste',city:'Exemplo',phone:''}})
 db.prepare('UPDATE staff SET username=NULL,recovery=NULL WHERE email=?').bind(admin).run()
 await owner('read',{},401)
 a.equal((await owner('begin')).setup,true)
 await owner('setup',{username:'novo',password:uuid()})
 a.equal((await owner('begin')).setup,false)
 a.equal((await op('read')).data.suppliers.length,1)
 await owner('setup',{username:'outro',password:pwd},409)
 await owner('login',{username:'novo',password:pwd},400)
})
test('login exclusivo por conta e recuperação bloqueada após suspensão',async()=>{
 const {db,owner}=await init(),email='novo@example.invalid',user=client(db,email)
 await owner('staff',{task:'create',email,role:'Estoque',name:'Teste'})
 await user('setup',{username:'OWNER',password:pwd},409)
 const {code}=await user('setup',{password:pwd})
 await owner('staff',{task:'block',email,role:'Estoque'})
 await user('recover',{code,password:uuid()},403)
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
  const response=await handle(req,db,{email:admin,userId:admin},admin)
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
  a.equal(browser.storage.size,mode==='cookies'||mode==='memory'?0:1)
  if(mode!=='memory'){
   app=browser.reload()
   a.equal((await app.api('begin')).logged,true)
   a.ok((await app.transaction()).products)
  }
  const saved=[...browser.storage.values()][0]
  if(saved)await client(db,admin,'outro')('read',{tabSession:saved},403)
  await app.api('logout')
  a.equal(browser.storage.size,0)
  a.equal((await app.api('begin')).logged,false)
  if(saved)await client(db,admin)('read',{tabSession:saved},401)
 })
}
test('primeiro acesso sem cookies e revogação após recuperação',async()=>{
 const db=database(),app=browserClient(db,'blocked').reload()
 await app.api('begin')
 const {code}=await app.api('setup',{username:'owner',password:pwd})
 a.ok((await app.transaction()).events)
 await client(db,admin)('recover',{code,password:uuid()})
 await a.rejects(app.transaction(),/Sessão encerrada/)
})
