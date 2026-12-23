# Plan: Vista 3D

**Estado:** propuesta, sin aprobar. No hay código todavía. Va después del paso 3 de `plan-replanteo.md`.

## Para qué

Recorrer en 3D un lugar antes de visitarlo y, más adelante, usarlo como referencia para crear paisajes. Es de uso personal, no comercial.

## Decisiones

- **Modelos:** los de Google Earth, descargados con ALEPH (`C:\python\2026\ALEPH`, licencia MIT). ALEPH se usa tal cual, por su línea de comandos y sin copiar su código, para poder actualizarlo aparte.
- **Riesgo aceptado por el dueño:** la descarga va contra los términos de Google y usa accesos no documentados, así que puede dejar de funcionar o bloquearse. Lo ya descargado se sigue viendo.
- **Los modelos son privados:** no entran a git (el repo es público) ni se publican, tampoco los paisajes derivados de ellos.
- **No es para medir:** no se usa en Replanteo ni en planos.

## Lo que ya resuelve ALEPH

Dibujar el área, estimar el tamaño, descargar, reanudar y ver el modelo sobre un mapa. No se vuelve a hacer. Vista 3D agrega recorrer el lugar a pie, abrirlo desde el teléfono y poner encima datos propios.

El archivo `mesh.glb` va en metros (x este, y arriba, z sur) desde el centro del área. En `asset.extras` trae latitud y longitud del centro, altura base y radio de la esfera, así que se puede ubicar en el mapa. Google usa una esfera y la altura es aproximada.

## Fase 1: visor

Herramienta nueva `tools/vista-3d/`, solo en el navegador.

- **Abrir** un `mesh.glb` desde el disco, con botón o arrastrándolo. No se sube a ningún lado.
- **Vista aérea:** girar, acercar y desplazar, con mouse y con dedos.
- **A pie:** tocas un punto del suelo y quedas a 1.70 m de altura. Se avanza con el teclado, o con botones en el teléfono, siguiendo el terreno.
- **Orientación:** norte, y coordenadas y altura aproximada del punto señalado.
- **Archivos grandes:** muestra el tamaño y avisa antes de abrir los de más de 250 MB, porque pueden cerrar la pestaña.
- **Técnica:** three.js y su lector de GLB, incluidos en `vendor/` y cargados solo aquí. Se libera la memoria al cambiar de modelo.

**Lista cuando:** abre un modelo real de ALEPH, el norte y las coordenadas coinciden con el mapa, se recorre a pie sin atravesar el suelo y funciona a 1280 y 390 px.

## Fase 2: descargar y guardar desde JARVIS

Para elegir el área y abrir el modelo también desde el teléfono. Toca los dos repos.

- **Elegir el área** en un mapa Leaflet, con el nivel de detalle. Antes de descargar muestra la estimación y pide confirmar.
- **Descarga:** JARVIS ejecuta ALEPH en segundo plano, una captura a la vez, con avance y botón para detener. Si se corta, se reanuda.
- **Límites:** superficie máxima, nivel máximo y espacio total en disco. Los valores se fijan midiendo dos o tres capturas reales.
- **Lista de lugares:** nombre, fecha y tamaño; abrir y borrar.
- **Datos móviles:** siempre se ve el tamaño antes de abrir. Para el teléfono se sugiere un detalle menor.
- **Seguridad:** el área y las opciones se validan en el servidor y se pasan a ALEPH como lista de argumentos, nunca como texto de consola.
- **Instalación en el servidor:** ALEPH en su propio entorno de Python. Los comandos se le entregan al dueño. Falta comprobar que funcione con el Python 3.15 del servidor.

**Lista cuando:** se dibuja un área, se descarga, se reanuda tras cortarla a la mitad y se abre desde otro dispositivo; un área demasiado grande se rechaza.

## Fase 3: datos propios encima (opcional)

KMZ/KML y puntos de Replanteo sobre el modelo, solo como referencia visual.

## Paisajes nuevos

No necesita herramienta propia para empezar: Blender abre `mesh.glb` directamente. La malla trae árboles y edificios fundidos con el suelo. Si se necesita un terreno limpio para esculpir, conviene agregar una exportación del relieve de INEGI como mapa de alturas; se decide después de probar en Blender.

## Fuera de alcance

Editar la malla, medir volúmenes, Street View y publicar modelos.
