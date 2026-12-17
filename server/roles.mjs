export const roles=['admin','moderador_primario','moderador_secundario','trial','helper','membro'];
export const roleOf=user=>roles.includes(user?.role)?user.role:'membro';
export const profileUser=u=>({nickname:u.nickname,role:roleOf(u),bio:u.bio||'',pronouns:u.pronouns||'',createdAt:u.createdAt||null});
export const publicUser=u=>({id:u.id,email:u.email,...profileUser(u)});
