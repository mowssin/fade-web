import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
export const root=fileURLToPath(new URL('../',import.meta.url));
const env=resolve(root,'.env');
if(existsSync(env))process.loadEnvFile(env);
export const config=process.env;
