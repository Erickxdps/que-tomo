/**
 * Todos los pasos juntos: se escriben archivos crudos de una ciudad inventada, con el formato de Overpass y de SRTM, y
 * se arma. Son dos avenidas paralelas de ocho kilómetros que bajan de oeste (El Alto) a este (la zona Sur), unidas por
 * una bocacalle cada 400 metros, menos la 18, que falta. Por la Panorámica va un minibús; el PumaKatari sale por ella y
 * sigue por la Costanera.
 * Junto a la Panorámica hay dos líneas de teleférico que comparten una estación.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { gzipSync } from "node:zlib";
import { aGrados } from "../../motor/src/marco.ts";
import { planear } from "../../motor/src/planear.ts";
import type { Ciudad, Lugar, Recorrido } from "../../motor/src/tipos.ts";
import { armarCiudad, nombrarEsquinas, type Receta } from "../src/armar.ts";
import { armarRed } from "../src/calles.ts";
import { Conector } from "../src/conectar.ts";
import { largoDe } from "../src/geometria.ts";
import type { Hito } from "../src/hitos.ts";
import type { Etiquetas } from "../src/osm.ts";
import { SEGUNDOS_POR_PARADA } from "../src/tiempos.ts";
import { armarVias, del, enFila, MARCO, type Calle, type Puntos } from "./mapa_chico.ts";
import { REGLAS } from "./reglas.ts";

type Par = [x: number, y: number];
const punto = ([x, y]: Par) => aGrados(MARCO, { x, y });

/** En metros: cuánto se avanzó por la Panorámica y cuánto se está al norte de ella. La Costanera queda a 600. */
const lugar = (avance: number, alNorte = 0): Par => [500 + avance, 2000 + alNorte];
/** Un nudo cada 200 metros: 0 a 40 en la Panorámica y 300 a 340 en la Costanera. Los 100 y los 200 son bocacalles. */
const DONDE = new Map<number, Par>(del(0, 40).flatMap((i): [number, Par][] => [
  [100 + i, lugar(200 * i, -200)], [i, lugar(200 * i)], [300 + i, lugar(200 * i, 600)], [200 + i, lugar(200 * i, 800)],
]));

const via = (id: number, nodes: number[], tags: Etiquetas) =>
  ({ type: "way", id, nodes, tags, geometry: nodes.map((n) => punto(DONDE.get(n)!)) });
const PANORAMICA = [1, 2, 3, 4].map((k) => via(k, del(10 * k - 10, 10 * k), { highway: "primary", name: "Avenida Panorámica" }));
const COSTANERA = [11, 12, 13, 14].map((k) =>
  via(k, del(10 * k + 190, 10 * k + 200), { highway: "secondary", name: "Avenida Costanera" }));
/** La 11, junto a la Plaza Vieja, no tiene nombre en el mapa. */
const BOCACALLES = del(1, 21).filter((k) => k !== 18).map((k) => {
  const i = 2 * k - 2;
  return via(50 + k, [100 + i, i, 300 + i, 200 + i], { highway: "residential", ...(k !== 11 && { name: `Calle ${k}` }) });
});

const nodo = (id: number, donde: Par, tags: Etiquetas) => ({ type: "node", id, tags, ...punto(donde) });
/** Las paradas del Puma hacia el este van en la vereda sur, a la derecha del que avanza. */
const paradaDelPuma = (id: number, nombre: string, donde: Par) =>
  nodo(id, donde, { highway: "bus_stop", name: `PumaKatari - ${nombre} (Ida)` });
