import {randomUUID} from 'node:crypto';
import {keys} from './db.mjs';
import {roles,roleOf,profileUser,isModeratorRole} from './roles.mjs';
import brand from './brand.mjs';
export const isModerator=u=>!!u&&isModeratorRole(roleOf(u));
export const isAdmin=u=>!!u&&roleOf(u)==='admin';
export const banned=u=>!!u?.ban&&(u.ban.until===null||u.ban.until>Date.now());
const fail=(status,message)=>Object.assign(Error(message),{status});
const text=(v,max,min=0)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw fail(400,`Texto deve ter entre ${min} e ${max} caracteres.`);return v.trim();};
const now=()=>new Date().toISOString();
const defaults=[['anuncios','Anúncios','Novidades e atualizações do servidor','Comunidade','admin'],['discussoes','Discussões Gerais','Converse com a comunidade sobre assuntos diversos!','Comunidade'],['suporte','Suporte','Precisa de ajuda? Pergunte aqui!','Funcionais'],['bugs','Bugs','Reporte erros encontrados no servidor!','Funcionais'],['sugestoes','Sugestões','Compartilhe suas ideias para melhorar o servidor.','Funcionais'],['denuncias','Denúncias','Denuncie possíveis infratores do servidor.','Funcionais','member',true],['revisoes','Revisões','Solicite uma revisão de punição.','Funcionais','member',true],['aplicacoes-equipe','Aplicações Equipe','Candidate-se à equipe de moderação!','Aplicações','member',true],['aplicacoes-criadores','Aplicação Criadores','Candidate-se à equipe de parceiros!','Aplicações','member',true]].map(([id,name,description,group,write='member',privateTopic=false])=>({id,name,description,group,write,privateTopic,parentId:''}));
const defaultSettings={brandName:brand.name,discord:'',twitter:'',contact:'',serverIp:'',headline:brand.tagline,forumEnabled:true,registrationEnabled:true};
export async function settings(tx){return {...defaultSettings,...await tx.get('site:settings')};}
const categories=async tx=>(await tx.get('site:categories'))??defaults;
const topicKey=id=>`topic:${id}`;
const replyKey=(id,rid)=>`reply:${id}:${rid}`;
const idValid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const audit=(tx,u,action,target,detail='')=>{const id=randomUUID();tx.put(`audit:${id}`,{id,actor:u.nickname,action,target,detail,createdAt:now()});};
const canSee=(u,t,cats)=>!!u&&!!cats.find(c=>c.id===t.categoryId)&&(!cats.find(c=>c.id===t.categoryId).privateTopic||isModerator(u)||u.id===t.authorId);
const safeUser=u=>({...profileUser(u),ban:banned(u)?u.ban:null});
const rank=u=>roles.indexOf(roleOf(u));
const canTarget=(actor,target)=>actor.id!==target.id&&rank(actor)<rank(target);
const recent=a=>a.sort((x,y)=>y.createdAt.localeCompare(x.createdAt));
async function decorate(tx,rows){const cache=new Map();return Promise.all(rows.map(async row=>{if(!cache.has(row.authorId))cache.set(row.authorId,tx.get(keys.user(row.authorId)));const u=await cache.get(row.authorId);return {...row,author:{nickname:u?.nickname||row.authorNickname,role:roleOf(u)}};}));}
function url(v){const s=text(v,300);if(!s)return '';try{const u=new URL(s);if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error();if(u.username||u.password)throw Error();return u.href;}catch{throw fail(400,'Use um link HTTP ou HTTPS válido.');}}
function requireMod(u){if(!isModerator(u))throw fail(403,'Acesso restrito à moderação.');}
function requireAdmin(u){if(!isAdmin(u))throw fail(403,'Acesso restrito a administradores.');}
export async function community(tx,u,path,method,d){
 if(path==='/api/site/settings'&&method==='GET')return settings(tx);
 if(!u)throw fail(401,'Entre na sua conta.');
 if(banned(u))throw fail(403,'Sua conta está suspensa.');
 const post=method==='POST';if(!post&&method!=='GET')throw fail(405,'Método inválido.');
 if(path.startsWith('/api/admin/')){requireAdmin(u);
  if(path==='/api/admin/settings'&&post){const brandName=text(typeof d.brandName==='string'&&d.brandName.trim()?d.brandName:brand.name,40,1);if(/[\u0000-\u001f\u007f<>]/.test(brandName))throw fail(400,'Nome do site inválido.');const s={brandName,discord:url(d.discord),twitter:url(d.twitter),contact:text(d.contact,254),serverIp:text(d.serverIp,100),headline:text(d.headline,140,1),forumEnabled:d.forumEnabled===true,registrationEnabled:d.registrationEnabled===true};if(s.contact&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.contact))throw fail(400,'E-mail inválido.');tx.put('site:settings',s);audit(tx,u,'Configurações do site',s.brandName);return s;}
  if(path==='/api/admin/orders'){
   if(!post)return {orders:(await tx.list('order:')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,200).map(o=>({id:o.id,status:o.status,provider:o.provider,amountCents:o.amountCents,currency:o.currency,items:o.items||[],customer:o.customer||null,createdAt:o.createdAt,updatedAt:o.updatedAt,paidAt:o.paidAt||null}))};
   if(!idValid(d.id))throw fail(400,'Pedido inválido.');const key=`order:${d.id}`,o=await tx.get(key);if(!o)throw fail(404,'Pedido não encontrado.');
   if(d.action==='confirm'){if(o.status==='cancelled')throw fail(409,'Pedido cancelado não pode ser confirmado.');if(o.status!=='paid'){o.status='paid';o.paidAt=now();o.updatedAt=now();o.confirmedBy=u.nickname;tx.put(key,o);}audit(tx,u,'Confirmar pedido',o.id,o.customer?.nickname||'');return {ok:true,status:o.status};}
   if(d.action==='cancel'){if(o.status==='paid')throw fail(409,'Pedido já foi pago.');if(o.status!=='cancelled'){o.status='cancelled';o.updatedAt=now();tx.put(key,o);}audit(tx,u,'Cancelar pedido',o.id,o.customer?.nickname||'');return {ok:true,status:o.status};}
   throw fail(400,'Ação inválida.');
  }
  if(path==='/api/admin/categories'){
   const list=await categories(tx);if(!post)return {categories:list};
   const action=d.action;const id=text(d.id,48,1);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw fail(400,'Identificador inválido.');
   if(action==='delete'){if(list.some(c=>c.parentId===id)||(await tx.list('topic:')).some(t=>t.categoryId===id))throw fail(409,'Remova ou mova os tópicos e subcategorias primeiro.');tx.put('site:categories',list.filter(c=>c.id!==id));audit(tx,u,'Excluir categoria',id);return {ok:true};}
   if(action!=='save')throw fail(400,'Ação inválida.');const parentId=text(d.parentId||'',48);const parent=list.find(c=>c.id===parentId);if(parentId&&(!parent||parent.parentId||parentId===id||list.some(c=>c.parentId===id)))throw fail(400,'Escolha uma categoria principal válida.');
   const entry={id,name:text(d.name,60,1),description:text(d.description,240),group:parent?parent.group:text(d.group,60,1),parentId,write:d.write==='admin'?'admin':'member',privateTopic:d.privateTopic===true||!!parent?.privateTopic};if(['novo','topico'].includes(id))throw fail(400,'Identificador reservado.');const existing=list.find(c=>c.id===id);if(existing?.privateTopic&&!entry.privateTopic&&(await tx.list('topic:')).some(t=>t.categoryId===id))throw fail(409,'Não é possível tornar públicos tópicos privados existentes.');const next=list.some(c=>c.id===id)?list.map(c=>c.id===id?entry:c):[...list,entry];if(next.length>80)throw fail(400,'Limite de categorias atingido.');if(entry.privateTopic)for(const child of next.filter(c=>c.parentId===id))child.privateTopic=true;tx.put('site:categories',next);audit(tx,u,'Salvar categoria',id);return {ok:true};
  }
  if(path==='/api/admin/role'&&post){const targetId=await tx.get(keys.nick(text(d.nickname,16,3)));const target=targetId?await tx.get(keys.user(targetId)):null;if(!target)throw fail(404,'Usuário não encontrado.');if(!canTarget(u,target)||!roles.includes(d.role)||d.role==='admin')throw fail(403,'Admins só podem ser atribuídos pelo terminal; não altere cargos iguais ou superiores.');target.role=d.role;tx.put(keys.user(target.id),target);audit(tx,u,'Alterar cargo',target.nickname,d.role);return {ok:true};}
 }
 if(path.startsWith('/api/mod/')){requireMod(u);
  if(path==='/api/mod/users'&&!post)return {users:(await tx.list('user:')).map(safeUser).sort((a,b)=>a.nickname.localeCompare(b.nickname))};
  if(path==='/api/mod/log'&&!post)return {logs:recent(await tx.list('audit:')).slice(0,200)};
  if(path==='/api/mod/ban'&&post){const targetId=await tx.get(keys.nick(text(d.nickname,16,3)));const target=targetId?await tx.get(keys.user(targetId)):null;if(!target)throw fail(404,'Usuário não encontrado.');if(!canTarget(u,target))throw fail(403,'Você não pode punir este cargo.');const reason=text(d.reason,400,3);if(d.action==='ban'){const days=Number(d.days);if(!Number.isInteger(days)||days<0||days>3650)throw fail(400,'Duração inválida.');target.ban={reason,until:days?Date.now()+days*86400000:null,by:u.nickname,createdAt:now()};target.sessionVersion=(target.sessionVersion||0)+1;}else if(d.action==='unban'){delete target.ban;}else throw fail(400,'Ação inválida.');tx.put(keys.user(target.id),target);audit(tx,u,d.action==='ban'?'Suspender conta':'Revogar suspensão',target.nickname,reason);return {ok:true};}
  if(path==='/api/mod/topics'&&!post){const cats=await categories(tx);return {topics:await decorate(tx,recent(await tx.list('topic:'))),categories:cats};}
 }
 if(path.startsWith('/api/forum/')){
  const s=await settings(tx);if(!s.forumEnabled&&!isModerator(u))throw fail(403,'Fórum temporariamente desativado.');const cats=await categories(tx);
  if(path==='/api/forum/index'&&!post){const topics=await decorate(tx,recent((await tx.list('topic:')).filter(t=>canSee(u,t,cats))));const online=(await tx.list('user:')).filter(a=>roleOf(a)!=='membro'&&!banned(a)&&a.lastSeen>Date.now()-120000).map(a=>({nickname:a.nickname,role:roleOf(a)}));const active=(await tx.list('user:')).filter(a=>!banned(a)&&a.lastSeen>Date.now()-120000).length;return {categories:cats,topics,online,active};}
  if(path==='/api/forum/topic'&&post){const c=cats.find(c=>c.id===d.categoryId);if(!c)throw fail(404,'Categoria não encontrada.');if(c.write==='admin'&&!isAdmin(u))throw fail(403,'Somente administradores podem publicar aqui.');const title=text(d.title,140,5),content=text(d.content,6000,3);if(u.lastForumPost>Date.now()-5000)throw fail(429,'Aguarde alguns segundos.');const id=randomUUID();const t={id,categoryId:c.id,title,content,authorId:u.id,authorNickname:u.nickname,createdAt:now(),updatedAt:now(),views:0,replies:0,pinned:false,locked:false,resolved:false};tx.put(topicKey(id),t);u.lastForumPost=Date.now();tx.put(keys.user(u.id),u);return {id};}
  const m=path.match(/^\/api\/forum\/topic\/([a-f0-9-]{36})(?:\/(reply|moderate|edit|delete-reply))?$/);if(m){const [,id,action]=m;const t=await tx.get(topicKey(id));if(!t||!canSee(u,t,cats))throw fail(404,'Tópico não encontrado.');const author=await tx.get(keys.user(t.authorId));const mod=isModerator(u)&&(u.id===t.authorId||!author||canTarget(u,author));
   if(!post&&!action){t.views=(t.views||0)+1;tx.put(topicKey(id),t);const [topic]=await decorate(tx,[t]);return {topic,replies:await decorate(tx,(await tx.list(`reply:${id}:`)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt))),canModerate:mod,canEdit:u.id===t.authorId||mod};}
   if(post&&action==='reply'){if(t.locked)throw fail(403,'Este tópico está fechado.');if(t.replies>=500)throw fail(409,'Limite de respostas do tópico atingido.');const content=text(d.content,6000,3);if(u.lastForumPost>Date.now()-5000)throw fail(429,'Aguarde alguns segundos.');const rid=randomUUID();tx.put(replyKey(id,rid),{id:rid,topicId:id,content,authorId:u.id,authorNickname:u.nickname,createdAt:now()});t.replies++;t.updatedAt=now();tx.put(topicKey(id),t);u.lastForumPost=Date.now();tx.put(keys.user(u.id),u);return {ok:true};}
   if(post&&action==='edit'){if(u.id!==t.authorId&&!mod)throw fail(403,'Sem permissão.');if(t.locked&&!mod)throw fail(403,'Tópico fechado.');t.title=text(d.title,140,5);t.content=text(d.content,6000,3);t.editedAt=now();tx.put(topicKey(id),t);if(mod&&u.id!==t.authorId)audit(tx,u,'Editar tópico',id);return {ok:true};}
   if(post&&action==='moderate'){if(!mod)throw fail(403,'Sem permissão para moderar este tópico.');if(d.action==='delete'){for(const r of await tx.list(`reply:${id}:`))tx.del(replyKey(id,r.id));tx.del(topicKey(id));}else if(['pinned','locked','resolved'].includes(d.action)){t[d.action]=!t[d.action];tx.put(topicKey(id),t);}else if(d.action==='move'){const c=cats.find(c=>c.id===d.categoryId),old=cats.find(c=>c.id===t.categoryId);if(!c||old.privateTopic&&!c.privateTopic)throw fail(400,'Não é possível tornar um tópico privado público.');t.categoryId=c.id;tx.put(topicKey(id),t);}else throw fail(400,'Ação inválida.');audit(tx,u,'Moderar tópico',id,d.action);return {ok:true};}
   if(post&&action==='delete-reply'){if(!idValid(d.replyId))throw fail(400,'Resposta inválida.');const r=await tx.get(replyKey(id,d.replyId));if(!r)throw fail(404,'Resposta não encontrada.');const a=await tx.get(keys.user(r.authorId));if(r.authorId!==u.id&&!(isModerator(u)&&(!a||canTarget(u,a))))throw fail(403,'Sem permissão.');tx.del(replyKey(id,r.id));t.replies=Math.max(0,t.replies-1);tx.put(topicKey(id),t);if(r.authorId!==u.id)audit(tx,u,'Excluir resposta',r.id);return {ok:true};}
  }
 }
 throw fail(404,'Rota não encontrada.');
}
