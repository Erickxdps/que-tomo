/** Dónde se sube: las paradas oficiales, las que hay que suponer y las esquinas de los que paran donde sea. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { aGrados } from "../../motor/src/marco.ts";
import { valorDeEsquina } from "../src/armar.ts";
import { armarRed } from "../src/calles.ts";
import type { Camino } from "../src/camino.ts";
import type { Etiquetas, Sitio } from "../src/osm.ts";
import { aMediaCuadra, aproximadasEn, elegirEsquinas, oficialesEn, paradasDelPumaKatari, type Oficial } from "../src/paradas.ts";
import { armarVias, caminoPor, del, enFila, MARCO, type Calle, type Puntos } from "./mapa_chico.ts";

const alEste = (metros: number, paso = 100, calle?: (i: number) => Etiquetas): Camino =>
  caminoPor(Array.from({ length: metros / paso + 1 }, (_, i) => [i * paso, 0]), calle);

let cuantas = 0;
const oficial = (nombre: string, x: number, y: number): Oficial => ({ id: `n${++cuantas}`, nombre, x, y });

/** Las paradas de un camino, como «nombre a tantos metros». */
const enOrden = (camino: Camino, paradas: Oficial[]) =>
  oficialesEn(camino, paradas).map((p) => `${p.parada.nombre} a ${Math.round(p.avance)}`);

const seguidas = (lista: number[]) => lista.slice(1).map((v, i) => v - lista[i]);

test("del mapa se toman las paradas del PumaKatari y no las de otros", () => {
  const sitio = (id: string, etiquetas: Etiquetas): Sitio => ({ id, etiquetas, ...aGrados(MARCO, { x: 500, y: 700 }) });
  const paradas = paradasDelPumaKatari([
    sitio("n1", { highway: "bus_stop", name: "PumaKatari - Plaza Bolivia (San Pedro)" }),
    sitio("n2", { public_transport: "platform", name: "Calle 8", operator: "LaPazBus" }),
    sitio("n3", { public_transport: "stop_position", network: "Achumani-Ida" }),
    sitio("n4", { highway: "bus_stop", name: "Parada de minibuses" }),
    sitio("n5", { amenity: "cafe", name: "Café Puma Katari" }),
  ], MARCO);
  assert.deepEqual(paradas.map((p) => [p.id, p.nombre]), [["n1", "Plaza Bolivia"], ["n2", "Calle 8"], ["n3", ""]]);
  assert.deepEqual([paradas[0].x, paradas[0].y], [500, 700]);
});

test("sirve la parada de la derecha; la de enfrente es para la vuelta", () => {
  const paradas = [oficial("derecha", 300, -12), oficial("izquierda", 600, 12), oficial("lejos", 800, -33)];
  assert.deepEqual(enOrden(alEste(1000), paradas), ["derecha a 300"]);
  const deVuelta = caminoPor([[1000, 0], [500, 0], [0, 0]]);
  assert.deepEqual(enOrden(deVuelta, paradas), ["izquierda a 400"]);
});

test("una parada dibujada sobre la calle sirve para los dos lados", () => {
  assert.deepEqual(enOrden(alEste(1000), [oficial("en la calle", 300, 5)]), ["en la calle a 300"]);
  assert.deepEqual(enOrden(alEste(1000), [oficial("en la vereda", 300, 6)]), []);
});

test("el poste y el punto donde se detiene el bus son una sola parada, con el nombre del que lo tenga", () => {
  const paradas = [oficial("", 300, 0), oficial("Plaza Bolivia", 320, -10), oficial("Calle 8", 400, -10), oficial("Calle 9", 500, -10)];
  // La Calle 8 está a 80 metros de la plaza: a esa distancia se toman por la misma. La Calle 9 ya es otra.
  assert.deepEqual(enOrden(alEste(1000), paradas), ["Plaza Bolivia a 320", "Calle 9 a 500"]);
});

