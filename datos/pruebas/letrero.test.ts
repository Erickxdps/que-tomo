/** Lo que dice el letrero: de dónde sale, a dónde va y por dónde pasa. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Lugar } from "../../motor/src/tipos.ts";
import type { Etiquetas } from "../src/osm.ts";
import type { Hito } from "../src/hitos.ts";
import { armarLetrero } from "../src/letrero.ts";
import { caminoPor } from "./mapa_chico.ts";

const hito = (nombre: string, x: number, y = 100, fama: 1 | 2 | 3 = 2): Hito => ({ nombre, fama, x, y });
const zona = (nombre: string, x: number, y = 100): Lugar => ({ nombre, tipo: "Zona", x, y, peso: 60 });

/** El letrero de una línea de diez kilómetros hacia el este, con una parada cada 200 metros si no se dice otra cosa. */
function letrero({ hitos = [], zonas = [], pistas = ["", ""], paradas, calle }: {
  hitos?: Hito[]; zonas?: Lugar[]; pistas?: [string, string]; paradas?: number[]; calle?: (i: number) => Etiquetas;
}) {
  const camino = caminoPor(Array.from({ length: 101 }, (_, i) => [100 * i, 0]), calle);
  return armarLetrero(camino, hitos, zonas, paradas ?? Array.from({ length: 51 }, (_, i) => 200 * i), pistas);
}

const CEJA = hito("Ceja", 50, 100, 3);
const PEREZ = hito("Pérez Velasco", 9900, 100, 3);

test("de punta a punta y por los lugares conocidos, en el orden en que se pasa", () => {
  const hitos = [hito("Estadio", 7000), PEREZ, hito("San Pedro", 4000), CEJA, hito("El Tejar", 2000)];
  assert.deepEqual(letrero({ hitos }), { desde: "Ceja", hasta: "Pérez Velasco", por: ["El Tejar", "San Pedro", "Estadio"] });
});

test("un lugar se nombra si está junto al camino y si ahí se puede bajar", () => {
  const por = (h: Hito, paradas?: number[]) => letrero({ hitos: [h], ...(paradas && { paradas }) }).por;
  assert.deepEqual(por(hito("Munaypata", 5000, 260)), ["Munaypata"]);
  assert.deepEqual(por(hito("Munaypata", 5000, 261)), []);
  // Se ve desde la ventana, pero la parada más cercana queda a dos kilómetros.
  assert.deepEqual(por(hito("Munaypata", 5000), [0, 3000, 7000, 10000]), []);
  assert.deepEqual(por(hito("Munaypata", 5000), [0, 3000, 5300, 10000]), ["Munaypata"]);
});

test("de dos lugares pegados se dice el más conocido, y nunca más de ocho en total", () => {
  const juntos = [hito("Plaza Riosinho", 5000, 50, 1), hito("San Francisco", 5300, 100, 3)];
  assert.deepEqual(letrero({ hitos: juntos }).por, ["San Francisco"]);
  const doce = Array.from({ length: 12 }, (_, i) => hito(`Lugar ${i}`, 1000 + 700 * i, 100, i === 11 ? 3 : 2));
  const { por } = letrero({ hitos: doce });
  assert.equal(por.length, 8);
  assert.ok(por.includes("Lugar 11"));
});

test("la punta es un lugar conocido; si no hay, lo que dice el mapa; si no, la zona", () => {
  const zonas = [zona("Alto Lima", 300), zona("Villa Tunari", 100)];
  assert.equal(letrero({ hitos: [CEJA], zonas, pistas: ["Zona Mercurio", ""] }).desde, "Ceja");
  assert.equal(letrero({ zonas, pistas: ["Zona Mercurio", ""] }).desde, "Mercurio");
  assert.equal(letrero({ zonas }).desde, "Villa Tunari");
  // El nombre de una calle o de un límite no le dice nada a nadie.
  for (const pista of ["Calle 3", "Avenida Bolivia", "Jurisdicción ciudad de El Alto"]) {
    assert.equal(letrero({ zonas, pistas: [pista, ""] }).desde, "Villa Tunari", pista);
  }
  assert.deepEqual(letrero({}), { desde: "", hasta: "", por: [] });
});

test("si el mapa nombra un lugar conocido que queda cerca, ese es la punta", () => {
  const hitos = [CEJA, hito("Río Seco", 1500, 1000), hito("Río Seco", 6000)];
  assert.equal(letrero({ hitos, pistas: ["Ex tranca Rio Seco", ""] }).desde, "Río Seco");
  // Si queda a más de tres kilómetros, es otro lugar con el mismo nombre.
  assert.equal(letrero({ hitos: [CEJA, hito("Río Seco", 6000)], pistas: ["Rio Seco", ""] }).desde, "Ceja");
  // «Irpavi II» dice más que «Irpavi».
  const dos = [hito("Irpavi", 9900, 100, 3), hito("Irpavi II", 9000)];
  assert.equal(letrero({ hitos: dos, pistas: ["", "Irpavi II Calle D"] }).hasta, "Irpavi II");
});

test("la punta no se repite en «pasa por»", () => {
  const hitos = [hito("Río Seco", 1500), PEREZ];
  assert.deepEqual(letrero({ hitos, pistas: ["Río Seco", ""] }), { desde: "Río Seco", hasta: "Pérez Velasco", por: [] });
});

test("se avisa si va por la Autopista, y no por cruzarla", () => {
  const hitos = [CEJA, hito("El Tejar", 1500), hito("Munaypata", 6000), hito("Terminal", 9000), PEREZ];
  const porLaAutopista = (desde: number, hasta: number) => letrero({
    hitos,
    paradas: [0, 1500, 2000, 9000, 10000],
    calle: (i) => (i >= desde && i < hasta ? { highway: "motorway" } : {}),
  }).por;
  assert.deepEqual(porLaAutopista(20, 85), ["El Tejar", "Autopista", "Terminal"]);
  assert.deepEqual(porLaAutopista(20, 44), ["El Tejar", "Terminal"]);
});
