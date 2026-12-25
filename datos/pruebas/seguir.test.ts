/** Por dónde va de verdad un vehículo cuando la guía está mal dibujada. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { seguir } from "../src/seguir.ts";
import { armarRuedas, del, enFila, type Calle, type Puntos } from "./mapa_chico.ts";

const UN_SENTIDO = { oneway: "yes" };

/** Sigue una guía por este mapa. `propias` son las vías que figuran en la lista del recorrido. */
function seguida(puntos: Puntos, calles: Calle[], guia: number[], propias = calles.map((c) => c.id)) {
  const { red, propios, delMapa } = armarRuedas(puntos, calles);
  const s = seguir(propios(guia), red, new Set(propias))!;
  return { ...s, nudos: delMapa(s.nudos) };
}

/**
 * Dos avenidas paralelas a 100 metros, cada una para un lado, unidas por una calle en cada esquina:
 *
 *     20 ← 21 ← 22 ← 23 ← … ← 28
 *      |    |    |    |        |
 *      0 →  1 →  2 →  3 → … →  8
 */
const PARALELAS: Puntos = { ...enFila(0, 9), ...enFila(20, 9, 100, 1100) };
const IDA_Y_VUELTA: Calle[] = [
  { id: 1, nudos: del(0, 8), etiquetas: UN_SENTIDO },
  { id: 2, nudos: del(28, 20), etiquetas: UN_SENTIDO },
  ...del(0, 8).map((i) => ({ id: 10 + i, nudos: [i, 20 + i] })),
];

test("a favor del tráfico se pasa por donde dice la guía", () => {
  const s = seguida(PARALELAS, IDA_Y_VUELTA, del(0, 8));
  assert.deepEqual(s, { nudos: del(0, 8), metros: 800, fuera: 0, enContra: 0, cubierto: 1 });
});

test("en contra del tráfico hay que dar la vuelta por la paralela, y se nota en los números", () => {
  const s = seguida(PARALELAS, IDA_Y_VUELTA, del(8, 0));
  assert.deepEqual(s.nudos, [8, ...del(28, 20), 0]);
  assert.deepEqual([s.metros, s.fuera, s.enContra, s.cubierto], [1000, 1000, 0, 0]);
});

test("media cuadra mal marcada se pasa en contra, pero solo si está en la lista del recorrido", () => {
  // Entre la 1 y la 2 el mapa dice que se va al oeste. El rodeo por la 4 y la 5 son 250 metros.
  const puntos: Puntos = {
    0: [1000, 1000], 1: [1300, 1000], 2: [1350, 1000], 3: [1700, 1000], 4: [1300, 1100], 5: [1350, 1100],
  };
  const calles: Calle[] = [
    { id: 1, nudos: [0, 1] }, { id: 2, nudos: [2, 1], etiquetas: UN_SENTIDO }, { id: 3, nudos: [2, 3] },
    { id: 4, nudos: [1, 4, 5, 2] },
  ];
  const propia = seguida(puntos, calles, [0, 1, 2, 3], [1, 2, 3]);
  assert.deepEqual([propia.nudos, propia.enContra, propia.fuera], [[0, 1, 2, 3], 50, 0]);
  const ajena = seguida(puntos, calles, [0, 1, 2, 3], [1, 3]);
  assert.deepEqual([ajena.nudos, ajena.enContra, ajena.fuera], [[0, 1, 4, 5, 2, 3], 0, 250]);
});

test("si la guía va por la calzada de enfrente, se pasa a la que corresponde sin que cuente como desvío", () => {
  // Una avenida con dos calzadas a 20 metros. La guía va hacia el oeste por la que lleva al este.
  const puntos: Puntos = { ...enFila(0, 9), ...enFila(20, 9, 100, 1020) };
  const calles: Calle[] = [
    { id: 1, nudos: del(0, 8), etiquetas: UN_SENTIDO }, { id: 2, nudos: del(28, 20), etiquetas: UN_SENTIDO },
    { id: 3, nudos: [0, 20] }, { id: 4, nudos: [8, 28] },
  ];
  const s = seguida(puntos, calles, del(8, 0), [1]);
  assert.deepEqual(s.nudos.filter((n) => n >= 20), del(28, 20));
  assert.deepEqual([s.fuera, s.enContra, s.cubierto], [0, 0, 1]);
});

test("donde a la lista le falta un pedazo se va por la calle que haya, y cuenta como desvío", () => {
  // Entre la 3 y la 4 no hay calle directa: hay que subir por la 30 y la 31.
  const puntos: Puntos = { ...enFila(0, 9), 30: [1300, 1080], 31: [1400, 1080] };
  const calles: Calle[] = [
    { id: 1, nudos: del(0, 3) }, { id: 2, nudos: del(4, 8) }, { id: 3, nudos: [3, 30, 31, 4] },
  ];
  const s = seguida(puntos, calles, del(0, 8), [1, 2]);
  assert.deepEqual([s.nudos, s.fuera], [[0, 1, 2, 3, 30, 31, 4, 5, 6, 7, 8], 260]);
});

test("si no hay por dónde seguir, llega hasta donde puede y dice cuánto cubrió", () => {
  const s = seguida(enFila(0, 11), [{ id: 1, nudos: del(0, 6) }, { id: 2, nudos: del(7, 10) }], del(0, 10));
  assert.deepEqual([s.nudos, s.cubierto], [del(0, 6), 0.6]);
});

test("un control al que no se llega se salta, y se sigue por los otros", () => {
  // La guía pasa por la 30, que está en una calle suelta; el resto es una avenida normal.
  const puntos: Puntos = { ...enFila(0, 13), 30: [1600, 1200], 31: [1600, 1260] };
  const s = seguida(puntos, [{ id: 1, nudos: del(0, 12) }, { id: 2, nudos: [30, 31] }], [...del(0, 5), 30, ...del(7, 12)]);
  assert.deepEqual(s.nudos, del(0, 12));
});

test("entrar a una bocacalle y salir por donde se entró no es parte del recorrido", () => {
  const puntos: Puntos = { ...enFila(0, 9), 30: [1400, 1090], 31: [1400, 1120] };
  const calles: Calle[] = [{ id: 1, nudos: del(0, 8) }, { id: 2, nudos: [4, 30, 31] }];
  assert.deepEqual(seguida(puntos, calles, [0, 1, 2, 3, 4, 30, 31, 30, 4, 5, 6, 7, 8]).nudos, del(0, 8));
});

test("se sale del primer punto y se llega hasta el último, aunque haya otros a pocos metros", () => {
  // Con un nudo cada 20 metros, empezar dos más adelante y terminar dos antes daría un camino más corto.
  const s = seguida(enFila(0, 31, 20), [{ id: 1, nudos: del(0, 30) }], del(0, 30));
  assert.deepEqual([s.nudos, s.metros], [del(0, 30), 600]);
});

test("una guía de un solo punto no es un recorrido", () => {
  const { red, propios } = armarRuedas(PARALELAS, IDA_Y_VUELTA);
  assert.equal(seguir(propios([3]), red, new Set()), null);
});
