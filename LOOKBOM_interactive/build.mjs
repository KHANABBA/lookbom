import {readdir,readFile,mkdir,rm,writeFile,copyFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const project=fileURLToPath(new URL('.',import.meta.url));
const web=path.resolve(project,'web'),dist=path.resolve(project,'dist');
if(path.dirname(dist)!==path.resolve(project)||path.basename(dist)!=='dist')throw new Error('Invalid build output');
await readFile(path.join(web,'index.html'));
await mkdir(path.join(web,'vendor'),{recursive:true});
await build({entryPoints:[path.join(project,'sdk','snap-entry.js')],outfile:path.join(web,'vendor','snap-camera-kit.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'inline',logLevel:'warning'});
await copyFile(path.join(project,'node_modules','@snap','camera-kit','LICENSE.md'),path.join(web,'vendor','snap-camera-kit-LICENSE.txt'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const assets={};
async function visit(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory()){await visit(full);continue;}const ext=path.extname(entry.name);if(!types[ext]||entry.name.startsWith('.'))continue;const name='/'+path.relative(web,full).split(path.sep).join('/');if(name==='/assets/portraits.png')continue;assets[name]={type:types[ext],data:(await readFile(full)).toString('base64')};}}
await visit(web);
const api=await readFile(path.join(project,'worker','api.js'),'utf8');
const handler=`\nconst ASSETS=${JSON.stringify(assets)};\nconst SECURITY={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self), microphone=(), geolocation=()'};\nexport default {async fetch(request,env){const url=new URL(request.url);if(url.pathname.startsWith('/api/'))return handleAPI(request,env);if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{...SECURITY,Allow:'GET, HEAD'}});let name=url.pathname==='/'?'/index.html':url.pathname;if(name==='/favicon.ico')name='/assets/app-icon.png';const item=ASSETS[name];if(!item)return new Response('Not found',{status:404,headers:SECURITY});const headers={...SECURITY,'Content-Type':item.type,'Cache-Control':'private, no-cache'};if(name==='/index.html')headers['Content-Security-Policy']=\"default-src 'self'; script-src 'self' https://cf-st.sc-cdn.net blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://*.sc-cdn.net; connect-src 'self' https://*.snapar.com https://*.sc-cdn.net; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'\";const data=request.method==='HEAD'?null:Uint8Array.from(atob(item.data),c=>c.charCodeAt(0));return new Response(data,{headers});}};\n`;
// This directory contains generated output only; source lives in web/ and worker/.
await rm(dist,{recursive:true,force:true});
await mkdir(path.join(dist,'server'),{recursive:true});
await mkdir(path.join(dist,'.openai'),{recursive:true});
await writeFile(path.join(dist,'server','index.js'),api+handler,'utf8');
const manifest=JSON.parse(await readFile(path.join(project,'.openai','hosting.json'),'utf8'));
if(manifest.static)throw new Error('Server build must not declare static hosting');
await writeFile(path.join(dist,'.openai','hosting.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({built:true,assets:Object.keys(assets).length,workerBytes:Buffer.byteLength(api+handler)}));
