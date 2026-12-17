import { useEffect, useState, useRef, type MouseEvent, type ReactNode } from 'react';
import { asset, Icon, Pixel, Heading, Divider } from './components/Visual';
import { Home, Team } from './components/Pages';
import { Store } from './components/Store';
import { Checkout } from './components/Checkout';
import { Modal, type ModalContent } from './components/Modal';
import { AuthPage, RecoveryPage, PlayerHead, authApi, type User } from './components/Auth';
import { ForumPage, ControlPanel, AccountSettings, canMod, communityApi, defaultSettings, type SiteSettings } from './components/Community';
import { ProfilePage } from './components/Profile';
import { RoleBadge, roleInfo } from './components/Roles';
import { modals, type Notice, type IconName } from './data';
import { brand, setBrandName, useBrandName } from './brand';

export type Page = 'inicio' | 'loja' | 'checkout' | 'equipe' | 'leaderboard' | 'ajuda' | 'login' | 'registro' | 'conta' | 'esqueci-senha' | 'redefinir-senha' | 'perfil' | 'forum' | 'admin' | 'mod' | 'configuracoes';
const pages: { key: Page; label: string; icon: IconName }[] = [{key:'inicio',label:'Início',icon:'home'},{key:'loja',label:'Loja',icon:'bag'},{key:'forum',label:'Fórum',icon:'forum'},{key:'equipe',label:'Equipe',icon:'team'},{key:'leaderboard',label:'Leaderboard',icon:'trophy'},{key:'ajuda',label:'Ajuda',icon:'help'}];
const valid = new Set<string>([...pages.map(p=>p.key),'checkout','login','registro','conta','esqueci-senha','redefinir-senha','admin','mod','configuracoes']);
const pathFor = (page: Page) => `/${page}`;
function readPage(): Page | '404' {
  const path = location.pathname.replace(/^\/+|\/+$/g,'');
  if(/^forum(?:\/[a-z0-9-]+){0,2}$/.test(path))return 'forum';
  if(/^perfil\/[A-Za-z0-9_]{3,16}$/.test(path))return 'perfil';
  return !path ? 'inicio' : valid.has(path) ? path as Page : '404';
}
function Link({ page, navigate, children, className, current }: {page: Page; navigate:(p:Page)=>void; children:ReactNode; className?:string; current?:boolean}) {
  function click(e:MouseEvent<HTMLAnchorElement>) { if(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(page); }
  return <a href={pathFor(page)} className={className} aria-current={current?'page':undefined} onClick={click}>{children}</a>;
}
function Loading({ visible }: {visible:boolean}) {
  return <div className={`loading${visible?'':' hidden'}`} role="status" aria-label="Carregando" aria-hidden={!visible}><img src={asset(brand.assets.loading)} alt="" /></div>;
}
function Navbar({page,navigate,user,checking,onLogout}:{page:Page|'404';navigate:(p:Page)=>void;user:User|null;checking:boolean;onLogout:()=>Promise<void>}) {
 const [open,setOpen]=useState(false),[error,setError]=useState('');const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);};},[]);
 useEffect(()=>{setOpen(false);},[page,user?.id]);

  return <header className="top"><nav aria-label="Navegação principal">
    {pages.map(({key,label,icon})=><Link key={key} page={key} navigate={navigate} current={page===key} className={`button nav${page===key&&key!=='inicio'?' active':''}`}><Icon name={icon}/><Pixel>{label}</Pixel></Link>)}
    <div className="nav-account" ref={ref}>{user?<><button type="button" aria-expanded={open} aria-controls="account-menu" className="button account-button" onClick={()=>{setOpen(!open);setError('');}}><PlayerHead nickname={user.nickname}/><span className="nav-user-info"><span style={{color:roleInfo[user.role].tone}}>{user.nickname}</span><RoleBadge role={user.role}/></span><span className="account-arrow">▾</span></button>{open&&<div id="account-menu" className="account-popup"><div className="account-popup-head"><PlayerHead nickname={user.nickname}/><div><b style={{color:roleInfo[user.role].tone}}>{user.nickname}</b><RoleBadge role={user.role}/></div></div>{([{p:'conta',label:'Perfil',icon:'♟'},{p:'configuracoes',label:'Configurações',icon:'⚙'},...(user.role==='admin'?[{p:'admin',label:'Admin',icon:'◆'}]:[]),...(canMod(user)?[{p:'mod',label:'Moderação',icon:'⚑'}]:[])] as {p:Page;label:string;icon:string}[]).map(item=><button key={item.p} onClick={()=>{setOpen(false);navigate(item.p);}}><span>{item.icon}</span>{item.label}</button>)}<button className="popup-logout" onClick={()=>{void onLogout().then(()=>setOpen(false)).catch(e=>setError(e.message));}}><span>↪</span>Sair</button>{error&&<small role="alert">{error}</small>}</div>}</>:!checking?<Link page="login" navigate={navigate} current={page==='login'||page==='registro'} className={`button nav${page==='login'||page==='registro'?' active':''}`}><Icon name="team"/><Pixel>Entrar</Pixel></Link>:<span className="account-wait" aria-hidden="true"/>}</div>
  </nav></header>;
}
function Footer({onNotice,settings}:{onNotice:(notice:Notice)=>void;settings:SiteSettings}) {
  const name=useBrandName();
  return <footer><div className="footer-brand"><img src={asset(brand.assets.mark)} alt=""/><span>{name}</span></div><div className="socials">
    <button className="button" onClick={()=>settings.discord?window.open(settings.discord,'_blank','noopener,noreferrer'):onNotice('discord')}><Icon name="discord"/>Discord</button><button className="button" onClick={()=>settings.twitter?window.open(settings.twitter,'_blank','noopener,noreferrer'):onNotice('twitter')}><Icon name="x"/>Twitter / X</button><button className="button" onClick={()=>settings.contact?location.assign(`mailto:${settings.contact}`):onNotice('contact')}><Icon name="mail"/>Contato</button>
  </div><p>{name} não é afiliado, associado, autorizado, endossado ou oficialmente conectado à Microsoft ou à Mojang Studios.</p><p>© 2026 {name} — Demonstração.</p></footer>;
}
function InfoPage({kind,navigate}:{kind:'leaderboard'|'ajuda'|'404';navigate:(p:Page)=>void}) {
  const name=useBrandName();
  const [title,description]=kind==='404'?['Página não encontrada','O endereço solicitado não existe.']:modals()[kind==='ajuda'?'help':'leaderboard'];
  return <section className="page info-page"><Heading eyebrow={name} title={kind==='404'?'404':kind==='ajuda'?'Ajuda':'Leaderboard'} description={kind==='leaderboard'?'Ranking dos jogadores.':kind==='ajuda'?'Central de atendimento.':'Confira o endereço informado.'}/><article className="panel info-panel"><img src={asset('barrier.webp')} alt=""/><h2><Pixel>{title}</Pixel></h2><p>{description}</p><Link page="inicio" navigate={navigate} className="button">Voltar ao início</Link></article><Divider bottom/></section>;
}
export function App() {
  const [settings,setSettings]=useState<SiteSettings>(defaultSettings);
  const name=useBrandName();
  useEffect(()=>{communityApi<SiteSettings>('/site/settings').then(setSettings).catch(()=>{});},[]);
  useEffect(()=>{setBrandName(settings.brandName);},[settings.brandName]);
  const [route,setRoute]=useState({page:readPage(),revision:0});
  const [readyRevision,setReadyRevision]=useState(-1);
  const [modal,setModal]=useState<ModalContent|null>(null);
  const [user,setUser]=useState<User|null>(null);
  const [checking,setChecking]=useState(true);
  const [sessionError,setSessionError]=useState('');
  const loading=readyRevision!==route.revision;
  useEffect(()=>{let active=true;authApi('/me').then(r=>{if(active)setUser(r.user);}).catch(()=>{if(active)setSessionError('Não foi possível verificar a sessão. Recarregue a página para tentar novamente.');}).finally(()=>{if(active)setChecking(false);});return()=>{active=false;};},[]);
  function changeRoute() {setModal(null);setRoute(prev=>({page:readPage(),revision:prev.revision+1}));window.scrollTo({top:0,behavior:'instant'});}
  useEffect(()=>{if(location.pathname==='/'||location.hash&&valid.has(location.hash.slice(1))){history.replaceState(null,'',pathFor(valid.has(location.hash.slice(1))?location.hash.slice(1) as Page:'inicio'));changeRoute();}const pop=()=>changeRoute();window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);
  useEffect(()=>{const start=performance.now();let timer:number|undefined;const finish=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>setReadyRevision(route.revision),Math.max(0,950-(performance.now()-start)));};if(document.readyState==='complete'||route.revision>0)finish();else window.addEventListener('load',finish,{once:true});const fallback=window.setTimeout(()=>setReadyRevision(route.revision),3500);return()=>{window.clearTimeout(timer);window.clearTimeout(fallback);window.removeEventListener('load',finish);};},[route.revision]);
  function navigate(page:Page){if(location.pathname!==pathFor(page)||location.hash)history.pushState(null,'',pathFor(page));changeRoute();}
  function notice(key:Notice){const [title,description]=modals()[key];setModal({title,description,image:'barrier'});}
  const page=route.page;
  useEffect(()=>{if(route.revision===0)return;let active=true;authApi('/me').then(r=>{if(active)setUser(r.user);}).catch(()=>{});return()=>{active=false;};},[route.revision]);
  useEffect(()=>{const refresh=()=>{authApi('/me').then(r=>setUser(r.user)).catch(()=>{});};window.addEventListener('focus',refresh);const timer=window.setInterval(refresh,45000);return()=>{window.removeEventListener('focus',refresh);window.clearInterval(timer);};},[]);
  useEffect(()=>{const titleName=settings.brandName||name;document.title=page==='inicio'?`${titleName} — ${settings.headline}`:`${titleName} — ${pages.find(p=>p.key===page)?.label??({login:'Entrar',registro:'Criar conta',conta:'Minha conta',perfil:'Perfil',admin:'Administração',mod:'Moderação',configuracoes:'Configurações',checkout:'Checkout','esqueci-senha':'Recuperar senha','redefinir-senha':'Nova senha','404':'Página não encontrada'} as Record<string,string>)[page]}`;},[page,settings.headline,settings.brandName,name]);
  return <><Loading visible={loading}/><div className="site-shell" inert={loading}><Navbar page={page} navigate={navigate} user={user} checking={checking} onLogout={async()=>{await authApi('/logout',{});setUser(null);navigate('inicio');}}/><main id="main" key={route.revision}>
    {page==='inicio'?<Home headline={settings.headline} serverIp={settings.serverIp} onMode={mode=>setModal({title:mode[0],image:mode[1],description:mode[3]})}/>:page==='loja'?<Store user={user} checking={checking} navigate={navigate}/>:page==='checkout'?<Checkout user={user} checking={checking} navigate={navigate}/>:page==='equipe'?<Team/>:page==='forum'?<ForumPage user={user} checking={checking}/>:page==='admin'||page==='mod'?<ControlPanel user={user} checking={checking} admin={page==='admin'} onSettings={setSettings}/>:page==='configuracoes'?<AccountSettings user={user} checking={checking} onUpdate={setUser}/>:page==='esqueci-senha'||page==='redefinir-senha'?<RecoveryPage reset={page==='redefinir-senha'} navigate={navigate} onReset={()=>setUser(null)}/>:page==='login'||page==='registro'?(user?<ProfilePage nickname={user.nickname} user={user} checking={checking} onUpdate={setUser} onLogout={()=>{setUser(null);navigate('inicio');}}/>:<AuthPage mode={page} navigate={navigate} onSuccess={u=>{setSessionError('');setUser(u);navigate('inicio');}}/>):page==='perfil'?<ProfilePage nickname={location.pathname.split('/')[2]} user={user} checking={checking} onUpdate={setUser} onLogout={()=>{setUser(null);navigate('inicio');}}/>:page==='conta'?(checking?<p className="session-message">Verificando sessão...</p>:user?<ProfilePage nickname={user.nickname} user={user} checking={checking} onUpdate={setUser} onLogout={()=>{setUser(null);navigate('inicio');}}/>:<AuthPage mode="login" navigate={navigate} onSuccess={u=>{setSessionError('');setUser(u);navigate('conta');}}/>):<InfoPage kind={page} navigate={navigate}/>}
    {sessionError&&<p className="session-message" role="status">{sessionError}</p>}
  </main><Footer onNotice={notice} settings={settings}/></div><Modal content={modal} onClose={()=>setModal(null)}/></>;
}