const CAFE = [lugar(1000, 90), lugar(3000, 90)];
const BLANCA = [lugar(400, -90), lugar(1050, -90), lugar(2000, -90), lugar(2600, -90)];
const estacion = (id: number, nombre: string, donde: Par) => nodo(id, donde, { name: `Estación ${nombre}`, aerialway: "station" });
const SITIOS = [
  nodo(901, lugar(50, 40), { name: "Ceja - Reloj", place: "square" }),
  nodo(902, lugar(4100, 60), { name: "Plaza Vieja", place: "square" }),
  // Un lugar puede ser un punto o el contorno de un edificio: de ese viene solo el centro.
  { type: "way", id: 903, tags: { name: "Mercado Nuevo", amenity: "marketplace" }, center: punto(lugar(7900, 40)) },
  // De la Cancha a la Feria y de la Feria al Mercado hay kilómetros sin paradas: en el mapa faltan.
  paradaDelPuma(916, "Feria", lugar(6000, 590)),
  paradaDelPuma(911, "Reloj", lugar(20, -10)), paradaDelPuma(912, "Colegio", lugar(700, -10)),
  paradaDelPuma(913, "Cancha", lugar(1250, -10)), paradaDelPuma(914, "Mercado", lugar(7950, 590)),
  paradaDelPuma(915, "Escuela", lugar(1000, 10)), // en la vereda norte: es para la vuelta
  ...["Busch / Jach'a", "Las Villas / Ch'iyar"].map((n, i) => estacion(921 + i, n, CAFE[i])),
  ...["Villarroel", "Busch", "Plaza Triangular", "San Jorge / Jalsuri"].map((n, i) => estacion(931 + i, n, BLANCA[i])),
];

const relacion = (id: number, tags: Etiquetas, members: object[]) => ({ type: "relation", id, tags, members });
const calles = (...ids: number[]) => ids.map((ref) => ({ type: "way", ref, role: "" }));
/** Un cable recto con sus estaciones, que están numeradas desde `primera`. */
const cable = (id: number, name: string, primera: number, donde: Par[]) => relacion(id, { route: "aerialway", name }, [
  ...donde.map((p, i) => ({ type: "node", ref: primera + i, role: "stop", ...punto(p) })),
  { type: "way", ref: 70 + id, role: "", geometry: donde.map(punto) },
]);
const RELACIONES = [
  relacion(1, { route: "bus", name: "MiniBus 7: Reloj → Mercado", opening_hours: "Mo-Fr 06:00-22:00" }, calles(3, 1, 2, 4)),
  relacion(2, { route: "bus", name: "PumaKatari - Reloj → Mercado - IDA", ref: "PumaKatari-Costanera", colour: "#f79439" },
    calles(1, 56, 12, 13, 14)),
  relacion(3, { route: "bus", name: "MiniBus 8" }, calles(2)),
  cable(4, "Línea Café: Busch → Las Villas", 921, CAFE), cable(5, "Línea Blanca: Villarroel → San Jorge", 931, BLANCA),
];

/** Un límite es un rectángulo de todo el alto del mapa. */
const limite = (id: number, desde: number, hasta: number) => {
  const borde = [lugar(desde, -1500), lugar(hasta, -1500), lugar(hasta, 3000), lugar(desde, 3000)];
  return relacion(id, {}, [{ type: "way", role: "outer", geometry: [...borde, borde[0]].map(punto) }]);
};
const LIMITES = [limite(4499832, -400, 2700), limite(10012642, 6100, 9000), limite(10012641, 9100, 9200)];

const carpeta = mkdtempSync(join(tmpdir(), "ciudad-"));
after(() => rmSync(carpeta, { recursive: true }));

function escribir(nombre: string, elements: object[]): string {
  const ruta = join(carpeta, nombre);
  writeFileSync(ruta, JSON.stringify({ osm3s: { timestamp_osm_base: "2026-12-25T10:00:00Z" }, elements }));
  return ruta;
}

/** Una hoja de 2 × 2 alturas: un plano inclinado que en este mapa va de 4.000 metros al oeste a 3.000 al este. */
function escribirAlturas(): string {
  const bytes = Buffer.alloc(8);
  [12_000, 2000, 12_000, 2000].forEach((m, i) => bytes.writeInt16BE(m, 2 * i));
  const ruta = join(carpeta, "S17W069.hgt.gz");
  writeFileSync(ruta, gzipSync(bytes));
  return ruta;
}

