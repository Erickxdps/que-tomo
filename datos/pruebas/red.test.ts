/** Agregar paradas a la red a pie, recortar lo que queda lejos y pasarla a los arreglos del motor. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { segundosAPie } from "../../motor/src/paso.ts";
import { enElMedio } from "../src/armar.ts";
import { armarRed, type Red } from "../src/calles.ts";
import { Conector } from "../src/conectar.ts";
import { largoDe } from "../src/geometria.ts";
import { recortar } from "../src/recortar.ts";
import { compactar } from "../src/red.ts";
import { armarVias, caminoPor, del, enFila, MARCO, type Calle, type Puntos } from "./mapa_chico.ts";

const redDe = (puntos: Puntos, calles: Calle[]): Red => armarRed(armarVias(puntos, calles).values(), MARCO);

/** Una calle de 400 metros que sube hasta una esquina y dobla, y otra que la cruza al principio. */
const PUNTOS: Puntos = { 1: [1000, 1000], 2: [1300, 1000], 3: [1300, 1100], 8: [1000, 900], 9: [1000, 1100] };
const CALLES: Calle[] = [
  { id: 1, nudos: [1, 2, 3], etiquetas: { name: "Avenida Arce" } }, { id: 2, nudos: [8, 1, 9], etiquetas: { name: "Calle Goitia" } },
];
const LLANO = () => 3600;

test("una parada a media cuadra la corta en dos, justo enfrente", () => {
  const red = redDe(PUNTOS, CALLES);
  const nudo = new Conector(red).enLaCuadra(1120, 1025, 150)!;
  assert.deepEqual(red.nudos.get(nudo), { x: 1120, y: 1000 });
  const suyas = red.cuadras.filter((c) => c.a === nudo || c.b === nudo);
  assert.deepEqual(suyas.map((c) => c.metros).sort((a, b) => a - b), [120, 280]);
  assert.ok(suyas.every((c) => c.nombre === "Avenida Arce" && c.metros === largoDe(c.trazo)));
  assert.deepEqual(suyas.flatMap((c) => [c.a, c.b]).filter((n) => n !== nudo).sort(), [1, 3]);
});

test("cerca de una esquina se usa la esquina, y lejos de todo no hay parada", () => {
  const red = redDe(PUNTOS, CALLES);
  const conector = new Conector(red);
  const antes = red.cuadras.length;
  assert.equal(conector.enLaCuadra(1007, 1003, 150), 1);
  assert.equal(conector.enLaCuadra(1150, 1200, 100), null);
  assert.equal(red.cuadras.length, antes);
});

test("en una cuadra ya cortada se puede cortar otra vez", () => {
  const red = redDe(PUNTOS, CALLES);
  const conector = new Conector(red);
  const nudos = [1100, 1200, 1050, 1250].map((x) => conector.enLaCuadra(x, 1010, 50)!);
  assert.equal(new Set(nudos).size, 4);
  assert.deepEqual(nudos.map((n) => red.nudos.get(n)!.x), [1100, 1200, 1050, 1250]);
  const arce = red.cuadras.filter((c) => c.nombre === "Avenida Arce");
  assert.deepEqual([arce.length, arce.reduce((s, c) => s + c.metros, 0)], [5, 400]);
});

/** Una avenida de tres calzadas: por la del medio no se camina y las de los costados tienen una bocacalle en la mitad. */
const TRES_CALZADAS: [Puntos, Calle[]] = [
  {
    ...enFila(0, 11), ...enFila(20, 11, 100, 1020), ...enFila(40, 11, 100, 980),
    60: [1500, 1200], 61: [1500, 800], 70: [900, 1000], 71: [2100, 1000],
  },
  [
    { id: 1, nudos: del(0, 10), etiquetas: { highway: "trunk", foot: "no", name: "Avenida 6 de Marzo" } },
    { id: 2, nudos: [70, ...del(20, 30), 71], etiquetas: { name: "Avenida 6 de Marzo" } },
    { id: 3, nudos: [70, ...del(40, 50), 71], etiquetas: { name: "Avenida 6 de Marzo" } },
    { id: 4, nudos: [25, 60], etiquetas: { name: "Calle 1" } }, { id: 5, nudos: [45, 61], etiquetas: { name: "Calle 2" } },
  ],
];

test("si por la calle no se camina, se espera en la de la derecha, en la esquina si está cerca", () => {
  const red = redDe(...TRES_CALZADAS);
  const conector = new Conector(red);
  const alEste = (x: number) => conector.dondeEsperar(x, 1000, 1, 0);
  assert.deepEqual([alEste(1450), alEste(1555)], [45, 45]);
  assert.equal(conector.dondeEsperar(1450, 1000, -1, 0), 25, "para el otro lado, la derecha es la otra calzada");
  assert.deepEqual(red.nudos.get(alEste(1300)!), { x: 1300, y: 980 }, "la esquina queda a 200 metros");
  assert.equal(conector.dondeEsperar(1450, 1100, 1, 0), null, "la calle más cercana está a 80 metros");
});

test("la parada va en el punto del recorrido que queda frente a la esquina", () => {
  const red = redDe(...TRES_CALZADAS);
  const conector = new Conector(red);
  const porElCentro = caminoPor([[1000, 1000], [2000, 1000]]);
  assert.deepEqual(enElMedio(conector, red, porElCentro, 450), { nudo: 45, avance: 500, segundos: 100, x: 1500, y: 1000 });
  assert.deepEqual(enElMedio(conector, red, porElCentro, 550), { nudo: 45, avance: 500, segundos: 100, x: 1500, y: 1000 });
  // Este dobla antes de llegar: la esquina le queda a más de 60 metros.
  assert.equal(enElMedio(conector, red, caminoPor([[1000, 1000], [1450, 1000], [1450, 1400]]), 440), null);
});

