import {validarProyecto} from './modelo.js';
const FORMATO_PRIVADO='firmastudio-plantilla',ITERACIONES=600000,MAXIMO_ARCHIVO=30_000_000,LARGO_MINIMO=24;
const ALFABETO='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const codificador=new TextEncoder();
const datosAsociados=codificador.encode('FirmaStudio:plantilla:1');
const decodificar=valor=>Uint8Array.from(atob(valor),caracter=>caracter.charCodeAt(0));
function base64(bytes){let texto='';for(let i=0;i<bytes.length;i+=32768)texto+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(texto)}
function exigirCripto(){if(!globalThis.crypto?.subtle)throw Error('Se necesita un navegador compatible y un contexto seguro.')}
async function derivarLlave(frase,sal,uso){const material=await crypto.subtle.importKey('raw',codificador.encode(frase),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:sal,iterations:ITERACIONES},material,{name:'AES-GCM',length:256},false,[uso])}
export function generarClave(){const letras=[...crypto.getRandomValues(new Uint8Array(28))].map(v=>ALFABETO[v&31]).join('');return letras.match(/.{4}/g).join('-')}
export async function cifrarPlantilla(proyecto,frase){
 exigirCripto();
 if(typeof frase!=='string'||frase.length<LARGO_MINIMO||frase.length>256)throw Error('La clave debe tener entre '+LARGO_MINIMO+' y 256 caracteres.');
 const texto=codificador.encode(JSON.stringify(validarProyecto(proyecto)));
 const sal=crypto.getRandomValues(new Uint8Array(32)),vector=crypto.getRandomValues(new Uint8Array(12));
 const llave=await derivarLlave(frase,sal,'encrypt');
 const cifrado=await crypto.subtle.encrypt({name:'AES-GCM',iv:vector,additionalData:datosAsociados,tagLength:128},llave,texto);
 return JSON.stringify({formato:FORMATO_PRIVADO,version:1,sal:base64(sal),vector:base64(vector),cifrado:base64(new Uint8Array(cifrado))})
}
export async function abrirPlantillaPrivada(archivo,frase){
 exigirCripto();
 try{
 if(typeof archivo!=='string'||archivo.length>MAXIMO_ARCHIVO||typeof frase!=='string'||!frase.length||frase.length>256)throw Error();
 const entrada=JSON.parse(archivo);
 if(entrada?.formato!==FORMATO_PRIVADO||entrada.version!==1)throw Error();
 const sal=decodificar(entrada.sal),vector=decodificar(entrada.vector);
 if(sal.length!==32||vector.length!==12)throw Error();
 const llave=await derivarLlave(frase,sal,'decrypt');
 const datos=await crypto.subtle.decrypt({name:'AES-GCM',iv:vector,additionalData:datosAsociados,tagLength:128},llave,decodificar(entrada.cifrado));
 return validarProyecto(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(datos)));
 }catch{throw Error('Clave incorrecta, o archivo no válido o dañado.')}
}
