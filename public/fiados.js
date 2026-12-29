const shortDate=value=>value.split('-').reverse().join('/')
function creditSummary(e){
 const receipts=(S.payments||[]).filter(r=>r.sale===e.id)
 const remaining=e.credit.amount-sum(receipts,r=>r.amount)
 const late=remaining>0&&e.credit.due&&e.credit.due<day(Date.now())
 return {e,receipts,remaining,late}
}
let creditFilter='open'
function showCredits(){
 const sales=S.events.filter(e=>e.credit).map(creditSummary).reverse()
 const open=sales.filter(s=>s.remaining)
 const late=open.filter(s=>s.late)
 $('section').insertAdjacentHTML('beforeend',`
 <div class="pair totals"><article><span>Falta receber</span><strong>${money(sum(open,s=>s.remaining))}</strong>${open.length} em aberto</article>
 <article><span>Em atraso</span><strong>${money(sum(late,s=>s.remaining))}</strong>${late.length} com vencimento passado</article></div>
 ${teamReceipts()}
 <article class="credits"><div class="line"><h2>Vendas fiadas</h2></div>
 <div class="creditFilters" role="group" aria-label="Situação">
 <button data-state="open">Em aberto</button>
 <button data-state="late">Em atraso</button>
 <button data-state="paid">Quitadas</button>
 <button data-state="all">Todas</button></div>
 <input type="search" placeholder="Buscar cliente" aria-label="Buscar cliente">
 <div id="sales"></div></article>`)
 const search=$('.credits input'),filters=document.querySelectorAll('.creditFilters button')
 function list(){
  const query=search.value.trim().toLowerCase()
  filters.forEach(button=>button.setAttribute('aria-pressed',button.dataset.state===creditFilter))
  const group={open,late,paid:sales.filter(s=>!s.remaining),all:sales}[creditFilter]
  const shown=group.filter(s=>s.e.credit.customer.toLowerCase().includes(query))
  $('#sales').innerHTML=shown.map(({e,remaining,late})=>{
   const c=e.credit
   return `<div class="sale"><div><b>${esc(c.customer)}</b>
   <small>${shortDate(c.date)} · ${name(product(lot(e)))} · ${kg(e.g)}</small>
   <small>Venda de ${money(c.amount)}${c.due?' · Venc. '+shortDate(c.due):''}</small></div>
   <div><span class="tag" data-state="${!remaining?'paid':late?'late':'open'}">${remaining?late?'Em atraso':'Em aberto':'Quitada'}</span><b>${money(remaining)}</b></div>
   <button class="${remaining?'primary':'border'}" onclick="receipt('${e.id}')">${remaining?'Receber':'Histórico'}</button></div>`
  }).join('')||`<p class="notice">${sales.length?'Nenhuma venda para este filtro.':'Para registrar uma venda, abra Estação de pesagem, escolha Saída e marque Fiado.'}</p>`
 }
 search.oninput=list
 filters.forEach(button=>button.onclick=()=>{
  creditFilter=button.dataset.state
  list()
 })
 list()
}
function receipt(key){
 const {e,receipts,remaining}=creditSummary(S.events.find(e=>e.id===key))
 popup(esc(e.credit.customer),`<p>${shortDate(e.credit.date)} · ${name(product(lot(e)))} · ${kg(e.g)}</p>
 <p>Valor da venda · ${money(e.credit.amount)}</p>
 ${receipts.map(r=>`<div class="entry">${money(r.amount)} recebidos<small>${date(r.time)} · ${esc(r.operator)}</small></div>`).join('')}
 <div class="notice">${remaining?'Falta receber · '+money(remaining):'Venda quitada'}</div>
 ${remaining&&S.receipts?.some(r=>unassigned(r)>0)?'<p class="notice">Se a equipe já registrou o dinheiro, use Conferir em Recebimentos da equipe para evitar uma baixa duplicada.</p>':''}
 ${remaining?`<form><label>Quanto recebeu agora (R$)?<input name="paid" type="number" inputmode="decimal" min="0.01" step="0.01" max="${remaining/100}" required></label>
 <div class="err" role="alert"></div><button class="primary wide">Confirmar recebimento</button></form>`:''}`)
 if(!remaining)return
 const paymentId=id()
 submitForm(modal.querySelector('form'),async fields=>{
  const amount=Math.round(Number(fields.paid)*100)
  S=await transaction({id:paymentId,kind:'payments',sale:key,expected:remaining,amount})
  modal.close()
  render()
  toast(amount===remaining?'Venda quitada.':'Restam '+money(remaining-amount)+' a receber.')
 })
}

