/** Qué recorridos entran, para qué lado van y por qué se descartan los demás. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Etiquetas } from "../src/osm.ts";
import { armarRecorridos, modoDe, nota, numeroDe, viasDe } from "../src/recorridos.ts";
import { armarRuedas, del, enFila, relacion, type Calle, type Puntos } from "./mapa_chico.ts";

const UN_SENTIDO = { oneway: "yes" };

/** Corta una calle larga en vías de un kilómetro, numeradas desde `id`. */
const enVias = (id: number, nudos: number[], etiquetas: Etiquetas = {}): Calle[] =>
  Array.from({ length: (nudos.length - 1) / 10 }, (_, i) => ({ id: id + i, nudos: nudos.slice(10 * i, 10 * i + 11), etiquetas }));

/** Una avenida de 4 km con una calzada para cada lado y, más al norte, una calle de doble vía. */
const PUNTOS: Puntos = { ...enFila(0, 41), ...enFila(100, 41, 100, 1100), ...enFila(200, 41, 100, 3000) };
const HACIA_EL_ESTE = [10, 11, 12, 13];
const HACIA_EL_OESTE = [20, 21, 22, 23];
const DOBLE_VIA = [30, 31, 32, 33];
const CALLES: Calle[] = [
  ...enVias(10, del(0, 40), UN_SENTIDO), ...enVias(20, del(140, 100), UN_SENTIDO), ...enVias(30, del(200, 240)),
  ...del(0, 8).map((i) => ({ id: 50 + i, nudos: [5 * i, 100 + 5 * i] })),
];

type Lista = [id: number, etiquetas: Etiquetas, vias: number[]];

/** Arma estos recorridos y dice de cada uno la línea, la relación, de qué nudo a qué nudo va y su letrero. */
function armar(listas: Lista[], puntos = PUNTOS, calles = CALLES) {
  const { vias, red, delMapa } = armarRuedas(puntos, calles);
  const { armados, descartados } = armarRecorridos(listas.map((l) => relacion(...l)), vias, red);
  return {
    armados: armados.map((a) => {
      const nudos = delMapa(a.nudos);
      return [a.linea, a.relacion.id, `${nudos[0]} a ${nudos.at(-1)}`, `${a.desde} → ${a.hasta}`];
    }),
    motivos: Object.fromEntries(descartados.map((d) => [d.id, d.motivo])),
    enteros: armados,
  };
}

test("el modo y el número salen del nombre", () => {
  const casos: [Etiquetas, string, string][] = [
    [{ name: "MiniBus 204: Ceja → Pérez" }, "minibus", "204"],
    [{ name: "MicroBus 18" }, "micro", "18"],
    [{ name: "Bus 5" }, "micro", "5"],
    [{ name: "Trufi 408: Ciudad Satélite - San Pedro" }, "trufi", "408"],
    [{ name: "PumaKatari - Achumani → San Pedro - IDA" }, "pumakatari", ""],
    [{ name: "Ruta nocturna", operator: "LaPazBus-Sistema Municipal" }, "pumakatari", ""],
    [{ name: "Línea Roja: Central → 16 de Julio", route: "aerialway" }, "teleferico", ""],
    // La etiqueta `ref` se usa solo si el nombre no trae número: a veces tiene un error de dedo.
    [{ name: "MiniBus 204", ref: "240" }, "minibus", "204"],
    [{ ref: "43" }, "minibus", "43"],
    [{ name: "n301ai", ref: "por el centro" }, "minibus", ""],
  ];
  for (const [etiquetas, modo, numero] of casos) {
    const r = relacion(1, etiquetas, []);
    assert.deepEqual([modoDe(r), numeroDe(r)], [modo, numero], JSON.stringify(etiquetas));
  }
});

test("de los miembros de la relación quedan solo las calles que están en el mapa", () => {
  const { vias } = armarRuedas(PUNTOS, CALLES);
  const r = relacion(1, {}, [10, 999, 11]);
  r.miembros.push({ tipo: "node", id: 10, papel: "" }, { tipo: "way", id: 12, papel: "platform" });
  r.miembros.push({ tipo: "way", id: 13, papel: "forward" });
  assert.deepEqual(viasDe(r, vias).map((v) => v.id), [10, 11, 13]);
});

test("la nota suma lo que se sale, lo que va en contra (doble) y lo que no se cubre", () => {
  const s = { nudos: [], metros: 1000, fuera: 0, enContra: 0, cubierto: 1 };
  assert.equal(nota(s), 0);
  assert.equal(nota({ ...s, fuera: 100, enContra: 50 }), 0.2);
  assert.equal(nota({ ...s, cubierto: 0.75 }), 0.25);
  // Quedarse en el lugar no es un camino perfecto: es el peor.
  assert.equal(nota({ ...s, metros: 0 }), Infinity);
});

test("para qué lado va lo dicen las calles, aunque la lista venga al revés", () => {
  for (const lista of [HACIA_EL_ESTE, HACIA_EL_ESTE.toReversed()]) {
    const { armados, enteros } = armar([[1, { name: "MiniBus 10", from: "Oeste", to: "Este" }, lista]]);
    assert.deepEqual(armados, [["minibus-10", 1, "0 a 40", "Oeste → Este"]]);
    assert.deepEqual([enteros[0].nota, enteros[0].estabaAlReves], [0, lista !== HACIA_EL_ESTE]);
  }
});

test("la ida y la vuelta quedan en la misma línea, aunque una diga micro y la otra minibús", () => {
  const { armados } = armar([
    [1, { name: "MiniBus 10", from: "Oeste", to: "Este" }, HACIA_EL_ESTE],
    [2, { name: "MicroBus 10", from: "Este", to: "Oeste" }, HACIA_EL_OESTE],
    [3, { name: "MicroBus 11" }, HACIA_EL_ESTE],
  ]);
  assert.deepEqual(armados, [
    ["minibus-10", 1, "0 a 40", "Oeste → Este"],
    ["minibus-10", 2, "140 a 100", "Este → Oeste"],
    ["micro-11", 3, "0 a 40", " → "],
  ]);
});

