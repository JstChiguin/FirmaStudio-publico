import {firmar,coincide,indiceDe,textoClave,controlDe,aBase64,aUrl,desdeUrl,abrirContenido,contexto} from '../../comun/sellado.js';

export const LIMITES_ACCESO={porDireccion:20,porEquipo:10,codigoHora:30,codigoDia:150,globalHora:300,globalDia:2000};
const CUARTO=15*60,HORA=60*60,DIA=24*HORA,DURACION_EQUIPO=180*DIA,PISO_MS=1000;
const SIN_VERIFICADOR=aBase64(new Uint8Array(32));

const CABECERAS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'};
const responder=(estado,cuerpo,extra={})=>new Response(cuerpo instanceof Uint8Array?cuerpo:JSON.stringify(cuerpo),{status:estado,headers:{...CABECERAS,...extra}});
async function igualarTiempo(inicio,env){const falta=Number(env.PISO_MS??PISO_MS)-(Date.now()-inicio);if(falta>0)await new Promise(listo=>setTimeout(listo,falta))}

function direccion(request){
 const ip=request.headers.get('CF-Connecting-IP')||'desconocida';
 if(!ip.includes(':'))return ip;
 const [inicio,fin='']=ip.split('::'),a=inicio?inicio.split(':'):[],b=fin?fin.split(':'):[];
 const grupos=ip.includes('::')?[...a,...Array(Math.max(0,8-a.length-b.length)).fill('0'),...b]:a;
 return grupos.slice(0,4).map(g=>parseInt(g,16)||0).join(':')
}

const nombreCookie=indice=>'fs_equipo_'+aUrl(indice).slice(0,16);
const textoEquipo=(verificador,indice,id)=>'equipo:'+verificador+':'+indice+':'+id;
async function equipoConocido(request,env,indice,verificador){
 const nombre=nombreCookie(indice)+'=';
 const valor=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(nombre))?.slice(nombre.length);
 const [id,firma]=(valor||'').split('.');
 if(!verificador||!/^[0-9a-f-]{36}$/.test(id||'')||!firma)return null;
 return await coincide(env.SECRETO_VERIFICACION,textoEquipo(verificador,indice,id),desdeUrl(firma))?id:null
}
async function cookieEquipo(env,indice,verificador,id,seguro){
 const firma=aUrl(await firmar(env.SECRETO_VERIFICACION,textoEquipo(verificador,indice,id)));
 return nombreCookie(indice)+'='+id+'.'+firma+'; Path=/api/plantilla; Max-Age='+DURACION_EQUIPO+'; HttpOnly; SameSite=Strict'+(seguro?'; Secure':'')
}

async function cubos(request,env,indice,equipo,ahora){
 const tramo=(nombre,maximo,ventana)=>{const n=Math.floor(ahora/ventana);return{cubo:nombre+':'+n,maximo,expira:(n+1)*ventana}};
 if(equipo)return[tramo('equipo:'+equipo,LIMITES_ACCESO.porEquipo,CUARTO)];
 const huella=await firmar(env.SECRETO_VERIFICACION,'direccion:'+direccion(request));
 return[tramo('direccion:'+huella,LIMITES_ACCESO.porDireccion,CUARTO),tramo('codigo-hora:'+indice,LIMITES_ACCESO.codigoHora,HORA),tramo('codigo-dia:'+indice,LIMITES_ACCESO.codigoDia,DIA),tramo('hora',LIMITES_ACCESO.globalHora,HORA),tramo('dia',LIMITES_ACCESO.globalDia,DIA)]
}
const liberacion=(db,lista)=>lista.map(c=>db.prepare('UPDATE intentos SET total=total-1 WHERE cubo=?1 AND total>0').bind(c.cubo));
async function reservar(db,lista,ahora){
 const marcas=lista.map((_,i)=>'?'+(i+1)).join(',');
 const {results}=await db.prepare('SELECT cubo,total FROM intentos WHERE cubo IN ('+marcas+')').bind(...lista.map(c=>c.cubo)).all();
 const llenos=lista.filter(c=>results.some(f=>f.cubo===c.cubo&&f.total>=c.maximo));
 if(llenos.length)return Math.max(...llenos.map(c=>c.expira-ahora));
 const filas=await db.batch(lista.map(c=>db.prepare('INSERT INTO intentos(cubo,total,expira) VALUES(?1,1,?2) ON CONFLICT(cubo) DO UPDATE SET total=total+1 RETURNING total').bind(c.cubo,c.expira)));
 const excedidos=lista.filter((c,i)=>filas[i].results[0].total>c.maximo);
 if(!excedidos.length)return 0;
 await db.batch(liberacion(db,lista));
 return Math.max(...excedidos.map(c=>c.expira-ahora))
}

