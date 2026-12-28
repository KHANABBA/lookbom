import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {handleAPI} from './worker/api.js';
import {contentSecurityPolicy} from './security.mjs';
import path from 'node:path';
try{process.loadEnvFile(fileURLToPath(new URL('./.env.local',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw new Error('Local environment file could not be loaded');}
const root=fileURLToPath(new URL('./web/',import.meta.url));
const csp=contentSecurityPolicy(await readFile(path.join(root,'index.html'),'utf8'));
const port=Number(process.env.PORT)||4173;
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid preview port');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.txt':'text/plain; charset=utf-8','.obj':'text/plain; charset=utf-8','.mtl':'text/plain; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,`http://127.0.0.1:${port}`);
 if(url.pathname.startsWith('/api/')){
  const init={method:req.method,headers:req.headers};
  if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
  const response=await handleAPI(new Request(url,init),{OPENAI_API_KEY:process.env.OPENAI_API_KEY,OPENAI_IMAGE_MODEL:process.env.OPENAI_IMAGE_MODEL,LOOKBOM_AR_PROVIDER:process.env.LOOKBOM_AR_PROVIDER,SNAP_CAMERA_KIT_API_TOKEN:process.env.SNAP_CAMERA_KIT_API_TOKEN,SNAP_HAIR_LENSES_JSON:process.env.SNAP_HAIR_LENSES_JSON},{local:true});
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});res.end('Method not allowed');return;}
 const route=decodeURIComponent(url.pathname),file=path.resolve(root,'.'+route+(route.endsWith('/')?'index.html':''));
 const relative=path.relative(root,file);
 if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(s=>s.startsWith('.'))||!types[path.extname(file)]){res.writeHead(404);res.end('Not found');return;}
 await stat(file);const body=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff',...(path.extname(file)==='.html'?{'Content-Security-Policy':csp,'Permissions-Policy':'camera=(self), microphone=(), geolocation=()'}:{})});res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');}});
server.listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
