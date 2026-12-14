export function decodificarLzw(datos,minimo,total){
 const limpiar=1<<minimo,fin=limpiar+1,salida=new Uint8Array(total);
 let bits=minimo+1,siguiente=limpiar+2,previo=null,acum=0,cantidad=0,pos=0,o=0;
 let prefijo=new Int32Array(4096),sufijo=new Uint8Array(4096),longitud=new Int32Array(4096);
 for(let i=0;i<limpiar;i++){sufijo[i]=i;longitud[i]=1;prefijo[i]=-1}
 function escribir(c){const n=longitud[c];let k=pos+n-1;let x=c;while(x>=0&&k>=pos){salida[k--]=sufijo[x];x=prefijo[x]}const primero=salida[pos];pos+=n;return primero}
 function primerSimbolo(c){while(prefijo[c]>=0)c=prefijo[c];return sufijo[c]}
 while(pos<total){
  while(cantidad<bits){if(o>=datos.length)return salida.subarray(0,pos);acum|=datos[o++]<<cantidad;cantidad+=8}
  const c=acum&((1<<bits)-1);acum>>>=bits;cantidad-=bits;
  if(c===limpiar){bits=minimo+1;siguiente=limpiar+2;previo=null;continue}
  if(c===fin)break;
  if(previo===null){escribir(c);previo=c;continue}
  if(c<siguiente){const f=primerSimbolo(c);if(siguiente<4096){prefijo[siguiente]=previo;sufijo[siguiente]=f;longitud[siguiente]=longitud[previo]+1;siguiente++}escribir(c)}
  else if(c===siguiente){const f=primerSimbolo(previo);prefijo[siguiente]=previo;sufijo[siguiente]=f;longitud[siguiente]=longitud[previo]+1;siguiente++;escribir(c)}
  else throw Error('Código LZW inválido');
  previo=c;
  if(siguiente>=(1<<bits)&&bits<12)bits++
 }
 return salida.subarray(0,pos)
}
export function decodificarGif(b){
 const ancho=b[6]|b[7]<<8,alto=b[8]|b[9]<<8,flags=b[10];let o=13,tabla=null;
 if(flags&0x80){const n=1<<((flags&7)+1);tabla=b.subarray(o,o+n*3);o+=n*3}
 const lienzo=new Uint8Array(ancho*alto*4),cuadros=[];let trans=-1,retardo=0;
 while(b[o]!==59){
  const t=b[o++];
  if(t===33){const e=b[o++];if(e===249){const f=b[o+1];retardo=b[o+2]|b[o+3]<<8;trans=f&1?b[o+4]:-1;o+=6}else{while(b[o])o+=b[o]+1;o++}}
  else if(t===44){
   const x0=b[o]|b[o+1]<<8,y0=b[o+2]|b[o+3]<<8,w=b[o+4]|b[o+5]<<8,h=b[o+6]|b[o+7]<<8,lf=b[o+8];o+=9;let tb=tabla;
   if(lf&0x80){const n=1<<((lf&7)+1);tb=b.subarray(o,o+n*3);o+=n*3}
   const minimo=b[o++],partes=[];while(b[o]){partes.push(b.subarray(o+1,o+1+b[o]));o+=b[o]+1}o++;
   const datos=new Uint8Array(partes.reduce((a,p)=>a+p.length,0));let q=0;for(const p of partes){datos.set(p,q);q+=p.length}
   const ind=decodificarLzw(datos,minimo,w*h);if(ind.length!==w*h)throw Error('Imagen incompleta');
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=ind[y*w+x];if(v===trans)continue;const d=((y+y0)*ancho+x+x0)*4;lienzo[d]=tb[v*3];lienzo[d+1]=tb[v*3+1];lienzo[d+2]=tb[v*3+2];lienzo[d+3]=255}
   cuadros.push({datos:lienzo.slice(),retardo});trans=-1
  }else throw Error('Bloque inesperado '+t)
 }
 return{ancho,alto,cuadros}
}
export function rasterizar(proyecto,tiempo,escala=1){
 const w=Math.round(proyecto.ancho*escala),h=Math.round(proyecto.alto*escala),d=new Uint8ClampedArray(w*h*4);
 const pix=(x,y,r,g,b)=>{if(x<0||y<0||x>=w||y>=h)return;const i=(y*w+x)*4;d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=255};
 for(let i=0;i<d.length;i+=4){d[i]=255;d[i+1]=255;d[i+2]=255;d[i+3]=255}
 const rect=(x,y,ww,hh,f)=>{for(let j=Math.round(y*escala);j<Math.round((y+hh)*escala);j++)for(let i=Math.round(x*escala);i<Math.round((x+ww)*escala);i++){const c=f(i/escala-x,j/escala-y);pix(i,j,c[0],c[1],c[2])}};
 rect(45,28,420,9,()=>[7,94,134]);
 for(let l=0;l<4;l++)for(let k=0;k<22;k++){const g=k%3===0?96:k%3===1?20:150;rect(45+k*14,60+l*34,9,20,()=>[g,g,g]);rect(45+k*14+9,60+l*34,2,20,()=>[200,200,200])}
 rect(665,82,220,150,(x,y)=>[7+x*.5|0,94+y*.6|0,134+x*.3|0]);
 const a=tiempo*2*Math.PI/proyecto.duracion;
 const sx=Math.round(((proyecto.ancho-70)/2+(proyecto.ancho-82)/2*Math.cos(a)));
 const sy=Math.round(((proyecto.alto-42)/2+(proyecto.alto-54)/2*Math.sin(a)));
 const ruido=(x,y)=>((x*73856093^y*19349663)>>>0)%17-8;rect(sx,sy,70,42,(x,y)=>{const n=ruido(Math.floor(x),Math.floor(y));return[200-x+n|0,40+y*4+n|0,60+x*2+n|0]});
 if(proyecto.efecto!=='ninguno')for(let i=0;i<45;i++){const x=(i*173.47+Math.sin(i+tiempo*1.3)*9+proyecto.ancho)%proyecto.ancho,y=(i*79.13+tiempo*(18+i%4*8))%proyecto.alto;const r=1+i%3;rect(x-r,y-r,2*r,2*r,()=>[235,244,250])}
 return{datos:d,ancho:w,alto:h}
}
export function fabricaEnLinea(crear){return async config=>{const c=crear(config);return{agregar:async(d,r)=>c.agregar(d,r),terminar:async()=>c.terminar(),cerrar(){}}}}