async function leerCredenciales(request){
 if(!/^application\/json\b/i.test(request.headers.get('Content-Type')||''))return null;
 const lector=request.body?.getReader();if(!lector)return null;
 const partes=[];let largo=0;
 while(true){const {done,value}=await lector.read();if(done)break;largo+=value.length;if(largo>2048){await lector.cancel();return null}partes.push(value)}
 const bytes=new Uint8Array(largo);let o=0;for(const p of partes){bytes.set(p,o);o+=p.length}
 try{const {codigo,clave}=JSON.parse(new TextDecoder().decode(bytes))??{};return typeof codigo==='string'&&codigo.length>0&&codigo.length<=40&&typeof clave==='string'&&clave.length>0&&clave.length<=256?{codigo,clave}:null}catch{return null}
}

const ajuste=(nombre,alias)=>"(SELECT valor FROM ajustes WHERE nombre='"+nombre+"') AS "+alias;
const CONSULTA_PLANTILLA='SELECT p.id,p.verificador,p.activa,p.version,p.efimera,'+[ajuste('control','control'),ajuste('control_anterior','control_anterior'),ajuste('gracia_hasta','gracia')].join(',')+' FROM (SELECT 1) LEFT JOIN plantillas p ON p.indice=?1 OR p.indice_anterior=?1';
async function despliegueVigente(env,estado,ahora){
 const propio=await controlDe(env.SECRETO_VERIFICACION);
 return propio===estado.control||(propio===estado.control_anterior&&Number(estado.gracia)>ahora)
}

async function atender(request,env,url,credenciales){
 const inicio=Date.now(),ahora=Math.floor(inicio/1000),{codigo,clave}=credenciales;
 const indice=await indiceDe(env.SECRETO_VERIFICACION,codigo);
 const estado=await env.DB.prepare(CONSULTA_PLANTILLA).bind(indice).first();
 if(!await despliegueVigente(env,estado,ahora)){await igualarTiempo(inicio,env);return responder(503,{error:'no_disponible'})}
 const fila=estado.id?estado:null;
 const equipo=await equipoConocido(request,env,indice,fila?.verificador);
 const lista=await cubos(request,env,indice,equipo,ahora),espera=await reservar(env.DB,lista,ahora);
 if(espera){await igualarTiempo(inicio,env);return responder(429,{error:'intentos'},{'Retry-After':String(espera)})}
 const texto=textoClave(fila?.id??'-',clave),verificador=fila?.verificador||SIN_VERIFICADOR;
 const actual=await coincide(env.SECRETO_VERIFICACION,texto,verificador);
 const anterior=env.SECRETO_VERIFICACION_ANTERIOR?await coincide(env.SECRETO_VERIFICACION_ANTERIOR,texto,verificador):false;
 const enGracia=anterior&&Number(fila?.gracia)>ahora;
 if(!fila||!fila.activa||!(actual||enGracia)){
  await env.DB.prepare('DELETE FROM intentos WHERE expira<?1').bind(ahora).run();
  await igualarTiempo(inicio,env);
  return responder(401,{error:'acceso'})
 }
 const vigente=actual?fila.verificador:await firmar(env.SECRETO_VERIFICACION,texto);
 const cambios=actual?[]:[env.DB.prepare('UPDATE plantillas SET verificador=?1,generacion=?2 WHERE id=?3').bind(vigente,await controlDe(env.SECRETO_VERIFICACION),fila.id)];
 const resultados=await env.DB.batch([...liberacion(env.DB,lista),...cambios,env.DB.prepare('SELECT datos FROM partes WHERE plantilla=?1 AND version=?2 ORDER BY parte').bind(fila.id,fila.version)]);
 const plantilla=await abrirContenido(env.CLAVE_PRIVADA,fila.efimera,resultados.at(-1).results.map(f=>f.datos).join(''),contexto(fila.id,fila.version));
 return responder(200,plantilla,{'Set-Cookie':await cookieEquipo(env,indice,vigente,equipo||crypto.randomUUID(),url.protocol==='https:')})
}

export async function onRequest({request,env}){
 if(request.method!=='POST')return responder(405,{error:'metodo'},{Allow:'POST'});
 const url=new URL(request.url),sitio=request.headers.get('Sec-Fetch-Site');
 if(request.headers.get('Origin')!==url.origin||(sitio&&sitio!=='same-origin'))return responder(403,{error:'origen'});
 if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))return responder(403,{error:'origen'});
 if(!env.DB||!env.CLAVE_PRIVADA||!env.SECRETO_VERIFICACION)return responder(503,{error:'no_disponible'});
 const credenciales=await leerCredenciales(request);
 if(!credenciales)return responder(400,{error:'solicitud'});
 try{return await atender(request,env,url,credenciales)}
 catch{console.error('plantilla:fallo-interno');return responder(503,{error:'no_disponible'})}
}
