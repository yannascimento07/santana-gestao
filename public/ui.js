const $=q=>document.querySelector(q),modal=$('dialog')
const ico=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[k]}</svg>`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(v,n=1)=>v.toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}),kg=g=>fmt(g/1000)+' kg',money=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const date=(t,opts={dateStyle:'short',timeStyle:'short'})=>new Date(t).toLocaleString('pt-BR',{timeZone:'America/Maceio',...opts})
const pages=['Visão geral','Estação de pesagem','Estoque','Movimentações','Produtos','Fornecedores','Funcionários','Fiados']
icons.Receipt='<path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h4"/>'
const symbols=['LayoutDashboard','Weight','Boxes','History','Package','Truck','ClipboardList','Receipt']
const product=l=>S.products.find(p=>p.id===l.p),supplier=l=>S.suppliers.find(f=>f.id===l.f),lot=e=>S.lots.find(l=>l.id===e.l),name=p=>esc(p.name)+(p.variant?' • '+esc(p.variant):'')
const sum=(a,fn)=>a.reduce((t,x)=>t+fn(x),0)
let S,page=0,timer
function toast(msg,error=false){let t=$('#toast');t.className=error?'error':'';t.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>t.textContent='',4200)}
async function refresh(){S=await transaction();render()}
function go(n){
 if(!allowed(n))return
 $('aside').classList.remove('open')
 if(page===1&&saving)return
 if(page===1&&(batch.length||$('#gross')?.value)&&!confirm('Descartar as pesagens ainda não registradas?'))return
 batch=[];page=n;render();window.scrollTo(0,0)
}
function render(){
 if(!allowed(page))page=admin()?0:1
 $('aside').innerHTML=`<div class="brand"><img src="/santana-leite.webp" alt="Laticínios Santana"><button class="mobile" aria-label="Fechar menu" onclick="$('aside').classList.remove('open')">${ico('X')}</button></div>${pages.map((p,i)=>!allowed(i)?"":[i===0?'<label>OPERAÇÃO</label>':i===7?'<label>RECEBIMENTOS</label>':i===4?'<label>CADASTROS</label>':'',`<button class="${i===page?'on':''}" onclick="go(${i})">${ico(symbols[i])}${p}</button>`].join('')).join('')}${me.role===staffRole?`<button onclick="register()">${ico('Truck')} Novo fornecedor</button><button onclick="recordPayment()">${ico('Receipt')} Registrar recebimento</button>`:''}<div class="foot"><div class="row">${ico('HardDrive')}<div>Banco compartilhado<small id="sync">Sincronização ativa</small></div></div><button onclick="account()">${esc(me.name)} · ${me.role}</button><button onclick="logout()">Sair da conta</button></div>`
 $('header').innerHTML=`<div class="row"><button class="mobile" aria-label="Menu" onclick="$('aside').classList.add('open')">${ico('Menu')}</button><span class="mobile miniLogo"><img src="/santana-leite.webp" alt="Laticínios Santana"></span><b>Santana Gestão</b><small class="desktop">Itabaiana, SE</small></div><div class="row"><span class="demo">Teste</span><button class="avatar" onclick="account()" title="Minha conta" aria-label="Minha conta">${esc(me.name.slice(0,2).toUpperCase())}</button></div>`
 let subtitles=['Acompanhe estoque, caixa e resultado das vendas.','Use apenas dados fictícios. Nenhum equipamento físico conectado.',admin()?'Saldos por fornecedor e lote na câmara fria.':'Saldos por lote na câmara fria.','Consulte os registros e clique em Detalhes para ver cada pesagem.','Produtos e variações do catálogo.','Origem das mercadorias e volume recebido.','Gerencie acessos e consulte a atividade da equipe.','Acompanhe as vendas a prazo e registre os pagamentos.']
 $('section').innerHTML=`<div class="title"><div><h1>${pages[page]}</h1><p>${subtitles[page]}</p></div>${page===1||page===7||(!admin()&&page===4)?'':`<button class="primary" onclick="${page===6?'editUser()':page>=4?'register()':'go(1)'}">${ico('Plus')}${page===6?'Novo funcionário':page===4?'Novo produto':page===5?'Novo fornecedor':'Nova pesagem'}</button>`}</div>`
 if(page===7&&admin()){showCredits();return}
 if(page===6){$('section').insertAdjacentHTML('beforeend',team());return}
 if(page===1&&(!S.products.length)){
 $('section').insertAdjacentHTML('beforeend','<article><h2>Antes da primeira pesagem</h2><p>Peça ao administrador para cadastrar um produto.</p></article>');return
 }
 if(page===1)return station()
 $('section').insertAdjacentHTML('beforeend',page===0?((admin()&&(!S.products.length||!S.suppliers.length))?'<article style="margin-bottom:20px"><h2>Prepare seu estoque de teste</h2><p>O banco compartilhado começa vazio. Cadastre um produto e um fornecedor fictícios antes de pesar.</p><div class="actions"><button class="link" onclick="go(4)">1. Produtos</button><button class="link" onclick="go(5)">2. Fornecedores</button><button class="link" onclick="go(6)">3. Funcionários</button></div></article>':'')+dashboard():page===3?historyTable():catalog())
}
function dashboard(){
 const now=Date.now(),days=Array.from({length:7},(_,i)=>now-(6-i)*86400000)
 const data=days.map(t=>[1,-1].map(d=>sum(S.events,e=>day(e.time)===day(t)&&e.sign===d?e.g:0)))
 const max=Math.max(1,Math.ceil(Math.max(...data.flat())/200000))*200000
 const stock=balance(S),active=S.lots.filter(l=>balance(S,l.id)),pending=active.filter(l=>l.cost==null).length,total=admin()&&!pending&&sum(active,l=>Math.round(l.cost*balance(S,l.id)/1000))
 const metrics=[['Estoque total','Boxes',stock,!admin()?'Saldo na câmara fria':pending?'Lotes com custo pendente · '+pending:money(total)+' em estoque'],['Entradas hoje','ArrowDownLeft',data[6][0],'Recebido na câmara'],['Saídas hoje','ArrowUpRight',data[6][1],'Retirado da câmara'],['Lotes ativos','Layers',null,new Set(active.map(x=>x.p)).size+' produtos em estoque']]
 let groups=S.products.map(p=>[name(p),sum(active,l=>l.p===p.id?balance(S,l.id):0)]).filter(a=>a[1]).sort((a,b)=>b[1]-a[1])
 if(groups.length>5)groups.push(['Outros',sum(groups.splice(4),a=>a[1])])
 let colors=['#164ada','#08a24d','#64bdf9','#ffc931','#081467'],n=0
 let stops=groups.map(([,v],i)=>`${colors[i]} ${n}% ${n+=100*v/stock}%`).join(',')
 return `<div class="cards">${metrics.map(([title,k,g,label],i)=>`<article><div class="line">${title}<span class="ico ${i===2?'out':''}">${ico(k)}</span></div><strong>${g==null?active.length:fmt(g/1000)+' <em>kg</em>'}</strong><small>${label}</small></article>`).join('')}</div>
 ${admin()?financePanel():''}
 <div class="grid"><article><div class="line"><h2>Fluxo de estoque</h2><small>${ico('CalendarDays')} Últimos 7 dias</small></div><div class="legend"><span><i class="dot"></i>Entradas</span><span><i class="dot" style="--color:#ffbe23"></i>Saídas</span>kg</div>
 <div class="chart">${[0,1,2,3,4].map(i=>`<div class="tick" style="bottom:${i*25}%"><span>${max*i/4000}</span></div>`).join('')}${data.map((a,i)=>`<div class="bar" title="Entradas ${kg(a[0])} • Saídas ${kg(a[1])}">${a.map(v=>`<i style="height:${100*v/max}%"></i>`).join('')}<small>${i===6?'Hoje':date(days[i],{day:'2-digit',month:'2-digit'})}</small></div>`).join('')}</div></article>
 <article><h2>Estoque por produto</h2><div class="distribution"><div class="ring" style="background:conic-gradient(${stops||'#eee,#eee'})"><div><b>${fmt(stock/1000)}</b><small>kg</small></div></div><div class="keys">${groups.map(([label,v],i)=>`<div class="line"><span><i class="dot" style="--color:${colors[i]}"></i>${label}</span><b>${fmt(v*100/stock,0)}%</b></div>`).join('')}</div></div></article></div>${historyTable(true)}`
}
function table(title,cols,rows,short=false){
 return `<article class="table"><div class="head"><h2>${title}</h2>${short?`<button class="link" onclick="go(3)">Ver todas ${ico('ArrowRight')}</button>`:`<input type="search" aria-label="Pesquisar" placeholder="Pesquisar..." oninput="filterRows(this)">`}</div><div class="scroll"><table><thead><tr>${cols.map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div><p class="empty notice" ${rows.length?"hidden":""}>Nenhum resultado encontrado.</p></article>`
}
function filterRows(input){let q=input.value,root=input.closest("article");let count=0;for(let r of root.querySelectorAll('tbody tr')){r.hidden=!r.textContent.toLowerCase().includes(q.trim().toLowerCase());if(!r.hidden)count++}root.querySelector('.empty').hidden=!!count}
function origins(e){
 const names=new Set((e.allocations||[e]).map(part=>supplier(lot(part)).name))
 return [...names].map(esc).join(', ')
}
function historyTable(short=false){
 let events=S.events.slice().reverse()
 return table(short?'Últimas movimentações':'Histórico completo',['Data e hora','Tipo','Produto','Lote','Fornecedor','Peso',...(short?[]:['Preço/kg','Total da venda','Origem do peso','Finalidade','Registro'])],events.slice(0,short?5:events.length).map(e=>{
 let l=lot(e),plus=e.sign>0
 return [date(e.time),`<span class="tag ${plus?'in':'out'}">${ico(plus?'ArrowDownLeft':'ArrowUpRight')}${plus?'Entrada':'Saída'}</span>`,name(product(l)),e.allocations?.length>1?e.allocations.length+' lotes':l.id,origins(e),`<b class="${plus?'positive':'negative'}">${plus?'+':'−'}${kg(e.g)}</b>`,...(short?[]:[e.unitPrice!=null?money(e.unitPrice):'—',e.saleTotal!=null?money(e.saleTotal):'—',e.batch[0].mode,e.credit?"Venda fiada":esc(e.reason),`<button class="link" onclick="detail('${e.id}')">Detalhes</button>`])]
 }),short)
}
function popup(title,html){modal.innerHTML=`<div class="line"><h2>${title}</h2><button aria-label="Fechar" onclick="modal.close()">${ico('X')}</button></div>${html}`;modal.showModal()}
function detail(key){
 let e=S.events.find(x=>x.id===key),l=lot(e)
 popup((e.allocations?.length>1?'Saída de vários lotes':l.id)+' • '+name(product(l)),`<p>${origins(e)} • ${date(e.time)}</p><div class="notice">${e.sign>0?'Entrada':'Saída'} • ${esc(e.reason)} • ${kg(e.g)}<br>${esc(e.operator)} • ${e.place}<br>${esc(e.note)}</div>${e.unitPrice!=null?`<p>${kg(e.g)} × ${money(e.unitPrice)}/kg · <b>${money(e.saleTotal)}</b></p>`:''}${e.credit?`<p>Fiado · ${esc(e.credit.customer)} · ${money(e.credit.amount)}</p>`:""}${(e.allocations||[]).map(a=>`<p>${a.l} · ${esc(supplier(lot(a)).name)} · ${kg(a.g)}</p>`).join('')}${e.batch.map(r=>`<div class="entry">${r.mode} • ${date(r.time)}<br>Bruto ${kg(r.gross)} • Tara ${kg(r.tare)} • Líquido ${kg(r.g)}</div>`).join('')}<p>${e.id}</p>`)
}
function sortedLots(){return S.lots.slice().sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')||a.date-b.date)}
function catalog(){
 if(page===2)return table('Lotes • '+kg(balance(S)),['Lote','Produto',...(admin()?['Fornecedor']:[]),'Saldo',...(admin()?['Custo/kg']:[]),'Entrada','Validade'],sortedLots().map(l=>[l.id,name(product(l)),...(admin()?[esc(supplier(l).name)]:[]),'<b>'+kg(balance(S,l.id))+'</b>',...(admin()?[l.cost==null?`<button class="link" onclick="setCost('${l.id}')">Informar custo</button>`:money(l.cost)]:[]),date(l.date,{dateStyle:'short'}),l.expiry?l.expiry.split('-').reverse().join('/'):'Não informada']))
 if(page===4)return table('Catálogo',['Produto','Categoria',...(admin()?['Preço/kg']:[]),'Estoque mínimo','Saldo'],S.products.map(p=>{
 let g=sum(S.lots,l=>l.p===p.id?balance(S,l.id):0)
 return [name(p),esc(p.category),...(admin()?[p.price?money(p.price):'—']:[]),kg(p.min),kg(g)+(g<p.min?' • Abaixo do mínimo':'')]
 }))
 if(!admin())return ''
 return table('Fornecedores cadastrados',['Nome','Cidade','Telefone','Total recebido','Saldo atual'],S.suppliers.map(f=>[esc(f.name),esc(f.city),esc(f.phone||'—'),kg(sum(S.events,e=>e.sign===1&&lot(e).f===f.id?e.g:0)),kg(sum(S.lots,l=>l.f===f.id?balance(S,l.id):0))]))
}
const field=(label,key,required=true,type='text',other='')=>`<label>${label}<input name="${key}" id="${key}" type="${type}" maxlength="65" ${required?'required':''} ${other}></label>`
function register(){
 $('aside').classList.remove('open')
 const isP=admin()&&page===4
 popup(isP?'Novo produto':'Novo fornecedor',`<p>Use somente informações fictícias.</p><form class="pair">${field('Nome','name')}${isP?field('Categoria','category')+field('Variação','variant',false)+field('Mínimo (kg)','min',true,'number','min="0" step="0.1" value="0"')+field('Venda (R$/kg)','price',false,'number','min="0" step="0.01"'):field('Cidade','city')+field('Telefone','phone',false,'tel')}<button class="primary full">Salvar cadastro</button></form>`)
 modal.querySelector('form').onsubmit=async ev=>{
 ev.preventDefault()
 let o=Object.fromEntries([...new FormData(ev.target)].map(([k,v])=>[k,v.trim()]))
 try{
 if(isP){o.min=Math.round(o.min*1000);o.price=Math.round(o.price*100);check(o.category&&[o.min,o.price].every(Number.isSafeInteger),'Confira categoria e valores')}
 const command={...o,id:id(),kind:isP?'products':'suppliers'}
 S=await transaction(command)
 modal.close()
 if(!admin()&&page!==1)go(1)
 if(page===1||!admin()){
  if(page===1&&$('#supplierName'))chooseSupplier(command)
  toast('Fornecedor cadastrado.')
  return
 }
 render();toast('Cadastro salvo')
 }catch(e){alert(e.message)}
 }
}
function setCost(l){
 if(!admin())return
 popup('Informar custo · '+l,`<form>${field('Custo (R$/kg)','cost',true,'number','min="0" max="100000" step=".01" inputmode="decimal"')}<p role="alert"></p><button class="primary wide">Salvar custo</button></form>`)
 modal.querySelector('form').onsubmit=async ev=>{
  ev.preventDefault()
  const form=ev.currentTarget
  form.querySelector('button').disabled=true
  try{
   S=await transaction({kind:'costs',id:id(),l,cost:Math.round(form.elements.cost.valueAsNumber*100)})
   modal.close();render();toast('Custo registrado.')
  }catch(e){form.querySelector('p').textContent=e.message;form.querySelector('button').disabled=false}
 }
}
