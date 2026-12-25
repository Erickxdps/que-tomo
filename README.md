# ¿Qué tomo?

Cómo llegar en La Paz y El Alto en minibús, micro, trufi, PumaKatari y teleférico: cuánto tarda, cuánto cuesta, cuánto se
camina y cuánto se sube. Si hay un bloqueo, busca otro camino. Todo se calcula en el celular de quien pregunta.

**Pruébalo: <https://erickxdps.github.io/que-tomo/>.** Ahí un bloqueo solo cambia tus viajes; para compartirlo hace falta el servidor.

**TypeScript 7 · Node.js 24 · React 19 · Fastify 5 · PostgreSQL 16 · Web Workers · Canvas · Server-Sent Events · Docker.** El motor
que arma los viajes está escrito desde cero, sin librerías.

<p>
  <img src="docs/capturas/viaje.jpg" alt="En el celular: de Ciudad Satélite a Cota Cota, con el viaje en el mapa y visto de costado" height="520">
  <img src="docs/capturas/bloqueo.jpg" alt="En la computadora, de noche: un bloqueo confirmado y el viaje que lo esquiva" height="520">
</p>

## El problema que resuelve

Un buscador de viajes común compara el tiempo y nada más. En La Paz eso no alcanza:

- Cambiar de minibús se paga entero otra vez, cambiar de línea de teleférico cuesta Bs 2 y cambiar de PumaKatari, 80 centavos.
- Entre El Alto y la zona Sur hay 800 metros de altura. Ocho cuadras de bajada no son ocho cuadras de subida.
- Los minibuses no tienen horario, y cualquier día hay un bloqueo.

Por eso compara cuatro cosas a la vez (tiempo, pasaje, caminata y cambios) y muestra las pocas maneras de llegar que valen la
pena, no una sola. Cada una se ve en el mapa y también de costado, con la altura de cada minuto.

## Cómo funciona

```mermaid
flowchart LR
  A["OpenStreetMap<br>calles, líneas, lugares"] --> D
  B["SRTM<br>alturas"] --> D
  D["datos/<br>arma la ciudad"] --> J["ciudad.json<br>650 KB comprimido"]
  J --> M
  subgraph Celular
    M["motor/<br>en un Web Worker"] --> W["web/<br>mapa y perfil"]
  end
  J --> S
  S["api/<br>Fastify"] <--> P[("PostgreSQL")]
  S <-- "bloqueos al instante" --> W
```

1. **Armar la ciudad.** Las líneas de OpenStreetMap vienen en pedazos, al revés o por la calzada contraria. Un programa las
   ordena y las hace pasar por calles donde un vehículo sí puede andar.
2. **Buscar los viajes.** El motor recorre todas las líneas por rondas: qué se alcanza con un vehículo, con dos, hasta cuatro. En cada
   parada guarda todas las maneras de llegar que no son peores que otra en todo. Tarda unas 10 milésimas de segundo.
3. **Compartir los bloqueos.** Quien ve uno lo marca. Cuando otra persona lo confirma, los viajes de todos lo esquivan.

## Cómo sé que está bien

- **Contra otro programa.** Escribí una segunda búsqueda, lenta y simple, que prueba todas las combinaciones. En 7.500 consultas
  al azar sobre ciudades inventadas y 180 sobre recortes de la ciudad real, las dos dan lo mismo. Para responder antes, la página
  perdona 90 segundos a pie; otra prueba vigila que nunca pierda más que eso.
- **Contra viajes publicados.** El tiempo se compara con los pocos viajes que midió la prensa:

  | Viaje | Aquí | Publicado |
  |---|---|---|
  | Ceja a Pérez Velasco | 20 min | 20 min |
  | Ventilla a Ceja | 45 min | 45 min |
  | Camacho a Chasquipampa | 66 min | 66 a 67 min |
  | San Pedro a San Miguel | 40 min | 55 min, en hora pico |
  | Plaza Isabel La Católica a Cota Cota | 43 min | 30 a 40 min |
  | Aeropuerto a Obelisco | 32 min | 40 a 60 min |

  Los tres primeros coinciden porque con ellos ajusté las velocidades. Los que de verdad prueban algo son los otros tres, y ahí
  se ve el límite: no sabe de trancaderas.
- **Rompiendo recorridos sanos.** Tomé los 38 que venían enteros, mezclé sus calles y di vuelta la mitad: los 190 intentos
  volvieron a quedar iguales. Borrando además el 10 % de las calles se arman 187 de 190, y solo el 0,1 % de los metros pasa por
  donde no era.
- **Rompiendo el programa.** Cambié el código en más de 300 lugares, uno por vez, para ver si alguna prueba se daba cuenta. Los
  cambios que se escaparon pidieron pruebas nuevas, y uno mostró un error de verdad: los recorridos perdían hasta 40 metros en
  las puntas.

## Cómo se corre

Hace falta Node.js 24. La ciudad ya viene armada en el repositorio.

```bash
npm ci
npm run desarrollo -w web     # la página, en http://localhost:5199
```

Con el servidor y los bloqueos compartidos hace falta también PostgreSQL 16. La base vive dentro de la carpeta y no toca la del
sistema:

