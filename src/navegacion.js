export const UMBRAL_DESPLAZAMIENTO=200;
const HOLGURA_CARRIL=100,MARGEN_EXTREMO=8;
const iconoFlecha=trazo=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+trazo+'"/></svg>';
const botonDesplazar=(clase,nombre,trazo)=>'<button type="button" class="'+clase+'" aria-label="'+nombre+'" title="'+nombre+'" hidden>'+iconoFlecha(trazo)+'</button>';
export function htmlNavegacion(){return botonDesplazar('ir-arriba','Ir al inicio de la página','M12 19V5M5 12l7-7 7 7')+botonDesplazar('ir-abajo','Ir al final de la página','M12 5v14M5 12l7 7 7-7')}
export function montarNavegacion(contenedor,{ventana=globalThis.window,documento=globalThis.document}={}){
 contenedor.innerHTML=htmlNavegacion();
 const subir=contenedor.querySelector('.ir-arriba'),bajar=contenedor.querySelector('.ir-abajo');
 let conCarril=false,pendiente=false;
 const recorrido=()=>documento.documentElement.scrollHeight-ventana.innerHeight;
 const actualizar=()=>{
  pendiente=false;
  conCarril=recorrido()>UMBRAL_DESPLAZAMIENTO-(conCarril?HOLGURA_CARRIL:0);
  documento.body.classList.toggle('con-navegacion',conCarril);
  const arriba=conCarril&&ventana.scrollY>MARGEN_EXTREMO,abajo=conCarril&&ventana.scrollY<recorrido()-MARGEN_EXTREMO,activo=documento.activeElement;
  subir.hidden=!arriba;bajar.hidden=!abajo;
  if(activo===subir&&!arriba&&abajo)bajar.focus({preventScroll:true});
  if(activo===bajar&&!abajo&&arriba)subir.focus({preventScroll:true})
 };
 const programar=()=>{if(!pendiente){pendiente=true;ventana.requestAnimationFrame(actualizar)}};
 const desplazar=destino=>ventana.scrollTo({top:destino,behavior:ventana.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 subir.onclick=()=>desplazar(0);
 bajar.onclick=()=>desplazar(recorrido());
 ventana.addEventListener('scroll',programar,{passive:true});
 ventana.addEventListener('resize',programar);
 if(ventana.ResizeObserver)new ventana.ResizeObserver(programar).observe(documento.body);
 actualizar();
 return actualizar
}
