import brand from './brand.mjs';

export const roles = Object.keys(brand.roles);
export const roleOf = user => (roles.includes(user?.role) ? user.role : 'membro');
export const isModeratorRole = role => brand.roles[role]?.moderator === true;
export const profileUser = u => ({ nickname: u.nickname, role: roleOf(u), bio: u.bio || '', pronouns: u.pronouns || '', createdAt: u.createdAt || null });
export const publicUser = u => ({ id: u.id, email: u.email, ...profileUser(u) });
