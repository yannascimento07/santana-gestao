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
 ${admin()?`<label>Fornecedor<select id="supplier" onchange="updateScale()">${S.suppliers.map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label>`:`<label>Código do fornecedor<input id="supplierCode" required autocomplete="off" autocapitalize="characters" maxlength="8" pattern="[A-Fa-f0-9]{8}" placeholder="8 letras e números"></label>`}
 <div id="fields"></div><p id="warn" role="status"></p><button class="primary wide" id="save"></button></form></article></div>`)
 fields(1)
 $('#movement').onsubmit=save
}
function fields(sign){
 if(saving||($('#fields').childElementCount&&direction===sign))return
 direction=sign
 document.querySelectorAll('.directions button').forEach((b,i)=>b.setAttribute('aria-pressed',sign===(i?-1:1)))
 $('#fields').innerHTML=admin()&&sign===1?field('Custo (R$/kg)','cost',true,'number','min="0" max="100000" step=".01" inputmode="decimal"'):sign===-1?`
 <label class="onCredit"><input id="fiado" type="checkbox" onchange="toggleCreditFields()"> Fiado <span>Receber depois</span></label>
 <fieldset id="creditFields" hidden disabled>
 ${field('Nome do cliente','customer',true,'text','autocomplete="off"')}
 ${field('Valor a receber (R$)','amount',true,'number','min=".01" step=".01" max="100000000" inputmode="decimal"')}
 ${field('Data da venda','sold',true,'date',`value="${day(Date.now())}" max="${day(Date.now())}" onchange="toggleCreditFields()"`)}
 ${field('Vencimento (opcional)','due',false,'date')}
 </fieldset>`:''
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
 const available=direction===-1&&admin()?sum(lotsFor(S,$('#prod').value,$('#supplier').value),a=>a.g):Infinity
 const invalid=input.validity.badInput||(input.value!==''&&!valid)
 $('#warn').textContent=invalid?'Use um peso positivo em intervalos de 0,1 kg, até 300 kg.':direction===1||!admin()?'':(total>available?'Saldo insuficiente. ':'')+'Disponível · '+kg(available)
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
 const c={id:id(),sign:direction,p:$('#prod').value,...(admin()?{f:$('#supplier').value}:{supplierCode:$('#supplierCode').value.trim().toUpperCase()}),batch:batch.slice()}
 if($('#gross').value!=='')capture(c.batch,reading())
 if(admin()&&direction===1)c.cost=Math.round($('#cost').valueAsNumber*100)
 if(direction===-1&&$('#fiado').checked){
  c.reason='Venda'
  c.credit={customer:$('#customer').value.trim(),amount:Math.round($('#amount').valueAsNumber*100),date:$('#sold').value,due:$('#due').value}
 }
 saving=true
 $('.station').inert=true
 try{
  S=await transaction(c)
  batch=[]
  $('#gross').value=''
  saving=false
  go(c.credit&&admin()?7:2)
  if(c.credit){
   popup('Venda fiada registrada',`<p>Guarde o código e entregue ao cliente para os próximos pagamentos.</p><div class="notice"><strong style="font-size:1.4rem;letter-spacing:.08em">${esc(c.receiptCode)}</strong></div><button class="primary wide" onclick="modal.close()">Concluir</button>`)
   return
  }
  toast(c.sign===1?'Entrada registrada · '+c.l:'Saída registrada · '+kg(sum(c.batch,b=>b.g)))
 }catch(e){toast(e.message,true)}
 finally{saving=false;if($('.station')){$('.station').inert=false;updateScale()}}
}
