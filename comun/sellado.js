import {MAXIMO_PLANTILLA} from '../src/modelo.js';
const codificador=new TextEncoder();
export {MAXIMO_PLANTILLA};
export const aBase64=bytes=>{let texto='';for(let i=0;i<bytes.length;i+=32768)texto+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(texto)};
export function decodificarPorPasos(texto){const binario=atob(texto),bytes=new Uint8Array(binario.length);for(let i=0;i<binario.length;i++)bytes[i]=binario.charCodeAt(i);return bytes}
export const desdeBase64=texto=>Uint8Array.fromBase64?Uint8Array.fromBase64(texto):decodificarPorPasos(texto);
export const aUrl=texto=>texto.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const desdeUrl=texto=>texto.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-texto.length%4)%4);

const llaves=new Map(),MAXIMO_LLAVES=8;
async function recordada(nombre,importar){
 let llave=llaves.get(nombre);
 if(!llave){llave=await importar();if(llaves.size>=MAXIMO_LLAVES)llaves.clear();llaves.set(nombre,llave)}
 return llave
}
const llaveHmac=secreto=>recordada('hmac:'+secreto,()=>crypto.subtle.importKey('raw',codificador.encode(secreto),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']));
export async function firmar(secreto,texto){return aBase64(new Uint8Array(await crypto.subtle.sign('HMAC',await llaveHmac(secreto),codificador.encode(texto))))}
export async function coincide(secreto,texto,firma){try{return await crypto.subtle.verify('HMAC',await llaveHmac(secreto),desdeBase64(firma),codificador.encode(texto))}catch{return false}}

export function normalizarCodigo(codigo){const limpio=String(codigo??'').trim().toLowerCase();return /^[a-z0-9-]{1,40}$/.test(limpio)?limpio:''}
export const indiceDe=(secreto,codigo)=>firmar(secreto,'codigo:'+normalizarCodigo(codigo));
export const textoClave=(id,clave)=>'clave:'+id+':'+clave;
export const controlDe=secreto=>firmar(secreto,'control');

const CURVA={name:'ECDH',namedCurve:'P-256'};
export async function generarPar(){
 const par=await crypto.subtle.generateKey(CURVA,true,['deriveBits']);
 const privada=await crypto.subtle.exportKey('jwk',par.privateKey);
 return{publica:aBase64(new Uint8Array(await crypto.subtle.exportKey('raw',par.publicKey))),privada:[privada.d,privada.x,privada.y].join('.')}
}
const importarPublica=texto=>crypto.subtle.importKey('raw',desdeBase64(texto),CURVA,false,[]);
function importarPrivada(texto){const [d,x,y]=String(texto).split('.');return recordada('ecdh:'+texto,()=>crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',d,x,y},CURVA,false,['deriveBits']))}
export async function publicaDe(privada){const [,x,y]=String(privada).split('.');return aBase64(new Uint8Array([4,...desdeBase64(desdeUrl(x)),...desdeBase64(desdeUrl(y))]))}
export const contexto=(id,version)=>'FirmaStudio:plantilla:2:'+id+':'+version;
async function llaveDeContenido(privada,publica,asociado,uso){
 const compartido=await crypto.subtle.deriveBits({name:'ECDH',public:publica},privada,256);
 const material=await crypto.subtle.importKey('raw',compartido,'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(32),info:codificador.encode(asociado)},material,{name:'AES-GCM',length:256},false,[uso])
}
export async function sellarContenido(publica,bytes,asociado){
 if(bytes.length>MAXIMO_PLANTILLA)throw Error('La plantilla supera el máximo de '+MAXIMO_PLANTILLA.toLocaleString('es-CL')+' bytes.');
 const efimera=await crypto.subtle.generateKey(CURVA,false,['deriveBits']),vector=crypto.getRandomValues(new Uint8Array(12));
 const llave=await llaveDeContenido(efimera.privateKey,await importarPublica(publica),asociado,'encrypt');
 const cifrado=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:vector,additionalData:codificador.encode(asociado),tagLength:128},llave,bytes));
 const sellado=new Uint8Array(12+cifrado.length);sellado.set(vector);sellado.set(cifrado,12);
 return{efimera:aBase64(new Uint8Array(await crypto.subtle.exportKey('raw',efimera.publicKey))),datos:aBase64(sellado)}
}
export async function abrirContenido(privada,efimera,datos,asociado){
 const sellado=desdeBase64(datos),llave=await llaveDeContenido(await importarPrivada(privada),await importarPublica(efimera),asociado,'decrypt');
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:sellado.subarray(0,12),additionalData:codificador.encode(asociado),tagLength:128},llave,sellado.subarray(12)))
}
