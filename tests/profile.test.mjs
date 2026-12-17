import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';

test('Perfil: data, edição privada, mural, permissões e cargos reais',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fade-profile-'));const env={...process.env,DB_PROVIDER:'sqlite',SQLITE_PATH:join(dir,'profiles.sqlite'),FADE_PORT:'0',FADE_HOST:'127.0.0.1',FADE_API_ONLY:'1',FADE_SECURE_COOKIE:'0',FADE_ORIGIN:''};
 const child=spawn(process.execPath,['server/index.mjs'],{env,stdio:['ignore','pipe','pipe']});let stderr='';child.stderr.on('data',x=>stderr+=x);
 try{
  const base=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Timeout: '+stderr)),10000);child.stdout.on('data',x=>{const m=String(x).match(/porta (\d+)/);if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1]);}});child.once('exit',()=>{clearTimeout(timer);reject(Error(stderr));});});
  const request=async(path,data,cookie)=>{const r=await fetch(base+path,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
  const register=nickname=>request('/api/auth/register',{nickname,email:`${nickname}@example.com`,password:'password-123',confirmPassword:'password-123'});
  const a=await register('AdminNick'),b=await register('AuthorNick'),c=await register('VisitorNick');assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(c.status,201);assert.ok(Date.parse(a.body.user.createdAt));
  assert.equal((await request('/api/profile/me',{bio:'Unauthorized',pronouns:''})).status,401);
  assert.equal((await request('/api/profile/me',{bio:'x'.repeat(501),pronouns:''},a.cookie)).status,400);
  const edited=await request('/api/profile/me',{bio:'Olá!\nMinha bio.',pronouns:'ele/dele',role:'admin',nickname:'Alterado'},a.cookie);assert.equal(edited.body.user.role,'membro');assert.equal(edited.body.user.nickname,'AdminNick');
  const profile='/api/profiles/adminnick';let result=await request(profile);assert.equal(result.status,200);assert.equal(result.body.profile.bio,'Olá!\nMinha bio.');assert.equal(result.body.profile.pronouns,'ele/dele');assert.equal(result.body.profile.createdAt,a.body.user.createdAt);assert.equal('email' in result.body.profile,false);assert.equal('id' in result.body.profile,false);assert.equal('digest' in result.body.profile,false);
  assert.equal((await request('/api/profiles/NonExistent')).status,404);
  execFileSync(process.execPath,['scripts/role.mjs','admin','AdminNick'],{env});execFileSync(process.execPath,['scripts/role.mjs','helper','AuthorNick'],{env});
  assert.deepEqual((await request('/api/team')).body.team,[{nickname:'AdminNick',role:'admin'},{nickname:'AuthorNick',role:'helper'}]);
  assert.equal((await request(profile)).body.profile.role,'admin');assert.equal((await request(profile+'/wall',{text:'Oi'})).status,401);assert.equal((await request(profile+'/wall',{text:'   '},b.cookie)).status,400);
  const post=await request(profile+'/wall',{text:'Bom trabalho! <script>teste</script>',authorId:a.body.user.id},b.cookie);assert.equal(post.status,201);assert.equal((await request(profile+'/wall',{text:'spam'},b.cookie)).status,429);
  result=await request(profile);assert.equal(result.body.total,1);assert.equal(result.body.messages[0].author.nickname,'AuthorNick');assert.equal(result.body.messages[0].author.role,'helper');assert.equal(result.body.messages[0].canDelete,false);assert.equal(result.body.messages[0].text,'Bom trabalho! <script>teste</script>');
  assert.equal((await request(profile,null,a.cookie)).body.messages[0].canDelete,true);assert.equal((await request(profile,null,b.cookie)).body.messages[0].canDelete,true);
  assert.equal((await request(profile+'/wall/'+post.body.id,{},c.cookie)).status,403);assert.equal((await request(profile+'/wall/'+post.body.id,{})).status,401);
  execFileSync(process.execPath,['scripts/role.mjs','membro','AuthorNick'],{env});assert.equal((await request(profile)).body.messages[0].author.role,'membro');assert.equal((await request('/api/team')).body.team.length,1);
  assert.equal((await request(profile+'/wall/'+post.body.id,{},b.cookie)).status,200);assert.equal((await request(profile)).body.total,0);
  const ownerPost=await request('/api/profiles/VisitorNick/wall',{text:'Bem-vindo!'},a.cookie);assert.equal(ownerPost.status,201);assert.equal((await request('/api/profiles/VisitorNick/wall/'+ownerPost.body.id,{},c.cookie)).status,200);
  assert.equal((await request('/api/auth/me',null,a.cookie)).body.user.bio,'Olá!\nMinha bio.');
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit');}rmSync(dir,{recursive:true,force:true});}
});
