/** Cuentas con líneas quebradas. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Azar } from "../../motor/pruebas/ciudad_chica.ts";
import { alSegmento2, avanceDe, largoDe, simplificar } from "../src/geometria.ts";

/** Una «L»: 100 metros al este y 50 al norte. */
const ELE = [0, 0, 100, 0, 100, 50];

test("el largo y el punto más cercano de una línea quebrada", () => {
  assert.deepEqual([largoDe(ELE), largoDe([5, 5]), largoDe([])], [150, 0, 0]);
  assert.deepEqual(avanceDe(ELE, 40, 10), { avance: 40, distancia: 10, x: 40, y: 0 });
  assert.deepEqual(avanceDe(ELE, 110, 30), { avance: 130, distancia: 10, x: 100, y: 30 });
  // Más allá de la punta, lo más cercano es la punta.
  assert.deepEqual(avanceDe(ELE, 100, 80), { avance: 150, distancia: 30, x: 100, y: 50 });
  assert.equal(alSegmento2(0, 5, 0, 0, 0, 0), 25);
});

test("al simplificar, ningún punto quitado queda a más de la tolerancia y las puntas no se tocan", () => {
  const azar = new Azar(7);
  for (let vez = 0; vez < 50; vez++) {
    const trazo = [0, 0];
    for (let i = 0; i < 60; i++) trazo.push(trazo.at(-2)! + azar.entero(0, 20), trazo.at(-2)! + azar.entero(-6, 6));
    const simple = simplificar(trazo, 5);
    assert.deepEqual([...simple.slice(0, 2), ...simple.slice(-2)], [...trazo.slice(0, 2), ...trazo.slice(-2)]);
    assert.ok(simple.length < trazo.length);
    for (let i = 0; i < trazo.length; i += 2) assert.ok(avanceDe(simple, trazo[i], trazo[i + 1]).distancia <= 5.001);
  }
  assert.deepEqual(simplificar([0, 0, 50, 1, 100, 0], 2.5), [0, 0, 100, 0]);
  assert.deepEqual(simplificar([0, 0, 50, 9, 100, 0], 2.5), [0, 0, 50, 9, 100, 0]);
});