const RECETA: Receta = {
  nombre: "Ciudad de prueba",
  marco: [-16.6, -68.2, -16.5, -68.1],
  // Algunas calles cruzan el borde entre los dos cuadros y vienen en los dos.
  calles: [
    escribir("calles_0.json", [...PANORAMICA.slice(0, 2), ...BOCACALLES]),
    escribir("calles_1.json", [...PANORAMICA.slice(1), ...COSTANERA]),
  ],
  recorridos: escribir("recorridos.json", RELACIONES),
  sitios: [escribir("sitios.json", SITIOS)],
  limites: escribir("limites.json", LIMITES),
  alturas: { archivo: escribirAlturas(), sur: -17, oeste: -69 },
  servicio: new URL("../servicio.json", import.meta.url).pathname,
  hitos: [
    ["Ceja - Reloj", "Plaza", "Ceja", 3], ["Plaza Vieja", "Plaza", "Plaza Vieja", 2],
    ["Mercado Nuevo", "Mercado", "Mercado Nuevo", 2],
  ],
};
const { ciudad, informe } = armarCiudad(RECETA);
const elDe = (id: string): Recorrido => ciudad.recorridos.find((r) => r.id === id)!;
const nombres = (c: Ciudad, r: Recorrido) => Array.from(r.paradas, (p) => c.paradas.get(p)!);

for (const [nombre, regla] of Object.entries(REGLAS)) test(`en una ciudad inventada: ${nombre}`, () => regla(ciudad));

test("de cinco relaciones salen cuatro líneas de ida y vuelta, y la que sobra dice por qué", () => {
  assert.deepEqual(ciudad.recorridos.map((r) => `${r.id} ${r.nombre}: ${r.desde} → ${r.hasta}`), [
    "r1 Minibús 7: Ceja → Mercado Nuevo", "r1v Minibús 7: Mercado Nuevo → Ceja",
    "r2 PumaKatari Costanera: Ceja → Mercado Nuevo", "r2v PumaKatari Costanera: Mercado Nuevo → Ceja",
    "r5 Línea Blanca: Plaza Villarroel → Av. Poeta (San Jorge)", "r5v Línea Blanca: Av. Poeta (San Jorge) → Plaza Villarroel",
    "r4 Línea Café: Monumento Busch → Las Villas", "r4v Línea Café: Las Villas → Monumento Busch",
  ]);
  assert.deepEqual(informe.descartados, [{ id: 3, nombre: "MiniBus 8", motivo: "es un trozo suelto de 2.0 km" }]);
  assert.deepEqual([informe.relaciones, informe.lineas, informe.soloUnSentido, informe.pedazosJuntados], [5, 4, [], 1]);
  assert.deepEqual([ciudad.nombre, ciudad.fecha], ["Ciudad de prueba", "2026-12-25"]);
});

test("el minibús para en las esquinas con nombre y cobra según la zona", () => {
  const r = elDe("r1");
  assert.deepEqual([r.modo, r.tarifa, r.por, r.color], ["minibus", "minibus", ["Plaza Vieja"], ""]);
  assert.deepEqual(r.horario, [[360, 1320], null, null, null]);
  assert.equal(nombres(ciudad, r)[1], "Av. Panorámica y Calle 2");
  // Con el nombre de una sola calle no se encuentra la esquina: se agrega algo conocido que esté al lado.
  assert.equal(nombres(ciudad, r)[10], "Av. Panorámica (Plaza Vieja)");
  // De la calle 17 a la 19 hay 800 metros: igual para en el medio, y tarda lo mismo hasta ahí que desde ahí.
  assert.deepEqual(nombres(ciudad, r).slice(16, 19), ["Av. Panorámica y Calle 17", "Av. Panorámica", "Av. Panorámica y Calle 19"]);
  assert.ok(Math.abs(r.llegada[18] - 2 * r.llegada[17] + r.llegada[16]) <= 1);
  // El Alto hasta el metro 2.700, la zona Sur desde el 6.100 y en el medio el centro.
  assert.deepEqual([...new Set(r.zona)], [0, 1, 2]);
  assert.deepEqual([r.zona.lastIndexOf(0), r.zona.indexOf(2)], [6, 16]);
  assert.deepEqual([...new Set(elDe("r1v").zona)], [2, 1, 0]);
});

