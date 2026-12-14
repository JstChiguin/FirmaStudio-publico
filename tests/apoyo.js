import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {onRequest} from '../functions/api/plantilla.js';
import {nubeLocal,administrar,agregarFicticia,proyectoFicticio} from '../scripts/demo.mjs';

export const ORIGEN='https://firma.example.test';
export const NORTE={codigo:'demo-norte',nombre:'Organización ficticia del norte',tipo:'navidad'};
export const SUR={codigo:'demo-sur',nombre:'Cooperativa ficticia del sur',tipo:'celebración'};
export const claveFicticia=()=>'demo-'+randomBytes(12).toString('hex');
export const leer=ruta=>readFileSync(ruta,'utf8');

export async function montar(){
 const nube=nubeLocal();
 await administrar(nube,['iniciar'],[]);
 nube.admin=()=>nube.secretos.SECRETO_VERIFICACION;
 const entradas=[];
 for(const base of [NORTE,SUR]){
  const entrada={...base,clave:claveFicticia(),proyecto:proyectoFicticio(base.nombre,base.tipo)};
  await agregarFicticia(nube,entrada.codigo,entrada.clave,entrada.proyecto);entradas.push(entrada)
 }
 const [norte,sur]=entradas;
 return{nube,norte,sur}
}
export const entorno=nube=>({...nube.env,PISO_MS:'0'});
export function pedir(env,{codigo=NORTE.codigo,clave,ip='203.0.113.7',cookie,origen=ORIGEN,metodo='POST',tipo='application/json',cuerpo,url=ORIGEN+'/api/plantilla',sitio='same-origin'}={}){
 const headers={'CF-Connecting-IP':ip,'Content-Type':tipo,'Sec-Fetch-Site':sitio};if(origen)headers.Origin=origen;if(cookie)headers.Cookie=cookie;
 return onRequest({env,request:new Request(url,{method:metodo,headers,body:metodo==='POST'?cuerpo??JSON.stringify({codigo,clave}):undefined})})
}
export const abrir=(env,entrada,opciones={})=>pedir(env,{codigo:entrada.codigo,clave:entrada.clave,...opciones});
export async function fallar(env,n,opciones={}){let r;for(let i=0;i<n;i++)r=await pedir(env,{...opciones,clave:'incorrecta '+i});return r}
export const distinta=i=>'198.51.'+Math.floor(i/200)+'.'+i%200;
export const cookieDe=r=>r.headers.get('Set-Cookie').split(';')[0];
export const volcado=nube=>JSON.stringify(['plantillas','partes','ajustes','intentos'].map(t=>nube.DB.filas('SELECT * FROM '+t)));
export const copiar=valor=>JSON.parse(JSON.stringify(valor));