```bash
npm run armar -w web
npm run base -w api
CLAVE_CELULARES=$(openssl rand -hex 32) npm run inicio -w api     # http://localhost:3000
```

| Orden | Para qué |
|---|---|
| `npm run prueba` | Todas las pruebas. Las de la API usan su propia base y la borran |
| `npm run tipos`, `npm run revisar` | Revisar tipos y estilo |
| `npm run bajar`, `npm run ciudad` | Bajar los datos de nuevo (70 MB) y rehacer la ciudad |
| `npm run suelta -w web` | Armar la página para un lugar que solo guarda archivos, sin servidor |

También hay `Dockerfile` y `compose.yml`: copia `.env.ejemplo` a `.env`, completa las dos claves, arma la página y corre
`docker compose up --build`.

## Qué hay para mirar

| Tema | Qué hay | Dónde |
|---|---|---|
| Algoritmos | Búsqueda por rondas con cuatro criterios, cotas para no explorar de más y Dijkstra con pendiente | [`motor/src/rondas.ts`](motor/src/rondas.ts), [`cotas.ts`](motor/src/cotas.ts), [`caminar.ts`](motor/src/caminar.ts) |
| Pruebas | Un oráculo que prueba todas las combinaciones y ciudades al azar con semilla | [`motor/pruebas/oraculo.ts`](motor/pruebas/oraculo.ts) |
| Datos sucios | Recorridos rotos que se rearman y se siguen por calles reales con el algoritmo de Viterbi | [`datos/src/rearmar.ts`](datos/src/rearmar.ts), [`seguir.ts`](datos/src/seguir.ts) |
| SQL | El estado de un bloqueo no se guarda: lo calcula una vista contando votos | [`api/migraciones/001_bloqueos.sql`](api/migraciones/001_bloqueos.sql) |
| Tiempo real | `LISTEN/NOTIFY` de PostgreSQL y Server-Sent Events, con varios servidores a la vez | [`api/src/vigia.ts`](api/src/vigia.ts), [`flujo.ts`](api/src/flujo.ts) |
| Privacidad | Sin cuentas. Del celular se guarda un resumen con clave, y se borra 30 días después de que el bloqueo termina | [`api/src/celular.ts`](api/src/celular.ts), [`limpieza.ts`](api/src/limpieza.ts) |
| Trampas | De una misma conexión cuentan dos celulares por bloqueo, sin guardar la IP: un programa solo no levanta lo que avisan los vecinos | [`api/src/votantes.ts`](api/src/votantes.ts) |
| Rendimiento | Las cuentas van en un hilo aparte y el mapa de 69.000 cuadras se dibuja una vez y se guarda | [`web/src/motor/obrero.ts`](web/src/motor/obrero.ts), [`web/src/mapa/fondo.ts`](web/src/mapa/fondo.ts) |

Para recorrer el código: [docs/GUIA_CODIGO.md](docs/GUIA_CODIGO.md). Lo que cada parte le promete a las demás:
[docs/CONTRATO.md](docs/CONTRATO.md). De dónde sale cada número: [docs/FUENTES.md](docs/FUENTES.md).

## Límites

- **Faltan líneas.** Conoce 79; la alcaldía contó 619 rutas en 2025, solo en La Paz. Están las que alguien dibujó en OpenStreetMap.
  Las de la alcaldía se pueden ver, pero no tienen licencia para publicarlas.
- De 36 líneas solo está dibujado un sentido. El otro no se inventa.
- Un minibús para donde se lo piden, así que sus paradas son una suposición: esquinas, y a media cuadra donde no las hay.
- El tiempo no cuenta las trancaderas.
- Nadie publicó cuánto se cobra en 2026 de El Alto a La Paz en minibús. Usa Bs 3,50 y lo dice.
- Sin cuentas, una persona sola puede confirmar un bloqueo falso con dos celulares. No puede sostenerlo: lo levantan los votos de tres
  vecinos, o el tiempo.

## Licencias

El código tiene licencia [MIT](LICENSE). Los datos tienen la suya.

El mapa es de los [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), con licencia
[ODbL](https://opendatacommons.org/licenses/odbl/1-0/): `web/publico/ciudad.json` se puede volver a usar con esa misma licencia. Las
alturas son SRTM, cortesía del U.S. Geological Survey, desde [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). La letra es
[Archivo](https://github.com/Omnibus-Type/Archivo), con licencia OFL. Este proyecto no representa a ninguna institución ni empresa de
transporte.

## In English

**¿Qué tomo?** ("Which one do I take?") is a journey planner for La Paz and El Alto, Bolivia, where minibuses have no timetable, a
transfer means paying again and any street can be blocked by a protest. It compares time, fare, walking and number of vehicles at
once and shows the few options worth taking, on a map and as an elevation profile.

The routing engine is written from scratch in TypeScript: a round-based multicriteria search in the spirit of RAPTOR, with Pareto
fronts, lower bounds and slope-aware walking. It runs in a Web Worker on the user's phone, in about 10 ms per query, and it matches a
brute-force oracle on 7,680 random queries. [Live demo](https://erickxdps.github.io/que-tomo/). The transit network is built from raw OpenStreetMap relations, which are reassembled and
map-matched to drivable streets. A Fastify and PostgreSQL service lets people report and confirm road blocks, pushed live with
Server-Sent Events.
