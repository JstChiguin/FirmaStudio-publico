import {fileURLToPath} from 'node:url';
import {resolve,relative,isAbsolute,sep} from 'node:path';

export const RAIZ=fileURLToPath(new URL('..',import.meta.url));
export function dentroDelRepositorio(ruta){const r=relative(RAIZ,resolve(ruta));return !isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep)}
export function leerOculto(mensaje,entrada=process.stdin,salida=process.stdout){
 salida.write(mensaje);
 return new Promise((listo,cancelar)=>{
  let valor='';
  const terminar=()=>{entrada.off('data',recibir);entrada.setRawMode(false);entrada.pause();salida.write('\n')};
  const recibir=datos=>{for(const c of datos){
   if(c==='\r'||c==='\n'){terminar();listo(valor);return}
   if(c==='\u0003'){terminar();cancelar(Error('Cancelado.'));return}
   if(c==='\u007f'||c==='\b')valor=valor.slice(0,-1);else if(c>=' ')valor+=c
  }};
  entrada.setEncoding('utf8');entrada.setRawMode(true);entrada.on('data',recibir);entrada.resume()
 })
}
export function terminalReal(){return{interactiva:Boolean(process.stdin.isTTY&&process.stdout.isTTY),leerOculto,mostrar:texto=>process.stdout.write(texto),limpiar:()=>process.stdout.write('\x1b[2J\x1b[3J\x1b[H')}}
export function exigirTerminal(terminal){if(!terminal.interactiva)throw Error('Ejecuta este comando en una terminal interactiva (PowerShell o Windows Terminal).')}
