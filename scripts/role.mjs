import {openDatabase,keys} from '../server/db.mjs';
import {roles} from '../server/roles.mjs';
const [role,nickname]=process.argv.slice(2);
if(!roles.includes(role)||!nickname||! /^[A-Za-z0-9_]{3,16}$/.test(nickname)){console.error('Uso: npm run admin -- <nick> | npm run role -- <cargo> <nick>\nCargos: '+roles.join(', '));process.exit(1);}
const db=await openDatabase();try{const user=await db.transaction(async tx=>{const id=await tx.get(keys.nick(nickname));const u=id&&await tx.get(keys.user(id));if(!u)throw Error('Conta não encontrada.');u.role=role;tx.put(keys.user(u.id),u);return u;});console.log(`${user.nickname}: cargo atualizado para ${role}.`);}catch(e){console.error(e.message);process.exitCode=1;}finally{await db.close();}
