# Guía del código

Para leerla en una hora con el código al lado. Sigue el camino de un viaje: del mapa crudo a la pantalla.

## 1. Las carpetas

| Carpeta | De qué se ocupa | Dónde corre |
|---|---|---|
| `datos/` | Convierte OpenStreetMap y las alturas en un solo archivo, `ciudad.json` | En la computadora, cuando se actualiza el mapa |
| `motor/` | Busca los viajes, los lugares y las alturas. No usa ninguna librería ni sabe nada de páginas | En el celular y en el servidor |
| `web/` | La página: el mapa, el perfil, los letreros | En el celular |
| `api/` | Los bloqueos compartidos y la misma búsqueda para otros programas | En el servidor |

Las cuatro comparten los tipos de [motor/src/tipos.ts](../motor/src/tipos.ts). Conviene leerlo primero: ahí se dice qué es una
ciudad, una consulta y un viaje, y en qué unidad va cada número (metros, segundos y centavos, siempre enteros).

No hay paso de compilación en el servidor: Node.js 24 ejecuta TypeScript quitándole los tipos. La página sí se arma, con Vite.

## 2. Armar la ciudad

`npm run ciudad` llama a **[datos/src/armar.ts](../datos/src/armar.ts)**, que lee como una receta. Lo difícil son los recorridos: en
OpenStreetMap una línea es una lista de calles que alguien anotó, y muchas veces viene en pedazos, al revés o por la calzada
contraria.

1. **[rearmar.ts](../datos/src/rearmar.ts)** une los pedazos: junta siempre las dos puntas más cercanas hasta que quede uno.
2. **[seguir.ts](../datos/src/seguir.ts)** pasa esa línea por calles donde un vehículo sí puede ir. Cada 300 metros pone un control con
   varios puntos posibles, busca el camino más barato entre un control y el siguiente, y al final vuelve hacia atrás eligiendo la
   mejor cadena. Es el algoritmo de Viterbi. Salirse de la línea cuesta seis veces más por metro; ir en contraruta, quince.
3. **[recorridos.ts](../datos/src/recorridos.ts)** decide qué entra. Lo que no llega a una calidad mínima se descarta con su motivo.
4. **[paradas.ts](../datos/src/paradas.ts)** elige dónde se sube. El PumaKatari tiene paradas fijas. Un minibús para donde se lo pidan, así
   que se eligen esquinas, y se busca que las líneas que comparten calle compartan esquina: ahí es donde se cambia de una a otra.
   Donde pasan más de 450 metros sin una, para a media cuadra. Si el mapa dibuja aparte los carriles del centro, como en la 6
   de Marzo, se espera en la calle del costado derecho.
5. **[letrero.ts](../datos/src/letrero.ts)** escribe lo que diría el parabrisas, con los nombres que usa la gente.

Los precios y los horarios están en [servicio.json](../datos/servicio.json), cada uno con su fuente y su fecha. Hay un horario para
día hábil, otro para sábado, otro para domingo y otro para feriado; qué día es lo dice
[calendario.ts](../motor/src/calendario.ts).

Todo se guarda con **[formato.ts](../motor/src/formato.ts)**: se anotan diferencias en vez de coordenadas, y así 46.000 esquinas entran en
un archivo que un celular baja en un par de segundos.

## 3. Buscar un viaje

**[planear.ts](../motor/src/planear.ts)** junta las piezas en este orden:

1. **Enganchar.** El punto tocado se lleva al lugar más cercano de la calle más cercana, no a la esquina
   ([enganchar.ts](../motor/src/enganchar.ts)).
2. **Caminar.** Dijkstra desde el origen hacia adelante y desde el destino hacia atrás ([caminar.ts](../motor/src/caminar.ts)). Son dos
   búsquedas porque subir tarda más que bajar y el resultado no se puede dar vuelta. Cuánto tarda cada cuadra según su pendiente sale
   de la función de Tobler ([paso.ts](../motor/src/paso.ts)).
3. **Cortar.** Qué tramos de qué líneas tocan un bloqueo ([bloqueos.ts](../motor/src/bloqueos.ts)). La línea no desaparece: solo no se
   puede ir a bordo por ahí.
4. **Buscar por rondas** ([rondas.ts](../motor/src/rondas.ts)). La ronda 1 dice a dónde se llega con un vehículo; la 2, con dos; hasta cuatro.
   En cada ronda se recorre cada línea una vez, de punta a punta: en cada parada bajan los que venían y suben los que habían
   llegado ahí.
5. **Elegir** ([elegir.ts](../motor/src/elegir.ts)). De las decenas de maneras que quedan, muestra cinco como mucho. Cada una tiene que
   aportar algo frente a las demás: 3 minutos, 50 centavos, 4 minutos a pie o un vehículo menos.

### Por qué no alcanza con guardar «la mejor» manera de llegar

Porque no hay una. A la misma parada se puede llegar en 20 minutos por Bs 5 o en 30 por Bs 2,40, y las dos sirven. En cada parada se
guarda un **frente de Pareto** ([frente.ts](../motor/src/frente.ts)): todas las maneras que no son peores que otra en tiempo, pasaje y
caminata a la vez. La cantidad de vehículos es el cuarto criterio, y ya lo lleva la ronda.

Hay un cuidado que costó encontrar. Quien viene del teleférico paga menos si sigue en teleférico, así que una manera más cara de
llegar puede terminar siendo la más barata. Por eso antes de descartar una se mira también qué descuento trae.

### Por qué es rápido

