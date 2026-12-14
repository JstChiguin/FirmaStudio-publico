const imagenes=new Map();
export async function cargarImagen(src){if(imagenes.has(src))return imagenes.get(src);const im=new Image();im.src=src;await im.decode();imagenes.set(src,im);return im}
export async function preparar(p){await Promise.all(p.capas.filter(c=>c.tipo==='imagen').map(c=>cargarImagen(c.src)))}
function texto(ctx,c){ctx.font=(c.negrita?'bold ':'')+c.tamano+'px '+c.fuente;ctx.fillStyle=c.color;ctx.textBaseline='top';ctx.textAlign=c.alineacion;const x=c.alineacion==='center'?c.w/2:c.alineacion==='right'?c.w:0;let y=0;for(const linea of c.texto.split('\n')){ctx.fillText(linea,x,y,c.w);y+=c.tamano*1.25}}
const curvaOrbita=v=>Math.sign(v)*Math.abs(v)**.48;
const tablasOrbita=new Map();
const MUESTRAS_CUARTO=8192,SUAVIZADO_ORBITA=1/.48;
function anguloMuestra(i){const q=Math.min(3,Math.floor(i/MUESTRAS_CUARTO)),t=(i-q*MUESTRAS_CUARTO)/MUESTRAS_CUARTO,a=t**SUAVIZADO_ORBITA,b=(1-t)**SUAVIZADO_ORBITA;return(q+a/(a+b))*Math.PI/2}
function tablaOrbita(rx,ry){const k=rx+'|'+ry;let t=tablasOrbita.get(k);if(t)return t;const n=MUESTRAS_CUARTO*4,acum=new Float64Array(n+1),angulos=new Float64Array(n+1);let px=rx*curvaOrbita(1),py=0;for(let i=1;i<=n;i++){const q=anguloMuestra(i);angulos[i]=q;const x=rx*curvaOrbita(Math.cos(q)),y=ry*curvaOrbita(Math.sin(q));acum[i]=acum[i-1]+Math.hypot(x-px,y-py);px=x;py=y}if(tablasOrbita.size>40)tablasOrbita.clear();t={n,acum,angulos,total:acum[n]};tablasOrbita.set(k,t);return t}
export function anguloOrbita(a,rx,ry){const t=tablaOrbita(rx,ry);if(!(t.total>0))return a;const u=((a/(2*Math.PI))%1+1)%1,objetivo=u*t.total;let lo=0,hi=t.n;while(hi-lo>1){const m=lo+hi>>1;if(t.acum[m]<=objetivo)lo=m;else hi=m}const tramo=t.acum[hi]-t.acum[lo],f=tramo>0?(objetivo-t.acum[lo])/tramo:0;return t.angulos[lo]+f*(t.angulos[hi]-t.angulos[lo])}
export const esArbol=c=>c.tipo==='adorno'&&c.texto.includes('🎄');
const LUCES_ARBOL=[[.5,.2,0],[.43,.34,1],[.57,.34,1],[.38,.5,0],[.5,.47,1],[.62,.5,0],[.31,.68,1],[.5,.66,0],[.69,.68,1],[.41,.76,0],[.59,.76,0]];
const COLORES_LUCES=['255,214,74','255,82,82','86,200,255','255,255,255','255,170,60'];
export function brilloLuces(c,p,tiempo){const lado=Math.min(c.w,c.h)*.86,ciclos=Math.max(1,Math.round(p.duracion/1.6)),a=tiempo*2*Math.PI/p.duracion*c.velocidad*ciclos;return LUCES_ARBOL.map(([gx,gy,grupo],i)=>{const fase=grupo*Math.PI+(i%3)*.35,onda=.5+.5*Math.sin(a+fase);return{x:c.w/2+(gx-.5)*lado,y:c.h/2+(gy-.5)*lado,radio:lado*.05,color:COLORES_LUCES[i%COLORES_LUCES.length],brillo:onda*onda*(3-2*onda)}})}
function luces(ctx,c,p,tiempo){for(const l of brilloLuces(c,p,tiempo)){const r=l.radio*2.4,g=ctx.createRadialGradient(l.x,l.y,0,l.x,l.y,r);g.addColorStop(0,'rgba('+l.color+','+(.95*l.brillo)+')');g.addColorStop(.35,'rgba('+l.color+','+(.5*l.brillo)+')');g.addColorStop(1,'rgba('+l.color+',0)');ctx.fillStyle=g;ctx.fillRect(l.x-r,l.y-r,2*r,2*r);ctx.fillStyle='rgba(255,255,255,'+l.brillo+')';ctx.beginPath();ctx.arc(l.x,l.y,l.radio*.45,0,Math.PI*2);ctx.fill()}}
export function posicion(c,p,tiempo){
 const a=tiempo*2*Math.PI/p.duracion*c.velocidad;let x=c.x,y=c.y,rot=c.rotacion,op=c.opacidad,voltear=false;
 if(c.animacion==='flotar')y+=Math.sin(a*2)*12;
 if(c.animacion==='parpadeo')op*=.45+.55*(.5+.5*Math.sin(a*4));
 if(c.animacion==='girar')rot+=a*180/Math.PI;
 if(c.animacion==='orbita'){const rx=(p.ancho-c.w-12)/2,ry=(p.alto-c.h-12)/2,q=anguloOrbita(a,rx,ry);x=(p.ancho-c.w)/2+rx*curvaOrbita(Math.cos(q));y=(p.alto-c.h)/2+ry*curvaOrbita(Math.sin(q));voltear=!!c.orientar&&Math.sin(q)>0}
 return{x,y,rot,op,voltear}
}
export function renderizar(ctx,p,tiempo=0,seleccion=null){
ctx.clearRect(0,0,p.ancho,p.alto);ctx.fillStyle=p.fondo;ctx.fillRect(0,0,p.ancho,p.alto);
for(const c of p.capas){if(!c.visible)continue;const m=posicion(c,p,tiempo);ctx.save();ctx.globalAlpha=m.op;ctx.translate(m.x+c.w/2,m.y+c.h/2);ctx.rotate(m.rot*Math.PI/180);if(m.voltear)ctx.scale(-1,1);ctx.translate(-c.w/2,-c.h/2);ctx.beginPath();ctx.rect(0,0,c.w,c.h);ctx.clip();
if(c.tipo==='texto')texto(ctx,c);
if(c.tipo==='imagen'){const im=imagenes.get(c.src);if(im)ctx.drawImage(im,0,0,c.w,c.h)}
if(c.tipo==='forma'){ctx.fillStyle=c.fondo;if(c.forma==='circulo'){ctx.beginPath();ctx.ellipse(c.w/2,c.h/2,c.w/2,c.h/2,0,0,Math.PI*2);ctx.fill()}else if(c.forma==='redondeado'){ctx.beginPath();ctx.roundRect(0,0,c.w,c.h,Math.min(15,c.w/2,c.h/2));ctx.fill()}else ctx.fillRect(0,0,c.w,c.h)}
if(c.tipo==='adorno'){ctx.font=Math.min(c.w,c.h)*.86+'px Arial';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(c.texto,c.w/2,c.h/2,c.w);if(c.animacion==='luces'&&esArbol(c))luces(ctx,c,p,tiempo)}
ctx.restore()}
if(p.efecto!=='ninguno'){for(let i=0;i<45;i++){const x=(i*173.47+Math.sin(i+tiempo*1.3)*9+p.ancho)%p.ancho,y=(i*79.13+tiempo*(18+i%4*8))%p.alto;ctx.save();ctx.globalAlpha=.25+.2*Math.sin(i+tiempo);if(p.efecto==='nieve'){ctx.strokeStyle='#90b9d1';ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,1+i%3*.65,0,Math.PI*2);ctx.fill();ctx.stroke()}else{ctx.fillStyle=p.efecto==='confeti'?['#ee4149','#ecc341','#208aab'][i%3]:'#dca72e';ctx.fillRect(x,y,2+i%4,2+i%3)}ctx.restore()}}
if(seleccion){const c=p.capas.find(c=>c.id===seleccion);if(c&&c.visible){ctx.save();ctx.strokeStyle='#0096a9';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.strokeRect(c.x,c.y,c.w,c.h);ctx.setLineDash([]);ctx.fillStyle='#0096a9';ctx.fillRect(c.x+c.w-5,c.y+c.h-5,10,10);ctx.restore()}}
}
