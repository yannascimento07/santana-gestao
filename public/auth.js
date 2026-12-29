const invitation=location.hash.match(/^#convite=([0-9a-f]{64})$/)?.[1]
if(location.hash.startsWith('#convite='))history.replaceState(null,'',location.pathname)

const gate=html=>$('#gate').innerHTML=`<article class="access"><div class="art"><picture><source media="(max-width:820px)" srcset="/santana-leite.webp"><img src="/santana-campo.webp" alt="Laticínios Santana • Da fazenda para sua mesa"></picture></div><div class="credentials"><div class="row identity"><span aria-hidden="true"></span>Santana Gestão</div>${html}<small>Ambiente de testes • Use dados fictícios no estoque</small></div></article>`
function lock(msg){
 me=null;S=null;staff=[];audit=[];batch=[];seq=-1
 document.body.classList.add('locked')
 modal.close();modal.innerHTML='';$('section').innerHTML=$('header').innerHTML=$('aside').innerHTML=''
 gate(`<h1>Acesso restrito</h1><p>${esc(msg)}</p><button class="primary wide" onclick="location.reload()">Verificar acesso</button>`)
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
function passFields(mode){
 const login=mode==='login'||mode==='legacy', setup=mode==='setup',update=mode==='password',reset=mode==='recover'
 const user=update?'':`<label>${setup||mode==='legacy'?'Escolha seu login':'Login'}<input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" placeholder="Ex. yan.santana"></label>`
 const current=update?'<label>Senha atual<input name="current" type="password" required autocomplete="current-password" maxlength="128"></label>':''
 const recovery=reset?'<label>Código de recuperação<input name="code" required maxlength="100" autocomplete="off" spellcheck="false" placeholder="Cole o código que você guardou"></label>':''
 return `${user}${current}${recovery}<label>${login?'Senha':setup?'Crie sua senha':'Nova senha'}<input name="password" type="password" autocomplete="${login?'current':'new'}-password" required minlength="9" maxlength="128"></label>${login?'':'<small>Use pelo menos 9 caracteres.</small><label>Repita a senha<input type="password" name="repeat" autocomplete="new-password" required minlength="9" maxlength="128"></label>'}<div class="err" role="alert"></div><button class="primary wide">${setup?'Criar meu acesso':login?'Entrar':reset?'Redefinir senha':'Alterar senha'}</button>`
}
function showCode(code,signin){
 modal.close()
 me=null;S=null;staff=[];audit=[];seq=-1;batch=[]
 document.body.classList.add('locked')
 $('section').innerHTML=$('header').innerHTML=$('aside').innerHTML=modal.innerHTML=''
 gate(`<h1>Guarde seu código</h1><p>${signin?'Senha atualizada. Entre novamente depois de guardar o novo código.':'Acesso criado. Guarde este código para recuperar a senha.'}</p><div class="notice">Ele aparece apenas agora e vale para uma recuperação. Guarde em um lugar seguro e não compartilhe.</div><label>Código de recuperação<input readonly id="recoveryCode" value="${esc(code.match(/.{4}/g).join('-'))}" onclick="this.select()"></label><button class="border wide" id="copy">Copiar código</button><button class="primary wide" id="continueAccess">Já guardei, continuar</button>`)
 $('#continueAccess').onclick=async()=>{
  if(signin)return start()
  try{await enter()}catch{loginScreen('login')}
 }
 $('#copy').onclick=async()=>{
 const input=$('#recoveryCode')
 try{await navigator.clipboard.writeText(input.value);$('#copy').textContent='Copiado'}catch{input.select();$('#copy').textContent='Selecione e copie o código'}
 }
}
function loginScreen(mode){
 const reset=mode==='recover',setup=mode==='setup',legacy=mode==='legacy'
 gate(`<h1>${setup?'Crie seu acesso':reset?'Redefinir senha':'Entrar no sistema'}</h1><p>${setup?'Escolha um login pessoal e uma senha para o Santana Gestão.':reset?'Informe seu login e o código salvo ao criar o acesso.':legacy?'Escolha um login e informe sua senha anterior.':'Use seu login e sua senha do Santana Gestão.'}</p><form>${passFields(mode)}</form>${setup||legacy?'':`<button class="account" id="switchMode">${reset?'Voltar para entrar':'Esqueci minha senha'}</button>`}`)
 if($('#switchMode'))$('#switchMode').onclick=()=>loginScreen(reset?'login':'recover')
 submitForm($('#gate form'),async({username,password,code})=>{
 const result=await api(legacy?'login':mode,{username,password,code,invite:setup?invitation:undefined})
 if(result.code)return showCode(result.code,reset)
 await enter()
 })
}
async function start(){
 try{
 const r=await api('begin')
 if(invitation){
  if(r.logged){gate('<h1>Conta já conectada</h1><p>Para ativar outro usuário, saia da conta e abra o convite novamente no aparelho do funcionário.</p><button class="primary wide" onclick="logout()">Sair da conta</button><button class="account" onclick="location.reload()">Voltar ao painel</button>');return}
  loginScreen('setup')
  $('#gate form').insertAdjacentHTML('afterend','<button class="account" onclick="location.reload()">Já tenho acesso</button>')
  return
 }
 if(r.logged)return await enter()
 loginScreen('login')
 }catch(e){lock(e.message)}
}
async function enter(){
 S=await transaction()
 page=allowed(0)?0:2
 render();document.body.classList.remove('locked');$('#gate').innerHTML=''
}
async function logout(){
 try{await api('logout');location.replace('/painel.html')}catch(e){lock(e.message)}
}
function account(){
 popup('Minha conta',`<p>${esc(me.username)} • ${me.role}</p><div class="notice">Ao mudar sua senha, todas as sessões do Santana Gestão serão encerradas.</div><form>${passFields('password')}</form><button class="border wide" onclick="logout()">Sair da conta</button>`)
 submitForm(modal.querySelector('form'),async({password,current})=>{const result=await api('password',{password,current});showCode(result.code,true)})
}
const roles=['Estoque','Vendedor','Financeiro']
const options=role=>(me.primary?[...roles,'Administrador']:roles).map(r=>`<option ${r===role?'selected':''}>${r}</option>`).join('')
function team(){
 return `<div class="team"><div class="notice">Cadastre o funcionário, escolha o perfil e copie o convite. Envie o link em particular. Ele vale por 24 horas e só pode ser usado uma vez. A pessoa cria o próprio login e senha.</div>${table('Equipe',['Nome','Perfil','Acesso','Gerenciar'],staff.map((u,i)=>[`<b>${esc(u.name)}</b><small>${esc(u.email)}</small>`,u.role,`<span class="tag ${u.active?'in':'out'}">${u.active?(u.ready?'Ativo':'Aguardando senha'):'Bloqueado'}</span>`,u.owner?'Proprietário':u.role==='Administrador'&&!me.primary?'Administrador':`<button class="border" onclick="editUser(${i})">Gerenciar</button>`]))}
 <article><h2>O que cada perfil pode fazer</h2><p><b>Estoque</b> • Consulta lotes e registra entradas e saídas sem acesso aos custos.</p><p><b>Vendedor</b> • Consulta saldos por lote, sem custos, fornecedores ou histórico. A divisão por veículo virá com as rotas.</p><p><b>Financeiro</b> • Consulta estoque, fornecedores e movimentações. Sem alterações.</p><p><b>Administrador</b> • Gerencia a equipe, o catálogo, os custos e as movimentações. Só o proprietário pode conceder esse perfil.</p></article>
 ${table('Últimos 50 registros de acesso e gestão',['Quando','Responsável','Ação','Conta'],audit.map(a=>[date(a.stamp),esc(a.actor),esc(a.action),esc(a.target)]))}</div>`
}
function editUser(i){
 const u=staff[i]
 popup(u?'Gerenciar funcionário':'Novo funcionário',`<form>${u?`<p>${esc(u.name)} • ${esc(u.email)}</p>`:field('Nome','name')+field('E-mail do funcionário','email',true,'email','maxlength="160"')}<label>Perfil<select name="role">${options(u?.role)}</select></label><div class="err" role="alert"></div><button class="primary wide">${u?'Salvar perfil':'Cadastrar funcionário'}</button></form>
 ${u?`<button class="border wide" id="toggleAccess">${u.active?'Bloquear acesso':'Reativar acesso'}</button><button class="border wide" id="requestReset">Gerar novo convite</button><p>As alterações encerram todas as sessões dessa pessoa.</p>`:''}`)
 if(u){
 if(!u.active){
  const remove=document.createElement('button')
  remove.className='wide removeStaff'
  remove.textContent='Excluir funcionário'
  remove.onclick=async()=>{
   if(!confirm('Excluir definitivamente a conta de '+u.name+' ('+u.email+')? O histórico será mantido. Para voltar, a pessoa precisará de um novo convite.'))return
   remove.disabled=true
   try{await updateStaff({task:'delete',email:u.email,uid:u.uid,version:u.version,confirmDelete:true})}
   catch(e){remove.disabled=false;if(modal.open&&remove.isConnected)modal.querySelector('.err').textContent=e.message;else toast(e.message,true)}
  }
  $('#toggleAccess').after(remove)
 }
 $('#toggleAccess').onclick=()=>staffAction(u.active?'block':'enable',u)
 $('#requestReset').hidden=!u.active;$('#requestReset').onclick=()=>staffAction('reset',u)
 }
 submitForm(modal.querySelector('form'),fields=>updateStaff({...fields,task:u?'role':'create',email:u?u.email:fields.email}))
}
async function staffAction(task,u){
 if(!confirm(({reset:'Invalidar o acesso anterior e gerar um novo convite para a conta',block:'Bloquear a conta',enable:'Reativar a conta'})[task]+' de '+u.name+'?'))return
 try{await updateStaff({task,email:u.email,role:u.role})}catch(e){modal.querySelector('.err').textContent=e.message}
}
async function updateStaff(fields){
 if(fields.role==='Administrador'&&['create','role'].includes(fields.task)){
  if(!confirm('Conceder a '+fields.email+' acesso aos custos, ao estoque e à gestão de funcionários?'))return
  fields.confirmAdmin=true
 }
 const result=await api('staff',fields)
 modal.close()
 if(result.invite){
  const url=new URL('/painel.html',location.origin)
  url.hash='convite='+result.invite
  popup('Convite de acesso',`<p>Destinatário • <b>${esc(fields.email)}</b></p><div class="notice">Envie este link em particular ao funcionário. Quem tiver o link poderá ativar essa conta uma vez até ${date(result.deadline)}. Nenhum e-mail foi enviado.</div><label>Link individual<input type="text" id="inviteLink" readonly onclick="this.select()"></label><button class="primary wide" id="copyInvite">Copiar convite</button><button class="account" onclick="modal.close()">Concluir</button>`)
  $('#inviteLink').value=url.href
  $('#copyInvite').onclick=async()=>{
   try{await navigator.clipboard.writeText(url.href);$('#copyInvite').textContent='Convite copiado'}
   catch{$('#inviteLink').select();$('#copyInvite').textContent='Copie o link selecionado'}
  }
 }
 await refresh()
 if(!result.invite)toast(fields.task==='delete'?'Funcionário excluído. Histórico mantido.':fields.task==='block'?'Acesso bloqueado. Em Gerenciar, você pode reativar ou excluir a conta.':'Equipe atualizada')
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
 if(page===1&&$('#gross')){updateScale();toast('Estoque atualizado.')}
 else {
 render()
 document.querySelectorAll('input[type=search]').forEach((x,i)=>{if(filters[i]){x.value=filters[i];x.dispatchEvent(new Event("input"))}})
 }
 }
 if($('#sync'))$('#sync').textContent='Atualizado às '+date(Date.now(),{timeStyle:'short'})
 }catch{if($('#sync'))$('#sync').textContent='Sem sincronização'}finally{polling=false}
}
setInterval(sync,15000)
document.addEventListener('visibilitychange',sync)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
start()