test("si el recorrido pasa dos veces por la misma parada, cuenta las dos", () => {
  const conVuelta = caminoPor([[0, 0], [600, 0], [600, 400], [100, 400], [100, 0], [600, 0], [600, -400]]);
  assert.deepEqual(enOrden(conVuelta, [oficial("Plaza Bolivia", 300, -10)]), ["Plaza Bolivia a 300", "Plaza Bolivia a 2100"]);
});

/** Todas las esquinas valen lo mismo, y alcanza para que pare un PumaKatari. */
const CRUCE = () => 6;

test("las aproximadas solo rellenan los huecos", () => {
  const camino = alEste(6000);
  // Hay paradas cada 600 metros hasta el 1800 y desde el 4200: falta lo del medio.
  const oficiales = [0, 600, 1200, 1800, 4200, 4800, 5400, 6000];
  const metros = aproximadasEn(camino, oficiales, CRUCE).map((i) => camino.avance[i]);
  assert.ok(metros.length >= 3, `${metros}`);
  assert.ok(metros.every((m) => m > 1800 && m < 4200), `${metros}`);
  for (const salto of seguidas([1800, ...metros, 4200])) assert.ok(salto >= 300 && salto <= 720, `${metros}`);
  assert.deepEqual(aproximadasEn(camino, Array.from({ length: 7 }, (_, i) => i * 1000), CRUCE), []);
});

test("sin ninguna parada en el mapa se rellena de punta a punta", () => {
  const camino = alEste(3000);
  const metros = aproximadasEn(camino, [], CRUCE).map((i) => camino.avance[i]);
  assert.ok(metros[0] <= 200 && metros.at(-1)! >= 2700, `${metros}`);
});

test("las aproximadas van en el cruce más importante, nunca en un puente ni en una esquina cualquiera", () => {
  const importante = (nudo: number) => (nudo === 24 ? 10 : 6);
  assert.ok(aproximadasEn(alEste(6000), [0, 600, 1200, 1800, 3000, 3600, 4200, 4800, 5400, 6000], importante).includes(24));
  const puente = alEste(3000, 100, () => ({ bridge: "yes" }));
  assert.deepEqual(aproximadasEn(puente, [], CRUCE), []);
  assert.deepEqual(aproximadasEn(alEste(3000), [], () => 4), []);
});

test("las esquinas elegidas no quedan pegadas y las dos puntas siempre son parada", () => {
  const camino = alEste(3000, 50);
  const [elegidas] = elegirEsquinas([camino], () => 1);
  const saltos = seguidas(elegidas.map((i) => camino.avance[i]));
  assert.ok(saltos.every((s) => s >= 130 && s <= 300), `${saltos}`);
  assert.deepEqual([elegidas[0], elegidas.at(-1)], [0, 60]);
  // Aunque las puntas no sean esquina, o no haya ninguna en todo el camino.
  const sinPuntas = elegirEsquinas([alEste(1000)], (nudo) => (nudo % 10 === 0 ? 0 : 1))[0];
  assert.deepEqual([sinPuntas[0], sinPuntas.at(-1)], [0, 10]);
  assert.deepEqual(elegirEsquinas([camino], () => 0), [[0, 60]]);
});

test("entre dos esquinas pegadas gana la que más vale", () => {
  const [elegidas] = elegirEsquinas([alEste(1200)], (nudo) => (nudo % 3 === 0 ? 9 : 1));
  assert.deepEqual(elegidas, [0, 3, 6, 9, 12]);
});

