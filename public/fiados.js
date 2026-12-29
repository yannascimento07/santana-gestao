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
   <small>Código · ${esc(e.receiptCode)}</small>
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
 popup('Registrar recebimento',`<p>Use o código entregue na venda. Se o cliente não tiver o código, peça ao administrador.</p>
 <form><label>Código da venda<input required name="code" autocomplete="off" autocapitalize="characters" maxlength="16" placeholder="12 letras e números"></label>
 <label>Valor recebido agora (R$)<input required name="paid" type="number" inputmode="decimal" min="0.01" max="100000000" step="0.01"></label>
 <div class="err" role="alert"></div><button class="primary wide">Registrar recebimento</button></form>`)
 const paymentId=id()
 submitForm(modal.querySelector('form'),async fields=>{
  const code=fields.code.replace(/[\s-]/g,'').toUpperCase(),amount=Math.round(Number(fields.paid)*100)
  if(!/^[0-9A-F]{12}$/.test(code))throw Error('Confira os 12 caracteres do código.')
  if(!confirm(`Confirmar recebimento de ${money(amount)} para a venda ${code}?`))return
  S=await transaction({kind:'payments',id:paymentId,code,amount,seq})
  modal.close()
  if(page===1&&$('#gross'))updateScale()
  else render()
  toast('Recebimento registrado.')
 })
}