test("si toda la calle es de doble vía, un solo dibujo vale para la ida y para la vuelta", () => {
  assert.deepEqual(armar([[3, { name: "MiniBus 7", from: "Oeste", to: "Este" }, DOBLE_VIA]]).armados, [
    ["minibus-7", 3, "200 a 240", "Oeste → Este"],
    ["minibus-7", 3, "240 a 200", "Este → Oeste"],
  ]);
  // Con una sola cuadra de un sentido ya no vale: la vuelta va por otra calle, y el mapa no dice por cuál.
  const casiTodas: Calle[] = [
    { id: 1, nudos: del(0, 19) }, { id: 2, nudos: [19, 20], etiquetas: UN_SENTIDO }, { id: 3, nudos: del(20, 40) },
  ];
  assert.deepEqual(armar([[3, { name: "MiniBus 7" }, [1, 2, 3]]], PUNTOS, casiTodas).armados, [["minibus-7", 3, "0 a 40", " → "]]);
});

test("dos dibujos para el mismo lado: uno se da vuelta si la calle deja; si no, está repetido", () => {
  const vuelta = { name: "MiniBus 7", from: "Este", to: "Oeste" };
  assert.deepEqual(armar([[3, { name: "MiniBus 7", from: "Oeste", to: "Este" }, DOBLE_VIA], [4, vuelta, DOBLE_VIA]]).armados, [
    ["minibus-7", 3, "200 a 240", "Oeste → Este"],
    ["minibus-7", 4, "240 a 200", "Este → Oeste"],
  ]);
  const { armados, motivos } = armar([[1, { name: "MiniBus 7" }, HACIA_EL_ESTE], [5, vuelta, HACIA_EL_ESTE]]);
  assert.deepEqual([armados.length, motivos], [1, { 5: "repite a la relación 1" }]);
});

test("dos dibujos de la misma línea están repetidos si comparten más del 60 % del camino", () => {
  // Los dos salen por la avenida y vuelven por la otra calzada: uno se separa en el tercer kilómetro y el otro en el segundo.
  const casi: Lista = [5, { name: "MiniBus 7" }, [10, 11, 12, 56, 21]];
  const aMedias: Lista = [6, { name: "MiniBus 7" }, [10, 11, 54, 22, 23]];
  const entera: Lista = [1, { name: "MiniBus 7" }, HACIA_EL_ESTE];
  assert.deepEqual(armar([entera, casi]).motivos, { 1: "repite a la relación 5" });
  assert.deepEqual(armar([entera, aMedias]).motivos, {});
});

test("lo que no sirve se descarta diciendo por qué", () => {
  const { armados, motivos } = armar([
    [1, { name: "MiniBus 1" }, [998, 999]],
    [2, { name: "El que va al centro" }, DOBLE_VIA],
    [3, { name: "PumaKatari: Villa Salomé", ref: "PK-VS" }, DOBLE_VIA],
    [4, { name: "MiniBus 4" }, DOBLE_VIA.slice(0, 2)],
    // La segunda mitad está puesta en la calzada contraria: en cualquier sentido hay que salirse de la lista.
    [5, { name: "MiniBus 5" }, [10, 11, 21, 20]],
  ]);
  assert.deepEqual(armados, []);
  const { 5: ultimo, ...otros } = motivos;
  assert.deepEqual(otros, {
    1: "no tiene calles", 2: "no dice qué línea es", 3: "no dice qué línea es", 4: "es un trozo suelto de 2.0 km",
  });
  assert.match(ultimo, /^no se puede seguir por las calles \(nota \d\.\d\d\)$/);
});

test("si hay que pasar dos veces por las mismas cuadras, los pedazos se juntaron en mal orden", () => {
  // Sube hasta la 21, da una vuelta (40, 41) que lo deja otra vez en la 15, y sigue por la 50, que sale de la 21.
  const puntos: Puntos = { ...enFila(0, 22), 40: [3100, 1300], 41: [2500, 1300], 50: [3100, 500], 51: [3100, 100] };
  const calles: Calle[] = [
    { id: 1, nudos: del(0, 15) }, { id: 2, nudos: del(15, 21) }, { id: 3, nudos: [21, 40, 41, 15] },
    { id: 4, nudos: [21, 50, 51] },
  ];
  const { motivos } = armar([[1, { name: "MiniBus 8" }, [4, 1, 2, 3]]], puntos, calles);
  assert.deepEqual(motivos, { 1: "sus pedazos no dicen en qué orden van" });
});

test("una vuelta de sentido único se recorre una sola vez y para un solo lado", () => {
  // Un cuadrado de un kilómetro por lado. Al revés también se puede seguir, pero dando la vuelta entera cada vez.
  const lado = (i: number): [number, number] => {
    const [cual, k] = [Math.floor(i / 10), 100 * (i % 10)];
    return ([[1000 + k, 1000], [2000, 1000 + k], [2000 - k, 2000], [1000, 2000 - k]] as [number, number][])[cual];
  };
  const puntos: Puntos = Object.fromEntries(del(0, 39).map((i) => [i, lado(i)]));
  const calles = enVias(1, [...del(0, 39), 0], UN_SENTIDO);
  for (const lista of [[1, 2, 3, 4], [4, 3, 2, 1]]) {
    const { enteros } = armar([[1, { name: "MiniBus 6" }, lista]], puntos, calles);
    assert.deepEqual(enteros.map((r) => r.metros), [4000]);
  }
});