test("si por la calle se camina, se espera en ella aunque haya otra a la derecha", () => {
  const red = redDe(...TRES_CALZADAS);
  const nudo = new Conector(red).dondeEsperar(1300, 1022, 1, 0)!;
  assert.deepEqual(red.nudos.get(nudo), { x: 1300, y: 1020 });
});

test("una estación se une a la calle con un pasillo recto", () => {
  const red = redDe(PUNTOS, CALLES);
  const conector = new Conector(red);
  const estacion = conector.agregar(1040, 970);
  conector.unir(estacion, 1);
  assert.deepEqual(red.cuadras.at(-1), { ...red.cuadras.at(-1)!, a: estacion, b: 1, metros: 50, trazo: [1040, 970, 1000, 1000] });
});

test("se recorta lo que queda a más de 27 minutos a pie de toda parada", () => {
  // Una calle de 4 kilómetros con una bocacalle cada 100 metros, y la única parada en la punta.
  const puntos: Puntos = { ...enFila(0, 41), ...enFila(100, 41, 100, 1040) };
  const calles: Calle[] = [{ id: 1, nudos: del(0, 40) }, ...del(1, 39).map((i) => ({ id: 10 + i, nudos: [i, 100 + i] }))];
  const red = redDe(puntos, calles);
  recortar(red, new Set([0]), LLANO);
  const masLejos = Math.max(...[...red.nudos.keys()].filter((n) => n < 100));
  const minutos = (segundosAPie(100, 0, false) * masLejos) / 60;
  assert.ok(minutos > 25 && minutos <= 27, `${minutos}`);
  assert.ok(red.cuadras.every((c) => red.nudos.has(c.a) && red.nudos.has(c.b)));
  // Con otra parada en la otra punta se llega a todo.
  const entera = redDe(puntos, calles);
  recortar(entera, new Set([0, 40]), LLANO);
  assert.equal(entera.nudos.size, 80);
});

test("si a una esquina se llega de dos maneras, vale la más corta", () => {
  // De la parada (0) a la 2 hay un rodeo de dos kilómetros y, por la 1, un atajo de 400 metros. La 3 queda un kilómetro más allá.
  const puntos: Puntos = { ...enFila(0, 3, 200), 3: [2400, 1000], 10: [1200, 900], 20: [1000, 1800], 21: [1400, 1800] };
  const calles: Calle[] = [
    { id: 1, nudos: [0, 20, 21, 2], etiquetas: { name: "Rodeo" } }, { id: 2, nudos: [0, 1, 2] }, { id: 3, nudos: [1, 10] },
    { id: 4, nudos: [2, 3], etiquetas: { name: "Última" } },
  ];
  const red = redDe(puntos, calles);
  recortar(red, new Set([0]), LLANO);
  assert.ok(red.nudos.has(3), `${[...red.nudos.keys()]}`);
});

test("una cuadra cortada por una parada se camina en lo que mide su pedazo, no en lo que medía entera", () => {
  // Una calle de 2.400 metros sin esquinas, con una parada nueva en el medio. En 27 minutos se hacen unos 2.250.
  const red = redDe({ 1: [1000, 1000], 2: [3400, 1000] }, [{ id: 1, nudos: [1, 2] }]);
  const medio = new Conector(red).enLaCuadra(2200, 1000, 10)!;
  recortar(red, new Set([1]), LLANO);
  assert.deepEqual([...red.nudos.keys()], [1, medio]);
});

test("los arreglos del motor dicen lo mismo que las cuadras", () => {
  const red = redDe(PUNTOS, CALLES);
  const { calles, numero } = compactar(red, (nudo) => 3600 + nudo);
  assert.deepEqual([calles.nudos, calles.cuadras], [red.nudos.size, red.cuadras.length]);
  for (const [osm, p] of red.nudos) {
    const n = numero.get(osm)!;
    assert.deepEqual([calles.x[n], calles.y[n], calles.altura[n]], [p.x, p.y, 3600 + osm]);
  }
  const arce = [...calles.nombre].findIndex((n) => calles.nombres[n] === "Av. Arce");
  assert.deepEqual([calles.metros[arce], calles.nombres[0]], [400, ""]);
  // El trazo va siempre de `a` hacia `b`, y `a` es el número más chico.
  assert.ok(calles.a.every((a, c) => a < calles.b[c]));
  assert.deepEqual(Array.from(calles.trazo.subarray(calles.trazoInicio[arce], calles.trazoInicio[arce + 1])), [1300, 1000]);
  assert.ok(calles.nombres.includes("Goitia"));
});

test("el dibujo de una cuadra se da vuelta junto con sus puntas", () => {
  // La misma calle dibujada en los dos sentidos tiene que dar lo mismo.
  const puntos: Puntos = { 1: [1000, 1000], 2: [1100, 1000], 3: [1100, 1100], 4: [1200, 1100], 5: [1200, 1200] };
  const [ida, vuelta] = [[1, 2, 3, 4, 5], [5, 4, 3, 2, 1]].map((nudos) => compactar(redDe(puntos, [{ id: 1, nudos }]), LLANO).calles);
  assert.deepEqual(ida, vuelta);
  assert.equal(ida.trazo.length, 6);
});
