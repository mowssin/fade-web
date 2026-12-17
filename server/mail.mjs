import {config} from './config.mjs';
import brand from './brand.mjs';
let transport;
export function mailConfigured(){return !!(config.SMTP_HOST&&config.SMTP_FROM&&config.FADE_PUBLIC_URL&&(Boolean(config.SMTP_USER)===Boolean(config.SMTP_PASS)));}
export async function sendReset(email,token,brandName=brand.name){
 const name=String(brandName||brand.name).replace(/[\u0000-\u001f\u007f<>]+/g,' ').trim().slice(0,60)||brand.name;
 const url=new URL('/redefinir-senha',config.FADE_PUBLIC_URL);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('FADE_PUBLIC_URL deve usar HTTPS.');url.hash=new URLSearchParams({token}).toString();
 const {default:nodemailer}=await import('nodemailer');const port=Number(config.SMTP_PORT||587);transport??=nodemailer.createTransport({host:config.SMTP_HOST,port,secure:config.SMTP_SECURE==='1'||port===465,requireTLS:port!==465&&config.SMTP_SECURE!=='1',...(config.SMTP_USER?{auth:{user:config.SMTP_USER,pass:config.SMTP_PASS}}:{})});
 await transport.sendMail({from:config.SMTP_FROM,to:email,subject:`${name} — Recuperação de senha`,text:`Você solicitou uma nova senha para sua conta ${name}. Abra este link em até 30 minutos:\n\n${url.href}\n\nSe não solicitou, ignore esta mensagem.`});
}
