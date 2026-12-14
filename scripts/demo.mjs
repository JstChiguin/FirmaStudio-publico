import http from 'node:http';
import {readFileSync,writeFileSync} from 'node:fs';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,extname,sep,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {onRequest} from '../functions/api/plantilla.js';
import {plantilla} from '../src/modelo.js';
import {ejecutar} from './plantillas.mjs';

export function baseLocal(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../esquema.sql',import.meta.url),'utf8'));
 const registro=[];
 const consulta=(sql,valores=[])=>({bind:(...v)=>consulta(sql,v),leer:()=>{registro.push(sql);return{results:db.prepare(sql).all(...valores)}},first:async()=>{registro.push(sql);return db.prepare(sql).get(...valores)??null},all:async()=>{registro.push(sql);return{results:db.prepare(sql).all(...valores)}},run:async()=>{registro.push(sql);db.prepare(sql).run(...valores)}});
 const batch=async lista=>{db.exec('BEGIN');try{const r=lista.map(c=>c.leer());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
 return{batch,registro,prepare:sql=>consulta(sql),ejecutar:sql=>db.exec(sql),filas:sql=>db.prepare(sql).all().map(f=>({...f}))}
}
export function nubeLocal(DB=baseLocal()){
 const secretos={},llamadas=[],sqls=[];
 const publicar=(args,opciones={})=>{
  llamadas.push({args,entrada:opciones.entrada});
  if(args[0]==='pages'){secretos[args[3]]=opciones.entrada;return''}
  if(args[1]==='export'){const valor=v=>typeof v==='number'?v:"'"+String(v).replaceAll("'","''")+"'";writeFileSync(args[args.indexOf('--output')+1],['-- respaldo ficticio',...['plantilla','configuracion','plantillas'].flatMap(t=>DB.filas('SELECT * FROM '+t).map(f=>'INSERT INTO "'+t+'" ("'+Object.keys(f).join('","')+'") VALUES('+Object.values(f).map(v=>v===null?'NULL':valor(v)).join(',')+');'))].join('\n')+'\n');return''}
  const comando=args.indexOf('--command');
  if(args.includes('--json'))return JSON.stringify([{results:DB.filas(args[comando+1])}]);
  const texto=comando>=0?args[comando+1]:readFileSync(args[args.indexOf('--file')+1],'utf8');sqls.push(texto);DB.ejecutar(texto);return''
 };
 return{DB,secretos,llamadas,sqls,publicar,get env(){return{DB,...secretos}}}
}
export async function administrar(nube,args,respuestas,capturar={}){
 const terminal={interactiva:true,salida:'',leerOculto:async()=>respuestas.length?respuestas.shift():'',mostrar:texto=>{terminal.salida+=texto},limpiar(){}};
 capturar.terminal=terminal;
 await ejecutar(args,terminal,nube.publicar);
 return terminal
}
export async function agregarFicticia(nube,codigo,clave,proyecto){
 const carpeta=await mkdtemp(join(tmpdir(),'ficticia-'));
 try{
  const ruta=join(carpeta,'proyecto.json');await writeFile(ruta,JSON.stringify(proyecto));
  await administrar(nube,['agregar','--json',ruta],[nube.secretos.SECRETO_VERIFICACION,codigo,clave,clave])
 }finally{await rm(carpeta,{recursive:true,force:true})}
}
export function proyectoFicticio(nombre,tipo='navidad'){const p=plantilla(tipo);p.nombre=nombre;return p}
export async function entornoFicticio(){
 const nube=nubeLocal();
 await administrar(nube,['iniciar'],[]);
 const entradas=[];
 for(const [codigo,nombre,tipo] of [['demo-norte','Organización ficticia del norte','navidad'],['demo-sur','Cooperativa ficticia del sur','celebración']]){
  const clave='demo-'+randomBytes(12).toString('hex'),proyecto=proyectoFicticio(nombre,tipo);
  await agregarFicticia(nube,codigo,clave,proyecto);entradas.push({codigo,clave,proyecto})
 }
 return{nube,entradas}
}
export function servidorDemo(env,carpeta='.'){
 const raiz=resolve(carpeta);
 const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://'+req.headers.host);
   if(url.pathname==='/api/plantilla'){
    const partes=[];let largo=0;for await(const p of req){largo+=p.length;if(largo>4096)throw Error();partes.push(p)}
    const cabeceras={...req.headers,'cf-connecting-ip':req.socket.remoteAddress};
    const r=await onRequest({env,request:new Request(url,{method:req.method,headers:cabeceras,body:partes.length?Buffer.concat(partes):undefined})});
    res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return
   }
   const ruta=decodeURIComponent(url.pathname);
   if(!/^\/($|index\.html$|favicon\.svg$|src\/[a-z-]+\.(js|css)$)/.test(ruta))throw Error();
   const f=resolve(raiz,'.'+(ruta==='/'?'/index.html':ruta));
   if(!f.startsWith(raiz+sep))throw Error();
   const contenido=await readFile(f);
   const politica=(await readFile(resolve(raiz,'_headers'),'utf8')).match(/Content-Security-Policy: (.*)/)[1].trim();
   res.writeHead(200,{'Content-Type':tipos[extname(f)]||'application/octet-stream','Cache-Control':'no-store','Content-Security-Policy':politica});res.end(contenido)
  }catch{res.writeHead(404);res.end('No encontrado')}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const puerto=Number(process.env.PORT||5173),{nube,entradas}=await entornoFicticio();
 servidorDemo(nube.env).listen(puerto,'127.0.0.1',()=>console.log('Demostración con datos ficticios: http://localhost:'+puerto+'\n'+entradas.map(e=>'Código '+e.codigo+', contraseña de esta sesión: '+e.clave).join('\n')))
}
