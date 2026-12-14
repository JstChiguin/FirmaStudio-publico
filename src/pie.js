export const NOMBRE_APP='FirmaStudio';
export const CORREO_CONTACTO='contacto@chiguin.com';
export const URL_PORTAFOLIO='https://chiguin.com';
const ICONO_COPIAR='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
const ICONO_COPIADO='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>';
export function htmlPie(fecha=new Date()){return '<p class="pie-legal">© '+fecha.getFullYear()+' · '+NOMBRE_APP+'</p><div class="pie-contacto"><span>¿Necesitas una aplicación?</span><span class="pie-correo"><a href="mailto:'+CORREO_CONTACTO+'">'+CORREO_CONTACTO+'</a><button type="button" class="pie-copiar" aria-label="Copiar correo" title="Copiar correo">'+ICONO_COPIAR+'</button><span class="pie-aviso" role="status" aria-live="polite"></span></span><span class="pie-separador" aria-hidden="true"></span><a href="'+URL_PORTAFOLIO+'" target="_blank" rel="noopener noreferrer">Ver portafolio ↗</a></div>'}
export function montarPie(contenedor,{portapapeles=globalThis.navigator?.clipboard,fecha,espera=2500}={}){
 contenedor.innerHTML=htmlPie(fecha);
 const copiar=contenedor.querySelector('.pie-copiar'),aviso=contenedor.querySelector('.pie-aviso');
 let reinicio;
 copiar.onclick=async()=>{
  clearTimeout(reinicio);
  try{await portapapeles.writeText(CORREO_CONTACTO);copiar.innerHTML=ICONO_COPIADO;aviso.textContent='Correo copiado'}
  catch{copiar.innerHTML=ICONO_COPIAR;aviso.textContent='No se pudo copiar; selecciona el correo'}
  reinicio=setTimeout(()=>{copiar.innerHTML=ICONO_COPIAR;aviso.textContent=''},espera)
 }
}
