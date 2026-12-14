import {readFile,writeFile,mkdtemp,rm,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {abrirPlantillaPrivada} from '../src/privadas.js';
import {validarProyecto} from '../src/modelo.js';
import {aBase64,desdeBase64,firmar,normalizarCodigo,indiceDe,textoClave,controlDe,generarPar,publicaDe,sellarContenido,abrirContenido,contexto} from '../comun/sellado.js';
import {abrirEntradaAnterior,leerHistorial} from './recifrar.mjs';
import {RAIZ,dentroDelRepositorio,terminalReal,exigirTerminal} from './terminal.mjs';

export const LARGO_MINIMO=16,DIAS_GRACIA=30;
export const AYUDA=`Uso: node scripts/plantillas.mjs <orden> [opciones]
  migrar (--anterior | --plantilla <ruta.firma>)   traslada la plantilla de la versión 1.4.0
  iniciar                                          prepara una base nueva
  agregar (--plantilla <ruta.firma> | --json <ruta>)
  actualizar (--plantilla <ruta.firma> | --json <ruta>)
  contrasena | activar | desactivar | listar
  eliminar --respaldo <ruta> | restaurar --respaldo <ruta>
  respaldar --salida <ruta.sql>
  retirar-anterior --respaldo <ruta.sql>           borra los datos de 1.4.0 para anular sus despliegues
  recuperar-anterior --respaldo <ruta.sql>         repone los datos de 1.4.0 desde ese respaldo
  rotar [--dias <1-60>] | emergencia [--clave-privada]
  desbloquear [--una]
Opciones comunes: --base <base D1> --pages <proyecto Pages> --entorno <production|preview>`;

const ORDENES={migrar:['anterior','plantilla'],iniciar:[],agregar:['plantilla','json'],actualizar:['plantilla','json'],contrasena:[],activar:[],desactivar:[],listar:[],eliminar:['respaldo'],restaurar:['respaldo'],respaldar:['salida'],'retirar-anterior':['respaldo'],'recuperar-anterior':['respaldo'],rotar:['dias'],emergencia:['clave-privada'],desbloquear:['una']};
const BANDERAS=['anterior','clave-privada','una'];
function opciones(args){
 const [orden,...resto]=args,o={orden,base:'firmastudio-institucional',pages:'firmastudio',entorno:'production'};
 if(!Object.hasOwn(ORDENES,orden))throw Error(AYUDA);
 for(let i=0;i<resto.length;i++){
  const nombre=resto[i].replace(/^--/,'');
  if(!resto[i].startsWith('--')||![...ORDENES[orden],'base','pages','entorno'].includes(nombre))throw Error(AYUDA);
  if(BANDERAS.includes(nombre))o[nombre]=true;else if(resto[i+1])o[nombre]=resto[++i];else throw Error(AYUDA)
 }
 if(![o.base,o.pages].every(v=>/^[a-z0-9-]{1,58}$/.test(v))||!['production','preview'].includes(o.entorno))throw Error(AYUDA);
 if((o.entorno==='preview')===(o.base==='firmastudio-institucional'))throw Error('La base de producción solo se usa con el entorno production, y las vistas previas necesitan su propia base.');
 const fuentes=ORDENES[orden].filter(n=>['anterior','plantilla','json'].includes(n));
 if(fuentes.length&&fuentes.filter(n=>o[n]).length!==1)throw Error(AYUDA);
 if(['eliminar','restaurar','retirar-anterior','recuperar-anterior'].includes(orden)&&!o.respaldo)throw Error(AYUDA);
 if(orden==='respaldar'&&!o.salida)throw Error(AYUDA);
 return o
}

export function wrangler(args,{entrada,capturar=false}={}){
 const [programa,previos]=process.platform==='win32'?['cmd',['/c','npx']]:['npx',[]];
 const r=spawnSync(programa,[...previos,'--yes','wrangler@4',...args],{cwd:RAIZ,input:entrada,encoding:'utf8',maxBuffer:50_000_000,env:{...process.env,WRANGLER_HIDE_BANNER:'true'},stdio:[entrada===undefined?'inherit':'pipe',capturar?'pipe':'inherit','inherit']});
 if(r.status!==0)throw Error('wrangler no pudo completar la operación; repite el comando completo.');
 return r.stdout||''
}

const comillas=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
const COLUMNAS=['id','indice','indice_anterior','etiqueta','verificador','generacion','activa','version','efimera','actualizada'];
const insertarFila=f=>'INSERT INTO plantillas('+COLUMNAS.join(',')+') VALUES('+COLUMNAS.map(c=>comillas(f[c])).join(',')+');';
const insertarPartes=(id,version,datos)=>['DELETE FROM partes WHERE plantilla='+comillas(id)+' AND version='+version+';',...datos.match(/.{1,60000}/g).map((d,i)=>'INSERT INTO partes(plantilla,version,parte,datos) VALUES('+[id,version,i,d].map(comillas).join(',')+');')];
const MAXIMO_COMANDO=6000;
const ajuste=(nombre,valor)=>'INSERT OR REPLACE INTO ajustes(nombre,valor) VALUES('+comillas(nombre)+','+comillas(valor)+');';
const ahora=()=>Math.floor(Date.now()/1000);

function remoto(o,publicar){
 const ejecutarArchivo=archivo=>publicar(['d1','execute',o.base,'--remote','--yes','--file',archivo]);
 return{
  consultar(sql){const salida=publicar(['d1','execute',o.base,'--remote','--json','--command',sql],{capturar:true});return JSON.parse(salida.slice(salida.indexOf('[')))[0].results},
  async escribir(sentencias){
   const texto=sentencias.join(' ');
   if(texto.length<=MAXIMO_COMANDO){publicar(['d1','execute',o.base,'--remote','--yes','--command',texto]);return}
   const carpeta=await mkdtemp(join(tmpdir(),'firmastudio-'));
   try{const archivo=join(carpeta,'cambios.sql');await writeFile(archivo,sentencias.join('\n')+'\n',{flag:'wx'});ejecutarArchivo(archivo)}
   finally{await rm(carpeta,{recursive:true,force:true})}
  },
  esquema(){ejecutarArchivo(join(RAIZ,'esquema.sql'))},
  secreto(nombre,valor){publicar(['pages','secret','put',nombre,'--project-name',o.pages,'--env',o.entorno],{entrada:valor})}
 }
}

async function cifrarEtiqueta(secreto,codigo){
 const llave=await llaveEtiqueta(secreto),vector=randomBytes(12);
 const cifrado=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:vector},llave,new TextEncoder().encode(codigo)));
 return aBase64(new Uint8Array([...vector,...cifrado]))
}
async function leerEtiqueta(secreto,etiqueta){
 const bytes=desdeBase64(etiqueta);
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},await llaveEtiqueta(secreto),bytes.subarray(12)))
}
async function llaveEtiqueta(secreto){return crypto.subtle.importKey('raw',desdeBase64(await firmar(secreto,'etiquetas')),'AES-GCM',false,['encrypt','decrypt'])}

