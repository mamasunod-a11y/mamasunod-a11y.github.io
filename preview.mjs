import http from 'node:http';
import path from 'node:path';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=path.resolve(process.env.WIKI_DIST_DIR||path.join(path.dirname(fileURLToPath(import.meta.url)),'dist'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
const port=Number(process.env.WIKI_PORT||4178);
http.createServer(async(req,res)=>{
 try{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
 const url=new URL(req.url,'http://127.0.0.1');const p=decodeURIComponent(url.pathname);
 if(!/^\/(?:[a-zA-Z0-9_.-]+\/?)*$/.test(p)||p.split('/').some(s=>s==='.'||s==='..')){res.writeHead(404).end();return}
 let file=path.join(root,...p.split('/'));let status=200;
 try{if((await stat(file)).isDirectory())file=path.join(file,'index.html');await stat(file)}catch{file=path.join(root,'404.html');status=404}
 const bytes=await readFile(file);res.writeHead(status,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':bytes.length,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}).end(req.method==='HEAD'?null:bytes);
 }catch{res.writeHead(400).end()}
}).listen(port,'127.0.0.1',function(){console.log('Wiki preview: http://127.0.0.1:'+this.address().port+'/wiki/')});