test("una esquina vale más si la calle que cruza tiene nombre y es importante", () => {
  const puntos: Puntos = { ...enFila(0, 5), ...enFila(10, 5, 100, 1100), ...enFila(20, 5, 100, 900) };
  const cruza = (i: number, etiquetas: Etiquetas): Calle => ({ id: i, nudos: [10 + i, i, 20 + i], etiquetas });
  const calles: Calle[] = [
    { id: 9, nudos: del(0, 4), etiquetas: { highway: "primary", name: "Avenida Arce" } },
    cruza(1, {}), cruza(2, { name: "Calle Goitia" }), cruza(3, { name: "Avenida 6 de Agosto", highway: "secondary" }),
  ];
  const valor = valorDeEsquina(armarRed(armarVias(puntos, calles).values(), MARCO));
  const [sinNombre, conNombre, avenida] = [1, 2, 3].map(valor);
  assert.ok(sinNombre > 0 && conNombre > sinNombre && avenida > conNombre, `${[sinNombre, conNombre, avenida]}`);
  assert.equal(valor(0), 0); // donde la calle empieza no cruza nadie
});

test("dos líneas que comparten calle comparten las esquinas", () => {
  // La segunda entra a la avenida en el nudo 5 y sale en el 25: por su cuenta habría elegido otras.
  const larga = alEste(3000);
  const corta: Camino = { ...larga, nudos: [90, 91, ...larga.nudos.slice(5, 26), 92, 93], ...sobreLaAvenida() };
  const [a, b] = elegirEsquinas([larga, corta], (nudo) => (nudo >= 90 ? 9 : 1 + (nudo % 2)));
  const enComun = (elegidas: number[], c: Camino) => elegidas.map((i) => c.nudos[i]).filter((n) => n >= 6 && n <= 24);
  assert.deepEqual(enComun(a, larga), enComun(b, corta));
  assert.ok(enComun(b, corta).length > 8);
});

test("donde se cruzan dos líneas paran las dos, aunque al lado haya una esquina mejor", () => {
  // Una va hacia el este y la otra hacia el norte; se cruzan en el nudo 5, que vale menos que los de al lado.
  const cruza = caminoPor(Array.from({ length: 11 }, (_, i) => [500, 100 * i - 500]));
  cruza.nudos = cruza.nudos.map((n) => (n === 5 ? 5 : 50 + n));
  const [a, b] = elegirEsquinas([alEste(1000), cruza], (nudo) => (nudo === 5 ? 1 : 9));
  assert.ok(a.includes(5) && b.includes(5), `${a} y ${b}`);
});

/** El dibujo de la línea que entra a la avenida por una calle y sale por otra. */
function sobreLaAvenida(): Omit<Camino, "nudos"> {
  const { nudos: _, ...resto } = caminoPor([
    [400, 200], [500, 100], ...Array.from({ length: 21 }, (_, i): [number, number] => [500 + 100 * i, 0]), [2500, 100], [2600, 200],
  ]);
  return resto;
}

test("no se para en la autopista, ni en un puente, ni en un túnel", () => {
  for (const prohibida of [{ highway: "motorway" }, { bridge: "yes" }, { tunnel: "yes" }] as Etiquetas[]) {
    const camino = alEste(3000, 100, (i) => (i >= 10 && i < 20 ? prohibida : { bridge: "no" }));
    const [elegidas] = elegirEsquinas([camino], () => 1);
    assert.deepEqual(elegidas.filter((i) => i >= 10 && i <= 20), [], JSON.stringify(prohibida));
    assert.ok(elegidas.length > 8);
  }
});

test("donde no hay esquinas se para a media cuadra", () => {
  // De la primera a la segunda hay 450 metros, que se dejan así; de ahí a la tercera, 1.000.
  assert.deepEqual(aMediaCuadra(alEste(1450, 50), [0, 9, 29]).map(Math.round), [783, 1117]);
  assert.deepEqual(aMediaCuadra(alEste(1450, 50), [0, 9, 18, 27, 29]), []);
  // De las dos que tocan en estos 1.200 metros, una cae en el puente.
  const conPuente = alEste(1200, 100, (i) => (i === 4 ? { bridge: "yes" } : {}));
  assert.deepEqual(aMediaCuadra(conPuente, [0, 12]).map(Math.round), [800]);
  assert.deepEqual(aMediaCuadra(alEste(3000, 100, () => ({ highway: "motorway" })), [0, 30]), []);
});
