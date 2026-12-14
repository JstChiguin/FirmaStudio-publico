# FirmaStudio

Editor visual de firmas de correo, estáticas y animadas. La edición y las exportaciones ocurren en el navegador. Versión **1.5.0**, **by Chiguin**.

- **Aplicación publicada:** https://firmastudio.chiguin.com
- **Portafolio del autor:** https://chiguin.com

![Editor de FirmaStudio con una plantilla de ejemplo y datos ficticios](docs/captura-editor.png)

Este repositorio publica el código fuente. No contiene plantillas privadas, claves ni datos de ninguna organización.

## Descripción

FirmaStudio permite diseñar una firma de correo sobre un lienzo, animarla y exportarla como imagen o como archivo editable. No requiere cuentas, no usa analítica ni dependencias de terceros: HTML, CSS y JavaScript, con una función de servidor que entrega las plantillas privadas.

## Funcionalidades

- **Editor por capas:** texto, imágenes, formas y adornos; mover y redimensionar en el lienzo; orden, duplicado, visibilidad y deshacer (30 pasos). Hasta 80 capas.
- **Documento configurable:** 320 a 1600 px de ancho, 120 a 800 px de alto, color de fondo y duración de 2 a 24 segundos.
- **Plantillas:** institucional de ejemplo, Navidad, Año Nuevo, Fiestas Patrias, celebración y lienzo vacío, con datos ficticios.
- **Plantillas privadas:** cada organización carga la suya con un código y una contraseña, validados en el servidor.
- **Plantilla cifrada:** se puede exportar el diseño actual a un archivo `.firma` e importarlo después.
- **Desplazamiento:** en páginas extensas aparecen dos botones flotantes para ir al inicio o al final, con movimiento suave (instantáneo si el sistema pide reducirlo). No se incluyen en las exportaciones.
- **Imágenes:** PNG, JPEG, WebP, SVG (rasterizado) y GIF (primer fotograma), de hasta 8 MB.
- **Exportación:** PNG, GIF animado, HTML estático con texto editable, proyecto JSON y plantilla cifrada.

### Animaciones

| Tipo | Opciones |
| --- | --- |
| Por capa | Flotar, recorrer el borde, parpadear, girar y luces intermitentes (árbol) |
| Ambientales | Nieve suave, confeti y destellos |

- Cada capa tiene velocidad propia, de 0,1 a 5.
- El recorrido por el borde avanza a velocidad uniforme: la trayectoria se reparametriza por longitud de arco. Opcionalmente la capa se orienta según el desplazamiento.
- Las luces del árbol son once, alternadas en dos grupos, con brillo suave que se repite sin salto al cerrar el bucle.

## Optimización de GIF para Outlook

La exportación GIF ofrece dos perfiles:

| Perfil | Comportamiento |
| --- | --- |
| **Optimizado para Outlook** (predeterminado) | Objetivo de 700.000 bytes, máximo preventivo de 800.000 bytes y 150 fotogramas |
| **Calidad original** | 10 fps, paleta fija, sin límites |

El perfil optimizado conserva las dimensiones, la duración y la repetición infinita. Para reducir el peso:

1. Genera primero la versión original; si ya cumple los límites, la entrega sin cambios.
2. Construye una paleta adaptativa a partir de fotogramas de muestra.
3. Guarda solo la zona que cambia en cada fotograma, con píxeles transparentes para lo que se repite, y fusiona fotogramas idénticos.
4. Recorre una escalera de ajustes (de 10 a 4 fps y de 255 a 31 colores) con un control mínimo de fidelidad (PSNR de 30 dB y 1 % de píxeles degradados como máximo).

Antes de descargar se verifican el peso, la cabecera GIF87a/GIF89a, el tipo `image/gif`, la extensión, las dimensiones, la duración, la repetición y los fotogramas. Si no se alcanza el máximo, la aplicación lo informa, ofrece alternativas y nunca elimina la animación por su cuenta.

