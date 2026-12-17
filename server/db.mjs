import { config, root } from './config.mjs';
import { mkdirSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { createHash } from 'node:crypto';
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const keys={user:id=>`user:${id}`,nick:n=>`nick:${hash(n.toLowerCase())}`,email:e=>`email:${hash(e.toLowerCase())}`,session:t=>`session:${t}`,reset:t=>`reset:${t}`};
const provider=(config.DB_PROVIDER||'sqlite').toLowerCase();
// Buffered writes allow Firestore transactions to perform all reads first.
async function runBuffered(raw,work){
 const writes=new Map();
 const tx={get:async k=>writes.has(k)?writes.get(k):raw.get(k),put:(k,v)=>writes.set(k,v),del:k=>writes.set(k,null),list:async prefix=>{const result=new Map(await raw.list(prefix));for(const [k,v] of writes)if(k.startsWith(prefix)){if(v===null)result.delete(k);else result.set(k,v);}return [...result.values()];}};
 const result=await work(tx);for(const [k,v] of writes)await raw.write(k,v);return result;
}
const decode=v=>typeof v==='string'?JSON.parse(v):v;
export async function openDatabase(){
 if(provider==='sqlite'){
  const {DatabaseSync}=await import('node:sqlite');const path=resolve(root,config.SQLITE_PATH||'data/accounts.sqlite');mkdirSync(dirname(path),{recursive:true,mode:0o700});const db=new DatabaseSync(path);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS fade_auth (k TEXT PRIMARY KEY, payload TEXT NOT NULL)');
  const get=db.prepare('SELECT payload FROM fade_auth WHERE k=?'),list=db.prepare('SELECT k,payload FROM fade_auth WHERE k LIKE ?'),put=db.prepare('INSERT INTO fade_auth(k,payload) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET payload=excluded.payload'),del=db.prepare('DELETE FROM fade_auth WHERE k=?');let queue=Promise.resolve();
  return {transaction(work){const task=queue.then(async()=>{db.exec('BEGIN IMMEDIATE');try{const result=await runBuffered({get:k=>{const r=get.get(k);return r?decode(r.payload):null;},list:p=>list.all(p+'%').map(r=>[r.k,decode(r.payload)]),write:(k,v)=>v===null?del.run(k):put.run(k,JSON.stringify(v))},work);db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}});queue=task.catch(()=>{});return task;},close:()=>db.close()};
 }
 if(['mysql','postgres','supabase'].includes(provider)){
  const mysql=provider==='mysql';const url=config.DATABASE_URL;if(!url)throw Error('Configure DATABASE_URL.');
  const pool=mysql?(await import('mysql2/promise')).default.createPool(url):new (await import('pg')).default.Pool({connectionString:url});
  const acquire=()=>mysql?pool.getConnection():pool.connect();const query=async(c,sql,args=[])=>mysql?(await c.execute(sql,args))[0]:(await c.query(sql,args)).rows;
  const p=n=>mysql?'?':`$${n}`;
  const connection=await acquire();try{await query(connection,`CREATE TABLE IF NOT EXISTS fade_auth (k VARCHAR(100) PRIMARY KEY, payload ${mysql?'LONGTEXT':'TEXT'} NOT NULL)${mysql?' ENGINE=InnoDB':''}`);if(provider==='supabase'){await query(connection,'ALTER TABLE fade_auth ENABLE ROW LEVEL SECURITY');await query(connection,'REVOKE ALL ON TABLE fade_auth FROM anon, authenticated');}await query(connection,mysql?"INSERT IGNORE INTO fade_auth(k,payload) VALUES ('lock','{}')":"INSERT INTO fade_auth(k,payload) VALUES ('lock','{}') ON CONFLICT DO NOTHING");}finally{connection.release();}
  return {async transaction(work){const c=await acquire();try{await query(c,'BEGIN');await query(c,"SELECT k FROM fade_auth WHERE k='lock' FOR UPDATE");const result=await runBuffered({get:async k=>{const r=await query(c,`SELECT payload FROM fade_auth WHERE k=${p(1)}`,[k]);return r.length?decode(r[0].payload):null;},list:async prefix=>(await query(c,`SELECT k,payload FROM fade_auth WHERE k LIKE ${p(1)}`,[prefix+'%'])).map(r=>[r.k,decode(r.payload)]),write:async(k,v)=>v===null?query(c,`DELETE FROM fade_auth WHERE k=${p(1)}`,[k]):query(c,`INSERT INTO fade_auth(k,payload) VALUES (${p(1)},${p(2)}) ${mysql?'ON DUPLICATE KEY UPDATE payload=VALUES(payload)':'ON CONFLICT(k) DO UPDATE SET payload=excluded.payload'}`,[k,JSON.stringify(v)])},work);await query(c,'COMMIT');return result;}catch(e){await query(c,'ROLLBACK').catch(()=>{});throw e;}finally{c.release();}},close:()=>pool.end()};
 }
 if(provider==='firebase'){
  const {initializeApp,applicationDefault,deleteApp}=await import('firebase-admin/app');const {getFirestore,FieldPath}=await import('firebase-admin/firestore');const app=initializeApp({credential:applicationDefault(),...(config.FIREBASE_PROJECT_ID?{projectId:config.FIREBASE_PROJECT_ID}:{})});const db=getFirestore(app);const collection=db.collection(config.FIREBASE_COLLECTION||'fade_auth');
  return {transaction:work=>db.runTransaction(t=>runBuffered({get:async k=>{const d=await t.get(collection.doc(k));return d.exists?d.data().payload:null;},list:async prefix=>{const q=await t.get(collection.where(FieldPath.documentId(),'>=',prefix).where(FieldPath.documentId(),'<',prefix+'\uf8ff'));return q.docs.map(d=>[d.id,d.data().payload]);},write:(k,v)=>v===null?t.delete(collection.doc(k)):t.set(collection.doc(k),{payload:v})},work)),close:async()=>{await db.terminate();await deleteApp(app);}};
 }
 throw Error(`DB_PROVIDER inválido: ${provider}`);
}
