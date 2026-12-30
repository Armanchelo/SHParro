# Plan: altimetría

Herramienta nueva para triangular un levantamiento respetando guarniciones y otros quiebres casi verticales, y sacar curvas de nivel que no brinquen de la banqueta al arroyo.

**Estado:** las cinco fases están hechas, en la rama `altimetry` con un commit por fase. Falta comparar con CivilCAD y probar las sugerencias con otro levantamiento real. Solo toca SHParro.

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

## Fase 3: sugerir líneas (lista, falta otro levantamiento real)

`suggest.js` une los pares arriba/abajo sin usar el orden de los puntos.

- **Dirección:** sale de hacia dónde caen los puntos de abajo, promediado con los pares cercanos porque uno solo engaña, y se afina con la dirección que más se repite alrededor.
- **Unión:** cada par elige su mejor vecino hacia cada lado y solo se unen si se eligen mutuamente. Pesan el desvío lateral y que ambos caigan al mismo lado. No une huecos de más del doble de lo usual ni donde dos uniones se cruzan.
- **Ante la duda, corta:** una línea corta se continúa a mano; una mal unida habría que borrarla.
- **En pantalla:** van punteadas y no cambian la superficie. Se aceptan o descartan una por una; lo descartado se guarda en `dismissed` y no regresa. Si sigue a una línea ya dibujada, la alarga.

| Prueba | Resultado |
|---|---|
| Levantamiento real, 100 órdenes al azar | Las mismas 4 guarniciones dibujadas a mano, sin tramos de más ni de menos |
| Calles rectas inventadas, 400 casos | Todos los tramos y ninguna unión mala |
| Cruce con la vuelta de las esquinas medida, 200 casos | 73 % de los tramos; 3 uniones malas en total |
| Cruce sin medir las esquinas, 200 casos | 96 % de los tramos; 57 uniones de un lado al otro del cruce |

El levantamiento real no trae un cruce confirmado y es de una sola forma de levantar: hace falta otro.

## Fase 4: mapa base (lista)

`basemap.js` dibuja las teselas en un canvas detrás del plano. Los mapas son los de ArMAPS, ahora en `core/basemaps.js`.

- **Apagado al abrir:** no pide nada hasta encender «Mapa». La zona se pregunta la primera vez, se guarda en el trabajo y se corrige en «Datos», igual que la imagen y la opacidad.
- **Encaje:** cada tesela se acomoda por tres de sus esquinas pasadas a UTM; el error es menor a 5 mm.
- **Datum:** no se pide. Entre ITRF y WGS84 la diferencia no se nota junto al corrimiento de la imagen. En NAD27 saldría unos 200 m corrido y la conversión solo existe en línea, punto por punto, así que el diálogo dice que no sirve.
- **Sin imagen de cerca** (zonas rurales): se amplía la de menor acercamiento. Avisa solo si no hay nada que mostrar.
- **Privacidad:** el proveedor recibe qué lugar se está viendo, no los puntos. El diálogo lo dice. Para probar se usan lugares públicos, nunca un levantamiento real.
- **Comprobado:** en las zonas 12, 13 y 14 coincide a menos de 1 mm con otra fórmula de conversión (serie de Krüger). A la vista, puntos en el Ángel (zona 14) y la Minerva (13) caen a unos metros del centro del monumento, y no hay giro ni separación entre teselas. En la zona 12 falta verlo sobre un punto conocido.

## Fase 5: vista 3D como sólido (lista)

`solid.js` cierra la superficie con costados y base, y la dibuja en WebGL 2.

- **Sin three.js:** es una sola malla con líneas y no justifica una librería. `plan-3d-view.md` sí la necesita, por su lector de GLB.
- **Botón «3D»** junto a los de vista. Las herramientas de dibujo se esconden; elegir algo en «Datos» regresa a la planta.
- **Exageración vertical:** empieza en la que hace ver el desnivel como un 12 % del ancho (30× en el levantamiento de prueba), va de 1× a 100× y siempre está rotulada. Los datos conservan sus metros.
- **Movimiento:** gira y acerca respecto al terreno bajo el cursor; así de cerca no se pierde de vista. En horizontal, lo cercano sigue al cursor o al dedo. En vertical, bajar el mouse muestra más desde arriba y con el dedo es al revés: así lo prefiere el dueño.
- **Comprobado:** el sólido de la calle sintética cierra sin huecos y su volumen coincide con la suma de prismas; un pico de 1.5 m salta a la vista; con 3,000 puntos carga en 0.1 s y se mueve a unos 60 cuadros por segundo en computadora. El dueño la probó en su teléfono y gira bien.
- **Límite conocido:** muy de cerca, alguna línea pegada al costado exterior se desvanece a medio tramo. Es solo del dibujo.

**Independencia:** el mapa base y la vista 3D no se combinan ni se necesitan. Cada uno tiene su botón, y el mapa no se pega sobre el sólido.

## Fuera de este plan

- Volúmenes, perfiles y secciones.
- Muros exactamente verticales con dos elevaciones en la misma coordenada: se separan 1 cm.
- Códigos de campo.

## En cada fase

- Pruebas unitarias con datos sintéticos. El repo es público: los levantamientos reales se quedan en `docs/private/`.
- Revisión a 1280 y 390 px en claro y oscuro, y `docs/regression-checklist.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
