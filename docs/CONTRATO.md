# Contrato entre las partes

Lo que cada parte promete a las demás. Los tipos están en `motor/src/tipos.ts`; si algo cambia aquí, cambia allá.

- `datos/` convierte OpenStreetMap y las alturas en un solo archivo, `ciudad.json`.
- `motor/` abre ese archivo y arma viajes. No usa librerías ni nada de Node: corre igual en el servidor y en el celular.
- `api/` ofrece el motor por HTTP y guarda en PostgreSQL los bloqueos que avisa la gente.
- `web/` es la página. Usa el motor en el propio celular; de la API solo necesita los bloqueos.

Identificadores y textos en español, sin tildes ni eñes en los identificadores. Todo en TypeScript que Node 24 ejecuta
directo: solo sintaxis que se puede borrar (sin `enum`, sin `namespace`, sin propiedades en el constructor) y las
importaciones con `.ts`. Pruebas con `node:test` y `node:assert/strict`.

## Motor

`planear(ciudad, consulta): Viaje[]`, ordenados del más rápido al más lento. Lista vacía si no se puede llegar.

### Caminar

- Dijkstra sobre `Calles`, con `ida` como costo, multiplicado por `consulta.paso` (1 si falta).
- El origen y el destino se enganchan al punto más cercano de la cuadra más cercana, no a la esquina. Lo que falta desde
  el punto tocado hasta la calle se camina en línea recta.
- A pie hasta el primer vehículo y desde el último: 25 minutos como mucho. Entre vehículos: 8 minutos.
- Ir caminando todo el camino también es un viaje, si toma 45 minutos o menos.
- Si se toca a más de 2 km de toda calle (25 minutos en línea recta), no se ofrece nada.

### Vehículos: rondas

Es la idea de RAPTOR con varios criterios. En la ronda k se sabe cómo llegar a cada parada usando k vehículos. De una ronda a
la siguiente se recorre cada recorrido una vez, en orden, subiendo donde convenga y bajando en cada parada. Hasta cuatro
vehículos.

En cada parada se guarda un **frente**: las maneras de llegar que no son peores que otra en todo. Se comparan segundos,
centavos y segundos a pie; el número de vehículos es la ronda. Una manera A elimina a B si no es peor en nada, con un cuidado:
si B viene de un sistema con transbordo barato y A no, A tiene que ganarle también con ese descuento restado.

- Solo en el destino, `holgura` (90 s por defecto) hace que un viaje elimine a otro aunque camine hasta 90 s más. Así no
  se ofrecen viajes casi iguales. En las paradas no se perdona nada, porque se sumaría una holgura por vehículo: en todo
  el viaje nunca se pierden más de 90 s. Con `holgura: 0` el frente es exacto; así se compara con el oráculo en las pruebas.

Tiempos y pasajes:

- La espera es la mitad de `cada`. Los minibuses no tienen horario, así que no hay a qué hora «sale el siguiente».
- Se paga al subir `tarifa.centavos`. Si el vehículo anterior era del mismo sistema (misma `tarifa`) y se caminó 5 minutos
  o menos entre los dos, se paga `transbordo`.
- Si la tarifa tiene `zonas`, el tramo cuesta `zonas[zona donde se sube][zona donde se baja]`: lo que encarece el pasaje es
  pasar la curva de Holguín o cruzar entre El Alto y La Paz, no los kilómetros. `zonas` y `transbordo` no van juntos.
- Con `consulta.momento`, solo se sube si a esa hora el recorrido funciona. Si abre dentro de la primera hora desde que se
  sale, se espera a que abra y esa espera se cuenta; si abre más tarde, ese recorrido no se ofrece.
- Hay cuatro tipos de día: hábil, sábado, domingo y feriado. `momentoEnLaPaz(fecha)` dice cuál es: conoce los feriados
  nacionales y el de La Paz, y pasa al lunes el que cae en domingo. No conoce los que un decreto agrega por un solo año.

### Bloqueos

Un bloqueo es un círculo. Un vehículo con ruedas no puede pasar entre dos paradas si el trazo entre ellas entra al círculo: hay
que bajarse antes, cruzar a pie y subir a otro. El teleférico no se entera. A pie se cruza sin problema.

### Lo que se entrega

- De todo el frente se eligen cinco viajes como mucho. Se descarta lo que tarde más del doble que el más rápido más 10
  minutos. Entra primero el mejor en total; después el más rápido, el más barato, el que menos camina y el de menos
  vehículos; y al final los que quepan. `razones` dice en qué le gana a los demás que se ofrecen.
- Cada uno tiene que **aportar** algo frente a cada uno de los ya elegidos: 3 minutos menos, Bs 0,50 menos, 4 minutos menos
  a pie o un vehículo menos.
- Y tiene que ser **razonable** frente a cada uno: lo que gana, contado cuatro veces, cubre lo que pierde. Para sumar cosas
  distintas, un centavo vale 3 segundos, un segundo a pie vale uno más y un vehículo, 5 minutos. Si el más barato es
  absurdo, se ofrece el siguiente más barato que no lo sea. Al final se repasan todos entre sí y sale el que no sea
  razonable frente a otro; el mejor en total nunca sale. Por eso a veces se ofrecen menos de cinco.