Sin ayuda, cada ronda explora media ciudad. **[cotas.ts](../motor/src/cotas.ts)** calcula antes, desde el destino hacia atrás, lo mínimo que
falta desde cada parada en tiempo, pasaje y caminata. Si ni con ese mínimo un viaje a medias le gana a uno ya completo, se
abandona. Es la idea de A* con tres criterios, y bajó la consulta típica de 148 a 17 milésimas de segundo.

Lo demás es orden en la memoria: todo está en arreglos de enteros ([red.ts](../motor/src/red.ts)) y no en objetos.

### Lo que decide un número

Están juntos en [limites.ts](../motor/src/limites.ts) y al comienzo de `elegir.ts`: 25 minutos a pie en las puntas, 8 entre vehículos, 90
segundos de más que se perdonan. Cambiar uno y correr las pruebas es la mejor manera de entenderlos.

## 4. La página

**[web/src/App.tsx](../web/src/App.tsx)** junta todo. Lo que la persona eligió vive en [estado.ts](../web/src/estado.ts); lo que se calcula con
eso no se guarda ahí.

- **El hilo aparte.** Buscar un viaje ocupa el procesador, y si se hiciera en la página el mapa se trabaría. Por eso va en un Web Worker
  ([obrero.ts](../web/src/motor/obrero.ts)). Al arrastrar el destino salen decenas de pedidos: [cliente.ts](../web/src/motor/cliente.ts)
  manda uno a la vez y guarda solo el más nuevo.
- **El mapa** se dibuja en un canvas, sin librería ([pintor.ts](../web/src/mapa/pintor.ts)). El relieve y las 69.000 cuadras se dibujan
  una vez y se guardan como imagen ([fondo.ts](../web/src/mapa/fondo.ts)); al moverlo, solo se corre la imagen.
- **El perfil** ([Perfil.tsx](../web/src/viaje/Perfil.tsx)) muestra a qué altura se está en cada minuto. Las cuentas están aparte, en
  [dibujo.ts](../web/src/viaje/dibujo.ts), para poder probarlas sin navegador.

## 5. Los bloqueos compartidos

**La base** ([001_bloqueos.sql](../api/migraciones/001_bloqueos.sql)) guarda dos cosas: bloqueos y votos. El estado no se guarda. Una vista
lo calcula cada vez: dos votos a favor lo confirman; lo levantan tres en contra, si no son menos que los otros, o tres horas sin que nadie
lo confirme. Así no hay dos lugares que puedan contradecirse.

**El aviso al instante** tiene tres pasos:

1. Un disparador en la tabla de votos manda un `NOTIFY` al terminar la transacción.
2. **[vigia.ts](../api/src/vigia.ts)** lo escucha en cada servidor y vuelve a leer la lista entera. Como lee todo y no solo lo que cambió, un
   aviso perdido se corrige con el siguiente.
3. **[flujo.ts](../api/src/flujo.ts)** manda la diferencia a cada celular con Server-Sent Events, que es HTTP común y se reconecta solo.

**Quién vota** se sabe sin saber quién es. La página inventa un número al azar y la API guarda solo su HMAC
([celular.ts](../api/src/celular.ts)): con una copia de la base no se puede averiguar si un número votó. Se borra 30 días después de que
el bloqueo termina ([limpieza.ts](../api/src/limpieza.ts)).

**Un programa que hace trampa** puede inventar miles de números. Por eso de cada conexión cuentan dos celulares por bloqueo
([votantes.ts](../api/src/votantes.ts)), y para levantarlo hacen falta tres votos. La primera versión no lo tenía: una sola máquina que
votaba «ya pasó» a todo impedía que se confirmara cualquier bloqueo. La IP se mira en la memoria y no se guarda.

**Dos personas a la vez.** Si diez celulares avisan el mismo bloqueo en el mismo segundo tiene que quedar uno solo con diez votos. Se
resuelve en la base con un candado que dura la transacción ([bloqueos.ts](../api/src/bloqueos.ts)), y hay una prueba que lo hace de verdad.

## 6. Las pruebas

- **[motor/pruebas/oraculo.ts](../motor/pruebas/oraculo.ts)** es una segunda búsqueda, lenta y sin ningún truco, que prueba todas las
  combinaciones. Se inventan ciudades al azar y se comparan los resultados. Si falla, imprime la semilla y el caso se puede repetir.
- **`datos/pruebas/`** usa mapas chicos dibujados a mano y una ciudad inventada que se arma de punta a punta. Las mismas once
  reglas ([reglas.ts](../datos/pruebas/reglas.ts)) se comprueban en esa ciudad y en la publicada.
- **`api/pruebas/`** usa un PostgreSQL de verdad: crea una base por archivo y la borra al final.
- **`web/pruebas/`** prueba las cuentas de la página y escribe los componentes a HTML, sin navegador.

`npm run prueba` corre todas. Una carpeta sola: `npm run prueba -w api`.

## 7. Para cambiar algo

| Quiero… | Toco… |
|---|---|
| Corregir un pasaje o un horario | `datos/servicio.json`, con su fuente, y `npm run ciudad` |
| Agregar un nombre popular | `datos/src/hitos.ts` |
| Que se muestren más o menos viajes | Los números al comienzo de `motor/src/elegir.ts` |
| Agregar un tipo de bloqueo | Una migración nueva, `api/src/esquemas.ts` y `TIPOS` en `web/src/bloqueos/avisos.ts` |
| Hacer otra ciudad | Una receta nueva en `datos/src/recetas.ts` y sus archivos crudos |
