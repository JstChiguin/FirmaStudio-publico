import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,pbkdf2Sync,createCipheriv} from 'node:crypto';
import {readFileSync,existsSync,readdirSync,mkdtempSync,cpSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {plantilla} from '../src/modelo.js';
import {abrirPlantillaPrivada,cifrarPlantilla,generarClave} from '../src/privadas.js';

const clave=generarClave();
const base=plantilla();base.capas[1].texto='Persona Reservada de Prueba';
const ejemplo=()=>structuredClone(base);
const archivo=await cifrarPlantilla(ejemplo(),clave);
const alterar=(campo,texto=archivo)=>{const e=JSON.parse(texto),b=Buffer.from(e[campo],'base64');b[0]^=1;return JSON.stringify({...e,[campo]:b.toString('base64')})};
const leer=ruta=>readFileSync(ruta,'utf8');
const BLOQUE=/[A-Za-z0-9+/]{500,}/;
const recorrer=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?recorrer(join(dir,e.name)):[join(dir,e.name)]);
function copiaDelProyecto(){
 const base=mkdtempSync(join(tmpdir(),'firmastudio-')),raiz=join(base,'proyecto');mkdirSync(raiz);
 for(const r of ['index.html','_headers','_redirects','favicon.svg','package.json','src','scripts','comun'])cpSync(r,join(raiz,r),{recursive:true});
 return{base,raiz}
}

test('Cifra e importa un proyecto editable con la clave correcta',async()=>{assert.deepEqual(await abrirPlantillaPrivada(archivo,clave),ejemplo())});
test('El archivo cifrado no contiene datos legibles ni la clave',()=>{assert.deepEqual(Object.keys(JSON.parse(archivo)),['formato','version','sal','vector','cifrado']);for(const t of ['Persona Reservada','capas',clave])assert.ok(!archivo.includes(t),t)});
test('Cada cifrado usa sal y vector nuevos',async()=>{const a=JSON.parse(archivo),b=JSON.parse(await cifrarPlantilla(ejemplo(),clave));for(const k of ['sal','vector','cifrado'])assert.notEqual(a[k],b[k]);assert.equal(Buffer.from(a.sal,'base64').length,32);assert.equal(Buffer.from(a.vector,'base64').length,12)});
test('Las claves generadas son aleatorias y de 140 bits',()=>{const claves=new Set(Array.from({length:500},generarClave));assert.equal(claves.size,500);for(const c of claves)assert.match(c,/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/)});
test('No permite cifrar con claves cortas',async()=>{for(const c of ['','navidad2026','a'.repeat(23),'a'.repeat(257)])await assert.rejects(cifrarPlantilla(ejemplo(),c))});
test('Rechaza clave incorrecta o ausente',async()=>{for(const c of [generarClave(),'',null,clave.toLowerCase()])await assert.rejects(abrirPlantillaPrivada(archivo,c),/Clave incorrecta/)});
test('Rechaza cifrado, sal o vector alterados',async()=>{for(const campo of ['cifrado','sal','vector'])await assert.rejects(abrirPlantillaPrivada(alterar(campo),clave))});
test('Rechaza archivos que no son plantillas cifradas',async()=>{const e=JSON.parse(archivo);for(const t of ['','texto','null','{}',JSON.stringify(ejemplo()),JSON.stringify({...e,formato:'otro'}),JSON.stringify({...e,version:2}),JSON.stringify({...e,sal:'AAAA'}),' '.repeat(30_000_001),null])await assert.rejects(abrirPlantillaPrivada(t,clave),/no válido|incorrecta/)});
test('Valida el contenido aunque la autenticación sea correcta',async()=>{const sal=randomBytes(32),vector=randomBytes(12),cifrador=createCipheriv('aes-256-gcm',pbkdf2Sync(clave,sal,600000,32,'sha256'),vector);cifrador.setAAD(Buffer.from('FirmaStudio:plantilla:1'));const cifrado=Buffer.concat([cifrador.update(JSON.stringify({...plantilla(),ancho:99999})),cifrador.final(),cifrador.getAuthTag()]);await assert.rejects(abrirPlantillaPrivada(JSON.stringify({formato:'firmastudio-plantilla',version:1,sal:sal.toString('base64'),vector:vector.toString('base64'),cifrado:cifrado.toString('base64')}),clave))});
test('La interfaz importa un archivo local y protege la clave',()=>{const html=leer('index.html'),app=leer('src/app.js');assert.match(html,/id="archivo-privado" type="file" accept="\.firma"/);assert.match(html,/id="clave-privada" type="password"/);assert.match(html,/id="codigo-privado" maxlength="40" autocomplete="off"/);assert.match(app,/\$\('clave-privada'\)\.value=''/);assert.match(app,/\$\('archivo-privado'\)\.value=''/)});
test('El código fuente no contiene catálogo ni bloques cifrados',()=>{assert.equal(existsSync('src/catalogo-privado.js'),false);for(const f of ['index.html',...recorrer('src'),...recorrer('comun'),...recorrer('functions'),...recorrer('scripts'),...recorrer('tests')]){const texto=leer(f);assert.doesNotMatch(texto,BLOQUE,f);if(f.startsWith('src')||f==='index.html')assert.doesNotMatch(texto,/catalogo-privado|catalogoPrivado/,f)}assert.match(leer('.gitignore'),/^\*\.firma$/m)});
test('El descifrado no usa red, almacenamiento ni registros',()=>{for(const f of ['src/privadas.js','src/app.js'])assert.doesNotMatch(leer(f),/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|console\./,f);assert.match(leer('_headers'),/connect-src 'self';/);assert.match(leer('_headers'),/script-src 'self';/)});
test('La distribución pública no incluye el catálogo ni plantillas',()=>{const{base,raiz}=copiaDelProyecto();try{execFileSync(process.execPath,['scripts/construir.mjs'],{cwd:raiz});const archivos=recorrer(join(raiz,'dist'));assert.ok(archivos.length>8);for(const f of archivos){assert.doesNotMatch(f,/catalogo|recifrar|\.firma$/);assert.doesNotMatch(leer(f),BLOQUE,f)}}finally{rmSync(base,{recursive:true,force:true})}});
test('La ruta del catálogo retirado se redirige aunque quede en caché',()=>{const{base,raiz}=copiaDelProyecto();try{execFileSync(process.execPath,['scripts/construir.mjs'],{cwd:raiz});assert.match(leer(join(raiz,'dist','_redirects')),/^\/src\/catalogo-privado\.js \/ 302$/m)}finally{rmSync(base,{recursive:true,force:true})}});
test('El archivo autónomo es JavaScript válido y no incluye el catálogo',()=>{const{base,raiz}=copiaDelProyecto();try{execFileSync(process.execPath,['scripts/autonomo.mjs'],{cwd:raiz});assert.ok(!readdirSync(base).some(n=>n.endsWith('.html')));const salida=join(raiz,'autonomo'),[nombre]=readdirSync(salida),html=leer(join(salida,nombre));assert.equal(nombre,'FirmaStudio_v1.5.0.html');assert.match(leer('.gitignore'),/^autonomo\/\r?$/m);assert.doesNotMatch(html,BLOQUE);assert.doesNotMatch(html,/catalogoPrivado/);const modulo=join(base,'modulo.mjs');writeFileSync(modulo,html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]);execFileSync(process.execPath,['--check',modulo])}finally{rmSync(base,{recursive:true,force:true})}});
