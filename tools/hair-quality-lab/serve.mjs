import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,extname} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const allowed=new Set(['index.html','standalone.html','lab.css','lab.mjs','metrics.mjs','README.md']);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.md':'text/plain; charset=utf-8'};
const port=4185;
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,`http://127.0.0.1:${port}`);
  if(req.method!=='GET'||url.search||!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))throw Error();
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!allowed.has(file))throw Error();
  const body=await readFile(resolve(root,file));
  const headers={'Content-Type':mime[extname(file)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
  // Standalone document owns its stricter exact-hash inline CSP. Adding the
  // module document's self-only policy here would block its inline resources.
  if(file!=='standalone.html')headers['Content-Security-Policy']="default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
  res.writeHead(200,headers);res.end(body);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>process.stdout.write(`LOOKBOM synthetic quality lab: http://127.0.0.1:${port}\n`));
