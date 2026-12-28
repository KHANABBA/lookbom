import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentSecurityPolicy } from '../../LOOKBOM_interactive/security.mjs';
import { handleAPI } from '../../LOOKBOM_interactive/worker/api.js';
const root = dirname(fileURLToPath(import.meta.url));
const web = resolve(root, '../../LOOKBOM_interactive/web');
const html = await readFile(resolve(root,'index.html'),'utf8');
const csp = contentSecurityPolicy(html);
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.obj':'text/plain; charset=utf-8','.mtl':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const server = http.createServer(async(req,res)=>{
  try {
    const url = new URL(req.url,'http://127.0.0.1:4177');
    if(req.method!=='GET'||url.search||!['127.0.0.1:4177','localhost:4177'].includes(req.headers.host))throw new Error();
    if(url.pathname==='/api/ar/config'){const response=await handleAPI(new Request(url),{});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;}
    const qa=url.pathname==='/'||url.pathname==='/__qa/qa.mjs';
    const file=qa?resolve(root,url.pathname==='/'?'index.html':'qa.mjs'):resolve(web,'.'+decodeURIComponent(url.pathname));
    if(!qa&&!file.startsWith(web+'\\')&&!file.startsWith(web+'/'))throw new Error();
    if(!types[extname(file)]||url.pathname.split('/').some(segment=>segment.startsWith('.')))throw new Error();
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store','Content-Security-Policy':csp,'Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Content-Type-Options':'nosniff'});res.end(data);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(4177,'127.0.0.1',()=>console.log('http://127.0.0.1:4177'));
