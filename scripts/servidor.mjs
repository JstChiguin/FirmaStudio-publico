import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const raiz=resolve(process.argv[2]||'.'),puerto=Number(process.env.PORT||5173);
const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{try{const ruta=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=resolve(raiz,'.'+ruta);if(f!==raiz&&!f.startsWith(raiz+sep))throw Error('Ruta inválida');if((await stat(f)).isDirectory())f=resolve(f,'index.html');const contenido=await readFile(f);res.writeHead(200,{'Content-Type':tipos[extname(f)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(contenido)}catch{res.writeHead(404);res.end('No encontrado')}}).listen(puerto,'127.0.0.1',()=>console.log('FirmaStudio: http://localhost:'+puerto));