- Si quedan menos de tres, se completa hasta tres con **alternativas**, por si el vehículo pasa lleno o no pasa: empiezan
  con otro recorrido (o a pie), que tampoco está en el `tambien` del primer tramo de los demás, y en total se sienten
  como mucho 1,3 veces peor que el mejor. No llevan razón.
- `tambien`: otros recorridos que pasan por las mismas dos paradas, en ese orden, y no tardan más de 1,25 veces. Si hay
  varios, se espera menos: se usa el tiempo entre vehículos de todos juntos (1 / suma de 1 / cada).
- Límite conocido: la búsqueda usa la espera de cada línea por separado y recién al final junta las que sirven igual, así
  que a veces no sale el más rápido (en 16 de 290 consultas en la ciudad real, por unos 3 minutos; el peor caso, 7).
- `minimo` y `maximo` son un rango honesto, no un margen de error calculado. Los factores están juntos en un solo lugar.
- `perfil(ciudad, viaje)` da la altura en cada momento.

## API

Fastify y PostgreSQL. Todo cuelga de `/api`, menos la página y `/ciudad.json`. Las posiciones entran y salen en grados
(`lat`, `lon`). Los errores son siempre `{ error: { codigo, mensaje } }`: el código no cambia, el mensaje es para la persona.
En los pedidos que llevan datos, uno de más o mal escrito es un error 400.

| Pedido | Qué hace |
|---|---|
| `GET /api/salud` | Responde si el servidor y la base están bien |
| `GET /api/viajes?desde=lat,lon&hasta=lat,lon` | Viajes, con los bloqueos vigentes. Opcionales: `hora=HH:MM`, `dia=` (`habil`, `sabado`, `domingo` o `feriado`), `modos=`, `bloqueos=no` |
| `GET /api/lugares?q=` | Lugares, calles y esquinas, con el mismo buscador de la página: `nombre`, `detalle`, `lat`, `lon` |
| `GET /api/lineas`, `GET /api/lineas/:id` | Líneas y sus recorridos |
| `GET /api/bloqueos` | Bloqueos vigentes |
| `POST /api/bloqueos` | Avisar un bloqueo: `{ tipo, lat, lon }`. Si ya hay uno vigente a menos de 150 m, cuenta como confirmación |
| `POST /api/bloqueos/:id/votos` | «Sigue ahí» o «ya pasó»: `{ sigue: true }` o `{ sigue: false }`. Si ya se levantó, error 409 |
| `GET /api/bloqueos/flujo` | Avisos al instante (Server-Sent Events) |
| `GET /api/openapi.json` | Esta misma lista para programas, sacada de los esquemas que revisan los pedidos |
| `GET /ciudad.json` | El archivo de la ciudad, comprimido y con ETag |

### Bloqueos que avisa la gente

- Sin cuentas. Cada celular tiene un número al azar; el servidor guarda solo un resumen con clave (HMAC), nunca el número ni la IP.
- Ese número va en la cabecera `x-celular` al avisar y al votar: 32 cifras hexadecimales en minúscula.
- Sin texto libre: solo tipos fijos (`bloqueo`, `marcha`, `obras`, `accidente`, `derrumbe`, `feria`). Así nadie escribe insultos ni datos de otra persona.
- Un celular, un voto por bloqueo; vale el último.
- El estado no se guarda, se calcula de los votos con una vista SQL: `sin-confirmar` con un aviso, `confirmado` con dos
  celulares o más a favor. Es `levantado` cuando votan en contra tres o más y no son menos que los de a favor, cuando no queda
  ninguno a favor (quien lo avisó se arrepintió) o cuando pasan 3 horas sin que nadie lo confirme.
- De una misma IP cuentan dos celulares por bloqueo, avisen o voten. Así una sola conexión no levanta uno real, porque hacen
  falta tres, ni sostiene uno falso contra los vecinos. Quien ya votó puede cambiar de opinión.
- Para armar viajes solo cuentan los confirmados. Los otros se muestran, pero no cambian la ruta.
- Si dos celulares avisan lo mismo a la vez, queda un solo bloqueo con dos votos.
- Los que terminaron hace más de 30 días se borran con sus votos, al arrancar y una vez al día.

### Avisos al instante

`GET /api/bloqueos/flujo` manda tres eventos, con JSON en `data`:

| Evento | Datos | Cuándo |
|---|---|---|
| `foto` | `{ bloqueos: [...] }` | Al conectar y cada vez que se recupera la base. Reemplaza todo lo anterior |
| `cambio` | El bloqueo entero | Uno nuevo, o uno que ya estaba con otros votos |
| `fuera` | `{ id }` | Uno que se levantó o venció |

Si se corta, el navegador se reconecta solo. Si la respuesta es 429 o 503 no lo hace: tiene que reintentar la página.

### Límites

| Por | Cuánto |
|---|---|
| Celular, por hora | 5 bloqueos nuevos y 30 votos |
| IP, por bloqueo | 2 celulares |
| IP, por hora | 30 avisos bien hechos |
| IP, por minuto | 60 viajes, 60 búsquedas, 30 votos, 30 veces `/ciudad.json` y 300 entre todo lo demás |
| Flujo, a la vez | 30 conexiones por IP y 1000 en total |

Los de por celular se cuentan en la base; los de por IP, en la memoria de cada servidor. Al pasarse, error 429.
