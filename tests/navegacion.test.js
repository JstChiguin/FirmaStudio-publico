import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {htmlNavegacion,montarNavegacion,UMBRAL_DESPLAZAMIENTO} from '../src/navegacion.js';
const leer=ruta=>readFileSync(ruta,'utf8');
function pagina({alto=2000,pantalla=800,posicion=0,reducido=false}={}){
 const documento={activeElement:null,documentElement:{scrollHeight:alto},body:{clases:new Set(),classList:{toggle(c,v){v?documento.body.clases.add(c):documento.body.clases.delete(c)}}}};
 const boton=()=>({hidden:true,onclick:null,focus(){documento.activeElement=this}}),botones={'.ir-arriba':boton(),'.ir-abajo':boton()},oyentes={},llamadas=[];
 const ventana={innerHeight:pantalla,scrollY:posicion,requestAnimationFrame:f=>f(),matchMedia:()=>({matches:reducido}),scrollTo:o=>llamadas.push(o),addEventListener:(n,f)=>oyentes[n]=f};
 const contenedor={innerHTML:'',querySelector:s=>botones[s]};
 montarNavegacion(contenedor,{ventana,documento});
 return{documento,ventana,oyentes,llamadas,contenedor,subir:botones['.ir-arriba'],bajar:botones['.ir-abajo']}
}
const visibles=p=>[!p.subir.hidden,!p.bajar.hidden];

test('Navegación: solo aparece en páginas extensas',()=>{for(const alto of [800,800+UMBRAL_DESPLAZAMIENTO]){const p=pagina({alto});assert.deepEqual(visibles(p),[false,false]);assert.ok(!p.documento.body.clases.has('con-navegacion'))}const p=pagina();assert.deepEqual(visibles(p),[false,true]);assert.ok(p.documento.body.clases.has('con-navegacion'))});
test('Navegación: muestra cada flecha según la posición',()=>{const p=pagina();p.ventana.scrollY=600;p.oyentes.scroll();assert.deepEqual(visibles(p),[true,true]);p.ventana.scrollY=1200;p.oyentes.scroll();assert.deepEqual(visibles(p),[true,false])});
test('Navegación: reacciona a cambios de tamaño sin parpadear en el límite',()=>{const p=pagina();p.documento.documentElement.scrollHeight=950;p.oyentes.resize();assert.ok(p.documento.body.clases.has('con-navegacion'));p.documento.documentElement.scrollHeight=800;p.oyentes.resize();assert.deepEqual(visibles(p),[false,false]);assert.ok(!p.documento.body.clases.has('con-navegacion'))});
test('Navegación: desplazamiento suave al inicio y al final',()=>{const p=pagina({posicion:600});p.subir.onclick();p.bajar.onclick();assert.deepEqual(p.llamadas,[{top:0,behavior:'smooth'},{top:1200,behavior:'smooth'}])});
test('Navegación: respeta la preferencia de movimiento reducido',()=>{const p=pagina({reducido:true});p.bajar.onclick();assert.equal(p.llamadas[0].behavior,'auto')});
test('Navegación: botones accesibles con nombre y sin icono anunciado',()=>{const html=htmlNavegacion();for(const n of ['Ir al inicio de la página','Ir al final de la página'])assert.ok(html.includes('aria-label="'+n+'" title="'+n+'"'),n);assert.equal(html.match(/<button type="button"/g).length,2);assert.equal(html.match(/aria-hidden="true"/g).length,2);assert.match(leer('index.html'),/<nav class="navegacion" id="navegacion" aria-label="Desplazamiento de la página"><\/nav>/);assert.match(leer('src/estilos.css'),/\.navegacion button:focus-visible\{outline:2px solid/);assert.match(leer('src/estilos.css'),/\.navegacion button\{width:40px;height:40px/)});
test('Navegación: el foco pasa a la otra flecha cuando la actual desaparece',()=>{const p=pagina({posicion:600});p.documento.activeElement=p.subir;p.ventana.scrollY=0;p.oyentes.scroll();assert.equal(p.documento.activeElement,p.bajar)});
test('Navegación: no interfiere con la firma by Chiguin ni con el pie',()=>{const html=leer('index.html'),css=leer('src/estilos.css'),fuente=leer('src/navegacion.js');assert.match(html,/<div class="sello" id="sello">by Chiguin<small id="version"><\/small><\/div>/);assert.match(css,/\.sello\{position:fixed;right:15px;bottom:10px;[^}]*z-index:20\}/);assert.match(css,/\.navegacion\{position:fixed;right:8px;bottom:64px;[^}]*z-index:15\}/);assert.equal(css.match(/\.sello[{ ]/g).length,2);assert.match(css,/\.con-navegacion \.pie\{padding-right:120px\}/);assert.doesNotMatch(fuente,/sello|chiguin|version|\.pie/i)});
test('Navegación: excluida de las exportaciones y de la impresión',()=>{for(const m of ['modelo','render','gif','optimizar','trabajador','privadas'])assert.doesNotMatch(leer('src/'+m+'.js'),/navegacion/);assert.match(leer('src/estilos.css'),/@media print\{\.navegacion\{display:none\}\}/)});
test('Navegación: incluida en el archivo autónomo y sin dependencias externas',()=>{assert.match(leer('scripts/autonomo.mjs'),/'navegacion','app'/);assert.doesNotMatch(leer('src/navegacion.js'),/^import|https?:/m)});
