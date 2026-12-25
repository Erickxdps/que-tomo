/** Las piezas chicas por separado: el montículo, el enganche a la calle y el horario. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { armarCuadricula, enganchar } from "../src/enganchar.ts";
import { limiteNormal } from "../src/caminar.ts";
import { Frentes } from "../src/frente.ts";
import { Monton } from "../src/monton.ts";
import type { Punto } from "../src/tipos.ts";
import { armar, Azar, ciudadAlAzar } from "./ciudad_chica.ts";
import { pegar } from "./oraculo.ts";

test("el montículo entrega en orden, aunque se baje el costo de los que ya están", () => {
  const azar = new Azar(1);
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    const monton = new Monton(60);
    const costos = new Map<number, number>();
    for (let i = 0; i < 150; i++) {
      const [nudo, costo] = [azar.entero(0, 59), azar.entero(0, 100)];
      monton.poner(nudo, costo);
      costos.set(nudo, Math.min(costo, costos.get(nudo) ?? Infinity));
      if (!azar.pasa(0.3)) continue;
      const sale = monton.sacar();
      assert.equal(costos.get(sale), Math.min(...costos.values()));
      costos.delete(sale);
    }
    assert.equal(monton.tamano, costos.size);
    const salen: number[] = [];
    for (let n = monton.sacar(); n >= 0; n = monton.sacar()) salen.push(costos.get(n)!);
    assert.deepEqual(salen, [...costos.values()].sort((p, q) => p - q));
  }
});

test("el enganche es el punto más cercano de todas las cuadras, también desde fuera del mapa", () => {
  const azar = new Azar(2);
  for (let semilla = 0; semilla < 60; semilla++) {
    const ciudad = ciudadAlAzar(semilla);
    const cuadricula = armarCuadricula(ciudad.calles);
    for (let i = 0; i < 60; i++) {
      const toque: Punto = { x: azar.entero(-1500, 6000), y: azar.entero(-1500, 4000) };
      const e = enganchar(ciudad.calles, cuadricula, toque)!;
      const correcto = pegar(ciudad, toque);
      assert.ok(Math.abs(Math.hypot(e.x - toque.x, e.y - toque.y) - correcto.lejos) <= 1, `${semilla} ${JSON.stringify(toque)}`);
    }
  }
});

test("en una cuadra larga se engancha a la mitad y la altura es la de ese lugar", () => {
  const { calles } = armar({
    nudos: [[0, 0, 3600], [1000, 1000, 3700]],
    cuadras: [{ a: 0, b: 1, medio: [{ x: 1000, y: 0 }] }],
    tarifas: [], lineas: [],
  });
  const e = enganchar(calles, armarCuadricula(calles), { x: 500, y: 30 })!;
  assert.deepEqual([e.cuadra, e.fraccion, e.x, e.y, e.altura, e.segundos], [0, 0.25, 500, 0, 3625, 21]);
});

test("el límite a paso normal es el último que no se pasa a este paso", () => {
  for (const paso of [0.5, 0.8, 1, 1.15, 1.3, 2, 3.7]) {
    const normal = limiteNormal(480, paso);
    assert.ok(Math.round(normal * paso) <= 480 && Math.round((normal + 1) * paso) > 480, `a paso ${paso}`);
  }
});

test("en el frente de una parada quedan justo las etiquetas que ninguna otra elimina", () => {
  const rebaja = Int32Array.of(0, 100);
  type Etiqueta = [segundos: number, centavos: number, aPie: number, sistema: number];
  const elimina = (p: Etiqueta, q: Etiqueta) =>
    p[0] <= q[0] && p[2] <= q[2] && p[1] <= q[1] - (q[3] === 1 && p[3] !== 1 ? 100 : 0);
  const azar = new Azar(3);
  for (let vuelta = 0; vuelta < 300; vuelta++) {
    const frentes = new Frentes(2, rebaja);
    const todas = Array.from({ length: 25 }, (): Etiqueta => (
      [azar.entero(0, 9), 50 * azar.entero(0, 6), azar.entero(0, 9), azar.uno([-1, 1])]
    ));
    for (const etiqueta of todas) frentes.agregar(1, ...etiqueta);
    const quedan: string[] = [];
    for (let e = frentes.primera[1]; e >= 0; e = frentes.siguiente[e]) {
      quedan.push([frentes.segundos[e], frentes.centavos[e], frentes.aPie[e], frentes.sistema[e]].join());
    }
    const correctas = todas.filter((p) => !todas.some((q) => q.join() !== p.join() && elimina(q, p)));
    assert.deepEqual(quedan.sort(), [...new Set(correctas.map((p) => p.join()))].sort());
    assert.equal(frentes.primera[0], -1, "la otra parada no se tocó");
  }
});