test("el PumaKatari para donde el mapa dice, y donde el mapa no dice nada la parada queda por confirmar", () => {
  const r = elDe("r2");
  const suyas = nombres(ciudad, r);
  assert.deepEqual([suyas.slice(0, 3), suyas.at(-1)], [["Reloj", "Colegio", "Cancha"], "Mercado"]);
  assert.ok(!suyas.includes("Escuela") && nombres(ciudad, elDe("r2v")).includes("Escuela"));
  const supuestas = suyas.slice(3, -1);
  const enLaCostanera = supuestas.filter((n) => n.includes("Costanera"));
  assert.ok(enLaCostanera.length >= 10, `${supuestas}`);
  for (const n of enLaCostanera) assert.match(n, /^Av\. Costanera y Calle \d+ \(parada por confirmar\)$/);
  // No se pone en duda la esquina donde también para un minibús, ni la Feria, que es una suposición solo para la vuelta.
  const seguras = supuestas.filter((n) => !n.includes("Costanera"));
  assert.deepEqual(seguras, ["Av. Panorámica y Calle 5", "Av. Panorámica y Calle 6", "Feria"]);
  assert.deepEqual([r.color, new Set(r.zona).size], ["#F79439", 1]);
  // El dibujo va de la primera parada, a 20 metros de donde empieza la calle, a la última, 50 metros antes del final.
  assert.ok(Math.abs(largoDe(r.trazo) - (1980 + 600 + 5950)) < 3, `${largoDe(r.trazo)}`);
});

test("entre las mismas dos esquinas el PumaKatari anda más rápido que el minibús, pero se detiene en la parada", () => {
  const tarda = (id: string) => {
    const r = elDe(id);
    const [desde, hasta] = [5, 6].map((k) => r.llegada[nombres(ciudad, r).indexOf(`Av. Panorámica y Calle ${k}`)]);
    return hasta - desde;
  };
  const andando = tarda("r1") / 1.35;
  assert.ok(Math.abs(tarda("r2") - andando - SEGUNDOS_POR_PARADA) < 2, `${tarda("r2")} y ${andando}`);
});

test("el teleférico tarda lo que dice su sitio oficial, y de vuelta los mismos tramos al revés", () => {
  assert.deepEqual([[...elDe("r4").llegada], elDe("r4").color], [[0, 227], "#8B5A2B"]);
  // Entre estaciones: 237, 288 y 196 segundos.
  assert.deepEqual([[...elDe("r5").llegada], [...elDe("r5v").llegada]], [[0, 237, 525, 721], [0, 196, 484, 721]]);
  assert.deepEqual(elDe("r5v").por, ["Plaza Triangular", "Monumento Busch"]);
});

test("en una estación con dos líneas se pasa de una a la otra por un pasillo", () => {
  const { calles } = ciudad;
  const enBusch = (id: string) => elDe(id).paradas[nombres(ciudad, elDe(id)).indexOf("Monumento Busch")];
  const [a, b] = [enBusch("r4"), enBusch("r5")].sort((p, q) => p - q);
  assert.notEqual(a, b);
  assert.ok(calles.a.some((de, c) => de === a && calles.b[c] === b));
});

