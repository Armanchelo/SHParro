# Formato de variables y elementos

Lo que una herramienta guarda en JARVIS para usarlo en otra. Hoy son las variables (`/api/variables`); Proyectos usará el mismo formato. El código está en `assets/js/core/variables.js`; en JARVIS, en la sección «Variables» de `api/app.py`.

```json
{
  "id": "var-…", "project": null, "type": "points", "schema": 1, "name": "Lote 4", "revision": 2,
  "created": "…", "updated": "…", "expires": null, "deleted": null,
  "system": { "kind": "utm", "zone": 13, "datum": "itrf2008", "epoch": 2010 },
  "geometry": null,
  "data": {},
  "origin": { "tool": "tran-all", "params": { "zona": 13 } },
  "device": "PC con Windows",
  "original": null
}
```

- `project`: id de un proyecto de Notas de campo, o `null` si es general.
- `expires`: solo en las Recientes, que duran 7 días. Guardarla, corregirla o usarla le quita el vencimiento.
- `deleted`: está en la papelera desde esa fecha.
- `revision`: sube con cada cambio. Un cambio dice sobre cuál se hizo; si otro equipo ganó, JARVIS contesta 412 y no escribe nada. Las versiones anteriores quedan en `variables_versiones`.
- `original`: si alguien la corrigió a mano, el `data` y el `system` que tenía antes.
- `system.kind`: `utm`, `geographic` o `local`. `datum` es una clave de `DATUMS` (`core/geodesy.js`). `epoch: null` es desconocida.
- Un campo que una versión no conoce se conserva al guardar.

## Tipos

| `type` | `data` |
|---|---|
| `points` | `points`: de 1 a 5,000 |
| `number` | `value`, `unit`, `quantity` (`orthometric` o `ellipsoidal` si es una altura) y `about`, que dice qué es |
| `figure` | Trazo de ArMAPS: `shape` (`line`, `polygon` o `axis`), `points` (sus vértices), `measures` (`name`, `value`, `unit`, sin redondear) y `about` |
| `sheet` | Carta 1:10,000: `key`, `resolution`, `model` (`S` o `T`) y `about`. El archivo no se guarda |
| `surface` | `job`: el trabajo de Altimetría (puntos, quiebres y orilla) para volver a calcularla, y `about` |

Un punto:

```json
{
  "id": "V-3", "name": "V-3", "n": 3170000.25, "e": 400200.5,
  "heights": [{ "value": 1500.75, "type": "orthometric", "reference": "CEM 30 m" }],
  "source": { "method": "calculated" }
}
```

- Con sistema geográfico lleva `lat` y `lon` en vez de `n` y `e`. Los valores van completos, sin redondear.
- `id` es el nombre, con `#2` si se repite: al volver a calcular la lista, cada punto conserva el suyo.
- `heights[].type: null` es «sin tipo»: se ve, pero no se usa para calcular.
- Ya dentro de un trabajo, el punto lleva `from`: variable, punto, revisión y coordenadas que tenía. Así se nota si el original cambia.

## Qué sirve en cada campo

Lo decide `fits(variable, need)`, igual para el botón de la herramienta y para el panel:

- Otro tipo de dato, coordenadas locales contra UTM o una zona que la herramienta no maneja: no entra, y dice por qué.
- Mismo datum en otra zona o en latitud y longitud: se convierte sola y lo dice. A más de 3.5° del meridiano central de la zona no entra, porque la conversión ya pierde más de un milímetro.
- Otro datum: se transforma con INEGI, solo entre NAD27, ITRF92 e ITRF2008. El resultado queda como otra variable, con `origin.from` y `origin.revision` del original, y se reutiliza mientras el original no cambie.
- Una figura o una superficie entra como lista de puntos donde se piden puntos (`asList`). Una estación RGNA ya es una lista de un punto.
- Una altura solo entra donde se pide su tipo. Si no tiene, se pregunta una vez y queda en la variable.
- Un trabajo vacío toma el sistema de la variable.
