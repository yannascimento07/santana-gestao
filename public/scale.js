let batch=[],cycle=id(),direction=1,saving=false
function station(){
 direction=1
 cycle=id()
 $('section').insertAdjacentHTML('beforeend',`<div class="pair station">
 <article><h2>Pesagem</h2>
 <div class="screen"><div class="line"><span>Peso bruto</span><small>Tara fixa · 0 kg</small></div><strong id="display"></strong></div>
 <label>Peso bruto (kg)<input type="number" inputmode="decimal" id="gross" form="movement" min="0.1" max="300" step="0.1" placeholder="0,0" oninput="updateScale()"></label>
 <button class="link" id="capture" onclick="take()">${ico('Plus')} Somar outra pesagem</button><div id="list"></div></article>
 <article><h2>Movimentação</h2><form id="movement">
 <div class="directions"><button type="button" onclick="fields(1)">${ico('ArrowDownLeft')} Entrada</button><button type="button" onclick="fields(-1)">${ico('ArrowUpRight')} Saída</button></div>
 <label>Produto<select id="prod" onchange="updateScale()">${S.products.map(p=>`<option value="${p.id}">${name(p)}</option>`).join('')}</select></label>
 <label>Fornecedor<select id="supplier" onchange="updateScale()">${S.suppliers.map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label>
 <div id="fields"></div><p id="warn" role="status"></p><button class="primary wide" id="save"></button></form></article></div>`)
 fields(1)
 $('#movement').onsubmit=save
}
function fields(sign){
 if(saving)return
 direction=sign
 document.querySelectorAll('.directions button').forEach((b,i)=>b.setAttribute('aria-pressed',sign===(i?-1:1)))
 $('#fields').innerHTML=admin()&&sign===1?field('Custo (R$/kg)','cost',true,'number','min="0" max="100000" step=".01" inputmode="decimal"'):''
 updateScale()
}
function reading(){
 return {cycle,time:Date.now(),mode:'Manual',status:'Estável',gross:grams($('#gross').valueAsNumber),tare:0}
}
function updateScale(){
 const input=$('#gross'),g=reading().gross,valid=input.validity.valid&&g>0
 const total=sum(batch,b=>b.g)+(valid?g:0)
 $('#display').textContent=kg(valid?g:0)
 $('#capture').disabled=saving||!valid||batch.length>=100
 $('#list').innerHTML=batch.map((b,i)=>`<div class="line entry">${kg(b.g)}<button type="button" aria-label="Excluir peso" onclick="batch.splice(${i},1);updateScale()">${ico('Trash2')}</button></div>`).join('')
 const available=direction===-1?sum(lotsFor(S,$('#prod').value,$('#supplier').value),a=>a.g):Infinity
 const invalid=input.validity.badInput||(input.value!==''&&!valid)
 $('#warn').textContent=invalid?'Use um peso positivo em intervalos de 0,1 kg, até 300 kg.':direction===1?'':(total>available?'Saldo insuficiente. ':'')+'Disponível · '+kg(available)
 $('#save').textContent=(direction===1?'Confirmar entrada':'Confirmar saída')+(total?' · '+kg(total):'')
 $('#save').disabled=saving||invalid||!total||total>available||(batch.length>=100&&valid)
 input.disabled=batch.length>=100
}
function take(){
 if($('#capture').disabled)return
 capture(batch,reading())
 cycle=id()
 $('#gross').value=''
 updateScale()
 $('#gross').focus()
}
async function save(ev){
 ev.preventDefault()
 if(saving||$('#save').disabled)return
 const c={id:id(),sign:direction,p:$('#prod').value,f:$('#supplier').value,batch:batch.slice()}
 if($('#gross').value!=='')capture(c.batch,reading())
 if(admin()&&direction===1)c.cost=Math.round($('#cost').valueAsNumber*100)
 saving=true
 $('.station').inert=true
 try{
  S=await transaction(c)
  batch=[]
  $('#gross').value=''
  saving=false
  go(2)
  toast(c.sign===1?'Entrada registrada · '+c.l:'Saída registrada · '+kg(sum(c.batch,b=>b.g)))
 }catch(e){toast(e.message,true)}
 finally{saving=false;if($('.station')){$('.station').inert=false;updateScale()}}
}
