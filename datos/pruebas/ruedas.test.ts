/** Para dónde se puede ir en vehículo y cuánto se tarda. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Modo } from "../../motor/src/tipos.ts";
import { armarCamino, enAvance } from "../src/camino.ts";
import type { Etiquetas } from "../src/osm.ts";
import { RedDeRuedas, sentidoDe } from "../src/ruedas.ts";
import { armarRuedas, armarVias, del, enFila, MARCO } from "./mapa_chico.ts";

test("para qué lado va cada calle", () => {
  const casos: [Etiquetas, 1 | -1 | 0][] = [
    [{ highway: "residential" }, 0],
    [{ highway: "residential", oneway: "yes" }, 1],
    [{ highway: "residential", oneway: "-1" }, -1],
    [{ highway: "tertiary", junction: "roundabout" }, 1],
    [{ highway: "motorway" }, 1],
    [{ highway: "motorway", oneway: "no" }, 0],
  ];
  for (const [etiquetas, esperado] of casos) assert.equal(sentidoDe(etiquetas), esperado, JSON.stringify(etiquetas));
});

test("a una calle cerrada o peatonal no entran los vehículos, salvo que un recorrido pase por ahí", () => {
  const vias = armarVias(enFila(1, 4), [
    { id: 10, nudos: [1, 2] }, { id: 11, nudos: [2, 3], etiquetas: { access: "no" } },
    { id: 12, nudos: [3, 4], etiquetas: { highway: "pedestrian" } },
  ]);
  const nudos = (usadas: number[]) => new RedDeRuedas(vias, MARCO, new Set(usadas)).osm;
  assert.deepEqual([nudos([]), nudos([11]), nudos([11, 12])], [[1, 2], [1, 2, 3], [1, 2, 3, 4]]);
});

test("entre dos calles que unen lo mismo se toma la que va para ese lado", () => {
  const { red, propios } = armarRuedas(enFila(1, 3), [
    { id: 10, nudos: [2, 1], etiquetas: { oneway: "yes" } }, { id: 11, nudos: [1, 2], etiquetas: { oneway: "yes" } },
    { id: 12, nudos: [2, 3], etiquetas: { oneway: "yes" } },
  ]);
  const [a, b, c] = propios([1, 2, 3]);
  assert.deepEqual([red.viaEntre(a, b), red.viaEntre(b, a)], [11, 10]);
  // En contra también se puede preguntar: quien la use sabrá lo que hace.
  assert.equal(red.viaEntre(c, b), 12);
  assert.throws(() => red.viaEntre(a, c), /No hay calle entre 1 y 3/);
});

/** Segundos que se tarda en un kilómetro de esta calle. La altura se da según los metros recorridos. */
function segundos(modo: Modo, highway = "residential", altura: (metros: number) => number = () => 3600): number {
  const { vias, red, propios } = armarRuedas(enFila(0, 21, 50), [{ id: 1, nudos: del(0, 20), etiquetas: { highway } }]);
  const camino = armarCamino(propios(del(0, 20)), modo, red, vias, (x) => altura(x - 1000));
  assert.equal(camino.avance.at(-1), 1000);
  assert.ok(camino.segundos.every((s, i) => i === 0 ? s === 0 : s > camino.segundos[i - 1]));
  return camino.segundos.at(-1)!;
}

test("el tiempo depende de la calle, del vehículo y de la cuesta", () => {
  assert.equal(Math.round(segundos("minibus")), 360); // a 10 km/h
  assert.ok(segundos("minibus", "motorway") < segundos("minibus", "primary"));
  assert.ok(segundos("pumakatari") < segundos("minibus") && segundos("minibus") < segundos("micro"));
  const subiendo = segundos("minibus", "residential", (m) => 3600 + 0.12 * m);
  const bajando = segundos("minibus", "residential", (m) => 3600 - 0.12 * m);
  assert.ok(subiendo > bajando && bajando > segundos("minibus"));
});

test("el error de las alturas no se toma por una cuesta", () => {
  // Una calle plana medida con dos metros de error para cada lado, punto por punto.
  const conError = segundos("minibus", "residential", (m) => 3600 + (m % 100 === 0 ? 2 : -2));
  assert.ok(conError < 1.06 * segundos("minibus"), `${conError}`);
});

test("se puede saber a qué hora se pasa por la mitad de una cuadra", () => {
  const { vias, red, propios } = armarRuedas(enFila(0, 3), [{ id: 1, nudos: [0, 1, 2] }]);
  const camino = armarCamino(propios([0, 1, 2]), "minibus", red, vias, () => 3600);
  assert.equal(enAvance(camino, 150, camino.avance), 150);
  assert.equal(Math.round(enAvance(camino, 150, camino.segundos)), 54);
  assert.deepEqual([-10, 999].map((m) => enAvance(camino, m, camino.avance)), [0, 200]);
});
