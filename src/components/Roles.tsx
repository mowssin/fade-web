import type { CSSProperties } from 'react';
export const roleInfo = {
  admin: {label:'Admin',tone:'#ef2525',dark:'#a00000'},
  moderador_primario:{label:'Moderador Primário',tone:'#ad26d1',dark:'#75008e'},
  moderador_secundario:{label:'Moderador Secundário',tone:'#a521c4',dark:'#69007d'},
  trial:{label:'Trial',tone:'#bd52e6',dark:'#8133ad'},
  helper:{label:'Helper',tone:'#3978ef',dark:'#1745ad'},
  membro:{label:'Membro',tone:'#858585',dark:'#515151'}
} as const;
export type RoleKey=keyof typeof roleInfo;
export const staffRoles=(Object.keys(roleInfo) as RoleKey[]).filter(r=>r!=='membro');
export function RoleBadge({role}:{role:RoleKey}){const r=roleInfo[role]??roleInfo.membro;return <span className="role-badge" style={{'--badge-tone':r.tone,'--badge-dark':r.dark} as CSSProperties}><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={role==='admin'?'M8 1 11 5 15 6 13 13 3 13 1 6 5 5Z M4 14h8v1H4z':role==='membro'?'M8 1a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM1 15c0-7 14-7 14 0Z':'M8 1 14 3v5c0 3-3 6-6 7-3-1-6-4-6-7V3Z M7 4h2v5H7z M7 11h2v2H7z'} fillRule="evenodd"/></svg>{r.label}</span>}
