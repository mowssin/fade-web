import { useState, type FormEvent, type MouseEvent } from 'react';
import { asset, Heading, Pixel, Divider } from './Visual';
import { type RoleKey } from './Roles';
import { brand, useBrandName } from '../brand';
import type { Page } from '../App';
export type PublicProfile = {nickname:string;role:RoleKey;bio:string;pronouns:string;createdAt:string|null};
export type User = PublicProfile & {id:string;email:string};
export async function authApi(path:string,body?:Record<string,string>):Promise<{user:User|null;message?:string}> {
  const res=await fetch(`/api/auth${path}`,{method:body?'POST':'GET',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw new Error(data?.error??'Não foi possível conectar ao serviço de autenticação.');
  return data;
}
export function PlayerHead({nickname}:{nickname:string}) {
  const [failed,setFailed]=useState(false);
  return <img className="player-head" src={failed?asset('default-head.svg'):`https://mc-heads.net/avatar/${encodeURIComponent(nickname)}/64`} onError={()=>setFailed(true)} alt={`Cabeça de ${nickname}`} referrerPolicy="no-referrer"/>;
}
function PasswordField({label,name,autoComplete,minLength}:{label:string;name:string;autoComplete:string;minLength?:number}) {
  const [show,setShow]=useState(false);
  return <label className="auth-field"><span>{label}</span><span className="password-wrap"><input name={name} type={show?'text':'password'} autoComplete={autoComplete} required minLength={minLength} maxLength={128} placeholder="••••••••"/><button className="password-toggle" type="button" aria-label={`${show?'Ocultar':'Mostrar'} ${label.toLowerCase()}`} aria-pressed={show} onClick={()=>setShow(!show)}>{show?'Ocultar':'Mostrar'}</button></span></label>;
}
export function AuthPage({mode,navigate,onSuccess}:{mode:'login'|'registro';navigate:(p:Page)=>void;onSuccess:(u:User)=>void}) {
  const name=useBrandName();const register=mode==='registro';const [nickname,setNickname]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  function switchPage(e:MouseEvent<HTMLAnchorElement>){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button)return;e.preventDefault();navigate(register?'login':'registro');}
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setError('');const data=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;
    if(register&&data.password!==data.confirmPassword){setError('As senhas não coincidem.');return;}
    setBusy(true);try{const result=await authApi(register?'/register':'/login',data);if(!result.user)throw new Error('Não foi possível iniciar a sessão.');onSuccess(result.user);}catch(err){setError(err instanceof Error?err.message:'Erro ao autenticar.');}finally{setBusy(false);}}
  return <section className="page auth-page"><Heading eyebrow="Sua aventura começa aqui" title={register?'Registro':'Login'} description={register?`Crie sua conta para fazer parte do ${name}.`:'Entre na sua conta para continuar.'}/><article className="panel auth-panel"><div className="auth-emblem">{register&&/^[a-zA-Z0-9_]{3,16}$/.test(nickname)?<PlayerHead key={nickname} nickname={nickname}/>:<img src={asset(brand.assets.mark)} alt={name}/>}</div><h2><Pixel>{register?'Criar conta':'Bem-vindo!'}</Pixel></h2><form onSubmit={submit}>
    {register?<><label className="auth-field"><span>Nickname</span><input name="nickname" autoComplete="username" placeholder="Seu nick do Minecraft" required minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" value={nickname} onChange={e=>setNickname(e.target.value)}/></label><label className="auth-field"><span>E-mail</span><input name="email" type="email" autoComplete="email" placeholder="seu@email.com" required maxLength={254}/></label></>:<label className="auth-field"><span>Nickname ou e-mail</span><input name="identifier" autoComplete="username" required maxLength={254} placeholder="Seu nickname ou e-mail"/></label>}
    <PasswordField label="Senha" name="password" autoComplete={register?'new-password':'current-password'} minLength={register?8:undefined}/>{register&&<PasswordField label="Confirmar senha" name="confirmPassword" autoComplete="new-password" minLength={8}/>}
    {!register&&<a className="forgot-link" href="/esqueci-senha" onClick={e=>{e.preventDefault();navigate('esqueci-senha');}}>Esqueceu sua senha?</a>}{register&&<p className="auth-hint">Use pelo menos 8 caracteres. Não utilize sua senha da Microsoft ou do Minecraft.</p>}{error&&<p className="auth-error" role="alert">{error}</p>}<button className="button red auth-submit" type="submit" disabled={busy}>{busy?'Aguarde...':register?'Registrar':'Entrar'}</button></form><div className="auth-switch">{register?'Já possui uma conta?':'Ainda não possui uma conta?'} <a href={register?'/login':'/registro'} onClick={switchPage}>{register?'Entrar':'Registre-se'}</a></div></article><Divider bottom/></section>;
}
export function RecoveryPage({reset,navigate,onReset}:{reset:boolean;navigate:(p:Page)=>void;onReset:()=>void}) {
  const name=useBrandName();
  const [token]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('token')??'');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setError('');const data=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;if(reset&&data.password!==data.confirmPassword){setError('As senhas não coincidem.');return;}setBusy(true);try{const result=await authApi(reset?'/reset':'/forgot',reset?{...data,token}:data);setMessage(result.message??'Solicitação concluída.');if(reset)onReset();}catch(err){setError(err instanceof Error?err.message:'Não foi possível concluir.');}finally{setBusy(false);}}
  const validToken=/^[a-f0-9]{64}$/.test(token);
  return <section className="page auth-page"><Heading eyebrow="Segurança da conta" title={reset?'Nova senha':'Recuperar senha'} description={reset?'Escolha uma nova senha para sua conta.':'Receba as instruções no e-mail cadastrado.'}/><article className="panel auth-panel"><div className="auth-emblem"><img src={asset(brand.assets.mark)} alt={name}/></div><h2><Pixel>{reset?'Redefinir senha':'Esqueceu a senha?'}</Pixel></h2>{message?<p className="auth-success" role="status">{message}</p>:reset&&!validToken?<p className="auth-error" role="alert">Link inválido. Solicite um novo e-mail de recuperação.</p>:<form onSubmit={submit}>{reset?<><PasswordField name="password" label="Nova senha" autoComplete="new-password" minLength={8}/><PasswordField name="confirmPassword" label="Confirmar senha" autoComplete="new-password" minLength={8}/></>:<label className="auth-field"><span>Nickname ou e-mail</span><input name="identifier" required maxLength={254} placeholder="Seu nickname ou e-mail" autoComplete="username"/></label>}{error&&<p className="auth-error" role="alert">{error}</p>}<button type="submit" className="button red auth-submit" disabled={busy}>{busy?'Aguarde...':reset?'Alterar senha':'Enviar instruções'}</button></form>}<div className="auth-switch"><a href="/login" onClick={e=>{e.preventDefault();navigate('login');}}>Voltar ao login</a>{reset&&<><span> · </span><a href="/esqueci-senha" onClick={e=>{e.preventDefault();navigate('esqueci-senha');}}>Solicitar novo link</a></>}</div></article><Divider bottom/></section>;
}
