/** De una lista de vías revuelta a una sola fila. Los caminos son cortos para poder probar todos los desórdenes. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Via } from "../src/osm.ts";
import { rearmar } from "../src/rearmar.ts";
import { armarRuedas, del, enFila, type Calle, type Puntos } from "./mapa_chico.ts";

/** Rearma las vías en el orden dado y devuelve la guía con los números del dibujo. */
function guiaDe(puntos: Puntos, calles: Calle[], orden = calles.map((c) => c.id), alReves: number[] = []) {
  const { vias, red, delMapa } = armarRuedas(puntos, calles);
  const lista = orden.map((id): Via => {
    const via = vias.get(id)!;
    return alReves.includes(id) ? { ...via, nudos: via.nudos.toReversed() } : via;
  });
  const guia = rearmar(lista, red)!;
  return { ...guia, nudos: delMapa(guia.nudos) };
}

function* ordenes<T>(cosas: T[]): Generator<T[]> {
  if (cosas.length <= 1) yield cosas;
  else for (const [i, una] of cosas.entries()) for (const resto of ordenes(cosas.toSpliced(i, 1))) yield [una, ...resto];
}

/** Prueba todos los órdenes posibles y, en cada uno, todas las maneras de dar vuelta algunas vías. */
function enTodosLosDesordenes(puntos: Puntos, calles: Calle[], revisar: (guia: ReturnType<typeof guiaDe>) => void) {
  const ids = calles.map((c) => c.id);
  for (const orden of ordenes(ids)) {
    for (let cuales = 0; cuales < 1 << ids.length; cuales++) {
      revisar(guiaDe(puntos, calles, orden, ids.filter((_, i) => (cuales >> i) & 1)));
    }
  }
}

/** Una avenida de un kilómetro cortada en cinco vías de distinto largo. */
const AVENIDA = enFila(0, 11);
const CINCO: Calle[] = [
  { id: 1, nudos: [0, 1, 2] }, { id: 2, nudos: [2, 3, 4] }, { id: 3, nudos: [4, 5] },
  { id: 4, nudos: [5, 6, 7, 8] }, { id: 5, nudos: [8, 9, 10] },
];

const enAlgunSentido = (nudos: number[], esperado: number[]) =>
  assert.ok([esperado, esperado.toReversed()].some((e) => e.join() === nudos.join()), nudos.join(" "));

test("cinco pedazos quedan en fila en cualquier orden y con cualquiera dado vuelta", () => {
  enTodosLosDesordenes(AVENIDA, CINCO, ({ nudos, descartado, saltos }) => {
    enAlgunSentido(nudos, del(0, 10));
    assert.deepEqual([descartado, saltos], [0, 0]);
  });
});

test("si la lista viene en orden es un solo pedazo y se respeta para dónde va", () => {
  const ida = guiaDe(AVENIDA, CINCO);
  assert.deepEqual([ida.pedazos, ida.nudos], [1, del(0, 10)]);
  // Cómo está dibujada cada vía no importa: manda el orden de la lista.
  assert.deepEqual(guiaDe(AVENIDA, CINCO, [1, 2, 3, 4, 5], [2, 5]).nudos, del(0, 10));
  assert.deepEqual(guiaDe(AVENIDA, CINCO, [5, 4, 3, 2, 1]).nudos, del(10, 0));
});

test("al unir dos pedazos se da vuelta el corto: manda el sentido del largo", () => {
  // Las cuatro primeras van hacia el este; la última está puesta como si viniera de vuelta.
  const calles: Calle[] = [...CINCO, { id: 6, nudos: [13, 12, 11] }];
  const puntos = { ...AVENIDA, ...enFila(11, 3), 11: [2110, 1000], 12: [2210, 1000], 13: [2310, 1000] } as Puntos;
  assert.deepEqual(guiaDe(puntos, calles, [1, 2, 3, 4, 5, 6]).nudos, del(0, 13));
  assert.deepEqual(guiaDe(puntos, calles, [6, 1, 2, 3, 4, 5]).nudos, del(0, 13));
  assert.deepEqual(guiaDe(puntos, calles, [6, 5, 4, 3, 2, 1]).nudos, del(13, 0));
});