async function pedirAdministracion(terminal,base,tabla='ajustes'){
 const secreto=await terminal.leerOculto('Código de administración (no se muestra): ');
 const control=base.consultar("SELECT valor FROM "+tabla+" WHERE nombre='control'")[0]?.valor;
 if(!secreto||!control||control!==await controlDe(secreto))throw Error('El código de administración no corresponde a esta base. No se cambió nada.');
 return secreto
}
async function pedirCodigo(terminal,mensaje='Código de plantilla: '){
 const codigo=normalizarCodigo(await terminal.leerOculto(mensaje));
 if(!codigo)throw Error('El código admite de 1 a 40 letras sin tilde, números o guiones.');
 return codigo
}
async function pedirContrasenaNueva(terminal){
 const clave=await terminal.leerOculto('Contraseña nueva de la plantilla (mínimo '+LARGO_MINIMO+' caracteres): ');
 if(clave.length<LARGO_MINIMO||clave.length>256)throw Error('La contraseña debe tener entre '+LARGO_MINIMO+' y 256 caracteres.');
 if(clave!==await terminal.leerOculto('Repítela: '))throw Error('Las contraseñas no coinciden.');
 return clave
}
async function buscar(base,secreto,codigo){
 const indice=await indiceDe(secreto,codigo);
 const fila=base.consultar('SELECT * FROM plantillas WHERE indice='+comillas(indice)+' OR indice_anterior='+comillas(indice))[0];
 if(!fila)throw Error('No existe una plantilla con ese código.');
 return fila
}
const partesDe=(base,fila)=>base.consultar('SELECT datos FROM partes WHERE plantilla='+comillas(fila.id)+' AND version='+comillas(fila.version)+' ORDER BY parte').map(p=>p.datos);

