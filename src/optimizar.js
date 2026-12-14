import {lzw,CodificadorGif,indexar} from './gif.js';
export const PERFILES={outlook:{nombre:'Optimizado para Outlook',objetivo:700000,maximo:800000,maxCuadros:150},original:{nombre:'Calidad original',objetivo:Infinity,maximo:Infinity,maxCuadros:Infinity}};
export const PASOS_OUTLOOK=[
 {fps:10,colores:255,tolerancia:4,escala:1},
 {fps:10,colores:127,tolerancia:7,escala:1},
 {fps:8,colores:127,tolerancia:9,escala:1},
 {fps:6,colores:63,tolerancia:10,escala:1},
 {fps:5,colores:63,tolerancia:12,escala:1},
 {fps:4,colores:63,tolerancia:12,escala:1},
 {fps:4,colores:31,tolerancia:14,escala:1}
];
export const CALIDAD_MINIMA={psnr:30,degradados:.01};
export function esAnimado(p){return p.efecto!=='ninguno'||p.capas.some(c=>c.visible&&c.animacion!=='ninguna')}
export function formatearBytes(n){return n>=1048576?(n/1048576).toFixed(2).replace('.',',')+' MB':(n/1024).toFixed(1).replace('.',',')+' KB'}
export function retardosCuadros(n,totalCs){const t=Array.from({length:n+1},(_,i)=>Math.round(i*totalCs/n));return Array.from({length:n},(_,i)=>Math.max(2,t[i+1]-t[i]))}
function clave(r,g,b){return(r>>3)<<10|(g>>3)<<5|b>>3}
export function construirPaleta(muestras,colores){
 const n=32768,cuenta=new Float64Array(n),sr=new Float64Array(n),sg=new Float64Array(n),sb=new Float64Array(n);
 for(const m of muestras)for(let i=0;i<m.length;i+=4){const k=clave(m[i],m[i+1],m[i+2]);cuenta[k]++;sr[k]+=m[i];sg[k]+=m[i+1];sb[k]+=m[i+2]}
 const medio=new Float64Array(n*3),peso=new Float64Array(n),usados=[];
 for(let k=0;k<n;k++){if(cuenta[k]){medio[k*3]=sr[k]/cuenta[k];medio[k*3+1]=sg[k]/cuenta[k];medio[k*3+2]=sb[k]/cuenta[k];peso[k]=Math.sqrt(cuenta[k]);usados.push(k)}else{medio[k*3]=(k>>10<<3)+4;medio[k*3+1]=((k>>5&31)<<3)+4;medio[k*3+2]=((k&31)<<3)+4}}
 function rangos(caja){const mn=[255,255,255],mx=[0,0,0];let w=0;for(const k of caja){w+=peso[k];for(let c=0;c<3;c++){const v=medio[k*3+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}}let canal=0,rango=-1;for(let c=0;c<3;c++)if(mx[c]-mn[c]>rango){rango=mx[c]-mn[c];canal=c}return{caja,canal,rango,peso:w}}
 let cajas=[rangos(usados)];
 while(cajas.length<colores){let mejor=-1,valor=-1;for(let i=0;i<cajas.length;i++){const c=cajas[i];if(c.caja.length>1){const v=c.rango*Math.sqrt(c.peso);if(v>valor){valor=v;mejor=i}}}if(mejor<0)break;const c=cajas[mejor],ca=c.canal;const orden=[...c.caja].sort((a,b)=>medio[a*3+ca]-medio[b*3+ca]);let acum=0,corte=1;for(let i=0;i<orden.length-1;i++){acum+=peso[orden[i]];corte=i+1;if(acum>=c.peso/2)break}cajas.splice(mejor,1,rangos(orden.slice(0,corte)),rangos(orden.slice(corte)))}
 const paleta=new Uint8Array(cajas.length*3);
 cajas.forEach((c,i)=>{let w=0,r=0,g=0,b=0;for(const k of c.caja){w+=peso[k];r+=medio[k*3]*peso[k];g+=medio[k*3+1]*peso[k];b+=medio[k*3+2]*peso[k]}paleta[i*3]=Math.round(r/w);paleta[i*3+1]=Math.round(g/w);paleta[i*3+2]=Math.round(b/w)});
 const total=cajas.length,tabla=new Uint8Array(n);
 for(let k=0;k<n;k++){const r=medio[k*3],g=medio[k*3+1],b=medio[k*3+2];let mejor=0,d0=Infinity;for(let i=0;i<total;i++){const dr=r-paleta[i*3],dg=g-paleta[i*3+1],db=b-paleta[i*3+2],d=2*dr*dr+4*dg*dg+3*db*db;if(d<d0){d0=d;mejor=i}}tabla[k]=mejor}
 return{paleta,colores:total,tabla}
}
export class CodificadorOptimizado{
 constructor({ancho,alto,paleta,colores,tabla,tolerancia=0}){
  this.w=ancho;this.h=alto;this.paleta=paleta;this.colores=colores;this.tabla=tabla;this.tol=tolerancia;this.bytes=0;this.partes=[];this.vista=null;this.ultimo=null;this.cuadros=0;this.error=0;this.pixeles=0;this.degradados=0;
  let bits=1;while((1<<bits)<colores+1)bits++;this.bits=bits;this.transparente=colores;
  const gct=new Uint8Array(3<<bits);gct.set(paleta);
  this.b(...new TextEncoder().encode('GIF89a'),...this.c(ancho),...this.c(alto),0x80|(bits-1)<<4|bits-1,0,0);this.agregarParte(gct);this.b(33,255,11,...new TextEncoder().encode('NETSCAPE2.0'),3,1,0,0,0)
 }
 b(...v){this.agregarParte(Uint8Array.from(v))}
 c(v){return[v&255,v>>8]}
 agregarParte(p){this.partes.push(p);this.bytes+=p.length}
 agregar(rgba,retardo){
  const {w,h,tabla,paleta,tol,vista,transparente}=this,total=w*h,actual=new Uint8Array(total);
  let e=0,mal=0;
  for(let j=0,i=0;j<total;j++,i+=4){
   const r=rgba[i],g=rgba[i+1],bl=rgba[i+2];let k=tabla[(r>>3)<<10|(g>>3)<<5|bl>>3];
   if(vista){const p=vista[j],d1=r-paleta[p*3],d2=g-paleta[p*3+1],d3=bl-paleta[p*3+2];if(p!==k&&d1<=tol&&d1>=-tol&&d2<=tol&&d2>=-tol&&d3<=tol&&d3>=-tol)k=p}
   actual[j]=k;
   const a=r-paleta[k*3],bb=g-paleta[k*3+1],cc=bl-paleta[k*3+2];e+=a*a+bb*bb+cc*cc;if(Math.abs(a)>40||Math.abs(bb)>40||Math.abs(cc)>40)mal++
  }
  this.error+=e;this.pixeles+=total;this.degradados+=mal;
  let x0=0,y0=0,x1=w-1,y1=h-1;
  if(vista){x0=w;y0=h;x1=y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(actual[i]!==vista[i]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
   if(x1<0){const nuevo=Math.min(65535,(this.ultimo[4]|this.ultimo[5]<<8)+retardo);this.ultimo[4]=nuevo&255;this.ultimo[5]=nuevo>>8;return this.bytes}}
  const rw=x1-x0+1,rh=y1-y0+1,rec=new Uint8Array(rw*rh);
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=(y+y0)*w+x0+x;rec[y*rw+x]=vista&&actual[i]===vista[i]?transparente:actual[i]}
  const gce=Uint8Array.from([33,249,4,vista?5:4,...this.c(retardo),transparente,0]);this.agregarParte(gce);this.ultimo=gce;
  this.b(44,...this.c(x0),...this.c(y0),...this.c(rw),...this.c(rh),0,Math.max(2,this.bits));
  const l=lzw(rec,Math.max(2,this.bits));for(let i=0;i<l.length;i+=255){const t=l.subarray(i,i+255);this.b(t.length);this.agregarParte(t)}this.b(0);
  this.vista=actual;this.cuadros++;return this.bytes
 }
 terminar(){this.b(59);const salida=new Uint8Array(this.bytes);let o=0;for(const p of this.partes){salida.set(p,o);o+=p.length}const mse=this.error/(this.pixeles*3);return{bytes:salida,cuadros:this.cuadros,psnr:mse===0?99:10*Math.log10(65025/mse),degradados:this.degradados/this.pixeles}}
}
export class CodificadorOriginal{
 constructor({ancho,alto,retardo=10}){this.g=new CodificadorGif(ancho,alto,retardo);this.bytes=0;this.contados=0;this.cuadros=0;this.sincronizar()}
 sincronizar(){for(;this.contados<this.g.partes.length;this.contados++)this.bytes+=this.g.partes[this.contados].length}
 agregar(rgba){this.g.agregar(indexar(rgba));this.cuadros++;this.sincronizar();return this.bytes}
 async terminar(){const bytes=new Uint8Array(await this.g.terminar().arrayBuffer());return{bytes,cuadros:this.cuadros,psnr:null,degradados:null}}
}
export function crearCodificador(config){return config.modo==='original'?new CodificadorOriginal(config):new CodificadorOptimizado(config)}
function u16(b,o){return b[o]|b[o+1]<<8}
export function analizarGif(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<14)throw Error('Archivo GIF incompleto.');
 const version=String.fromCharCode(...bytes.subarray(0,6));
 if(version!=='GIF87a'&&version!=='GIF89a')throw Error('Cabecera GIF inválida.');
 const ancho=u16(bytes,6),alto=u16(bytes,8),flags=bytes[10];let o=13;
 if(flags&0x80)o+=3<<((flags&7)+1);
 let cuadros=0,duracion=0,bucle=null,retardo=0,cerrado=false;
 const saltar=()=>{while(true){if(o>=bytes.length)throw Error('Bloques GIF truncados.');const n=bytes[o++];if(!n)return;o+=n}};
 while(o<bytes.length){
  const t=bytes[o++];
  if(t===59){cerrado=true;break}
  if(t===33){const et=bytes[o++];if(et===249){if(bytes[o]!==4)throw Error('Bloque de control inválido.');retardo=u16(bytes,o+2);o+=6}else if(et===255){const n=bytes[o++],id=String.fromCharCode(...bytes.subarray(o,o+n));o+=n;if(id==='NETSCAPE2.0'&&bytes[o]===3&&bytes[o+1]===1)bucle=u16(bytes,o+2);while(true){if(o>=bytes.length)throw Error('Bloques GIF truncados.');const m=bytes[o++];if(!m)break;o+=m}}else saltar()}
  else if(t===44){if(o+9>bytes.length)throw Error('Descriptor de imagen truncado.');const lf=bytes[o+8];o+=9;if(lf&0x80)o+=3<<((lf&7)+1);o++;saltar();cuadros++;duracion+=retardo;retardo=0}
  else throw Error('Bloque GIF desconocido.')
 }
 if(!cerrado)throw Error('El GIF no termina correctamente.');
 return{version,ancho,alto,cuadros,duracionCs:duracion,bucle,bytes:bytes.length}
}
export function verificarGif(bytes,{mime,nombre,ancho,alto,animado,duracionCs,maximo=Infinity,cuadros,maxCuadros=Infinity}){
 const errores=[];let info=null;
 try{info=analizarGif(bytes)}catch(e){errores.push(e.message)}
 if(mime!=='image/gif')errores.push('Tipo MIME distinto de image/gif.');
 if(!/\.gif$/.test(nombre||''))errores.push('La extensión debe ser .gif.');
 if(info){
  if(info.ancho!==ancho||info.alto!==alto)errores.push('Las dimensiones no coinciden con lo esperado.');
  if(animado&&info.cuadros<2)errores.push('El GIF no contiene varios fotogramas pero la firma es animada.');
  if(animado&&info.bucle!==0)errores.push('El GIF no se repite indefinidamente.');
  if(animado&&duracionCs&&Math.abs(info.duracionCs-duracionCs)>1)errores.push('La duración no coincide con la esperada.');
  if(cuadros!==undefined&&info.cuadros!==cuadros)errores.push('La cantidad de fotogramas no coincide.');
 }
 if(bytes.length>maximo)errores.push('El peso supera el máximo permitido.');
 if(info&&info.cuadros>maxCuadros)errores.push('La cantidad de fotogramas supera el máximo permitido.');
 return{ok:!errores.length,errores,info}
}
export async function exportarGif({proyecto,perfil='outlook',cuadro,fabrica,progreso=()=>{},cancelado=()=>false,nombre='firma.gif',limites={}}){
 if(!PERFILES[perfil])throw Error('Perfil de exportación desconocido.');const def={...PERFILES[perfil],...limites};
 const totalCs=proyecto.duracion*100,animado=esAnimado(proyecto),cache=new Map();
 const esperado=(ancho,alto)=>({mime:'image/gif',nombre,ancho,alto,animado,duracionCs:totalCs});
 async function intento(paso,etiqueta,limite){
  const n=paso.modo==='original'?proyecto.duracion*10:Math.min(def.maxCuadros,Math.max(2,Math.round(proyecto.duracion*paso.fps))),retardos=paso.modo==='original'?Array(n).fill(10):retardosCuadros(n,totalCs),tiempo=i=>i*proyecto.duracion/n;
  const primer=cuadro(0,paso.escala),ancho=primer.ancho,alto=primer.alto;
  let config={modo:paso.modo,ancho,alto,retardo:10};
  if(paso.modo!=='original'){
   const clavec=paso.escala+'/'+n;if(!cache.has(clavec)){const m=[],pasoM=Math.max(1,Math.floor(n/10));for(let i=0;i<n&&m.length<10;i+=pasoM)m.push(cuadro(tiempo(i),paso.escala).datos);cache.set(clavec,m)}
   const p=construirPaleta(cache.get(clavec),paso.colores);config={modo:'optimizado',ancho,alto,paleta:p.paleta,colores:p.colores,tabla:p.tabla,tolerancia:paso.tolerancia}
  }
  const cod=await fabrica(config);let primero=0;
  try{
   for(let i=0;i<n;i++){
    if(cancelado())throw Error('Exportación cancelada.');
    const datos=i===0?primer.datos:cuadro(tiempo(i),paso.escala).datos;
    const bytes=await cod.agregar(datos,retardos[i]);
    if(i===0)primero=bytes;
    progreso({etiqueta,porcentaje:Math.round((i+1)*100/n)});
    if(limite&&i<n-1){if(bytes>limite)return{abortado:true,paso};const k=i+1;if(k>=8&&k>=n*.1){const proyectado=primero+(bytes-primero)/(k-1)*(n-1);if(proyectado>limite*1.5)return{abortado:true,paso}}}
   }
   const r=await cod.terminar();
   return{abortado:false,paso,bytes:r.bytes,cuadros:r.cuadros,psnr:r.psnr,degradados:r.degradados,ancho,alto,fotogramasMuestreados:n}
  }finally{cod.cerrar?.()}
 }
 function resultado(estado,r,extra={}){const v=verificarGif(r.bytes,{...esperado(r.ancho,r.alto),maxCuadros:def.maxCuadros});return{estado,bytes:r.bytes,info:v.info,verificacion:v,paso:r.paso,muestreo:r.fotogramasMuestreados,psnr:r.psnr,degradados:r.degradados,...extra}}
 const original=await intento({modo:'original',fps:10,escala:1},'Calidad original',0);
 const pesoOriginal=original.bytes.length;
 const base={maxCuadros:def.maxCuadros,pesoOriginal,original:{bytes:original.bytes,info:analizarGif(original.bytes)},perfil,objetivo:def.objetivo,maximo:def.maximo,animado};
 const reduccion=b=>pesoOriginal?Math.max(0,Math.round((1-b/pesoOriginal)*1000)/10):0;
 const cerrar=(estado,r,extra={})=>{const res=resultado(estado,r,{...base,...extra});res.reduccion=reduccion(res.bytes.length);if(!res.verificacion.ok)return{...res,estado:'error'};if(res.bytes.length>def.maximo||extra.calidadBaja)return{...res,estado:'excedido'};if(res.bytes.length>def.objetivo)return{...res,estado:'aviso'};return res};
 if(perfil==='original')return cerrar('ok',{...original,paso:{modo:'original',fps:10,escala:1}});
 if(pesoOriginal<=def.objetivo&&original.cuadros<=def.maxCuadros)return cerrar('ok',{...original,paso:{modo:'original',fps:10,escala:1}},{sinCambios:true});
 let mejor=null,aceptable=null,peor=null;
 for(let i=0;i<PASOS_OUTLOOK.length;i++){
  const paso=PASOS_OUTLOOK[i],ultimo=i===PASOS_OUTLOOK.length-1;
  const r=await intento(paso,'Optimizando para Outlook ('+(i+1)+'/'+PASOS_OUTLOOK.length+')',ultimo?0:def.maximo);
  if(r.abortado)continue;
  const calidad=r.psnr>=CALIDAD_MINIMA.psnr&&r.degradados<=CALIDAD_MINIMA.degradados;
  const valido=r.cuadros>=2||!animado;
  if(!peor||r.bytes.length<peor.bytes.length)peor=r;
  if(!calidad||!valido)continue;
  if(!mejor||r.bytes.length<mejor.bytes.length)mejor=r;
  if(r.bytes.length<=def.objetivo)return cerrar('ok',r);
  if(r.bytes.length<=def.maximo&&!aceptable)aceptable=r
 }
 if(aceptable)return cerrar('aviso',aceptable);
 if(mejor)return cerrar('excedido',mejor);
 return cerrar('excedido',peor,{calidadBaja:true})
}
