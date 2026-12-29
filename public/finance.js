let financePeriod='month'
const expenseTypes=['Mercadorias','Frete','Combustível','Pessoal','Aluguel','Energia','Outras despesas','Outras retiradas']

// Datas locais em UTC−3 e valores em centavos. A conferência de um recebimento
// apenas o associa ao fiado, sem lançar outra entrada no caixa.
function financeSummary(state,period,now=Date.now()){
 const today=day(now),month=today.slice(0,7)
 const previous=day(Date.parse(month+'-01T03:00:00Z')-86400000).slice(0,7)
 const includes=d=>period==='all'||(period==='today'?d===today:d.slice(0,7)===(period==='previous'?previous:month))
 const lots=new Map(state.lots.map(l=>[l.id,l]))
 const products=new Map(state.products.map(p=>[p.id,p.name]))
 let sales=0,cost=0,operating=0,missingPrice=0,missingCost=0,immediate=0,collected=0,purchases=0,other=0
 const entries=[]
 for(const e of state.events){
  if(e.sign!==-1||!['Venda','Saída'].includes(e.reason))continue
  const date=e.credit?.date||day(e.time)
  if(!includes(date))continue
  if(e.saleTotal==null){missingPrice++;continue}
  sales+=e.saleTotal
  const cash=e.saleTotal-(e.credit?.amount||0)
  if(cash>0){
   immediate+=cash
   entries.push({date,time:e.time,description:'Venda · '+products.get(lots.get(e.l)?.p),operator:e.operator,amount:cash})
  }
  let known=true,subtotal=0
  for(const part of e.allocations||[e]){
   const unit=lots.get(part.l)?.cost
   if(unit==null){known=false;break}
   subtotal+=unit*part.g
  }
  if(known)cost+=Math.round(subtotal/1000)
  else missingCost++
 }
 for(const r of [...(state.receipts||[]),...(state.payments||[]).filter(p=>!p.source)]){
  const date=day(r.time)
  if(!includes(date))continue
  collected+=r.amount
  entries.push({date,time:r.time,description:r.payer?'Equipe · '+r.payer:'Recebimento de fiado',operator:r.operator,amount:r.amount})
 }
 for(const x of state.expenses||[]){
  if(!includes(x.date))continue
  if(x.category==='Mercadorias')purchases+=x.amount
  else if(x.category==='Outras retiradas')other+=x.amount
  else operating+=x.amount
  entries.push({date:x.date,time:x.time,description:x.category+' · '+x.description,operator:x.operator,amount:-x.amount})
 }
 const incoming=immediate+collected,outgoing=purchases+operating+other
 const result=missingCost||missingPrice?null:sales-cost-operating
 entries.sort((a,b)=>b.date.localeCompare(a.date)||b.time-a.time)
 return {sales,cost,operating,missingPrice,missingCost,immediate,collected,purchases,other,incoming,outgoing,net:incoming-outgoing,result,entries}
}

function financePanel(){
 const f=financeSummary(S,financePeriod)
 const periods={today:'Hoje',month:'Este mês',previous:'Mês anterior',all:'Todo o período'}
 const metric=(title,value,style,note)=>`<div class="figure ${style}"><span>${title}</span><strong>${value===null?'Pendente':money(value)}</strong><small>${note}</small></div>`
 const missing=[f.missingCost?'Vendas com custo pendente · '+f.missingCost:'',f.missingPrice?'Saídas sem preço registrado · '+f.missingPrice:''].filter(Boolean)
 return `<article class="finance">
 <div class="line"><h2>Finanças</h2><div class="financeTools">
 <select aria-label="Período das finanças" onchange="financePeriod=this.value;render()">${Object.entries(periods).map(([key,label])=>`<option value="${key}" ${financePeriod===key?'selected':''}>${label}</option>`).join('')}</select>
 <button class="primary" onclick="newExpense()">${ico('Plus')} Registrar saída de dinheiro</button></div></div>
 <div class="figures">
 ${metric('Dinheiro recebido',f.incoming,'cashIn','Vendas pagas e recebimentos')}
 ${metric('Dinheiro pago',f.outgoing,'cashOut','Compras, despesas e retiradas')}
 ${metric('Saldo do período',f.net,f.net<0?'cashOut':'cashNet','Recebido menos pago')}
 ${metric('Lucro estimado',f.result,f.result<0?'cashOut':'cashProfit',f.result===null?'Faltam dados das vendas':'Vendas menos custos e despesas')}
 </div>
 ${missing.length?`<p class="notice">${missing.join(' • ')}. ${f.missingPrice?'O caixa não inclui valores desconhecidos. ':''}${f.missingCost?'<button class="link" onclick="go(2)">Informar custos no estoque</button>':''}</p>`:''}
 <details><summary>Ver cálculo e extrato do período</summary>
 <div class="breakdown">
 <div><h3>Caixa</h3>
 <p>Pago na venda <b>${money(f.immediate)}</b></p><p>Recebimentos posteriores e da equipe <b>${money(f.collected)}</b></p>
 <p>Mercadorias pagas <b>${money(f.purchases)}</b></p><p>Despesas pagas <b>${money(f.operating)}</b></p><p>Outras retiradas <b>${money(f.other)}</b></p></div>
 <div><h3>Resultado das vendas</h3>
 <p>Vendas, incluindo fiados <b>${money(f.sales)}</b></p>
 <p>Custo dos produtos vendidos <b>${f.missingCost||f.missingPrice?'Pendente':money(f.cost)}</b></p>
 <p>Despesas pagas <b>${money(f.operating)}</b></p>
 <small>O lucro considera as vendas do período, mesmo a prazo. Os pagamentos de mercadorias e as retiradas afetam apenas o caixa. Registre as despesas para incluí-las na estimativa.</small></div></div>
 <h3>Extrato do caixa</h3>
 <div class="statement">${f.entries.map(x=>`<div class="line entry"><div>${esc(x.description)}<small>${shortDate(x.date)} · ${esc(x.operator)}</small></div><b class="${x.amount>0?'positive':'negative'}">${x.amount>0?'+':''}${money(x.amount)}</b></div>`).join('')||'<p>Nenhuma movimentação de dinheiro registrada neste período.</p>'}</div>
 </details></article>`
}

function newExpense(){
 if(!admin())return
 const today=day(Date.now()),expenseId=id()
 popup('Registrar saída de dinheiro',`<p>Registre somente valores já pagos. O custo informado na pesagem não gera um pagamento automático.</p>
 <form><label>Categoria<select name="category" required><option value="">Selecione</option>${expenseTypes.map(c=>`<option>${c}</option>`).join('')}</select></label>
 <label>Descrição<input required maxlength="65" name="description" placeholder="Ex. Frete para Itabaiana"></label>
 <label>Valor pago (R$)<input required type="number" min="0.01" max="100000000" step="0.01" inputmode="decimal" name="paid" placeholder="0,00"></label>
 <label>Data do pagamento<input required name="date" type="date" value="${today}" max="${today}"></label>
 <div class="err" role="alert"></div><button class="primary wide">Salvar pagamento</button></form>`)
 submitForm(modal.querySelector('form'),async fields=>{
  const amount=Math.round(Number(fields.paid)*100)
  S=await transaction({kind:'expenses',id:expenseId,amount,description:fields.description.trim(),date:fields.date,category:fields.category})
  if(!financeSummary(S,financePeriod).entries.some(x=>x.date===fields.date))financePeriod='all'
  modal.close();render();toast('Pagamento registrado · '+money(amount))
 })
}
