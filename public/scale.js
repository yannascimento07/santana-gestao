let batch=[],cycle=id(),blocked=false
function station(){
 $('section').insertAdjacentHTML('beforeend',`<div class="pair"><article><div class="line"><h2>1. Pesagem</h2><select style="width:auto" id="mode" aria-label="Modo" onchange="modeChanged()"><option value="Virtual">Balança virtual</option><option>Manual</option></select></div>
 <div class="notice" id="hint"></div><div class="screen"><div class="line"><span id="state"></span><small>Peso líquido</small></div><strong id="display"></strong><div class="line"><small id="br"></small><small id="ta"></small></div></div>
 <div class="pair">${field('Peso bruto (kg)','gross',true,'number','step=".1" min="0" value="0" oninput="updateScale()"')}${field('Tara (kg)','tare',true,'number','step=".1" min="0" value="0" oninput="updateScale()"')}<label class="full" id="sim">Condição simulada<select id="status" onchange="updateScale()"><option>Estável</option><option>Instável</option><option>Sobrecarga</option><option>Desconectada</option><option>Falha de comunicação</option></select></label></div>
 <div class="actions"><button class="border" onclick="zero()">${ico('RotateCcw')} Voltar a zero</button><button class="primary" id="capture" onclick="take()">${ico('Plus')} Capturar peso</button></div><p id="why" role="status"></p>
 </article><article><h2>2. Movimentação</h2><form id="movement"><div class="pair"><label>Operação<select id="sign" onchange="fields()"><option value="1">Entrada</option><option value="-1">Saída</option></select></label><label>Produto<select id="prod" onchange="fields()">${S.products.map(p=>`<option value="${p.id}">${name(p)}</option>`).join('')}</select></label><div class="full" id="fields"></div><label class="full">Observações<input id="note" maxlength="180"></label></div>
 <div id="list"></div><div class="notice line"><b>Peso acumulado</b><h2 id="total"></h2></div><button class="primary wide" id="save"></button><p id="warn" role="alert"></p></form></article></div>`)
 fields();modeChanged();$('#movement').onsubmit=save
}
function fields(){
 let incoming=$('#sign').value==='1'
 let lots=sortedLots().filter(l=>l.p===$('#prod').value&&balance(S,l.id)>0)
 $('#fields').innerHTML=incoming?`<label>Fornecedor<select id="supplier">${S.suppliers.map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label><div class="pair" style="margin-bottom:0">${field('Custo (R$/kg)','cost',true,'number','min="0" max="100000" step=".01"')+field('Validade comprovada','expiry',false,'date')}</div><p>Novo lote gerado na confirmação.</p>`:`<label>Lote • fornecedor • saldo<select id="lot" required onchange="updateScale()">${lots.map(l=>`<option value="${l.id}">${l.id} • ${esc(supplier(l).name)} • ${kg(balance(S,l.id))}</option>`).join('')||'<option value="">Sem estoque</option>'}</select></label><p>Ordem por validade informada e depois por entrada.</p><br><label>Finalidade<select id="reason"><option>Venda</option>${admin()?'<option>Devolução ao fornecedor</option><option>Avaria</option><option>Vencimento</option>':''}</select></label>`
 $('#save').textContent=incoming?'Confirmar entrada':'Confirmar saída'
 updateScale()
}
function modeChanged(){
 const manual=$('#mode').value==='Manual'
 $('#sim').hidden=manual
 $('#hint').textContent=(manual?'Transcreva a leitura da balança.':'Simulação • altere o peso e a condição.')+' Faixa de 2 a 300 kg, em passos de 0,1 kg.'
 zero()
}
function zero(){
 $('#gross').value=$('#tare').value=0
 $('#status').value='Estável'
 updateScale()
}
function reading(){
 let status=$('#status').value
 return {cycle,time:Date.now(),mode:$('#mode').value,status,gross:status==='Sobrecarga'?300100:grams($('#gross').valueAsNumber),tare:grams($('#tare').valueAsNumber)}
}
function updateScale(){
 let r=reading(),ok=r.status==='Estável',online=ok||r.status==='Instável',net=r.gross-r.tare
 if(ok&&r.gross===0&&r.tare===0&&blocked){cycle=id();blocked=false}
 $('#display').textContent=online&&Number.isFinite(net)?fmt(net/1000,3)+' kg':'— kg'
 $('#br').textContent='Bruto '+(online&&Number.isFinite(r.gross)?kg(r.gross):'—')
 $('#ta').textContent='Tara '+(Number.isFinite(r.tare)?kg(r.tare):'—')
 let msg=''
 try{check(!blocked,'Volte a zero antes da próxima captura.');validateReading(r)}catch(e){msg=e.message}
 $('#state').textContent=r.mode==='Manual'?'Manual':ok&&r.gross>300000?'Sobrecarga':r.status
 $('.screen').classList.toggle('bad',!ok||r.gross>300000)
 $('#why').textContent=msg
 $('#capture').disabled=!!msg
 $('#mode').disabled=!!batch.length||blocked
 $('#list').innerHTML=batch.map((b,i)=>`<div class="line entry"><span>${i+1}. ${b.mode} • ${kg(b.g)}<small>Bruto ${kg(b.gross)} • Tara ${kg(b.tare)}</small></span><button type="button" aria-label="Excluir captura" onclick="batch.splice(${i},1);updateScale()">${ico('Trash2')}</button></div>`).join('')
 let g=sum(batch,b=>b.g),l=$('#lot')?.value
 $('#total').textContent=kg(g)
 $('#warn').textContent=l&&g>balance(S,l)?'Saldo insuficiente no lote. Disponível agora • '+kg(balance(S,l)):''
 $('#save').disabled=!g||!!$('#warn').textContent||($('#sign').value==='-1'&&!l)
}
function take(){try{capture(batch,reading());blocked=true;updateScale()}catch(e){toast(e.message,true)}}
async function save(ev){
 ev.preventDefault()
 let btn=$('#save');if(btn.disabled)return
 btn.disabled=true
 let c={id:id(),time:Date.now(),sign:Number($('#sign').value),p:$('#prod').value,f:$('#supplier')?.value,cost:Math.round(Number($('#cost')?.value)*100),expiry:$('#expiry')?.value,l:$('#lot')?.value,reason:$('#reason')?.value||'Compra',note:$('#note').value.trim(),batch:batch.slice()}
 try{
 S=await transaction(c)
 batch=[]
 go(2)
 toast('Registro salvo • '+c.l+' • Saldo '+kg(balance(S,c.l)))
 }catch(e){toast(e.message,true);btn.disabled=false}
}
