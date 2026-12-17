import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { PlayerHead, authApi, type PublicProfile, type User } from './Auth';
import { RoleBadge, roleInfo, type RoleKey } from './Roles';
import { Pixel, Divider } from './Visual';

type WallMessage = { id:string; text:string; createdAt:string; author:{nickname:string;role:RoleKey}; canDelete:boolean };
type ProfileData = { profile:PublicProfile; messages:WallMessage[]; total:number };
async function api<T>(path:string, data?:Record<string,string>):Promise<T> {
  const response=await fetch(`/api${path}`,{credentials:'same-origin',method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result)throw new Error(result?.error||'Não foi possível acessar o perfil.');
  return result as T;
}
const date=(value:string|null, withTime=false)=>value&&Number.isFinite(new Date(value).getTime())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',...(withTime?{timeStyle:'short'}:{})}).format(new Date(value)):'Não registrada';
const errorText=(error:unknown)=>error instanceof Error?error.message:'Não foi possível concluir.';
export function ProfilePage({nickname,user,checking,onUpdate,onLogout}:{nickname:string;user:User|null;checking:boolean;onUpdate:(user:User)=>void;onLogout:()=>void}) {
  const [data,setData]=useState<ProfileData|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState('');
  const [editing,setEditing]=useState(false),[bio,setBio]=useState(''),[pronouns,setPronouns]=useState(''),[text,setText]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const endpoint=`/profiles/${encodeURIComponent(nickname)}`;
  useEffect(()=>{let active=true;setLoading(true);setLoadError('');setData(null);api<ProfileData>(endpoint).then(result=>{if(active)setData(result);}).catch(e=>{if(active)setLoadError(errorText(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[endpoint,user?.id]);
  async function refresh(){setData(await api<ProfileData>(endpoint));}
  useEffect(()=>{const update=()=>{api<ProfileData>(endpoint).then(setData).catch(()=>{});};window.addEventListener('focus',update);return()=>window.removeEventListener('focus',update);},[endpoint]);
  const profile=data?.profile;
  const own=!!user&&user.nickname.toLowerCase()===nickname.toLowerCase();
  function startEdit(){setBio(profile?.bio??'');setPronouns(profile?.pronouns??'');setEditing(true);setError('');setNotice('');}
  async function action(work:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNotice('');try{await work();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  function save(e:FormEvent){e.preventDefault();void action(async()=>{const result=await api<{user:User}>('/profile/me',{bio,pronouns});onUpdate(result.user);setEditing(false);setNotice('Perfil atualizado.');await refresh();});}
  function post(e:FormEvent){e.preventDefault();void action(async()=>{await api(`${endpoint}/wall`,{text});setText('');await refresh();setNotice('Recado publicado.');});}
  async function share(){const url=new URL(`/perfil/${encodeURIComponent(profile?.nickname??nickname)}`,location.origin).href;try{await navigator.clipboard.writeText(url);setNotice('Link do perfil copiado.');}catch{window.prompt('Copie o link do perfil:',url);}}
  if(loading)return <section className="page profile-page"><p className="session-message">Carregando perfil...</p></section>;
  if(!profile||!data)return <section className="page profile-page"><article className="panel profile-fallback"><h1><Pixel>Perfil indisponível</Pixel></h1><p role="alert">{loadError||'Perfil não encontrado.'}</p><a href="/equipe" className="button">Voltar à equipe</a></article></section>;
  const role=roleInfo[profile.role];
  return <section className="page profile-page" style={{'--profile-tone':role.tone,'--profile-dark':role.dark} as CSSProperties}>
    <div className="profile-crumb"><a href="/inicio">Início</a><span>/</span><a href="/equipe">Comunidade</a><span>/</span><strong>{own?'Minha conta':profile.nickname}</strong></div>
    <header className="profile-card profile-header">
      <div className="profile-avatar"><PlayerHead key={profile.nickname} nickname={profile.nickname}/></div>
      <div className="profile-identity"><h1>{profile.nickname}</h1><RoleBadge role={profile.role}/>{profile.pronouns&&<span className="profile-pronouns">{profile.pronouns}</span>}<p>Membro desde {date(profile.createdAt)}</p></div>
      <div className="profile-actions">{own&&<button className="button red" disabled={busy} onClick={startEdit}>Editar perfil</button>}<button className="button" onClick={share}>↗ Compartilhar</button></div>
    </header>
    <div className="profile-card profile-tabs"><a href="#mural" className="profile-tab"><span aria-hidden="true">▤</span> Mural de recados <b>{data.total}</b></a>{own&&<a href="#informacoes" className="profile-tab">Minha conta</a>}</div>
    {error&&<p className="auth-error profile-feedback" role="alert">{error}</p>}{notice&&<p className="auth-success profile-feedback" role="status">{notice}</p>}
    <div className="profile-grid">
      <aside className="profile-side" id="informacoes">
        <article className="profile-card profile-about"><h2>Apresentação</h2>{own&&editing?<form className="profile-form" onSubmit={save}><label>Biografia<textarea rows={5} maxLength={500} value={bio} onChange={e=>setBio(e.target.value)} placeholder="Conte um pouco sobre você..."/></label><small>{bio.length}/500</small><label>Pronomes<input maxLength={40} value={pronouns} onChange={e=>setPronouns(e.target.value)} placeholder="Ex.: ele/dele, ela/dela"/></label><p className="profile-muted">A biografia e os pronomes serão públicos.</p><div className="profile-form-actions"><button className="button red" disabled={busy} type="submit">Salvar</button><button className="button" type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancelar</button></div></form>:<><p className="profile-bio">{profile.bio||'Nenhuma biografia definida.'}</p>{profile.pronouns&&<p className="profile-quote">{profile.pronouns}</p>}</>}
          <dl className="profile-details"><div><dt>Grupo</dt><dd className="role-colored">{role.label}</dd></div><div><dt>Membro desde</dt><dd>{date(profile.createdAt)}</dd></div><div><dt>Pronomes</dt><dd>{profile.pronouns||'Não definidos'}</dd></div><div><dt>Recados recebidos</dt><dd>{data.total}</dd></div></dl>
        </article>
        {own&&user&&<article className="profile-card profile-private"><h2>Informações da conta</h2><p className="profile-muted">Visíveis somente para você.</p><dl className="profile-details"><div><dt>Nickname</dt><dd>{user.nickname}</dd></div><div><dt>E-mail</dt><dd>{user.email}</dd></div></dl><a className="profile-reset" href="/esqueci-senha">Redefinir senha</a><button className="button red" disabled={busy} onClick={()=>void action(async()=>{await authApi('/logout',{});onLogout();})}>Sair da conta</button></article>}
      </aside>
      <article className="profile-card profile-wall" id="mural"><h2>Mural de recados</h2><p className="profile-muted">Deixe uma mensagem pública para {profile.nickname}.</p>
        {checking?<div className="profile-inset">Verificando sessão...</div>:user?<form className="profile-inset wall-form" onSubmit={post}><div className="wall-compose"><PlayerHead key={user.nickname} nickname={user.nickname}/><textarea aria-label="Seu recado" maxLength={500} rows={3} value={text} onChange={e=>setText(e.target.value)} required placeholder={`Escreva um recado para ${profile.nickname}...`}/></div><div className="wall-submit"><small>{text.length}/500</small><button className="button red" disabled={busy||!text.trim()} type="submit">Publicar recado</button></div></form>:<div className="profile-inset wall-login"><span>Faça login para deixar uma mensagem no mural.</span><a className="button red" href="/login">Entrar</a></div>}
        {data.messages.length?<div className="wall-list">{data.messages.map(m=><article className="profile-inset wall-message" key={m.id}><a href={`/perfil/${encodeURIComponent(m.author.nickname)}`} className="wall-head"><PlayerHead nickname={m.author.nickname}/></a><div className="wall-message-body"><div className="wall-meta"><a className="wall-author" style={{color:roleInfo[m.author.role].tone}} href={`/perfil/${encodeURIComponent(m.author.nickname)}`}>{m.author.nickname}</a><RoleBadge role={m.author.role}/><time dateTime={m.createdAt}>{date(m.createdAt,true)}</time></div><p>{m.text}</p></div>{m.canDelete&&<button className="wall-delete" disabled={busy} aria-label="Excluir recado" onClick={()=>{if(window.confirm('Excluir este recado?'))void action(async()=>{await api(`${endpoint}/wall/${m.id}`,{});await refresh();});}}>Excluir</button>}</article>)}</div>:<div className="profile-inset wall-empty"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 3h16v13H9l-5 4V3Z"/></svg><strong>Nenhuma mensagem no mural ainda</strong><span>Seja a primeira pessoa a deixar uma mensagem!</span></div>}
        {data.total>data.messages.length&&<p className="profile-muted">Exibindo os 100 recados mais recentes.</p>}
      </article>
    </div><Divider bottom/>
  </section>;
}
