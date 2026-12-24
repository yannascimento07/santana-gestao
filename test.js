import {test} from 'node:test';import a from 'node:assert/strict'
import {grams,seed,change,capture,balance} from './lib/core.mjs'
const uuid=()=>crypto.randomUUID()
const weight=(gross,tare=0)=>({mode:'Virtual',status:'Estável',gross,tare,cycle:uuid()})
const entry=(...batch)=>({id:uuid(),p:'p0',f:'f0',cost:2500,sign:1,batch})
const exit=(l,g)=>({...entry(weight(g)),sign:-1,l})
test('120 - 80, persistência serializada e saldo insuficiente',()=>{
 let s=seed(),c=entry(weight(120000));change(s,c);change(s,exit(c.l,80000))
 s=JSON.parse(JSON.stringify(s));a.equal(balance(s,c.l),40000)
 a.throws(()=>change(s,exit(c.l,41000)),/Saldo/);a.equal(s.events.filter(e=>e.l===c.l).length,2)
})
test('tara, acumulação e manual',()=>{
 let s=seed(),c=entry(...[weight(10000),weight(5000)].map(r=>({...r,mode:'Manual'})))
 change(s,c);a.equal(balance(s,c.l),15000)
})
test('identificadores e capturas repetidas',()=>{
 let s=seed(),c=entry(weight(2000));change(s,c)
 a.throws(()=>change(s,c),/registrada/);a.throws(()=>change(s,{...c,id:uuid()}),/utilizada/)
 a.throws(()=>capture(c.batch,c.batch[0]),/zero/)
})
test('limites, divisão e estados',()=>{
 for(let i=20;i<=3000;i++)a.equal(grams(i/10),i*100)
 a.throws(()=>capture([],weight(11000,1000)),/tara/)
 for(let g of [100,1900])capture([],weight(g))
 for(let g of [0,2001,300100,grams(3.11)])a.throws(()=>capture([],weight(g)))
 for(let status of ['Instável','Sobrecarga','Desconectada','Falha de comunicação'])a.throws(()=>capture([],{...weight(2000),status}))
})
test('dois fornecedores e lotes distintos',()=>{
 let s=seed(),x=entry(weight(6000)),y={...entry(weight(6000)),f:'f1'}
 change(s,x);change(s,y);change(s,exit(x.l,3000))
 a.notEqual(x.l,y.l);a.equal(balance(s,y.l),6000);a.equal(balance(s,x.l),3000)
})
test('duas baixas em disputa após serialização',async()=>{
 let s=seed(),c=entry(weight(120000));change(s,c)
 let results=await Promise.allSettled([1,2].map(()=>Promise.resolve().then(()=>change(s,exit(c.l,80000)))))
 a.equal(results.filter(x=>x.status==='fulfilled').length,1);a.equal(balance(s,c.l),40000)
})
test('cadastros e duplicidade',()=>{
 let s=seed()
 for(let kind of ['products','suppliers']){
 let c={kind,name:'Teste',id:uuid()};change(s,c);a.throws(()=>change(s,c),/existente/)
 }
})