async function leerContenido(o,terminal){
 let proyecto;
 if(o.json){
  terminal.mostrar('\nAviso: el proyecto JSON está sin cifrar. Bórralo cuando termines.\n');
  try{proyecto=validarProyecto(JSON.parse(await readFile(o.json,'utf8')))}catch{throw Error('El proyecto JSON no es válido.')}
 }else{
  const origen=o.anterior?leerHistorial():await readFile(o.plantilla,'utf8');
  const clave=await terminal.leerOculto('Clave que abre la plantilla de origen (no se muestra): ');
  proyecto=o.anterior?await abrirEntradaAnterior(origen,clave):await abrirPlantillaPrivada(origen,clave)
 }
 return new TextEncoder().encode(JSON.stringify(proyecto))
}
async function sentenciasNuevas({secreto,publica,codigo,clave,contenido}){
 const id=randomUUID(),sellado=await sellarContenido(publica,contenido,contexto(id,1));
 const fila={id,indice:await indiceDe(secreto,codigo),indice_anterior:null,etiqueta:await cifrarEtiqueta(secreto,codigo),verificador:await firmar(secreto,textoClave(id,clave)),generacion:await controlDe(secreto),activa:1,version:1,efimera:sellado.efimera,actualizada:ahora()};
 return[...insertarPartes(id,1,sellado.datos),insertarFila(fila)]
}
async function mostrarSecretos(terminal,encabezado,secretos){
 terminal.mostrar('\n'+encabezado+'\n\n'+secretos.map(([nombre,valor])=>nombre+' (se muestra una sola vez):\n\n    '+valor+'\n').join('\n')+'\nGuárdalos en tu gestor de contraseñas. No los copies a conversaciones ni archivos.\n');
 await terminal.leerOculto('Cuando los hayas guardado, pulsa Enter para limpiar la pantalla.');
 terminal.limpiar()
}
const publicaActual=base=>{const valor=base.consultar("SELECT valor FROM ajustes WHERE nombre='clave_publica'")[0]?.valor;if(!valor)throw Error('La base no está preparada.');return valor};
function exigirBaseSinPreparar(base){if(base.consultar("SELECT valor FROM ajustes WHERE nombre='clave_publica'").length)throw Error('La base ya está preparada; usa agregar o actualizar.')}

