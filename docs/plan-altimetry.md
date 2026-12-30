# Plan: altimetría

Herramienta nueva para triangular un levantamiento respetando guarniciones y otros quiebres casi verticales, y sacar curvas de nivel que no brinquen de la banqueta al arroyo.

**Estado:** aprobado y en curso, en la rama `altimetry` con un commit por fase. Fases 1 y 2 terminadas; faltan la 3, la 4 y la 5, que no dependen entre sí. Solo toca SHParro.

| Fase | Resultado | Tamaño |
|---|---|---|
| 1 | Abrir puntos, dibujar líneas de quiebre y triangular | Grande |
| 2 | Curvas de nivel y salida a DXF | Media |
| 3 | Sugerir las líneas | Media |
| 4 | Mapa base de fondo | Media |
| 5 | Vista 3D como sólido | Media |

## El problema

- La triangulación de Delaunay solo ve la planta: une puntos cercanos sin saber que entre ellos hay una guarnición.
- Los puntos de arriba y abajo quedan muy juntos (a unos 5 cm) y muy separados de los siguientes a lo largo de la guarnición (de 25 a 75 m en el levantamiento de prueba). Los triángulos atraviesan la guarnición y las curvas salen en sierra.
- Por la posición del bastón, algunos puntos de abajo quedan en planta del lado contrario de la guarnición. Entonces las líneas de arriba y abajo se cruzan y no se pueden usar ambas como quiebre.

## Prueba con un levantamiento real

191 puntos en secciones y en zigzag, sin códigos de línea. Se probó fuera del repo, con un script desechable:

| Comprobación | Resultado |
|---|---|
| Pares arriba/abajo reconocidos (a 30 cm o menos, con 5 cm o más de desnivel) | 33 |
| Guarniciones formadas al unir las secciones | 4 continuas |
| Pares con el punto de abajo del lado contrario o casi encimado | 5; corregirlos los mueve de 2 a 10 cm en planta |
| Triángulos que atraviesan una guarnición, con Delaunay simple | 89 de 370 |
| Triángulos que atraviesan una guarnición, con líneas de quiebre | 0 de 370 |

El dueño confirmó que esas 4 líneas son guarniciones reales. No se ha comparado con CivilCAD.

**No es la regla:** ir por secciones y en zigzag es solo la forma de ese levantamiento. El orden y el acomodo de los puntos cambian según el proyecto y quien levanta, así que nada debe depender de ellos. La fase 1 no los usa: los pares salen de la cercanía y el desnivel, y las líneas las dibuja el usuario.

## Decisiones

Propuestas; corrige las que no te sirvan.

| Tema | Propuesta |
|---|---|
| Dónde vive | Herramienta nueva, "Altimetría", en `tools/altimetry/`. Replanteo y el plan CAD son solo planimétricos |
| Líneas de quiebre | Las dibujas tú sobre los puntos de arriba; la de abajo se genera sola con los pares. Sin códigos de campo |
| Triangulación | Delaunay restringida, con Delaunator, Constrainautor y robust-predicates, incluidas en `vendor/` con sus licencias (ISC, ISC y Unlicense) |
| Puntos medidos | La tabla original nunca cambia. Si un punto se mueve para la superficie, se muestra cuál y cuánto |
| Planos para entregar | Siguen en CivilCAD |
| Pantalla | El dibujo es lo principal: todo cambio de interfaz debe darle la mayor área posible, en computadora y teléfono, sin que los demás controles pierdan comodidad (tamaño para tocar, nombres claros y lo frecuente a la mano). El plano llena la ventana; líneas, curvas, orilla y puntos van en el panel «Datos», que se abre y cierra |

## Fase 1: puntos, líneas y triángulos (lista)

`survey.js` lee puntos y reconoce pares y elevaciones raras, `surface.js` triangula, `scene.js` dibuja y `main.js` lleva la pantalla. El plano interactivo de Replanteo pasó a `core/plan.js` y lo usan las dos herramientas. Pruebas en `tests/altimetry.test.mjs`, con una calle sintética.

- **Punto de abajo del lado contrario:** se pone a 1 cm de la línea, del lado de la mayoría, y se informa cuánto se movió. La tabla original no cambia.
- **Punto sin par en una guarnición:** ahí se cierra a cero, y la ficha de la línea lo avisa. Para otra altura haría falta teclearla.
- **Límite dibujado:** cede ante las líneas de quiebre; si se cruzan, la orilla queda en los triángulos más cercanos.
- **Lado máximo:** solo recorta desde la orilla, nunca por dentro ni a través de una línea.
- **Elevación rara:** queda fuera de la de sus 8 vecinos por más de 1 m y más de lo que varían entre ellos.
- **Abrir otro archivo** reemplaza el trabajo, con aviso y deshacer. No junta dos archivos.

## Fase 2: curvas y DXF (lista)

`contours.js` traza las curvas y `dxf.js` arma el archivo; los dos tienen pruebas con un plano inclinado, una cima, una cresta y la calle sintética.