test("en una rotonda se entra por una calle y se sale por otra, sin dar la vuelta entera", () => {
  // La rotonda es una vía cerrada: 20, 21, 22, 23 y otra vez 20. Se entra por la 20 y se sale por la 22.
  const puntos: Puntos = {
    0: [1000, 1000], 1: [1100, 1000], 20: [1185, 1000], 21: [1200, 985], 22: [1215, 1000], 23: [1200, 1015],
    2: [1300, 1000], 3: [1400, 1000],
  };
  const calles: Calle[] = [
    { id: 1, nudos: [0, 1, 20] },
    { id: 2, nudos: [20, 21, 22, 23, 20], etiquetas: { junction: "roundabout" } },
    { id: 3, nudos: [22, 2, 3] },
  ];
  assert.deepEqual(guiaDe(puntos, calles).nudos, [0, 1, 20, 21, 22, 2, 3]);
  // Fuera de lugar en la lista ya no se sabe por dónde se la rodea, pero tiene que quedar entre las dos calles.
  enTodosLosDesordenes(puntos, calles, ({ nudos }) => {
    enAlgunSentido([...nudos.slice(0, 2), ...nudos.slice(-2)], [0, 1, 2, 3]);
    assert.ok(nudos.slice(2, -2).every((n) => n >= 20), nudos.join(" "));
  });
  // Y si el recorrido termina ahí, llega y nada más.
  assert.deepEqual(guiaDe(puntos, calles, [1, 2]).nudos, [0, 1, 20]);
});

test("un hueco se cruza en línea recta y queda anotado cuánto mide", () => {
  const sinLaTercera = CINCO.filter((c) => c.id !== 3);
  enTodosLosDesordenes(AVENIDA, sinLaTercera, ({ nudos, saltos, saltoMayor }) => {
    enAlgunSentido(nudos, del(0, 10));
    assert.deepEqual([saltos, saltoMayor], [100, 100]);
  });
  const conDosHuecos = guiaDe(AVENIDA, CINCO.filter((c) => c.id !== 2 && c.id !== 4));
  assert.deepEqual([conDosHuecos.nudos, conDosHuecos.pedazos], [[0, 1, 2, 4, 5, 8, 9, 10], 3]);
  assert.deepEqual([conDosHuecos.saltos, conDosHuecos.saltoMayor], [500, 300]);
});

test("a más de 900 metros ya no es el mismo recorrido: queda el pedazo más largo", () => {
  const conIsla = (lejos: number) => guiaDe(
    { ...enFila(0, 6), 20: [1500 + lejos, 1000], 21: [1700 + lejos, 1000] },
    [{ id: 1, nudos: [20, 21] }, { id: 2, nudos: del(0, 5) }],
  );
  assert.deepEqual(conIsla(900).nudos, [...del(0, 5), 20, 21]);
  assert.deepEqual([conIsla(901).nudos, conIsla(901).descartado], [del(0, 5), 200]);
});

test("de una vía que sigue de largo se usa solo la parte por donde se pasa", () => {
  // La avenida 0–4 está dibujada en una sola vía. El recorrido entra por ella, dobla en la 3 y cruza la calle 40–43.
  const puntos: Puntos = {
    ...enFila(0, 5), 30: [1300, 1100], 40: [1200, 1200], 41: [1300, 1200], 42: [1400, 1200], 43: [1500, 1200], 50: [1400, 1300],
  };
  const calles: Calle[] = [
    { id: 1, nudos: del(0, 4) }, { id: 2, nudos: [3, 30, 41] }, { id: 3, nudos: del(40, 43) }, { id: 4, nudos: [42, 50] },
  ];
  assert.deepEqual(guiaDe(puntos, calles).nudos, [0, 1, 2, 3, 30, 41, 42, 50]);
});

test("la misma vía dos veces seguidas es un error de dedo, y sin vías no hay guía", () => {
  // En las puntas es donde molesta: parecería que se va y se vuelve por la misma cuadra.
  assert.deepEqual(guiaDe(AVENIDA, CINCO, [1, 1, 2, 2, 3, 4, 5, 5]).nudos, del(0, 10));
  assert.equal(rearmar([], armarRuedas(AVENIDA, CINCO).red), null);
});
