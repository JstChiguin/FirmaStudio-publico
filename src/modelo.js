export const VERSION='1.5.0';
export const MAXIMO_PLANTILLA=300_000;
export const ADORNOS=['🎄','🎁','⭐','❄️','🛷','🎅','🦌','🎉','🎈','🎆','🇨🇱','❤️','✨','🌿','🔔','🎀'];
export const LIMITES={ancho:[320,1600],alto:[120,800],duracion:[2,24]};
export const limitar=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||min));
export const id=()=>globalThis.crypto.randomUUID();
export function capa(tipo,datos={}){return {id:id(),tipo,nombre:tipo==='texto'?'Texto':tipo==='imagen'?'Imagen':tipo==='adorno'?'Adorno':'Forma',x:50,y:50,w:240,h:60,opacidad:1,rotacion:0,visible:true,animacion:'ninguna',velocidad:1,orientar:false,color:'#233548',fondo:'#0a75a0',texto:'Texto editable',tamano:24,fuente:'Arial',negrita:false,alineacion:'left',forma:'rectangulo',...datos}}
export function plantilla(nombre='institucional'){
const p={version:VERSION,nombre:'Firma '+nombre,ancho:970,alto:330,fondo:'#ffffff',duracion:12,efecto:'ninguno',capas:[]};
p.capas.push(capa('forma',{nombre:'Línea institucional',x:45,y:28,w:420,h:9,fondo:'#075e86'}),capa('texto',{nombre:'Nombre',x:45,y:53,w:500,h:42,texto:'Nombre Apellido',tamano:30,negrita:true}),capa('texto',{nombre:'Cargo y contacto',x:45,y:102,w:540,h:160,texto:'Cargo · Área de trabajo\nOrganización de ejemplo\n+56 00 000 0000 · Anexo 000000\nwww.ejemplo.invalid',tamano:21}),capa('forma',{nombre:'Marca de ejemplo',x:665,y:82,w:220,h:150,fondo:'#075e86',forma:'redondeado'}),capa('texto',{nombre:'Texto de marca',x:675,y:119,w:200,h:70,texto:'TU LOGO',color:'#ffffff',negrita:true,tamano:28,alineacion:'center'}));
if(nombre==='navidad'){p.efecto='nieve';p.duracion=24;p.capas.push(capa('adorno',{nombre:'Pino',x:880,y:155,w:60,h:90,texto:'🎄',animacion:'luces'}),capa('adorno',{nombre:'Adorno esquina',x:5,y:1,w:85,h:95,texto:'🌿'}),capa('adorno',{nombre:'Trineo',x:15,y:5,w:70,h:42,texto:'🛷',animacion:'orbita',velocidad:1}))}
if(nombre==='año nuevo'){p.efecto='destellos';p.fondo='#fffaf0';p.capas.push(capa('adorno',{texto:'🎆',x:880,y:12,w:70,h:65}))}
if(nombre==='celebración'){p.efecto='confeti';p.capas.push(capa('adorno',{texto:'🎉',x:885,y:12,w:70,h:65}))}
if(nombre==='fiestas patrias'){p.capas[0].fondo='#c52235';p.capas.push(capa('adorno',{texto:'🇨🇱',x:875,y:12,w:75,h:65}))}
if(nombre==='vacía')p.capas=[];
return p}
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
export function validarProyecto(p){
 if(!p||typeof p!=='object'||!Array.isArray(p.capas)||p.capas.length>80)throw Error('Proyecto inválido o demasiadas capas.');
 for(const [k,[a,b]] of Object.entries(LIMITES))if(!Number.isInteger(p[k])||p[k]<a||p[k]>b)throw Error('Dimensiones o duración inválidas.');
 if(!color(p.fondo)||!['ninguno','nieve','confeti','destellos'].includes(p.efecto))throw Error('Configuración inválida.');
 const ids=new Set();
 for(const c of p.capas){if(!['texto','imagen','forma','adorno'].includes(c.tipo)||typeof c.id!=='string'||ids.has(c.id)||typeof c.nombre!=='string'||typeof c.texto!=='string'||c.texto.length>4000)throw Error('Capa inválida.');
 ids.add(c.id);for(const k of ['x','y','w','h','opacidad','rotacion','velocidad','tamano'])if(!Number.isFinite(c[k]))throw Error('Valor de capa inválido.');
 if(c.w<1||c.h<1||c.w>3200||c.h>1600||c.opacidad<0||c.opacidad>1||c.tamano<6||c.tamano>200||!color(c.color)||!color(c.fondo)||!['ninguna','flotar','orbita','parpadeo','girar','luces'].includes(c.animacion)||!['left','center','right'].includes(c.alineacion)||!['Arial','Verdana','Georgia','Tahoma','Trebuchet MS','Courier New'].includes(c.fuente))throw Error('Propiedades de capa inválidas.');
 if(c.tipo==='imagen'&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(c.src||'')||c.src.length>12_000_000))throw Error('Imagen inválida.');
 }return structuredClone(p)
}
