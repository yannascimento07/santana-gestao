let batch=[],cycle=id(),direction=1,saving=false
let supplierTimer
function chooseSupplier(f){
 const input=$('#supplierName')
 input.value=f.name
 input.dataset.selected=f.id
 input.setCustomValidity('')
 $('#supplierResults').replaceChildren()
}
function searchSupplier(input){
 clearTimeout(supplierTimer)
 const results=$('#supplierResults'),query=input.value.trim()
 delete input.dataset.selected
 input.setCustomValidity('Selecione um fornecedor nos resultados da busca.')
 results.textContent=query?'Buscando…':''
 if(!query)return
 supplierTimer=setTimeout(async()=>{
  const current=()=>input.isConnected&&input.value.trim()===query&&!input.dataset.selected
  if(!current())return
  try{
   const {names}=await api('findSupplier',{query})
   if(!current())return
   results.textContent=names.length?'':'Nenhum fornecedor encontrado.'
   for(const f of names){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=f.name
    button.onclick=()=>chooseSupplier(f)
    results.append(button)
   }
  }catch(e){if(current())results.textContent=e.message}
 },200)
}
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
 <div id="fields"></div><p id="warn" role="status"></p><button class="primary wide" id="save"></button></form></article></div>`)
 fields(1)
 $('#movement').onsubmit=save
}
function fields(sign){
 if(saving||($('#fields').childElementCount&&direction===sign))return
 direction=sign
 document.querySelectorAll('.directions button').forEach((b,i)=>b.setAttribute('aria-pressed',sign===(i?-1:1)))
 $('#fields').innerHTML=sign===1?`
 <label>Fornecedor<input id="supplierName" required maxlength="65" autocomplete="off" placeholder="Buscar pelo nome" oninput="searchSupplier(this)"></label>
 <div id="supplierResults" aria-live="polite"></div>
 <button type="button" class="link" onclick="register()">+ Novo fornecedor</button>
 ${admin()?field('Custo (R$/kg)','cost',true,'number','min="0" max="100000" step=".01" inputmode="decimal"'):''}`:`
 ${field('Preço de venda (R$/kg)','unitPrice',true,'number','min=".01" max="100000" step=".01" placeholder="0,00" inputmode="decimal" oninput="updateScale()"')}
 <div class="notice line"><span>Total da venda</span><strong id="saleTotal" aria-live="polite"></strong></div>
 <label class="onCredit"><input id="fiado" type="checkbox" onchange="toggleCreditFields()"> Fiado <span>Receber depois</span></label>
 <fieldset id="creditFields" hidden disabled>
 ${field('Nome do cliente','customer',true,'text','autocomplete="off"')}
 ${field('Valor a receber (R$)','amount',true,'number','min=".01" step=".01" max="100000000" inputmode="decimal" oninput="this.dataset.manual=this.value"')}
 ${field('Data da venda','sold',true,'date',`value="${day(Date.now())}" max="${day(Date.now())}" onchange="toggleCreditFields()"`)}
 ${field('Vencimento (opcional)','due',false,'date')}
 </fieldset>`
 updateScale()
}
function toggleCreditFields(){
 const enabled=$('#fiado').checked
 $('#creditFields').hidden=$('#creditFields').disabled=!enabled
 $('#due').min=$('#sold').value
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
 const available=direction===-1?sum(lotsFor(S,$('#prod').value),a=>a.g):Infinity
 if(direction===-1){
  const price=$('#unitPrice'),cents=Math.round(price.valueAsNumber*100)
  const value=price.validity.valid?saleTotal(total,cents):0
  $('#saleTotal').textContent=money(value)
  const amount=$('#amount')
  amount.max=String(Math.min(100000000,value/100))
  if(!amount.dataset.manual)amount.value=value?(value/100).toFixed(2):''
 }
 const invalid=input.validity.badInput||(input.value!==''&&!valid)
 $('#warn').textContent=invalid?'Use um peso positivo em intervalos de 0,1 kg, até 300 kg.':direction===1?'':(total>available?'Saldo insuficiente. ':'')+'Disponível · '+kg(available)
 $('#save').textContent=(direction===1?'Confirmar entrada':$('#fiado')?.checked?'Confirmar fiado':'Confirmar saída')+(total?' · '+kg(total):'')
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
 const c={id:id(),sign:direction,p:$('#prod').value,batch:batch.slice()}
 if($('#gross').value!=='')capture(c.batch,reading())
 if(direction===1){
  c.f=$('#supplierName').dataset.selected
  if(!c.f)return toast('Escolha o fornecedor na busca.',true)
  if(admin())c.cost=Math.round($('#cost').valueAsNumber*100)
 }else{
  c.reason='Venda'
  c.unitPrice=Math.round($('#unitPrice').valueAsNumber*100)
 }
 if(direction===-1&&$('#fiado').checked){
  c.credit={customer:$('#customer').value.trim(),amount:Math.round($('#amount').valueAsNumber*100),date:$('#sold').value,due:$('#due').value}
 }
 saving=true
 $('.station').inert=true
 try{
  S=await transaction(c)
  batch=[]
  $('#gross').value=''
  saving=false
  go(admin()?(c.credit?7:2):1)
  toast(c.credit?'Venda fiada registrada.':c.sign===1?'Entrada registrada · '+c.l:'Saída registrada · '+kg(sum(c.batch,b=>b.g)))
 }catch(e){toast(e.message,true)}
 finally{saving=false;if($('.station')){$('.station').inert=false;updateScale()}}
}