- **Curvas:** intervalo a elegir (0.25 m al inicio) y maestras cada cinco, sin suavizar. Los tramos se unen por el lado que comparten los triángulos, no por cercanía. En una guarnición quedan casi encimadas; es correcto.
- **Vértice justo en el nivel:** cuenta como arriba, así ninguna curva se duplica ni se corta.
- **DXF:** R12 en texto, X = este y Y = norte. Capas `CVL_PUNTO`, `ALT_NOMBRES`, `ALT_QUIEBRES`, `CVL_TRI` (`3DFACE`), `CVL_CURV_D` y `CVL_CURV_G`.
- **Puntos en el DXF:** van donde se midieron, sin los excluidos. Los de abajo que se acomodaron no coinciden con su triángulo: si se vuelve a triangular en CivilCAD solo con los puntos, el problema regresa.
- **AutoCAD 2026:** abre el DXF del levantamiento real con 0 errores en su revisión (`AUDIT`), y coinciden la cantidad de objetos por capa y las elevaciones de las curvas.

- **CivilCAD:** las capas `CVL_` son las suyas de fábrica (`CAPTRIT`, `CAPPTT`, `CAPCURVD` y `CAPCURVG`). Su manual acepta triangulaciones de otros programas si son `3DFACE` y están en la capa de `CAPTRIT`.

Falta generar curvas en CivilCAD con esta triangulación y comparar, y rotular las curvas en el DXF.

## Fase 3: sugerir líneas

- **Sin suponer cómo se levantó:** debe servir por secciones, siguiendo cada guarnición o en desorden. Usa la posición de los pares, su desnivel y hacia qué lado cae el de abajo; el orden de los puntos es, cuando mucho, una pista.
- **Siempre como sugerencia:** se dibujan punteadas y se aceptan o borran una por una. En cruces, retornos y puntas de camellón es donde más puede fallar.

**Lista cuando:** en el levantamiento real propone las líneas del tramo recto y no une a través de los cruces, y da lo mismo con los puntos en otro orden. Hace falta otro levantamiento real, tomado de otra forma.

## Fase 4: mapa base

Un mapa o imagen satelital detrás del plano, para ubicarse y reconocer guarniciones, camellones y cruces al dibujar las líneas.

- **Botón «Mapa»** en la barra del plano, junto a Triángulos y Curvas. Apagado al inicio; mientras está apagado no descarga nada.
- **Zona y datum:** Altimetría hoy no los pide. Se preguntan al encender el mapa por primera vez y se guardan en el trabajo. Con coordenadas locales no hay mapa, y el botón lo dice.
- **Encaje:** las teselas vienen en Web Mercator y el plano está en UTM, así que cada una se transforma con sus esquinas (`core/geodesy.js`). Solo encimarlas las dejaría giradas y fuera de escala.
- **Legibilidad:** opacidad ajustable, y triángulos, líneas y nombres con contraste suficiente sobre la imagen.
- **Solo referencia:** la imagen puede estar corrida varios metros. No se dibuja pegado a ella, no cambia elevaciones y no va en el DXF.
- **Servicio:** los mapas base que ya usa ArMAPS, con su atribución. Sin internet, el plano sigue funcionando y el botón avisa.

**Lista cuando:** puntos de coordenadas conocidas caen en su lugar en las zonas 12, 13 y 14, sin giro ni separación al acercar; y apagado no hace ninguna petición.

## Fase 5: vista 3D como sólido

La superficie como un bloque de terreno que se gira, para revisar de un vistazo guarniciones, picos y elevaciones mal capturadas.

- **Botón «3D»** que cambia el plano por la vista 3D. Las líneas se siguen dibujando en planta.
- **Sólido:** los mismos triángulos, con costados y base plana por debajo del punto más bajo. Lo que quede fuera del límite no aparece.
- **Movimiento:** girar, acercar y desplazar con mouse, dedos y teclado; botones para vista desde arriba y restablecer.
- **Exageración vertical:** ajustable y siempre rotulada (`V n×`). En el levantamiento de prueba hay unos 2 m de desnivel en cientos de metros: sin exagerar se vería plano.
- **Encima del sólido:** líneas de quiebre y curvas de nivel, cada una con su interruptor.
- **Técnica:** WebGL. Por decidir si con three.js, que se compartiría con `plan-3d-view.md`; ese plan es otra cosa, trata modelos de Google Earth.

**Lista cuando:** el sólido de la calle sintética cierra sin huecos, su guarnición se distingue, un pico provocado salta a la vista, y se mueve con fluidez en el teléfono.

**Independencia:** el mapa base y la vista 3D no se combinan ni se necesitan. Cada uno tiene su botón, y el mapa no se pega sobre el sólido.

## Fuera de este plan

- Volúmenes, perfiles y secciones.
- Muros exactamente verticales con dos elevaciones en la misma coordenada: se separan 1 cm.
- Códigos de campo.

## En cada fase

- Pruebas unitarias con datos sintéticos. El repo es público: los levantamientos reales se quedan en `docs/private/`.
- Revisión a 1280 y 390 px en claro y oscuro, y `docs/regression-checklist.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
