const exitLink='<a target="_top" href="/signout-with-chatgpt?return_to=%2F">Sair da conta do ChatGPT</a>'
const passFields=setup=>`<label>${setup?'Crie sua senha':'Senha do Santana Gestão'}<input name="password" type="password" autocomplete="${setup?'new':'current'}-password" required minlength="12" maxlength="128"></label>${setup?'<small>Use pelo menos 12 caracteres e uma senha exclusiva.</small><label>Repita a senha<input type="password" name="repeat" autocomplete="new-password" required minlength="12" maxlength="128"></label>':''}<div class="err" role="alert"></div><button class="primary wide">${setup?'Salvar senha':'Entrar'}</button>`
const gate=html=>$('#gate').innerHTML=`<article><div class="row identity"><span class="ico">${ico('Warehouse')}</span>Santana Gestão</div>${html}<small>Ambiente de testes • Use dados fictícios no estoque</small></article>`
function lock(msg){
 me=null;S=null;staff=[];audit=[];batch=[];seq=-1
 document.body.classList.add('locked')
 modal.close();modal.innerHTML='';$('section').innerHTML=$('header').innerHTML=$('aside').innerHTML=''
 gate(`<h1>Acesso restrito</h1><p>${esc(msg)}</p><button class="primary wide" onclick="location.reload()">Verificar acesso</button>${exitLink}`)
}
function submitForm(form,fn){
 form.onsubmit=async e=>{
 e.preventDefault()
 const fields=Object.fromEntries(new FormData(form)),btn=form.querySelector('button'),err=form.querySelector('.err')
 btn.disabled=true;err.textContent=''
 try{
 if('repeat' in fields&&fields.password!==fields.repeat)throw Error('As senhas não coincidem.')
 await fn(fields)
 }catch(e){err.textContent=e.message}finally{btn.disabled=false}
 }
}
async function start(){
 try{
 const r=await api('begin')
 if(r.logged)return await enter()
 gate(`<h1>${r.setup?'Primeiro acesso':'Entrar no sistema'}</h1><p>${esc(r.email)}</p><form>${passFields(r.setup)}</form>${exitLink}`)
 submitForm($('#gate form'),async({password})=>{
 await api(r.setup?'setup':'login',{password})
 await enter()
 })
 }catch(e){lock(e.message)}
}
async function enter(){
 S=await transaction()
 page=allowed(0)?0:2
 render();document.body.classList.remove('locked');$('#gate').innerHTML=''
}
async function logout(){
 try{await api('logout');location.replace('/signout-with-chatgpt?return_to=%2F')}catch(e){lock(e.message)}
}
function account(){
 popup('Minha conta',`<p>${esc(me.email)} • ${me.role}</p><div class="notice">Ao mudar sua senha, todas as sessões do Santana Gestão serão encerradas.</div><form>${passFields(true)}</form><button class="border wide" onclick="logout()">Sair da conta</button>`)
 submitForm(modal.querySelector('form'),async({password})=>{await api('password',{password});location.reload()})
}
const roles=['Estoque','Vendedor','Financeiro']
const options=role=>roles.map(r=>`<option ${r===role?'selected':''}>${r}</option>`).join('')
function team(){
 return `<div class="team"><div class="notice">Cadastre o e-mail usado no ChatGPT e libere o mesmo endereço como visitante do site privado. No primeiro acesso, a pessoa cria a própria senha. O cadastro aqui não envia convite.</div>${table('Equipe',['Nome','Perfil','Acesso','Gerenciar'],staff.map((u,i)=>[`<b>${esc(u.name)}</b><small>${esc(u.email)}</small>`,u.role,`<span class="tag ${u.active?'in':'out'}">${u.active?(u.ready?'Ativo':'Aguardando senha'):'Bloqueado'}</span>`,u.role==='Administrador'?'Proprietário':`<button class="border" onclick="editUser(${i})">Gerenciar</button>`]))}
 <article><h2>O que cada perfil pode fazer</h2><p><b>Estoque</b> • Consulta lotes e registra entradas e saídas por venda. Sem acesso ao histórico de custos.</p><p><b>Vendedor</b> • Consulta saldos por lote, sem custos, fornecedores ou histórico. A divisão por veículo virá com as rotas.</p><p><b>Financeiro</b> • Consulta estoque, custos, fornecedores e movimentações. Sem alterações.</p><p><b>Administrador</b> • Gerencia a equipe, o catálogo, as perdas e todas as operações acima.</p></article>
 ${table('Últimos 50 registros de acesso e gestão',['Quando','Responsável','Ação','Conta'],audit.map(a=>[date(a.stamp),esc(a.actor),esc(a.action),esc(a.target)]))}</div>`
}
function editUser(i){
 const u=staff[i]
 popup(u?'Gerenciar funcionário':'Novo funcionário',`<form>${u?`<p>${esc(u.name)} • ${esc(u.email)}</p>`:field('Nome','name')+field('E-mail do ChatGPT','email',true,'email','maxlength="160"')}<label>Perfil<select name="role">${options(u?.role)}</select></label><div class="err" role="alert"></div><button class="primary wide">${u?'Salvar perfil':'Cadastrar funcionário'}</button></form>
 ${u?`<button class="border wide" id="toggleAccess">${u.active?'Bloquear acesso':'Reativar acesso'}</button><button class="border wide" id="requestReset">Solicitar nova senha</button><p>As alterações encerram todas as sessões dessa pessoa.</p>`:''}`)
 if(u){
 $('#toggleAccess').onclick=()=>staffAction(u.active?'block':'enable',u)
 $('#requestReset').onclick=()=>staffAction('reset',u)
 }
 submitForm(modal.querySelector('form'),fields=>updateStaff({...fields,task:u?'role':'create',email:u?u.email:fields.email}))
}
async function staffAction(task,u){
 if(!confirm(({reset:'Solicitar que a pessoa crie outra senha',block:'Bloquear a conta',enable:'Reativar a conta'})[task]+' de '+u.name+'?'))return
 try{await updateStaff({task,email:u.email,role:u.role})}catch(e){modal.querySelector('.err').textContent=e.message}
}
async function updateStaff(fields){
 await api('staff',fields)
 modal.close();await refresh();toast('Equipe atualizada')
}
let polling=false
async function sync(){
 if(!me||polling||document.hidden)return
 polling=true
 try{
 const prev=seq,old=JSON.stringify(staff),lastLog=audit[0]?.seq,oldUser=me.email,oldRole=me.role
 const newData=await transaction()
 if(!me)return
 if(me.email!==oldUser||me.role!==oldRole){location.reload();return}
 if(prev!==seq||old!==JSON.stringify(staff)||(page===6&&lastLog!==audit[0]?.seq)){
 const filters=[...document.querySelectorAll('input[type=search]')].map(x=>x.value)
 S=newData
 if(page===1&&$('#gross')){updateScale();toast('Estoque atualizado. Confira o lote selecionado.')}
 else {
 render()
 document.querySelectorAll('input[type=search]').forEach((x,i)=>{if(filters[i]){x.value=filters[i];filterRows(x)}})
 }
 }
 if($('#sync'))$('#sync').textContent='Atualizado às '+date(Date.now(),{timeStyle:'short'})
 }catch{if($('#sync'))$('#sync').textContent='Sem sincronização'}finally{polling=false}
}
setInterval(sync,15000)
document.addEventListener('visibilitychange',sync)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
start()