Los límites son criterios preventivos propios, **no restricciones oficiales de Outlook**, y el resultado puede variar según la versión del cliente de correo. El GIF es una imagen única: su texto no se edita dentro de Outlook. El HTML usa posicionamiento visual que Outlook puede modificar al pegar, por lo que para insertar la firma se recomienda el GIF o el PNG.

## Procesamiento local

La edición, la animación y las exportaciones se procesan en el equipo del usuario; el diseño nunca se envía. La codificación del GIF se ejecuta en un Web Worker. La única solicitud de datos es la de una plantilla privada, que envía el código y la contraseña al mismo sitio (`connect-src 'self'`).

No hay guardado automático: el trabajo se conserva descargando el proyecto JSON.

## Medidas de seguridad

- **Cabeceras** (archivo `_headers`, aplicadas por Cloudflare Pages): Content-Security-Policy restrictiva, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `Permissions-Policy` sin cámara, micrófono ni ubicación.
- **Validación de entradas:** los proyectos JSON se comprueban campo por campo; las imágenes deben estar incorporadas (no se admiten direcciones remotas) y se rechazan los SVG con contenido activo o externo.
- **Sin dependencias de terceros** en la aplicación.
- **Enlaces externos** con `noopener noreferrer`.

## Plantillas privadas

Ningún contenido privado forma parte del código ni de los archivos publicados. Una función de Cloudflare Pages (`functions/api/plantilla.js`) entrega **una sola plantilla**, desde una base D1, tras validar su código y su contraseña.

### Cómo se protege

| Dato | Almacenamiento |
| --- | --- |
| Contenido | AES-256-GCM con una clave distinta por plantilla, derivada con ECDH P-256 y HKDF |
| Código | Huella HMAC-SHA-256 para buscarlo y etiqueta cifrada para administrarlo |
| Contraseña | No se guarda; solo un verificador HMAC ligado a su plantilla |
| Clave privada y secreto de verificación | Secretos del proyecto, fuera de la base |

- La clave pública está en la base, así que agregar o actualizar plantillas no requiere secretos de descifrado ni desplegar.
- Un código inexistente, una contraseña errónea y una plantilla desactivada reciben la misma respuesta, con las mismas consultas y un tiempo mínimo común de 1 segundo.
- No existe ninguna ruta que liste códigos, organizaciones ni plantillas.
- Cada plantilla admite hasta 300.000 bytes.
- La base registra qué secreto está vigente: un despliegue que conserve uno anterior responde «no disponible» sin consultar la contraseña.

### Límites de intentos fallidos

| Alcance | Límite |
| --- | --- |
| Por dirección, sumando todos los códigos | 20 cada 15 minutos |
| Por código, equipos nuevos | 30 por hora y 150 por día |
| Total, equipos nuevos | 300 por hora y 2.000 por día |
| Equipo que ya ingresó, por plantilla | 10 cada 15 minutos |

Los accesos correctos no consumen cupo. Quien ya ingresó recibe una marca `HttpOnly` por plantilla, que le da un cupo propio pero no reemplaza la contraseña. Así, atacar una plantilla no bloquea a las demás mientras no se alcance el límite total.

### Administración

Siempre desde una terminal propia (PowerShell o Windows Terminal). Los datos sensibles se piden sin mostrarlos y nunca se aceptan como argumentos.

```powershell
node scripts/plantillas.mjs agregar --plantilla "C:\ruta\plantilla.firma"
node scripts/plantillas.mjs actualizar --plantilla "C:\ruta\plantilla.firma"
node scripts/plantillas.mjs contrasena
node scripts/plantillas.mjs desactivar
node scripts/plantillas.mjs activar
node scripts/plantillas.mjs listar
node scripts/plantillas.mjs eliminar --respaldo "C:\ruta\respaldo.json"
node scripts/plantillas.mjs restaurar --respaldo "C:\ruta\respaldo.json"
node scripts/plantillas.mjs respaldar --salida "C:\ruta\base.sql"
node scripts/plantillas.mjs desbloquear --una
```

Cada orden admite `--base <base D1>` y `--pages <proyecto>`. Para las vistas previas se agrega `--entorno preview --base <base de pruebas>`, y la herramienta impide mezclarlas con la base de producción. Las plantillas nuevas exigen contraseñas de al menos 16 caracteres.

