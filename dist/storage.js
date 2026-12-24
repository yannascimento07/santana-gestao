let db
const updates=new BroadcastChannel('santana-demo-v1')
function openStore(){
 return new Promise((resolve,reject)=>{
 let req=indexedDB.open('santana-demo',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('ledger').put(seed(),'demo')
 req.onsuccess=()=>{db=req.result;resolve()}
 req.onerror=()=>reject(req.error)
 })
}
function transaction(command){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('ledger',command?'readwrite':'readonly')
 const store=tx.objectStore('ledger'),read=store.get('demo')
 let data,error
 read.onsuccess=()=>{
 try{
 data=read.result
 if(command){change(data,command);store.put(data,'demo')}
 }catch(e){error=e;tx.abort()}
 }
 tx.onabort=()=>reject(error||tx.error||Error('Falha ao salvar'))
 tx.oncomplete=()=>{if(command)updates.postMessage('refresh');resolve(data)}
 })
}