const ACCIONES={
 async migrar(o,terminal,base){
  base.esquema();exigirBaseSinPreparar(base);
  const secreto=await pedirAdministracion(terminal,base,'configuracion');
  const codigo=await pedirCodigo(terminal,'Código de plantilla que usan los funcionarios: ');
  const clave=await terminal.leerOculto('Contraseña vigente de la plantilla (no se muestra): ');
  const vigente=base.consultar("SELECT valor FROM configuracion WHERE nombre='verificador'")[0]?.valor;
  if(!clave||vigente!==await firmar(secreto,'clave:'+clave))throw Error('No coincide con la contraseña vigente. No se cambió nada.');
  const contenido=await leerContenido(o,terminal),par=await generarPar();
  const sentencias=await sentenciasNuevas({secreto,publica:par.publica,codigo,clave,contenido});
  base.secreto('CLAVE_PRIVADA',par.privada);
  await base.escribir(['DELETE FROM plantillas;',...sentencias,ajuste('clave_publica',par.publica),ajuste('control',await controlDe(secreto))]);
  await mostrarSecretos(terminal,'Plantilla trasladada. Las tablas de la versión 1.4.0 no se modificaron. Despliega la versión 1.5.0.',[['Clave de recuperación',par.privada]])
 },
 async iniciar(o,terminal,base){
  base.esquema();exigirBaseSinPreparar(base);
  const secreto=randomBytes(32).toString('base64'),par=await generarPar();
  base.secreto('CLAVE_PRIVADA',par.privada);base.secreto('SECRETO_VERIFICACION',secreto);
  await base.escribir([ajuste('clave_publica',par.publica),ajuste('control',await controlDe(secreto))]);
  await mostrarSecretos(terminal,'Base preparada. Despliega el proyecto para que los secretos rijan.',[['Código de administración',secreto],['Clave de recuperación',par.privada]])
 },
 async agregar(o,terminal,base){
  const secreto=await pedirAdministracion(terminal,base),codigo=await pedirCodigo(terminal,'Código de la plantilla nueva: '),indice=await indiceDe(secreto,codigo);
  if(base.consultar('SELECT id FROM plantillas WHERE indice='+comillas(indice)+' OR indice_anterior='+comillas(indice)).length)throw Error('Ya existe una plantilla con ese código.');
  const clave=await pedirContrasenaNueva(terminal),contenido=await leerContenido(o,terminal);
  await base.escribir(await sentenciasNuevas({secreto,publica:publicaActual(base),codigo,clave,contenido}));
  terminal.mostrar('\nPlantilla agregada y activa. No requiere desplegar.\n')
 },
 async actualizar(o,terminal,base){
  const secreto=await pedirAdministracion(terminal,base),fila=await buscar(base,secreto,await pedirCodigo(terminal));
  const version=fila.version+1,sellado=await sellarContenido(publicaActual(base),await leerContenido(o,terminal),contexto(fila.id,version));
  await base.escribir([...insertarPartes(fila.id,version,sellado.datos),'UPDATE plantillas SET version='+version+',efimera='+comillas(sellado.efimera)+',actualizada='+ahora()+' WHERE id='+comillas(fila.id)+';','DELETE FROM partes WHERE plantilla='+comillas(fila.id)+' AND version<>'+version+';']);
  terminal.mostrar('\nPlantilla actualizada a la revisión '+version+'. No requiere desplegar.\n')
 },
 async contrasena(o,terminal,base){
  const secreto=await pedirAdministracion(terminal,base),fila=await buscar(base,secreto,await pedirCodigo(terminal)),clave=await pedirContrasenaNueva(terminal);
  await base.escribir(['UPDATE plantillas SET verificador='+comillas(await firmar(secreto,textoClave(fila.id,clave)))+',generacion='+comillas(await controlDe(secreto))+',actualizada='+ahora()+' WHERE id='+comillas(fila.id)+';']);
  terminal.mostrar('\nContraseña de la plantilla cambiada. Rige de inmediato.\n')
 },
 activar:(o,terminal,base)=>cambiarEstado(terminal,base,1,'activada'),
 desactivar:(o,terminal,base)=>cambiarEstado(terminal,base,0,'desactivada'),
 async listar(o,terminal,base){
  const secreto=await pedirAdministracion(terminal,base),control=await controlDe(secreto),filas=base.consultar('SELECT * FROM plantillas ORDER BY actualizada');
  const lineas=await Promise.all(filas.map(async f=>[(await leerEtiqueta(secreto,f.etiqueta)).padEnd(40),(f.activa?'activa':'desactivada').padEnd(12),'revisión '+f.version,new Date(f.actualizada*1000).toISOString().slice(0,10),!f.verificador?'requiere contraseña nueva':f.generacion!==control?'pendiente tras rotación':''].join('  ').trimEnd()));
  terminal.mostrar('\n'+(lineas.length?lineas.join('\n'):'No hay plantillas.')+'\n');
  await terminal.leerOculto('Pulsa Enter para limpiar la pantalla.');terminal.limpiar()
 },
 async eliminar(o,terminal,base){
  const ruta=resolve(o.respaldo);
  if(dentroDelRepositorio(ruta))throw Error('Guarda el respaldo fuera de la carpeta del repositorio.');
  if(await access(ruta).then(()=>true,()=>false))throw Error('El respaldo ya existe; no se sobrescribe.');
  const secreto=await pedirAdministracion(terminal,base),codigo=await pedirCodigo(terminal),fila=await buscar(base,secreto,codigo);
  const respaldo=JSON.stringify({formato:'firmastudio-respaldo',version:1,fila,partes:partesDe(base,fila)});
  await writeFile(ruta,respaldo,{flag:'wx'});
  if(await readFile(ruta,'utf8')!==respaldo)throw Error('No se pudo comprobar el respaldo. No se eliminó nada.');
  terminal.mostrar('\nRespaldo cifrado creado: '+ruta+'\n');
  if(normalizarCodigo(await terminal.leerOculto('Para eliminar la plantilla, escribe otra vez su código: '))!==codigo)throw Error('Eliminación cancelada. El respaldo se conserva.');
  await base.escribir(['DELETE FROM plantillas WHERE id='+comillas(fila.id)+';','DELETE FROM partes WHERE plantilla='+comillas(fila.id)+';']);
  terminal.mostrar('\nPlantilla eliminada.\n')
 },
 async restaurar(o,terminal,base){
  let respaldo;
  try{respaldo=JSON.parse(await readFile(o.respaldo,'utf8'));if(respaldo.formato!=='firmastudio-respaldo'||respaldo.version!==1||!respaldo.partes.length)throw Error()}catch{throw Error('El archivo no es un respaldo válido.')}
  const secreto=await pedirAdministracion(terminal,base),codigo=await pedirCodigo(terminal),indice=await indiceDe(secreto,codigo),control=await controlDe(secreto),fila={...respaldo.fila};
  if(base.consultar('SELECT id FROM plantillas WHERE id='+comillas(fila.id)+' OR indice='+comillas(indice)+' OR indice_anterior='+comillas(indice)).length)throw Error('La plantilla o el código ya existen.');
  if(fila.generacion!==control||!fila.verificador){fila.verificador=await firmar(secreto,textoClave(fila.id,await pedirContrasenaNueva(terminal)));fila.generacion=control}
  Object.assign(fila,{indice,indice_anterior:null,etiqueta:await cifrarEtiqueta(secreto,codigo),activa:0,actualizada:ahora()});
  await base.escribir([...insertarPartes(fila.id,fila.version,respaldo.partes.join('')),insertarFila(fila)]);
  terminal.mostrar('\nPlantilla restaurada como desactivada. Revísala y usa activar.\n')
 },
 async respaldar(o,terminal,base,publicar){
  const ruta=resolve(o.salida);
  if(dentroDelRepositorio(ruta))throw Error('Guarda el respaldo fuera de la carpeta del repositorio.');
  if(await access(ruta).then(()=>true,()=>false))throw Error('El respaldo ya existe; no se sobrescribe.');
  publicar(['d1','export',o.base,'--remote','--output',ruta]);
  terminal.mostrar('\nBase respaldada en '+ruta+'. Contiene solo datos cifrados y verificadores.\n')
 },
 async 'retirar-anterior'(o,terminal,base,publicar){
  const ruta=resolve(o.respaldo);
  if(dentroDelRepositorio(ruta))throw Error('Guarda el respaldo fuera de la carpeta del repositorio.');
  if(await access(ruta).then(()=>true,()=>false))throw Error('El respaldo ya existe; no se sobrescribe.');
  await pedirAdministracion(terminal,base);
  if(!base.consultar('SELECT count(*) AS total FROM plantillas WHERE activa=1')[0].total)throw Error('No hay plantillas activas trasladadas. No se cambió nada.');
  publicar(['d1','export',o.base,'--remote','--output',ruta]);
  if(!(await readFile(ruta,'utf8').catch(()=>'')).length)throw Error('No se pudo comprobar el respaldo. No se cambió nada.');
  terminal.mostrar('\nRespaldo cifrado creado: '+ruta+'\nAl continuar, la versión 1.4.0 y todos sus despliegues dejan de entregar su plantilla, y ya no se podrá volver a ella sin restaurar el respaldo.\n');
  if(await terminal.leerOculto('Escribe RETIRAR para continuar: ')!=='RETIRAR')throw Error('Retiro cancelado. El respaldo se conserva.');
  await base.escribir(['DELETE FROM plantilla;','DELETE FROM configuracion;']);
  terminal.mostrar('\nDatos de la versión 1.4.0 retirados.\n')
 },
 async 'recuperar-anterior'(o,terminal,base){
  const sentencias=(await readFile(o.respaldo,'utf8').catch(()=>'')).split(/\r?\n/).filter(l=>/^INSERT INTO "?(plantilla|configuracion)"?[ (]/.test(l));
  if(!['plantilla','configuracion'].every(t=>sentencias.some(l=>new RegExp('^INSERT INTO "?'+t+'"?[ (]').test(l))))throw Error('El archivo no contiene los datos de la versión 1.4.0. No se cambió nada.');
  await pedirAdministracion(terminal,base);
  if(base.consultar('SELECT (SELECT count(*) FROM plantilla)+(SELECT count(*) FROM configuracion) AS total')[0].total)throw Error('Las tablas de la versión 1.4.0 ya tienen datos. No se cambió nada.');
  await base.escribir(sentencias);
  terminal.mostrar('\nDatos de la versión 1.4.0 repuestos. Sus despliegues vuelven a funcionar si conservan sus secretos.\n')
 },
 async rotar(o,terminal,base){
  const dias=o.dias===undefined?DIAS_GRACIA:Number(o.dias);
  if(!Number.isInteger(dias)||dias<1||dias>60)throw Error('El plazo debe ser de 1 a 60 días.');
  const anterior=await pedirAdministracion(terminal,base),nuevo=randomBytes(32).toString('base64'),sentencias=[],filas=base.consultar('SELECT * FROM plantillas'),control=await controlDe(anterior);
  if(filas.some(f=>f.verificador&&f.generacion!==control))throw Error('Hay plantillas pendientes de la rotación anterior. Asígnales una contraseña antes de rotar de nuevo.');
  for(const f of filas){
   const codigo=await leerEtiqueta(anterior,f.etiqueta);
   sentencias.push('UPDATE plantillas SET indice_anterior=indice,indice='+comillas(await indiceDe(nuevo,codigo))+',etiqueta='+comillas(await cifrarEtiqueta(nuevo,codigo))+' WHERE id='+comillas(f.id)+';')
  }
  await mostrarSecretos(terminal,'Rotación programada. Guarda el código nuevo antes de continuar.',[['Código de administración',nuevo]]);
  base.secreto('SECRETO_VERIFICACION_ANTERIOR',anterior);base.secreto('SECRETO_VERIFICACION',nuevo);
  await base.escribir([...sentencias,ajuste('control_anterior',control),ajuste('control',await controlDe(nuevo)),ajuste('gracia_hasta',ahora()+dias*86400),'DELETE FROM intentos;']);
  terminal.mostrar('\nDespliega el proyecto ahora, antes de seguir administrando. El código anterior deja de servir en '+dias+' días; las plantillas sin ingresos en ese plazo necesitarán contraseña nueva.\n')
 },
 async emergencia(o,terminal,base){
  const anterior=await pedirAdministracion(terminal,base),nuevo=randomBytes(32).toString('base64'),sentencias=[],filas=base.consultar('SELECT * FROM plantillas');
  let par=null,recuperacion='';
  if(o['clave-privada']){
   recuperacion=await terminal.leerOculto('Clave de recuperación actual (no se muestra): ');
   if(await publicaDe(recuperacion).catch(()=>'')!==publicaActual(base))throw Error('La clave de recuperación no corresponde. No se cambió nada.');
   par=await generarPar()
  }
  for(const f of filas){
   const codigo=await leerEtiqueta(anterior,f.etiqueta);
   sentencias.push('UPDATE plantillas SET indice='+comillas(await indiceDe(nuevo,codigo))+',indice_anterior=NULL,etiqueta='+comillas(await cifrarEtiqueta(nuevo,codigo))+',verificador=NULL,generacion=NULL WHERE id='+comillas(f.id)+';');
   if(par){
    const contenido=await abrirContenido(recuperacion,f.efimera,partesDe(base,f).join(''),contexto(f.id,f.version)),version=f.version+1,sellado=await sellarContenido(par.publica,contenido,contexto(f.id,version));
    sentencias.push(...insertarPartes(f.id,version,sellado.datos),'UPDATE plantillas SET version='+version+',efimera='+comillas(sellado.efimera)+' WHERE id='+comillas(f.id)+';','DELETE FROM partes WHERE plantilla='+comillas(f.id)+' AND version<>'+version+';')
   }
  }
  await mostrarSecretos(terminal,'Rotación de emergencia. Guarda los valores nuevos antes de continuar.',[['Código de administración',nuevo],...(par?[['Clave de recuperación',par.privada]]:[])]);
  base.secreto('SECRETO_VERIFICACION',nuevo);base.secreto('SECRETO_VERIFICACION_ANTERIOR',randomBytes(32).toString('base64'));
  if(par)base.secreto('CLAVE_PRIVADA',par.privada);
  await base.escribir([...sentencias,ajuste('control',await controlDe(nuevo)),...(par?[ajuste('clave_publica',par.publica)]:[]),ajuste('gracia_hasta',0),"DELETE FROM ajustes WHERE nombre='control_anterior';",'DELETE FROM intentos;']);
  terminal.mostrar('\nTodas las plantillas quedaron sin acceso desde ahora. Despliega el proyecto y asigna una contraseña nueva a cada una con la orden contrasena.\n')
 },
 async desbloquear(o,terminal,base){
  let filtro='';
  if(o.una){
   const secreto=await pedirAdministracion(terminal,base),fila=await buscar(base,secreto,await pedirCodigo(terminal));
   filtro=' WHERE instr(cubo,'+comillas(fila.indice)+')>0'
  }
  await base.escribir(['DELETE FROM intentos'+filtro+';']);
  terminal.mostrar('\nContadores de intentos reiniciados.\n')
 }
};
async function cambiarEstado(terminal,base,activa,texto){
 const secreto=await pedirAdministracion(terminal,base),fila=await buscar(base,secreto,await pedirCodigo(terminal));
 await base.escribir(['UPDATE plantillas SET activa='+activa+',actualizada='+ahora()+' WHERE id='+comillas(fila.id)+';']);
 terminal.mostrar('\nPlantilla '+texto+'.\n')
}

export async function ejecutar(args,terminal,publicar=wrangler){
 const o=opciones(args);
 exigirTerminal(terminal);
 await ACCIONES[o.orden](o,terminal,remoto(o,publicar),publicar)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await ejecutar(process.argv.slice(2),terminalReal())}catch(e){console.error(e.message);process.exitCode=1}
}