Para crear una plantilla, diséñala en la aplicación, usa **Exportar → Exportar plantilla cifrada**, guarda la clave que se muestra una vez e incorpora el archivo con `agregar`.

- `eliminar` crea primero un respaldo cifrado, lo comprueba y pide repetir el código.
- `restaurar` deja la plantilla desactivada hasta usar `activar`. Si el secreto cambió desde el respaldo, pide una contraseña nueva.
- Subir contenido (`agregar`, `actualizar`, `restaurar`) usa una importación de D1 que puede dejar la base sin responder unos segundos, para todas las organizaciones. `respaldar` también.

### Rotación de secretos

| Orden | Cuándo | Efecto |
| --- | --- | --- |
| `rotar` | Mantenimiento programado | El secreto anterior se admite 30 días (`--dias` de 1 a 60); cada contraseña se actualiza cuando alguien ingresa |
| `emergencia` | El secreto se expuso | El acceso se corta de inmediato y cada plantilla necesita una contraseña nueva |
| `emergencia --clave-privada` | La clave privada o de recuperación se expuso | Además genera un par nuevo y vuelve a cifrar el contenido |

Después de rotar hay que volver a desplegar para que rijan los secretos nuevos. Los despliegues anteriores, que siguen accesibles en su propia dirección, quedan anulados sin borrarlos: al vencer el plazo tras `rotar`, y de inmediato tras `emergencia`. Volver a cifrar no protege las copias de la base obtenidas antes de la exposición.

Para probar en local con dos organizaciones ficticias: `npm run demo`.

**Límites de la protección:** quien conozca un código y su contraseña puede obtener esa plantilla; no hay cuentas ni revocación por persona, y el límite de intentos no vuelve segura una contraseña adivinable. Quien controle la cuenta de Cloudflare puede acceder a todas. Una plantilla abierta se puede guardar o exportar **sin cifrar**.

### Archivos `.firma`

Archivo cifrado con AES-256-GCM y PBKDF2-SHA-256 de 600.000 iteraciones, con una clave aleatoria de 140 bits. Se importa y se descifra en el navegador. Quien tenga una copia puede intentar adivinar la clave sin límite, así que no la sustituyas por una memorable.

#### Cifrar de nuevo una plantilla

Ejecuta en tu propia terminal (PowerShell o Windows Terminal):

```powershell
node scripts/recifrar.mjs --plantilla "C:\ruta\actual.firma" --salida "C:\ruta\nueva.firma"
```

El comando pide la clave actual sin mostrarla, genera una clave nueva, escribe únicamente el archivo cifrado y muestra la clave nueva una sola vez. No guarda contenido descifrado en disco, no acepta claves como argumentos y no sobrescribe archivos. Para convertir un catálogo de versiones anteriores a 1.3.0 usa `--catalogo <ruta>`.

**Límites de la protección:** quien tenga una copia del archivo puede intentar adivinar la clave sin límite de intentos, así que no sustituyas la clave generada por una memorable. No hay usuarios individuales ni revocación: cambiar la clave no protege las copias anteriores. Una plantilla ya abierta se puede guardar o exportar **sin cifrar**.

## Tecnologías

- HTML5, CSS3 y JavaScript (módulos ES), sin framework.
- Canvas 2D, Web Workers, Web Crypto API y Clipboard API.
- Codificador GIF89a y compresión LZW propios.
- Node.js 22.13 o superior para desarrollo, pruebas (`node:test`) y compilación.
- GitHub Actions para validación y Cloudflare Pages para el alojamiento.

## Arquitectura

Sitio estático con una única función de servidor para las plantillas privadas.

