import {createServer} from 'node:http';
import {randomBytes,randomUUID,scrypt as scryptCb,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {config,root} from './config.mjs';
import {openDatabase,keys,hash} from './db.mjs';
import {publicUser,profileUser,roleOf,roles} from './roles.mjs';
import {community,settings,banned} from './community.mjs';
import brand from './brand.mjs';
import {createOrder,confirmOrder,getOrder,handleWebhook,paymentConfigResponse} from './checkout.mjs';
import {mailConfigured,sendReset} from './mail.mjs';
const dist=resolve(root,'dist'), db=await openDatabase();
const secure=config.FADE_SECURE_COOKIE==='1',scrypt=promisify(scryptCb),ttl=30*86400000;
const str=x=>typeof x==='string'?x:'';
const dummySalt=randomBytes(16).toString('hex');
function cookie(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fade_session='))?.slice(13)||'';}
function cookieHeader(token,maxAge){return `fade_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure?'; Secure':''}`;}
function json(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));}
const error=(res,status,message)=>json(res,status,{error:message});
const fail=(status,message)=>Object.assign(new Error(message),{status});
const version=u=>u.sessionVersion||0;
async function session(tx,req,user){const token=randomBytes(32).toString('hex');if(cookie(req))tx.del(keys.session(hash(cookie(req))));tx.put(keys.session(hash(token)),{userId:user.id,version:version(user),expires:Date.now()+ttl});return token;}
async function currentUser(tx,req){const token=cookie(req);if(!token)return null;const key=keys.session(hash(token));const sess=await tx.get(key);if(!sess)return null;const u=await tx.get(keys.user(sess.userId));if(!u||banned(u)||sess.expires<=Date.now()||sess.version!==version(u)){tx.del(key);return null;}if(!u.lastSeen||u.lastSeen<Date.now()-30000){u.lastSeen=Date.now();tx.put(keys.user(u.id),u);}return u;}
const attempts=new Map();function limited(req,kind='auth',max=30){const now=Date.now(),key=kind+':'+(req.socket.remoteAddress||'unknown');for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);const r=attempts.get(key)||{count:0,until:now+15*60000};r.count++;attempts.set(key,r);return r.count>max;}
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw fail(415,'Formato inválido.');let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>65536)throw fail(413,'Solicitação muito grande.');chunks.push(c);}try{const o=JSON.parse(Buffer.concat(chunks).toString());if(!o||typeof o!=='object'||Array.isArray(o))throw Error();return o;}catch{throw fail(400,'Dados inválidos.');}}
function originOk(req){const origin=req.headers.origin;if(origin){let allowed=false;try{allowed=config.FADE_ORIGIN?origin===config.FADE_ORIGIN:new URL(origin).host===req.headers.host;}catch{}if(!allowed)return false;}return req.headers['sec-fetch-site']!=='cross-site';}
async function rawBody(req,max=262144){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>max)throw fail(413,'Solicitação muito grande.');chunks.push(c);}return Buffer.concat(chunks).toString('utf8');}
async function lookup(tx,identifier){const id=await tx.get(identifier.includes('@')?keys.email(identifier):keys.nick(identifier));return id?tx.get(keys.user(id)):null;}
function checkPassword(password,confirmation){if(password.length<8||password.length>128)throw fail(400,'A senha deve ter entre 8 e 128 caracteres.');if(password!==confirmation)throw fail(400,'As senhas não coincidem.');}
async function passwordFields(password){const salt=randomBytes(16).toString('hex');return {salt,digest:(await scrypt(password,salt,64)).toString('hex')};}
const profilePath=/^\/api\/profiles\/([A-Za-z0-9_]{3,16})(?:\/wall(?:\/([a-f0-9-]{36}))?)?$/;
const wallPrefix=u=>`wall:${u.id}:`;
async function byNick(tx,nick){const id=await tx.get(keys.nick(nick));return id?tx.get(keys.user(id)):null;}
function canDelete(viewer,target,message){return !!viewer&&(viewer.id===target.id||viewer.id===message.authorId||roleOf(viewer)==='admin');}
async function readProfile(tx,req,nick){
 const target=await byNick(tx,nick);if(!target)throw fail(404,'Perfil não encontrado.');
 const viewer=await currentUser(tx,req);const all=(await tx.list(wallPrefix(target))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id));
 const messages=[];const authors=new Map();for(const m of all.slice(0,100)){if(!authors.has(m.authorId))authors.set(m.authorId,await tx.get(keys.user(m.authorId)));const author=authors.get(m.authorId);messages.push({id:m.id,text:m.text,createdAt:m.createdAt,author:{nickname:author?.nickname||m.authorNickname,role:roleOf(author)},canDelete:canDelete(viewer,target,m)});}
 return {profile:profileUser(target),messages,total:all.length};
}
async function api(req,res,path){
 const webhookMatch=path.match(/^\/api\/payments\/webhook\/([a-z0-9_-]+)$/);
 if(webhookMatch){if(req.method!=='POST')return error(res,405,'Método não permitido.');const raw=await rawBody(req);return json(res,200,await handleWebhook(db,webhookMatch[1],{headers:req.headers,rawBody:raw,query:new URL(req.url,'http://localhost').searchParams}));}
 if(path==='/api/checkout/config'&&req.method==='GET')return json(res,200,paymentConfigResponse());
 if(path==='/api/checkout/order'&&req.method==='POST'){
  if(!originOk(req))return error(res,403,'Origem não autorizada.');
  if(limited(req,'checkout',30))return error(res,429,'Muitas tentativas. Tente novamente mais tarde.');
  const d=await body(req);return json(res,201,await createOrder(db,d));
 }
 const orderMatch=path.match(/^\/api\/checkout\/order\/([a-f0-9-]{36})(?:\/(confirm))?$/);
 if(orderMatch){
  if((orderMatch[2]&&req.method!=='POST')||(!orderMatch[2]&&req.method!=='GET'))return error(res,405,'Método não permitido.');
  if(req.method==='POST'&&!originOk(req))return error(res,403,'Origem não autorizada.');
  if(limited(req,'checkout-status',300))return error(res,429,'Muitas tentativas. Tente novamente mais tarde.');
  return json(res,200,orderMatch[2]?await confirmOrder(db,orderMatch[1]):await getOrder(db,orderMatch[1]));
 }
 if(/^\/api\/(site|forum|admin|mod)\//.test(path)){
  if(req.method==='POST'){if(!originOk(req))return error(res,403,'Origem não autorizada.');}
  const data=req.method==='POST'?await body(req):{};
  return json(res,200,await db.transaction(async tx=>community(tx,await currentUser(tx,req),path,req.method,data)));
 }

 const match=path.match(profilePath);
 if(match&&req.method==='GET'&&!path.includes('/wall'))return json(res,200,await db.transaction(tx=>readProfile(tx,req,match[1])));

 if(path==='/api/team'&&req.method==='GET'){const team=await db.transaction(async tx=>(await tx.list('user:')).filter(u=>roleOf(u)!=='membro'&&!banned(u)).map(u=>({nickname:u.nickname,role:roleOf(u)})).sort((a,b)=>roles.indexOf(a.role)-roles.indexOf(b.role)||a.nickname.localeCompare(b.nickname)));return json(res,200,{team});}
 if(path==='/api/auth/me'&&req.method==='GET'){const u=await db.transaction(tx=>currentUser(tx,req));return json(res,200,{user:u?publicUser(u):null});}
 if(!match&&path!=='/api/profile/me'&&!['/api/auth/register','/api/auth/login','/api/auth/logout','/api/auth/forgot','/api/auth/reset'].includes(path))return error(res,404,'Rota não encontrada.');
 if(req.method!=='POST')return error(res,405,'Método não permitido.');
 const origin=req.headers.origin;if(origin){let allowed=false;try{allowed=config.FADE_ORIGIN?origin===config.FADE_ORIGIN:new URL(origin).host===req.headers.host;}catch{}if(!allowed)return error(res,403,'Origem não autorizada.');}if(req.headers['sec-fetch-site']==='cross-site')return error(res,403,'Origem não autorizada.');
 const d=await body(req);
 if(path==='/api/profile/me'){
  const bio=str(d.bio).trim(),pronouns=str(d.pronouns).trim();if(typeof d.bio!=='string'||typeof d.pronouns!=='string'||bio.length>500||pronouns.length>40)return error(res,400,'Biografia: até 500 caracteres. Pronomes: até 40.');
  const u=await db.transaction(async tx=>{const viewer=await currentUser(tx,req);if(!viewer)throw fail(401,'Entre na sua conta.');viewer.bio=bio;viewer.pronouns=pronouns;tx.put(keys.user(viewer.id),viewer);return viewer;});return json(res,200,{user:publicUser(u)});
 }
 if(match){
  if(!path.includes('/wall'))return error(res,405,'Método não permitido.');
  const [,nick,messageId]=match;
  const result=await db.transaction(async tx=>{const viewer=await currentUser(tx,req);if(!viewer)throw fail(401,'Entre na sua conta.');const target=await byNick(tx,nick);if(!target)throw fail(404,'Perfil não encontrado.');
   if(messageId){const key=wallPrefix(target)+messageId;const m=await tx.get(key);if(!m)throw fail(404,'Recado não encontrado.');if(!canDelete(viewer,target,m))throw fail(403,'Você não pode excluir este recado.');tx.del(key);return {deleted:true};}
   const text=str(d.text).trim();if(!text||text.length>500)throw fail(400,'Escreva um recado de 1 a 500 caracteres.');
   if(viewer.lastWallPostAt>Date.now()-5000)throw fail(429,'Aguarde alguns segundos antes de publicar novamente.');
   const id=randomUUID();const message={id,authorId:viewer.id,authorNickname:viewer.nickname,text,createdAt:new Date().toISOString()};viewer.lastWallPostAt=Date.now();tx.put(keys.user(viewer.id),viewer);tx.put(wallPrefix(target)+id,message);return {id};
  });return json(res,messageId?200:201,result);
 }

 if(path.endsWith('/logout')){await db.transaction(tx=>{if(cookie(req))tx.del(keys.session(hash(cookie(req))));});return json(res,200,{user:null},{'Set-Cookie':cookieHeader('',0)});}
 if(limited(req,path.endsWith('/forgot')?'forgot':'auth',path.endsWith('/forgot')?8:30))return error(res,429,'Muitas tentativas. Tente novamente mais tarde.');
 const password=str(d.password);
 if(path.endsWith('/register')){
  const nickname=str(d.nickname).trim(),email=str(d.email).trim().toLowerCase();
  if(!/^[A-Za-z0-9_]{3,16}$/.test(nickname))return error(res,400,'Nickname inválido. Use de 3 a 16 letras, números ou _.');
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)return error(res,400,'Informe um e-mail válido.');
  checkPassword(password,d.confirmPassword);const fields=await passwordFields(password);
  const result=await db.transaction(async tx=>{if(!(await settings(tx)).registrationEnabled)throw fail(403,'Registros temporariamente desativados.');if(await tx.get(keys.nick(nickname))||await tx.get(keys.email(email)))throw fail(409,'Nickname ou e-mail já cadastrado.');const user={id:randomUUID(),nickname,email,...fields,role:'membro',sessionVersion:0,createdAt:new Date().toISOString(),bio:'',pronouns:''};tx.put(keys.user(user.id),user);tx.put(keys.nick(nickname),user.id);tx.put(keys.email(email),user.id);return {user,token:await session(tx,req,user)};});return json(res,201,{user:publicUser(result.user)},{'Set-Cookie':cookieHeader(result.token,ttl/1000)});
 }
 if(path.endsWith('/forgot')){
  if(!mailConfigured())return error(res,503,'A recuperação por e-mail ainda não está configurada. Entre em contato com a equipe.');
  const identifier=str(d.identifier).trim().toLowerCase();if(!identifier||identifier.length>254)return error(res,400,'Informe o nickname ou e-mail.');
  const token=randomBytes(32).toString('hex'),tokenHash=hash(token);
  const recipient=await db.transaction(async tx=>{const u=await lookup(tx,identifier);if(!u||u.resetRequestedAt>Date.now()-60000)return null;if(u.resetHash)tx.del(keys.reset(u.resetHash));u.resetHash=tokenHash;u.resetRequestedAt=Date.now();tx.put(keys.user(u.id),u);tx.put(keys.reset(tokenHash),{userId:u.id,expires:Date.now()+30*60000});return {email:u.email,brandName:(await settings(tx)).brandName};});
  // Identical public response for known and unknown accounts; never log the token.
  if(recipient)try{await sendReset(recipient.email,token,recipient.brandName);}catch{console.error('Não foi possível enviar e-mail de recuperação. Verifique a configuração SMTP.');}
  return json(res,200,{user:null,message:'Se a conta existir, você receberá as instruções por e-mail.'});
 }
 if(path.endsWith('/reset')){
  const token=str(d.token);if(!/^[a-f0-9]{64}$/.test(token))return error(res,400,'Link inválido ou expirado.');checkPassword(password,d.confirmPassword);const fields=await passwordFields(password),tokenHash=hash(token);
  await db.transaction(async tx=>{const reset=await tx.get(keys.reset(tokenHash));if(!reset||reset.expires<=Date.now())throw fail(400,'Link inválido ou expirado.');const u=await tx.get(keys.user(reset.userId));if(!u||u.resetHash!==tokenHash)throw fail(400,'Link inválido ou expirado.');delete u.resetHash;Object.assign(u,fields,{sessionVersion:version(u)+1});tx.put(keys.user(u.id),u);tx.del(keys.reset(tokenHash));});return json(res,200,{user:null,message:'Senha alterada com sucesso.'},{'Set-Cookie':cookieHeader('',0)});
 }
 const identifier=str(d.identifier).trim().toLowerCase();if(!identifier||identifier.length>254||!password||password.length>128)return error(res,401,'Nickname, e-mail ou senha incorretos.');
 const u=await db.transaction(tx=>lookup(tx,identifier));const digest=await scrypt(password,u?.salt||dummySalt,64);if(!u||!timingSafeEqual(digest,Buffer.from(u.digest,'hex')))return error(res,401,'Nickname, e-mail ou senha incorretos.');
 const result=await db.transaction(async tx=>{const fresh=await tx.get(keys.user(u.id));if(!fresh||fresh.digest!==u.digest)throw fail(401,'Nickname, e-mail ou senha incorretos.');if(banned(fresh))throw fail(403,'Sua conta está suspensa.');return {user:fresh,token:await session(tx,req,fresh)};});return json(res,200,{user:publicUser(result.user)},{'Set-Cookie':cookieHeader(result.token,ttl/1000)});
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.gif':'image/gif','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json'};
const server=createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');try{
 const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(path.startsWith('/api/'))return await api(req,res,path);
 if(process.env.FADE_API_ONLY==='1')return error(res,404,'Rota não encontrada.');
 if(!['GET','HEAD'].includes(req.method))return error(res,405,'Método não permitido.');
 let target=resolve(dist,'.'+path);if(target!==dist&&!target.startsWith(dist+sep))return error(res,404,'Não encontrado.');
 let exists=false;try{exists=statSync(target).isFile();}catch{}if(!exists){if(extname(path)||path.startsWith('/assets/'))return error(res,404,'Arquivo não encontrado.');target=resolve(dist,'index.html');}
 if(!statSync(target).isFile())return error(res,404,'Não encontrado.');res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Cache-Control':target.endsWith('index.html')?'no-cache':'public, max-age=3600'});if(req.method==='HEAD')return res.end();createReadStream(target).pipe(res);
 }catch(e){if(!res.headersSent)error(res,e.status||500,e.status?e.message:'Erro interno do servidor.');else res.end();if(!e.status)console.error(e);}});
server.listen(Number(process.env.FADE_PORT||3000),process.env.FADE_HOST||'127.0.0.1',()=>console.log(`${brand.name} API disponível na porta ${server.address().port}`));