test("las alturas salen de la hoja: se baja de oeste a este", () => {
  const { calles, relieve } = ciudad;
  const r = elDe("r1");
  const baja = calles.altura[r.paradas[0]] - calles.altura[r.paradas.at(-1)!];
  assert.ok(Math.abs(baja - 750) < 10, `${baja}`);
  assert.ok(Math.abs(relieve.alturas[0] - 4000) <= 1 && Math.abs(relieve.alturas[relieve.columnas - 1] - 3000) < 10);
  // Subir cuesta más que bajar, también en vehículo.
  assert.ok(elDe("r1v").llegada.at(-1)! > r.llegada.at(-1)!);
});

test("en esa ciudad se puede viajar, y se paga lo que dice la tarifa", () => {
  const [desde, hasta] = [lugar(100, -150), lugar(7800, -150)].map(([x, y]) => ({ x, y }));
  const enMinibus = planear(ciudad, { desde, hasta, modos: ["minibus"] });
  assert.deepEqual(enMinibus.map((v) => [v.vehiculos, v.centavos]), [[1, ciudad.tarifas.get("minibus")!.zonas![0][2]]]);
  const [tramo] = enMinibus[0].tramos.filter((t) => t.tipo === "en-vehiculo");
  assert.equal(ciudad.recorridos[tramo.recorrido].id, "r1");
});

test("una parada se nombra por sus calles, por algo conocido que esté cerca o por la esquina de al lado", () => {
  const calles: Calle[] = [
    { id: 1, nudos: del(0, 20), etiquetas: { highway: "primary", name: "Avenida Arce" } },
    { id: 2, nudos: [5, 30], etiquetas: { name: "Calle Goitia" } }, { id: 3, nudos: [10, 31], etiquetas: {} },
    // Pasa cerca, pero no se cruza con la Arce.
    { id: 4, nudos: [33, 32, 34], etiquetas: { name: "Calle Campos" } }, { id: 5, nudos: [32, 35], etiquetas: { name: "Calle Belisario" } },
    { id: 6, nudos: [10, 36, 33], etiquetas: {} },
  ];
  const puntos: Puntos = {
    ...enFila(0, 21), 30: [1500, 1200], 31: [2000, 800], 32: [2100, 1050], 33: [2050, 1050], 34: [2300, 1050],
    35: [2100, 1300], 36: [2000, 1040],
  };
  const red = armarRed(armarVias(puntos, calles).values(), MARCO);
  const conector = new Conector(red);
  const en = (x: number, y = 1000) => conector.enLaCuadra(x, y, 5)!;
  const [aCien, aDoscientos, junto, sinNombre] = [en(1600), en(1700), en(2900), en(2000, 900)];
  const paradas = [5, aCien, aDoscientos, 10, junto, sinNombre];
  const nombrar = (hitos: Hito[], zonas: Lugar[]) => {
    const suyos = new Map([[aDoscientos, "Ya tenía nombre"]]);
    nombrarEsquinas(red, new Set(paradas), hitos, zonas, suyos);
    return paradas.map((n) => suyos.get(n));
  };
  assert.deepEqual(nombrar([], []), ["Av. Arce y Goitia", "Av. Arce y Goitia", "Ya tenía nombre", "Av. Arce", "Av. Arce", ""]);
  // Un lugar muy conocido dice más que la esquina; una zona, menos.
  const zona = (x: number): Lugar => ({ nombre: "Sopocachi", tipo: "Zona", x, y: 1100, peso: 1 });
  assert.deepEqual(nombrar([{ nombre: "Plaza Isabel", fama: 3, x: 1700, y: 1100 }], [zona(2000)]), [
    "Av. Arce y Goitia", "Av. Arce (Plaza Isabel)", "Ya tenía nombre", "Av. Arce (Sopocachi)", "Av. Arce", "Cerca de Sopocachi",
  ]);
  assert.equal(nombrar([], [zona(1600)])[1], "Av. Arce y Goitia");
  // Sin calle con nombre se busca una zona más lejos: es lo único que hay para decir.
  assert.deepEqual(nombrar([], [zona(2400)]).slice(3), ["Av. Arce", "Av. Arce", "Cerca de Sopocachi"]);
});
