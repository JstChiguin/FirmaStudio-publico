import {abrirPlantillaPrivada,cifrarPlantilla,generarClave} from './privadas.js';
import {abrirInstitucional} from './institucional.js';
import {VERSION,ADORNOS,LIMITES,limitar,capa,plantilla,validarProyecto,MAXIMO_PLANTILLA} from './modelo.js';
import {renderizar,preparar,cargarImagen,esArbol} from './render.js';
import {montarPie} from './pie.js';
import {montarNavegacion} from './navegacion.js';
import {PERFILES,exportarGif,crearCodificador,verificarGif,formatearBytes} from './optimizar.js';
const $=id=>document.getElementById(id);
const lienzo=$('lienzo'),ctx=lienzo.getContext('2d',{willReadFrequently:true}),estado=$('estado');
let proyecto=plantilla('navidad'),seleccion=null,animando=false,inicio=0,arrastre=null,historial=[],ocupado=false;
$('version').textContent='v'+VERSION;
montarPie($('pie'));
montarNavegacion($('navegacion'));
const avisar=t=>estado.textContent=t;
const copia=()=>structuredClone(proyecto);
function guardarCambio(){historial.push(copia());if(historial.length>30)historial.shift()}
function actual(){return proyecto.capas.find(c=>c.id===seleccion)}
function dibujar(t=0){if(lienzo.width!==proyecto.ancho)lienzo.width=proyecto.ancho;if(lienzo.height!==proyecto.alto)lienzo.height=proyecto.alto;renderizar(ctx,proyecto,t,animando?null:seleccion)}
function boton(texto,accion,clase=''){const b=document.createElement('button');b.textContent=texto;b.onclick=accion;b.className=clase;return b}
function campo(etiqueta,valor,tipo,accion,opciones=[]){const l=document.createElement('label');l.textContent=etiqueta;const e=document.createElement(tipo==='select'?'select':tipo==='textarea'?'textarea':'input');if(tipo==='select'){for(const [v,t] of opciones){const o=document.createElement('option');o.value=v;o.textContent=t;e.append(o)}}else if(tipo!=='textarea'){e.type=tipo;if(tipo==='number')e.step='any'}if(tipo==='checkbox')e.checked=valor;else e.value=valor;e.addEventListener('change',()=>accion(tipo==='checkbox'?e.checked:tipo==='number'||tipo==='range'?Number(e.value):e.value));l.append(e);return l}
function modificar(k,v){const c=actual();if(!c)return;guardarCambio();const limites={x:[-1600,1600],y:[-800,800],w:[1,3200],h:[1,1600],tamano:[6,200],opacidad:[0,1],rotacion:[-360,360],velocidad:[.1,5]};c[k]=limites[k]?limitar(v,...limites[k]):v;actualizar()}
function propiedades(){const cont=$('propiedades');cont.replaceChildren();const c=actual();if(!c){cont.textContent='Selecciona una capa para editar sus propiedades.';return}const add=(t,k,tipo,ops)=>cont.append(campo(t,c[k],tipo,v=>modificar(k,v),ops));add('Nombre de capa','nombre','text');if(c.tipo==='texto'||c.tipo==='adorno')add(c.tipo==='texto'?'Contenido':'Dibujo','texto','textarea');const grid=document.createElement('div');grid.className='campos';for(const [t,k] of [['Posición X','x'],['Posición Y','y'],['Ancho','w'],['Alto','h'],['Rotación (°)','rotacion'],['Opacidad (0–1)','opacidad']]){grid.append(campo(t,c[k],'number',v=>modificar(k,v)))}cont.append(grid);if(c.tipo==='texto'){add('Fuente','fuente','select',['Arial','Verdana','Georgia','Tahoma','Trebuchet MS','Courier New'].map(v=>[v,v]));add('Tamaño de fuente','tamano','number');add('Color','color','color');add('Negrita','negrita','checkbox');add('Alineación','alineacion','select',[['left','Izquierda'],['center','Centro'],['right','Derecha']])}if(c.tipo==='forma'){add('Color de forma','fondo','color');add('Forma','forma','select',[['rectangulo','Rectángulo'],['redondeado','Redondeado'],['circulo','Elipse']])}add('Animación','animacion','select',[['ninguna','Ninguna'],['flotar','Flotar'],['orbita','Recorrer el borde'],['parpadeo','Parpadear'],['girar','Girar'],...(esArbol(c)||c.animacion==='luces'?[['luces','Luces intermitentes']]:[])]);add('Velocidad (0,1–5)','velocidad','number');if(c.animacion==='orbita')add('Orientar al desplazamiento','orientar','checkbox');add('Visible','visible','checkbox')}
function capas(){const lista=$('capas');lista.replaceChildren();$('cantidad').textContent=proyecto.capas.length;for(const c of [...proyecto.capas].reverse()){const b=boton('',()=>{seleccion=c.id;animando=false;actualizar()},'capa'+(c.id===seleccion?' activa':''));const nombre=document.createElement('span');nombre.textContent=({texto:'T',imagen:'▧',adorno:'✦',forma:'■'}[c.tipo])+'  '+c.nombre;const ojo=document.createElement('span');ojo.textContent=c.visible?'●':'○';b.append(nombre,ojo);lista.append(b)}}
function actualizar(){for(const k of ['ancho','alto','fondo','duracion','efecto'])$(k).value=proyecto[k];$('nombre-proyecto').textContent=proyecto.nombre;$('dimensiones').textContent=proyecto.ancho+' × '+proyecto.alto+' px';$('reproducir').textContent=animando?'■ Detener':'▶ Animar';$('deshacer').disabled=!historial.length;capas();propiedades();dibujar(animando?((performance.now()-inicio)/1000)%proyecto.duracion:0)}
async function cambiar(p){try{const nuevo=validarProyecto(p);await preparar(nuevo);guardarCambio();proyecto=nuevo;seleccion=null;animando=false;actualizar();avisar('Proyecto listo');return true}catch(e){avisar(e.message);return false}}
for(const [n,ico]of [['institucional','▥'],['navidad','🎄'],['año nuevo','✨'],['fiestas patrias','🇨🇱'],['celebración','🎉'],['vacía','＋']]){const b=boton(n[0].toUpperCase()+n.slice(1),()=>cambiar(plantilla(n)),'plantilla');const s=document.createElement('span');s.textContent=ico;b.append(s);$('plantillas').append(b)}
const dialogoPrivado=$('dialogo-privado');
let cargandoPrivada=false;
$('plantilla-privada').onclick=()=>{if(ocupado)return;$('estado-privado').textContent='';$('clave-privada').value='';$('codigo-privado').value='';$('archivo-privado').value='';$('respaldo').open=false;dialogoPrivado.showModal();$('codigo-privado').focus()};
$('cancelar-privada').onclick=()=>{if(!cargandoPrivada)dialogoPrivado.close()};
dialogoPrivado.addEventListener('cancel',e=>{if(cargandoPrivada)e.preventDefault()});
dialogoPrivado.addEventListener('close',()=>{$('codigo-privado').value='';$('clave-privada').value='';$('archivo-privado').value='';$('estado-privado').textContent=''});
$('cargar-privada').onclick=async()=>{
 if(cargandoPrivada)return;
 cargandoPrivada=true;$('cargar-privada').disabled=true;$('cancelar-privada').disabled=true;
 $('estado-privado').textContent='Cargando…';
 try{
 const archivo=$('archivo-privado').files[0],clave=$('clave-privada').value;
 if(archivo&&archivo.size>30_000_000)throw Error('Archivo demasiado grande.');
 const promesa=archivo?abrirPlantillaPrivada(await archivo.text(),clave):abrirInstitucional($('codigo-privado').value,clave);
 $('clave-privada').value='';
 const privada=await promesa;
 if(!await cambiar(privada))throw Error('No se pudo preparar la plantilla.');
 dialogoPrivado.close();
 }catch(e){$('estado-privado').textContent=e.message;$('clave-privada').focus()}
 finally{cargandoPrivada=false;$('cargar-privada').disabled=false;$('cancelar-privada').disabled=false}
};
for(const id of ['codigo-privado','clave-privada'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter')$('cargar-privada').click()});
function agregar(c){if(proyecto.capas.length>=80){avisar('Límite de 80 capas');return}guardarCambio();proyecto.capas.push(c);seleccion=c.id;animando=false;actualizar()}
$('texto').onclick=()=>agregar(capa('texto',{x:80,y:70,w:400,h:80}));
$('forma').onclick=()=>agregar(capa('forma',{x:100,y:100,w:150,h:80}));
$('dibujo').onclick=()=>$('dialogo-adornos').showModal();
for(const a of ADORNOS){const b=document.createElement('button');b.value=a;b.textContent=a;$('adornos').append(b)}
$('dialogo-adornos').addEventListener('close',()=>{const v=$('dialogo-adornos').returnValue;if(ADORNOS.includes(v))agregar(capa('adorno',{texto:v,x:100,y:100,w:80,h:80}))});
$('imagen').onclick=()=>$('archivo-imagen').click();
$('archivo-imagen').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>8_000_000)throw Error('Máximo 8 MB por imagen.');if(!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'].includes(f.type))throw Error('Formato no admitido.');if(f.type==='image/svg+xml'){const s=await f.text();if(/<\s*(script|foreignObject|iframe|object|embed)|\bon\w+\s*=|(?:href|src)\s*=\s*["']\s*(?!#|data:image)|url\s*\(\s*(?!#)/i.test(s))throw Error('SVG con contenido externo o activo no permitido.')}const url=URL.createObjectURL(f);let im;try{im=new Image();im.src=url;await im.decode();if(!im.naturalWidth||im.naturalWidth*im.naturalHeight>20_000_000)throw Error('Imagen demasiado grande.');const cv=document.createElement('canvas');const escala=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight));cv.width=Math.max(1,Math.round(im.naturalWidth*escala));cv.height=Math.max(1,Math.round(im.naturalHeight*escala));cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);const src=cv.toDataURL('image/png');if(src.length>12_000_000)throw Error('Imagen rasterizada demasiado grande.');await cargarImagen(src);const w=Math.min(300,cv.width);agregar(capa('imagen',{nombre:f.name.slice(0,80),src,x:100,y:70,w,h:Math.max(1,w*cv.height/cv.width)}));if(f.type==='image/gif')avisar('GIF importado como imagen fija; puedes animar la capa.')}finally{URL.revokeObjectURL(url)}}catch(err){avisar(err.message)}};
for(const k of ['ancho','alto','duracion','fondo','efecto'])$(k).onchange=()=>{guardarCambio();proyecto[k]=LIMITES[k]?Math.round(limitar($(k).value,...LIMITES[k])):$(k).value;actualizar()};
$('eliminar').onclick=()=>{if(!actual())return;guardarCambio();proyecto.capas=proyecto.capas.filter(c=>c.id!==seleccion);seleccion=null;actualizar()};
$('duplicar').onclick=()=>{const c=actual();if(c)agregar({...structuredClone(c),id:crypto.randomUUID(),nombre:c.nombre+' (copia)',x:c.x+15,y:c.y+15})};
for(const [id,d]of [['subir',1],['bajar',-1]])$(id).onclick=()=>{const i=proyecto.capas.findIndex(c=>c.id===seleccion),j=i+d;if(i<0||j<0||j>=proyecto.capas.length)return;guardarCambio();[proyecto.capas[i],proyecto.capas[j]]=[proyecto.capas[j],proyecto.capas[i]];actualizar()};
$('deshacer').onclick=()=>{if(historial.length){proyecto=historial.pop();seleccion=null;animando=false;actualizar()}};
$('nuevo').onclick=()=>cambiar(plantilla('vacía'));
function punto(e){const r=lienzo.getBoundingClientRect();return{x:(e.clientX-r.left)*proyecto.ancho/r.width,y:(e.clientY-r.top)*proyecto.alto/r.height}}
lienzo.addEventListener('pointerdown',e=>{if(animando||ocupado)return;const p=punto(e),c=actual();if(c&&Math.abs(p.x-c.x-c.w)<14&&Math.abs(p.y-c.y-c.h)<14){guardarCambio();arrastre={tipo:'tamano',c,p,w:c.w,h:c.h}}else{const a=[...proyecto.capas].reverse().find(c=>c.visible&&p.x>=c.x&&p.x<=c.x+c.w&&p.y>=c.y&&p.y<=c.y+c.h);seleccion=a?.id??null;if(a){guardarCambio();arrastre={tipo:'mover',c:a,p,x:a.x,y:a.y}}}lienzo.setPointerCapture(e.pointerId);actualizar()});
lienzo.addEventListener('pointermove',e=>{if(!arrastre)return;const p=punto(e),a=arrastre,dx=p.x-a.p.x,dy=p.y-a.p.y;if(a.tipo==='tamano'){a.c.w=Math.round(limitar(a.w+dx,1,3200));a.c.h=Math.round(limitar(a.h+dy,1,1600))}else{a.c.x=Math.round(limitar(a.x+dx,-1600,1600));a.c.y=Math.round(limitar(a.y+dy,-800,800))}dibujar()});
for(const ev of ['pointerup','pointercancel'])lienzo.addEventListener(ev,()=>{if(arrastre){arrastre=null;actualizar()}});
$('reproducir').onclick=()=>{animando=!animando;inicio=performance.now();actualizar()};
function bucle(t){if(animando&&!ocupado)dibujar(((t-inicio)/1000)%proyecto.duracion);requestAnimationFrame(bucle)}requestAnimationFrame(bucle);
function descarga(blob,nombre){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
const nombreArchivo=()=>proyecto.nombre.replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,70)||'FirmaStudio';
function exportarJSON(){descarga(new Blob([JSON.stringify(proyecto,null,2)],{type:'application/json'}),nombreArchivo()+'.json')}
$('guardar').onclick=exportarJSON;
$('abrir').onclick=()=>$('archivo-proyecto').click();
$('archivo-proyecto').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>30_000_000)throw Error('Proyecto demasiado grande.');await cambiar(JSON.parse(await f.text()))}catch(err){avisar(err.message)}};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function lienzoTemporal(p){const c=document.createElement('canvas');c.width=p.ancho;c.height=p.alto;return c}
function exportarHTML(){const p=copia(),cv=lienzoTemporal(p);renderizar(cv.getContext('2d'),{...p,capas:p.capas.filter(c=>c.tipo!=='texto')},0);const fondo=cv.toDataURL('image/png');const textos=p.capas.filter(c=>c.tipo==='texto'&&c.visible).map(c=>'<div contenteditable="true" style="position:absolute;left:'+c.x+'px;top:'+c.y+'px;width:'+c.w+'px;height:'+c.h+'px;overflow:hidden;white-space:pre-wrap;font:'+ (c.negrita?'bold ':'')+c.tamano+'px '+escape(c.fuente)+';color:'+c.color+';text-align:'+c.alineacion+';opacity:'+c.opacidad+';transform:rotate('+c.rotacion+'deg)">'+escape(c.texto)+'</div>').join('');const html='<!doctype html><html lang="es"><meta charset="utf-8"><title>Firma editable</title><body><div style="position:relative;width:'+p.ancho+'px;height:'+p.alto+'px"><img alt="Decoración de firma" style="width:100%;height:100%" src="'+fondo+'">'+textos+'</div></body></html>';descarga(new Blob([html],{type:'text/html'}),nombreArchivo()+'.html');avisar('HTML estático editable descargado.')}
async function exportarPlantilla(p,nombre){const clave=generarClave(),archivo=await cifrarPlantilla(p,clave);descarga(new Blob([archivo],{type:'application/json'}),nombre+'.firma');$('clave-exportada').value=clave;$('estado-clave').textContent='';$('dialogo-clave').showModal()}
$('copiar-clave').onclick=async()=>{try{await navigator.clipboard.writeText($('clave-exportada').value);$('estado-clave').textContent='Clave copiada'}catch{$('clave-exportada').select();$('estado-clave').textContent='No se pudo copiar; selecciona la clave'}};
$('cerrar-clave').onclick=()=>$('dialogo-clave').close();
$('dialogo-clave').addEventListener('close',()=>{$('clave-exportada').value='';$('estado-clave').textContent=''});
function crearCuadro(p){const cv=document.createElement('canvas'),ct=cv.getContext('2d',{willReadFrequently:true});return(t,e)=>{const w=Math.max(1,Math.round(p.ancho*e)),h=Math.max(1,Math.round(p.alto*e));if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h;ct.setTransform(e,0,0,e,0,0);renderizar(ct,p,t);ct.setTransform(1,0,0,1,0,0);return{datos:ct.getImageData(0,0,w,h).data,ancho:w,alto:h}}}
function crearFabrica(){return async config=>{let worker=null;try{if(location.protocol!=='file:')worker=new Worker(new URL('./trabajador.js',import.meta.url),{type:'module'})}catch{}const enviar=(datos,transfer=[])=>new Promise((resolve,reject)=>{worker.onmessage=({data})=>data.tipo==='error'?reject(Error(data.mensaje)):resolve(data);worker.onerror=()=>reject(Error('No se pudo iniciar el trabajador'));worker.postMessage(datos,transfer)});if(worker){try{await enviar({tipo:'inicio',config});return{agregar:async(d,r)=>(await enviar({tipo:'cuadro',pixeles:d.buffer,retardo:r},[d.buffer])).bytes,terminar:async()=>(await enviar({tipo:'fin'})).resultado,cerrar:()=>worker.terminate()}}catch{worker.terminate()}}const c=crearCodificador(config);return{agregar:async(d,r)=>{const b=c.agregar(d,r);await new Promise(x=>setTimeout(x,0));return b},terminar:async()=>c.terminar(),cerrar(){}}}}
const dialogoResultado=$('dialogo-resultado');
function entregar(bytes,archivo,r){const blob=new Blob([bytes],{type:'image/gif'});const v=verificarGif(bytes,{mime:blob.type,nombre:archivo,ancho:r.info.ancho,alto:r.info.alto,animado:r.animado,duracionCs:r.info.duracionCs});if(blob.size!==bytes.length||!v.ok)throw Error('Verificación fallida: '+(v.errores[0]||'el peso del archivo no coincide.'));descarga(blob,archivo)}
function mostrarResultado(r,archivo,p){
 const info=r.info,datos=[['Peso final',formatearBytes(info.bytes)+' ('+info.bytes.toLocaleString('es-CL')+' bytes)'],['Resolución',info.ancho+' × '+info.alto+' px'],['Fotogramas',String(info.cuadros)],['Duración',(info.duracionCs/100).toLocaleString('es-CL')+' s, repetición infinita'],['Reducción',r.reduccion.toLocaleString('es-CL')+' % respecto a calidad original ('+formatearBytes(r.pesoOriginal)+')'],['Formato',info.version+' · image/gif · .gif']];
 if(r.paso.modo!=='original')datos.push(['Ajustes',(r.muestreo/(info.duracionCs/100)).toLocaleString('es-CL',{maximumFractionDigits:1})+' fps, '+(r.paso.colores+1>128?'256':r.paso.colores+1>64?'128':r.paso.colores+1>32?'64':'32')+' colores, dimensiones originales'],['Fidelidad',r.psnr.toFixed(1).replace('.',',')+' dB']);
 const titulos={ok:'GIF exportado',aviso:'GIF exportado con aviso',excedido:'No se alcanzó el límite para Outlook',error:'No se entregó el archivo'};
 $('resultado-titulo').textContent=titulos[r.estado];
 const msg={ok:r.sinCambios?'La calidad original ya cumple el objetivo de '+r.objetivo.toLocaleString('es-CL')+' bytes; no fue necesario optimizar.':r.perfil==='original'?(info.bytes>PERFILES.outlook.maximo?'Calidad original sin optimizar: este peso puede fallar en Outlook.':'Archivo en calidad original.'):'Optimizado para Outlook: bajo el objetivo de '+r.objetivo.toLocaleString('es-CL')+' bytes.',aviso:'Supera el objetivo de '+r.objetivo.toLocaleString('es-CL')+' bytes pero está bajo el máximo preventivo de '+r.maximo.toLocaleString('es-CL')+' bytes.',excedido:'La versión más liviana pesa '+formatearBytes(info.bytes)+' y supera el máximo preventivo de '+r.maximo.toLocaleString('es-CL')+' bytes. Puede fallar en Outlook. No se eliminó la animación.',error:'El archivo no pasó la verificación y no se descargó: '+r.verificacion.errores.join(' ')}[r.estado];
 $('resultado-mensaje').textContent=msg+(r.animado?'':' El proyecto no tiene animación: el GIF es de un solo fotograma.');
 const dl=$('resultado-datos');dl.replaceChildren();for(const [k,v] of datos){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}
 const alt=$('resultado-alternativas');alt.replaceChildren();if(r.estado==='excedido')for(const t of ['Acortar la duración del proyecto.','Reducir el ancho y el alto del documento.','Quitar el efecto ambiental o animaciones de capas.','Descargar el PNG estático, que no es animado.'])alt.append(Object.assign(document.createElement('li'),{textContent:t}));
 const ac=$('resultado-acciones');ac.replaceChildren();
 const intentar=(bytes,informe)=>{try{entregar(bytes,archivo,informe);avisar('Archivo descargado.')}catch(e){avisar(e.message)}};
 if(r.estado==='excedido'){ac.append(boton('Descargar de todos modos ('+formatearBytes(info.bytes)+')',()=>intentar(r.bytes,r),'primario'),boton('Descargar calidad original ('+formatearBytes(r.pesoOriginal)+')',()=>intentar(r.original.bytes,{...r,info:r.original.info})),boton('Descargar PNG estático (sin animación)',async()=>{const cv=lienzoTemporal(p);renderizar(cv.getContext('2d'),p);descarga(await new Promise(x=>cv.toBlob(x,'image/png')),archivo.replace(/\.gif$/,'.png'));avisar('PNG estático descargado.')}))}
 ac.append(boton('Cerrar',()=>dialogoResultado.close(),r.estado==='excedido'?'':'primario'));
 dialogoResultado.showModal()
}
async function exportarGifUI(p,archivo){
 const r=await exportarGif({proyecto:p,perfil:$('perfil-gif').value,cuadro:crearCuadro(p),fabrica:crearFabrica(),nombre:archivo,progreso:({etiqueta,porcentaje})=>avisar(etiqueta+'… '+porcentaje+'%')});
 if(r.estado==='ok'||r.estado==='aviso')entregar(r.bytes,archivo,r);
 mostrarResultado(r,archivo,p);
 return r.estado
}
$('exportar').onclick=()=>$('dialogo-exportar').showModal();
$('dialogo-exportar').addEventListener('close',async()=>{const tipo=$('dialogo-exportar').returnValue;if(tipo==='cancelar'||!tipo||ocupado)return;if(tipo==='json'){exportarJSON();return}if(tipo==='html'){exportarHTML();return}ocupado=true;animando=false;$('exportar').disabled=true;const p=copia(),nombre=nombreArchivo();try{if(tipo==='png'){const cv=lienzoTemporal(p);renderizar(cv.getContext('2d'),p);const blob=await new Promise(r=>cv.toBlob(r,'image/png'));descarga(blob,nombre+'.png')}else if(tipo==='firma'){await exportarPlantilla(p,nombre);avisar(new TextEncoder().encode(JSON.stringify(p)).length>MAXIMO_PLANTILLA?'Plantilla cifrada descargada. Supera 600 KB: sirve como respaldo, pero no para cargarla con código.':'Plantilla cifrada descargada.')}else if(tipo==='gif'){const estado=await exportarGifUI(p,nombre+'.gif');avisar(estado==='ok'||estado==='aviso'?'Archivo descargado.':'GIF no descargado automáticamente.')}if(tipo==='png')avisar('Archivo descargado.')}catch(e){avisar('No se pudo exportar: '+e.message)}finally{ocupado=false;$('exportar').disabled=false;actualizar()}});
actualizar();
