import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,pbkdf2Sync,createCipheriv} from 'node:crypto';
import {readFileSync,existsSync,mkdtempSync,writeFileSync,rmSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {plantilla} from '../src/modelo.js';
import {abrirPlantillaPrivada} from '../src/privadas.js';
import {EventEmitter} from 'node:events';
import {abrirEntradaAnterior,recifrar,ejecutar} from '../scripts/recifrar.mjs';
import {leerOculto} from '../scripts/terminal.mjs';

const anterior=randomBytes(18).toString('base64url');
const proyecto=plantilla('navidad');proyecto.capas[1].texto='Persona Reservada de Prueba';
function catalogo(){
 const sal=randomBytes(32),vector=randomBytes(12),cifrador=createCipheriv('aes-256-gcm',pbkdf2Sync(anterior,sal,600000,32,'sha256'),vector);
 cifrador.setAAD(Buffer.from('FirmaStudio:1:ejemplo'));
 const cifrado=Buffer.concat([cifrador.update(JSON.stringify(proyecto)),cifrador.final(),cifrador.getAuthTag()]);
 return 'export const catalogoPrivado='+JSON.stringify({ejemplo:{sal:sal.toString('base64'),vector:vector.toString('base64'),cifrado:cifrado.toString('base64')}})+';\n'
}
const texto=catalogo();
function terminal(respuestas){const t={interactiva:true,salida:'',limpiada:false,leerOculto:async()=>respuestas.shift()??'',mostrar:v=>{t.salida+=v},limpiar:()=>{t.limpiada=true}};return t}
async function carpeta(prueba){const dir=mkdtempSync(join(tmpdir(),'recifrar-'));try{writeFileSync(join(dir,'catalogo.js'),texto);await prueba(dir)}finally{rmSync(dir,{recursive:true,force:true})}}
const claveDe=salida=>salida.match(/([0-9A-Z]{4}-){6}[0-9A-Z]{4}/)[0];

test('Recifra una plantilla anterior sin alterar su contenido',async()=>{const abierto=await abrirEntradaAnterior(texto,anterior);assert.deepEqual(abierto,proyecto);const{clave,archivo}=await recifrar(abierto);assert.deepEqual(await abrirPlantillaPrivada(archivo,clave),proyecto);await assert.rejects(abrirPlantillaPrivada(archivo,anterior))});
test('El comando escribe solo datos cifrados y muestra la clave una vez',()=>carpeta(async dir=>{const salida=join(dir,'nueva.firma'),t=terminal([anterior]);await ejecutar(['--catalogo',join(dir,'catalogo.js'),'--salida',salida],t);const archivo=readFileSync(salida,'utf8'),clave=claveDe(t.salida);assert.deepEqual(readdirSync(dir).sort(),['catalogo.js','nueva.firma']);for(const s of ['Persona Reservada',anterior,clave])assert.ok(!archivo.includes(s));assert.ok(!t.salida.includes('Persona Reservada'));assert.ok(!t.salida.includes(anterior));assert.equal(t.salida.split(clave).length,2);assert.equal(t.limpiada,true);assert.deepEqual(await abrirPlantillaPrivada(archivo,clave),proyecto)}));
test('Permite cambiar la clave de un archivo .firma',()=>carpeta(async dir=>{const uno=join(dir,'uno.firma'),dos=join(dir,'dos.firma'),a=terminal([anterior]);await ejecutar(['--catalogo',join(dir,'catalogo.js'),'--salida',uno],a);const b=terminal([claveDe(a.salida)]);await ejecutar(['--plantilla',uno,'--salida',dos],b);assert.notEqual(claveDe(b.salida),claveDe(a.salida));assert.deepEqual(await abrirPlantillaPrivada(readFileSync(dos,'utf8'),claveDe(b.salida)),proyecto)}));
test('Una clave incorrecta no crea archivos',()=>carpeta(async dir=>{const salida=join(dir,'nueva.firma');await assert.rejects(ejecutar(['--catalogo',join(dir,'catalogo.js'),'--salida',salida],terminal(['mala'])),/Clave anterior incorrecta/);assert.equal(existsSync(salida),false)}));
test('No sobrescribe, no escribe en el repositorio y exige extensión .firma',()=>carpeta(async dir=>{const existente=join(dir,'existe.firma'),origen=join(dir,'catalogo.js');writeFileSync(existente,'intacto');for(const [salida,error] of [[existente,/ya existe/],['privada.firma',/fuera de la carpeta/],[join(dir,'nueva.json'),/\.firma/]])await assert.rejects(ejecutar(['--catalogo',origen,'--salida',salida],terminal([anterior])),error);assert.equal(readFileSync(existente,'utf8'),'intacto');assert.equal(existsSync('privada.firma'),false)}));
test('No acepta claves por argumentos ni entrada redirigida',()=>carpeta(async dir=>{const salida=join(dir,'nueva.firma');await assert.rejects(ejecutar(['--clave',anterior,'--salida',salida],terminal([])),/Uso:/);const r=spawnSync(process.execPath,['scripts/recifrar.mjs','--catalogo',join(dir,'catalogo.js'),'--salida',salida],{input:anterior+'\n',encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/terminal interactiva/);assert.equal(existsSync(salida),false)}));
test('La lectura de la clave no muestra lo escrito',async()=>{const modos=[],entrada=Object.assign(new EventEmitter(),{setEncoding(){},setRawMode:v=>modos.push(v),resume(){},pause(){}});let visto='';const salida={write:t=>{visto+=t}};const promesa=leerOculto('Clave: ',entrada,salida);entrada.emit('data','secretX');entrada.emit('data','\u007fo\r');assert.equal(await promesa,'secreto');assert.equal(visto,'Clave: \n');assert.deepEqual(modos,[true,false]);assert.equal(entrada.listenerCount('data'),0);const cancelada=leerOculto('',entrada,salida);entrada.emit('data','\u0003');await assert.rejects(cancelada,/Cancelado/)});
