import {crearCodificador} from './optimizar.js';
let codificador;
self.onmessage=async({data})=>{try{if(data.tipo==='inicio'){codificador=crearCodificador(data.config);self.postMessage({tipo:'listo'})}else if(data.tipo==='cuadro'){const bytes=codificador.agregar(new Uint8ClampedArray(data.pixeles),data.retardo);self.postMessage({tipo:'listo',bytes})}else if(data.tipo==='fin'){const resultado=await codificador.terminar();self.postMessage({tipo:'fin',resultado},[resultado.bytes.buffer]);codificador=null}}catch(e){self.postMessage({tipo:'error',mensaje:e.message})}};