function recordPayment(){
 if(me.role!==staffRole)return
 $('aside').classList.remove('open')
 popup('Registrar recebimento',`<form autocomplete="off">
 <label>Quem pagou?<input required name="payer" maxlength="65" placeholder="Nome de quem pagou" autocapitalize="words"></label>
 <label>Quanto pagou (R$)?<input required name="paid" type="number" inputmode="decimal" min="0.01" max="100000000" step="0.01" placeholder="0,00"></label>
 <div class="err" role="alert"></div><button class="primary wide">Registrar recebimento</button></form>`)
 const paymentId=id()
 submitForm(modal.querySelector('form'),async fields=>{
  const payer=fields.payer.trim(),amount=Math.round(Number(fields.paid)*100)
  if(!payer)throw Error('Informe quem pagou.')
  S=await transaction({kind:'receipts',id:paymentId,payer,amount})
  modal.close()
  if(page===1&&$('#gross'))updateScale()
  else render()
  toast('Recebimento registrado.')
 })
}

function unassigned(r){
 return r.amount-sum(S.payments,p=>p.source===r.id?p.amount:0)
}
function teamReceipts(){
 const all=(S.receipts||[]).slice().reverse()
 if(!all.length)return ''
 const pending=all.filter(r=>unassigned(r)>0),done=all.filter(r=>!unassigned(r))
 const row=r=>`<div class="sale"><div><b>${esc(r.payer)}</b>
 <small>${date(r.time)} · ${esc(r.operator)}</small></div>
 <div><b>${money(r.amount)}</b><small>${unassigned(r)?money(unassigned(r))+' a conferir':'Conferido'}</small></div>
 <button class="${unassigned(r)?'primary':'border'}" onclick="reviewReceipt('${r.id}')">${unassigned(r)?'Conferir':'Histórico'}</button></div>`
 return `<article style="margin-bottom:18px"><h2>Recebimentos da equipe</h2>
 ${pending.length?`<p>${money(sum(pending,unassigned))} a conferir. Só os valores vinculados a uma venda reduzem o saldo dos fiados.</p>`:''}
 ${pending.map(row).join('')}
 ${done.length?`<details><summary>Conferidos (${done.length})</summary>${done.map(row).join('')}</details>`:''}</article>`
}
function reviewReceipt(key){
 if(!admin())return
 const r=S.receipts.find(item=>item.id===key),available=unassigned(r)
 const sales=S.events.filter(e=>e.credit).map(creditSummary).filter(s=>s.remaining>0).reverse()
 const label=e=>`${esc(e.credit.customer)} · ${shortDate(e.credit.date)} · ${name(product(lot(e)))} · ${kg(e.g)} · ${date(e.time)}`
 const history=S.payments.filter(p=>p.source===key).map(p=>`<div class="entry">${money(p.amount)} · ${p.sale?label(S.events.find(e=>e.id===p.sale)):'Sem vínculo com fiado'}<small>${date(p.time)} · ${esc(p.operator)}</small></div>`).join('')
 popup(esc(r.payer),`<p>${money(r.amount)} recebidos em ${date(r.time)} por ${esc(r.operator)}</p>${history}
 ${available?`<div class="notice">A conferir · ${money(available)}</div>
 <form><label>Destino do valor<select name="sale" required>
 <option value="">Escolha uma venda ou marque sem vínculo</option>
 <option value="none">Sem vínculo com fiado</option>
 ${sales.map(({e,remaining})=>`<option value="${e.id}">${label(e)} · saldo ${money(remaining)}</option>`).join('')}</select></label>
 <label>Valor a conferir (R$)<input required type="number" name="paid" min="0.01" step="0.01" inputmode="decimal"></label>
 <p role="status"></p><div class="err" role="alert"></div><button class="primary wide">Confirmar</button></form>`:''}`)
 if(!available)return
 const form=modal.querySelector('form'),paymentId=id()
 form.elements.sale.onchange=()=>{
  const sale=sales.find(s=>s.e.id===form.elements.sale.value)
  const limit=Math.min(available,sale?.remaining??available)
  form.elements.paid.max=form.elements.paid.value=(limit/100).toFixed(2)
  form.querySelector('p').textContent=sale?'Abater do fiado de '+sale.e.credit.customer+' · saldo '+money(sale.remaining):'Nenhuma dívida será alterada.'
 }
 submitForm(form,async fields=>{
  const sale=sales.find(s=>s.e.id===fields.sale)
  if(!sale&&fields.sale!=='none')throw Error('Escolha o destino do valor.')
  S=await transaction({kind:'payments',id:paymentId,source:key,unassigned:available,sale:sale?.e.id??null,expected:sale?.remaining,amount:Math.round(Number(fields.paid)*100)})
  modal.close();render();toast('Recebimento conferido.')
 })
}
