import { useEffect, useState } from 'react';
import { PlayerHead } from './Auth';
import { roleInfo, staffRoles, type RoleKey } from './Roles';
import { modes, type Mode } from '../data';
import { asset, Divider, Heading, Pixel, toneStyle } from './Visual';
import { brand, useBrandName } from '../brand';

export function Home({ onMode,headline,serverIp }: { onMode: (mode: Mode) => void;headline:string;serverIp:string }) {
  const name=useBrandName();
  return <>
    <section className="hero">{brand.assets.wordmark?<img className="hero-logo" src={asset(brand.assets.wordmark)} alt={name} />:<h2 className="hero-name"><Pixel>{name}</Pixel></h2>}<h1><Pixel>{headline}</Pixel></h1>{serverIp&&<p className="hero-ip">{serverIp}</p>}</section>
    <section className="section modes"><Divider /><h2><Pixel>Nossos modos:</Pixel></h2><div className="mode-grid">
      {modes.map(mode => <article className="panel mode" key={mode[0]}>
        <div className="item-frame"><img src={asset(`${mode[1]}.webp`)} alt="" /></div>
        <h3><Pixel>{mode[0]}</Pixel></h3><p>{mode[2]}</p>
        <button className="button red" onClick={() => onMode(mode)}><Pixel>CLIQUE E SAIBA MAIS</Pixel></button>
      </article>)}
    </div></section><Divider bottom />
  </>;
}

export function Team() {
  const name=useBrandName();
  const [team,setTeam]=useState<{nickname:string;role:RoleKey}[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let active=true;const refresh=()=>fetch('/api/team',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{if(active){setTeam(d.team);setError('');}}).catch(()=>{if(active)setError('Não foi possível carregar a equipe.');}).finally(()=>{if(active)setLoading(false);});void refresh();const timer=window.setInterval(refresh,15000);window.addEventListener('focus',refresh);return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);};},[]);
  return <section className="page"><Heading eyebrow={`Conheça quem faz o ${name}`} title="Equipe" description={`Quem cuida do ${name} todos os dias.`} />
    <div className="team-list">{error?<p role="alert">{error}</p>:loading?<p>Carregando equipe...</p>:staffRoles.map(role=>{const {label,tone,dark}=roleInfo[role],members=team.filter(u=>u.role===role);return <article className="role" key={role} style={toneStyle(tone,dark)}><h2><Pixel>{`${label} (${members.length})`}</Pixel></h2>{members.length?<div className="members">{members.map(u=><a className="member team-profile-link" key={u.nickname} href={`/perfil/${encodeURIComponent(u.nickname)}`} title={`Ver perfil de ${u.nickname}`}><PlayerHead nickname={u.nickname}/><span>{u.nickname}</span></a>)}</div>:<p className="empty">Não tem ninguém nesse cargo</p>}</article>;})}</div><Divider bottom />
  </section>;
}