```
index.html              Interfaz
src/
  app.js                Editor, interacción y exportaciones
  modelo.js             Proyecto, capas, plantillas y validación
  render.js             Dibujo en Canvas y animaciones
  optimizar.js          Perfiles GIF, paleta, codificación y verificación
  gif.js                Codificador GIF de calidad original y LZW
  trabajador.js         Web Worker de codificación
  privadas.js           Cifrado e importación de archivos .firma
  institucional.js      Acceso a las plantillas privadas
  pie.js                Pie de identidad y contacto
  estilos.css           Estilos
comun/                  Cifrado compartido por la función y la administración
functions/api/          Validación y entrega de una plantilla
wrangler.toml           Enlaces a las bases D1 (reemplaza los identificadores)
esquema.sql             Tablas de la base D1
scripts/                Servidor local, compilación, administración y recifrado
tests/                  Pruebas automatizadas
_headers                Cabeceras de seguridad
_redirects              Redirecciones de rutas retiradas
docs/                   Capturas
```

Flujo: la interfaz modifica un **proyecto** (datos JSON) → `render.js` dibuja cada instante en el lienzo → la exportación recorre esos mismos fotogramas y los codifica en local.

## Instalación y ejecución

Requisitos: Git y Node.js 22.13 o superior. No hace falta `npm install`.

```bash
git clone https://github.com/JstChiguin/FirmaStudio-publico.git
cd FirmaStudio-publico
npm run dev
```

Abre http://localhost:5173. El servidor local es solo para desarrollo y no aplica las cabeceras de `_headers`.

| Comando | Resultado |
| --- | --- |
| `npm run dev` | Servidor local, sin plantillas privadas |
| `npm run demo` | Servidor local con dos plantillas ficticias |
| `npm test` | Pruebas automatizadas |
| `npm run build` | Compilación estática en `dist/` |
| `node scripts/autonomo.mjs` | Versión en un solo archivo HTML, creada en `autonomo/` |

## Pruebas

**140 de 140 pruebas aprobadas** (`npm test`). Cubren edición y GIF, pie y firma, cifrado, autenticación, aislamiento entre organizaciones, límites, administración, rotación, migración desde la versión 1.4.0, recuperación y exportación.

Las pruebas no sustituyen la comprobación visual en un cliente de correo real.

## Plan gratuito

| Recurso | Límite | Uso de FirmaStudio |
| --- | --- | --- |
| Solicitudes a funciones | 100.000 al día | Una por intento de ingreso |
| CPU por solicitud | 10 ms | Cloudflare tolera excesos esporádicos; el tamaño máximo de plantilla busca que no sean habituales |
| Consultas D1 por solicitud | 50 | Menos de 10 |
| Filas leídas / escritas en D1 | 5 millones / 100.000 al día | Holgado con los límites de intentos |
| Tamaño de la base | 500 MB | Cientos de plantillas |
| Recuperación en el tiempo de D1 | 7 días | Lo eliminado sigue recuperable ese plazo |

Un abuso masivo desde muchas direcciones puede agotar el límite diario de solicitudes y dejar sin acceso privado hasta el día siguiente. Con el proyecto configurado como *fail open*, la edición sigue disponible.

## Desplegar una copia propia

Se necesita una cuenta de Cloudflare; el plan gratuito es suficiente. Los identificadores de `wrangler.toml` son marcadores que debes reemplazar.

1. Crea un proyecto de Cloudflare Pages llamado `firmastudio`, con comando `npm run build` y salida `dist`.
2. Crea dos bases D1: `firmastudio-institucional` para producción (la herramienta exige ese nombre) y `firmastudio-pruebas` para las vistas previas.
3. Escribe el identificador de cada base en `wrangler.toml`.
4. Prepara la base y los secretos desde tu propia terminal: `npx wrangler@4 login` y `node scripts/plantillas.mjs iniciar`.
5. Guarda en un gestor de contraseñas el código de administración y la clave de recuperación que se muestran una sola vez.
6. Despliega y agrega tus plantillas con `node scripts/plantillas.mjs agregar`.

- `wrangler.toml` enlaza una base en producción y otra distinta, solo con datos ficticios, en las vistas previas.
- Los secretos se definen por separado en cada entorno.
- Mantén Web Analytics desactivado si no lo necesitas.

## Autoría

Desarrollado por **Chiguin** · https://chiguin.com · contacto@chiguin.com

© 2026 Chiguin. Todos los derechos reservados.
