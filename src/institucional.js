import {validarProyecto} from './modelo.js';
const NO_DISPONIBLE='La plantilla privada no está disponible en este momento.';
export async function abrirInstitucional(codigo,clave,{pedir=(...a)=>fetch(...a),protocolo=globalThis.location?.protocol,seguro=globalThis.isSecureContext}={}){
 const identificador=String(codigo??'').trim();
 if(!identificador.length||identificador.length>40||typeof clave!=='string'||!clave.length||clave.length>256)throw Error('Ingresa el código y la contraseña.');
 if(protocolo==='file:')throw Error('La plantilla privada requiere abrir FirmaStudio desde su sitio web.');
 if(!seguro)throw Error('Abre FirmaStudio con una conexión segura (https).');
 let respuesta;
 try{respuesta=await pedir('/api/plantilla',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({codigo:identificador,clave}),cache:'no-store',credentials:'same-origin',redirect:'error'})}catch{throw Error(NO_DISPONIBLE)}
 if(respuesta.status===401)throw Error('Código o contraseña incorrectos.');
 if(respuesta.status===429){const minutos=Math.max(1,Math.ceil((Number(respuesta.headers.get('Retry-After'))||60)/60));throw Error('Demasiados intentos. Vuelve a probar en '+minutos+(minutos===1?' minuto.':' minutos.'))}
 if(respuesta.status!==200)throw Error(NO_DISPONIBLE);
 try{return validarProyecto(await respuesta.json())}catch{throw Error(NO_DISPONIBLE)}
}
