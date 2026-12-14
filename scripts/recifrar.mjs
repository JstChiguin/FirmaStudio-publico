import {readFile,writeFile,access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {abrirPlantillaPrivada,cifrarPlantilla,generarClave} from '../src/privadas.js';
import {validarProyecto} from '../src/modelo.js';
import {RAIZ,dentroDelRepositorio,terminalReal,exigirTerminal} from './terminal.mjs';

const RUTA_ANTERIOR='src/catalogo-privado.js';
export const AYUDA='Uso: node scripts/recifrar.mjs (--anterior | --catalogo <ruta> | --plantilla <ruta.firma>) --salida <ruta.firma>';

export async function abrirEntradaAnterior(texto,frase){
 try{
 const catalogo=JSON.parse(texto.slice(texto.indexOf('=')+1).trim().replace(/;$/,''));
 const [[codigo,entrada],...otras]=Object.entries(catalogo);
 if(otras.length)throw Error();
 const bytes=v=>Buffer.from(v,'base64');
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(frase),'PBKDF2',false,['deriveKey']);
 const llave=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(entrada.sal),iterations:600000},material,{name:'AES-GCM',length:256},false,['decrypt']);
 const datos=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(entrada.vector),additionalData:new TextEncoder().encode('FirmaStudio:1:'+codigo),tagLength:128},llave,bytes(entrada.cifrado));
 return validarProyecto(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(datos)));
 }catch{throw Error('Clave anterior incorrecta o catálogo dañado.')}
}
export async function recifrar(proyecto){
 const clave=generarClave(),archivo=await cifrarPlantilla(proyecto,clave);
 await abrirPlantillaPrivada(archivo,clave);
 return{clave,archivo}
}
export function leerHistorial(){
 const git=args=>execFileSync('git',args,{cwd:RAIZ,encoding:'utf8',maxBuffer:20_000_000});
 const commit=git(['log','--all','-1','--diff-filter=AM','--format=%H','--',RUTA_ANTERIOR]).trim();
 if(!commit)throw Error('El historial de Git no contiene el catálogo anterior.');
 return git(['show',commit+':'+RUTA_ANTERIOR])
}
function opciones(args){
 const o={};
 for(let i=0;i<args.length;i++){
  if(args[i]==='--anterior')o.anterior=true;
  else if(['--catalogo','--plantilla','--salida'].includes(args[i])&&args[i+1])o[args[i].slice(2)]=args[++i];
  else throw Error(AYUDA)
 }
 if([o.anterior,o.catalogo,o.plantilla].filter(Boolean).length!==1||!o.salida)throw Error(AYUDA);
 return o
}
export async function ejecutar(args,terminal){
 const o=opciones(args);
 exigirTerminal(terminal);
 const salida=resolve(o.salida);
 if(!salida.endsWith('.firma'))throw Error('El archivo de salida debe terminar en .firma.');
 if(dentroDelRepositorio(salida))throw Error('Guarda la plantilla fuera de la carpeta del repositorio.');
 if(await access(salida).then(()=>true,()=>false))throw Error('El archivo de salida ya existe; no se sobrescribe.');
 const origen=o.anterior?leerHistorial():await readFile(o.catalogo||o.plantilla,'utf8');
 const frase=await terminal.leerOculto('Clave actual (no se muestra): ');
 const proyecto=o.plantilla?await abrirPlantillaPrivada(origen,frase):await abrirEntradaAnterior(origen,frase);
 const {clave,archivo}=await recifrar(proyecto);
 await writeFile(salida,archivo,{flag:'wx'});
 terminal.mostrar('\nPlantilla cifrada creada: '+salida+'\n\nClave nueva (se muestra una sola vez):\n\n    '+clave+'\n\nGuárdala ahora en tu gestor de contraseñas.\n');
 await terminal.leerOculto('Cuando la hayas guardado, pulsa Enter para limpiar la pantalla.');
 terminal.limpiar()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await ejecutar(process.argv.slice(2),terminalReal())}catch(e){console.error(e.message);process.exitCode=1}
}
