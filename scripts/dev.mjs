import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const children=[spawn(process.execPath,['server/index.mjs'],{cwd:root,stdio:'inherit',env:{...process.env,FADE_API_ONLY:'1',FADE_PORT:'3001',FADE_HOST:'127.0.0.1',FADE_SECURE_COOKIE:'0'}}),spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','0.0.0.0','--strictPort',...process.argv.slice(2)],{cwd:root,stdio:'inherit'})];
let stopping=false;function stop(code=0){if(stopping)return;stopping=true;for(const p of children)p.kill();process.exitCode=code;}for(const p of children){p.on('error',e=>{console.error(e);stop(1);});p.on('exit',code=>stop(code??0));}process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
