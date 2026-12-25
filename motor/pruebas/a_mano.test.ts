/**
 * Casos con respuesta conocida, en ciudades dibujadas a mano. Todo es plano salvo donde se dice lo
 * contrario: en llano, 100 metros son 71 segundos, 400 son 286 y 500 son 357.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { planear } from "../src/planear.ts";
import type { Ciudad, Consulta, Momento, Punto, Tarifa, TramoAPie, TramoEnVehiculo, Viaje } from "../src/tipos.ts";
import { armar, TODO_EL_DIA, type Descripcion, type Linea } from "./ciudad_chica.ts";
import { verificarViaje } from "./verificar.ts";

const TARIFAS: Tarifa[] = [
  { id: "micro", nombre: "Micro", centavos: 200 },
  { id: "teleferico", nombre: "Teleférico", centavos: 300, transbordo: 200 },
  { id: "minibus", nombre: "Minibús", centavos: 240, zonas: [[240, 300], [350, 240]] },
];

const linea = (paradas: number[], mas: Partial<Linea> = {}): Linea => ({
  modo: "micro", tarifa: "micro", paradas, tiempos: paradas.slice(1).map(() => 120), cada: 600, ...mas,
});
const cable = (paradas: number[]): Linea => linea(paradas, { modo: "teleferico", tarifa: "teleferico", cada: 12 });

/** Esquinas sobre una calle recta, a los metros que se digan; `null` corta la calle. */
function calleRecta(donde: (number | null)[], lineas: Linea[]): Ciudad {
  const nudos: Descripcion["nudos"] = [];
  const cuadras: Descripcion["cuadras"] = [];
  donde.forEach((x, i) => {
    if (x === null) return;
    nudos.push([x, 1000, 3600]);
    if (i > 0 && donde[i - 1] !== null) cuadras.push({ a: nudos.length - 2, b: nudos.length - 1, nombre: "Recta" });
  });
  // La esquina que quedó sola necesita una cuadra propia para poder pararse en ella.
  nudos.forEach(([x], n) => {
    if (cuadras.some((c) => c.a === n || c.b === n)) return;
    nudos.push([x, 1020, 3600]);
    cuadras.push({ a: n, b: nudos.length - 1 });
  });
  return armar({ nudos, cuadras, tarifas: TARIFAS, lineas });
}

const en = (x: number, y = 1000): Punto => ({ x, y });

/** Planea y de paso revisa que cada viaje se sostenga solo. */
function viajes(ciudad: Ciudad, consulta: Consulta): Viaje[] {
  const salida = planear(ciudad, consulta);
  for (const viaje of salida) verificarViaje(ciudad, consulta, viaje);
  return salida;
}

const vehiculos = (v: Viaje) => v.tramos.filter((t): t is TramoEnVehiculo => t.tipo === "en-vehiculo");
const aPie = (v: Viaje) => v.tramos.filter((t): t is TramoAPie => t.tipo === "a-pie");
const pasajes = (v: Viaje) => vehiculos(v).map((t) => t.centavos);

test("transbordo de teleférico: barato en la misma estación y caminando hasta 5 minutos, entero si es más", () => {
  // Dos líneas de cable separadas por `metros` a pie, y nada más que las una.
  const conSeparacion = (metros: number) =>
    metros === 0
      ? calleRecta([0, null, 6000, null, 12000], [cable([0, 1]), cable([1, 2])])
      : calleRecta([0, null, 6000, 6000 + metros, null, 12000], [cable([0, 1]), cable([2, 3])]);
  for (const [metros, esperado] of [[0, [300, 200]], [400, [300, 200]], [500, [300, 300]]] as const) {
    const [viaje, ...otros] = viajes(conSeparacion(metros), { desde: en(0), hasta: en(12000) });
    assert.equal(otros.length, 0);
    assert.deepEqual(pasajes(viaje), esperado, `a ${metros} m`);
    assert.equal(aPie(viaje).length, metros === 0 ? 0 : 1);
  }
  // Son 671 metros los que se caminan en 8 minutos.
  assert.equal(viajes(conSeparacion(670), { desde: en(0), hasta: en(12000) }).length, 1);
  assert.equal(viajes(conSeparacion(680), { desde: en(0), hasta: en(12000) }).length, 0);
});

test("caminar despacio hace perder el transbordo y después la combinación", () => {
  const ciudad = calleRecta([0, null, 6000, 6400, null, 12000], [cable([0, 1]), cable([2, 3])]);
  const consulta = { desde: en(0), hasta: en(12000) };
  assert.deepEqual(pasajes(viajes(ciudad, { ...consulta, paso: 1 })[0]), [300, 200]);
  assert.deepEqual(pasajes(viajes(ciudad, { ...consulta, paso: 1.3 })[0]), [300, 300]);
  assert.equal(viajes(ciudad, { ...consulta, paso: 1.7 }).length, 0);
  // Y caminando rápido se llega a más, aunque antes se haya preguntado a paso normal.
  const lejos = calleRecta([0, null, 6000, 6750, null, 12000], [cable([0, 1]), cable([2, 3])]);
  assert.equal(viajes(lejos, consulta).length, 0);
  assert.equal(viajes(lejos, { ...consulta, paso: 0.8 }).length, 1);
});

test("con zonas, lo que se paga depende de dónde se sube y dónde se baja, no de los metros", () => {
  const paradas = [0, 1, 2, 3];
  const ciudad = calleRecta([0, null, 3000, null, 6000, null, 9000], [
    linea(paradas, { modo: "minibus", tarifa: "minibus", zonas: [0, 0, 1, 0] }),
    linea(paradas.toReversed(), { modo: "minibus", tarifa: "minibus", zonas: [0, 1, 0, 0] }),
  ]);
  const cuesta = (desde: number, hasta: number) => viajes(ciudad, { desde: en(desde), hasta: en(hasta) })[0].centavos;
  assert.equal(cuesta(0, 3000), 240);
  assert.equal(cuesta(0, 6000), 300);
  assert.equal(cuesta(6000, 0), 350, "volver no cuesta lo mismo que ir");
  assert.equal(cuesta(0, 9000), 240, "se pasa por la otra zona, pero se baja en la misma");
});

test("caminar hasta pasar la curva sale más barato, y se ofrecen las dos maneras", () => {
  // La línea va lento, para que quien camina 600 metros alcance a llegar al mismo vehículo.
  const ciudad = calleRecta([0, 600, null, 9000], [
    linea([0, 1, 2], { modo: "minibus", tarifa: "minibus", zonas: [1, 0, 0], tiempos: [60, 900], cada: 60 }),
  ]);
  const salida = viajes(ciudad, { desde: en(0), hasta: en(9000) });
  assert.deepEqual(salida.map((v) => [v.centavos, vehiculos(v)[0].subeEn]), [[350, 0], [240, 1]]);
  assert.deepEqual(salida.map((v) => v.razones), [["mas-rapido", "menos-a-pie"], ["mas-barato"]]);
});

test("línea circular: se puede bajar donde empezó, pero no seguir a bordo después del final", () => {
  const ciudad = calleRecta([0, null, 3000, null, 6000, null, 9000], [linea([0, 1, 2, 3, 0])]);
  const [alInicio] = viajes(ciudad, { desde: en(6000), hasta: en(0) });
  assert.deepEqual(vehiculos(alInicio).map((t) => [t.subeEn, t.bajaEn]), [[2, 4]]);
  const [masAlla] = viajes(ciudad, { desde: en(6000), hasta: en(3000) });
  assert.deepEqual(vehiculos(masAlla).map((t) => [t.subeEn, t.bajaEn]), [[2, 4], [0, 1]]);
  assert.equal(masAlla.centavos, 400);
});

test("origen y destino en la misma cuadra: se va directo, sin pasar por la esquina", () => {
  const ciudad = armar({
    nudos: [[0, 1000, 3600], [1000, 1000, 3700]],
    cuadras: [{ a: 0, b: 1, nombre: "Empinada" }],
    tarifas: TARIFAS, lineas: [],
  });
  const [sube] = viajes(ciudad, { desde: en(200, 1014), hasta: en(600, 986) });
  const [baja] = viajes(ciudad, { desde: en(600, 986), hasta: en(200, 1014) });
  const [tramo] = aPie(sube);
  assert.deepEqual([...tramo.trazo], [200, 1014, 200, 1000, 600, 1000, 600, 986]);
  assert.deepEqual([tramo.metros, tramo.sube, tramo.baja, tramo.calles], [428, 40, 0, ["Empinada"]]);
  assert.deepEqual([aPie(baja)[0].sube, aPie(baja)[0].baja], [0, 40]);
  // Tobler: cuadra entera, 1014 s de subida y 715 de bajada. Más 10 s de cada recta de 14 metros.
  assert.equal(sube.segundos, Math.round(0.4 * 1014) + 20);
  assert.equal(baja.segundos, Math.round(0.4 * 715) + 20);
});

test("origen y destino en el mismo punto: un viaje de cero segundos", () => {
  const ciudad = calleRecta([0, 1000], []);
  const [viaje] = viajes(ciudad, { desde: en(500), hasta: en(500) });
  assert.deepEqual([viaje.segundos, viaje.tramos.length], [0, 1]);
});

test("se camina por la calle, no por el aire: metros, desnivel y nombres", () => {
  const ciudad = armar({
    nudos: [[0, 0, 3600], [300, 0, 3630], [300, 400, 3610], [600, 400, 3610]],
    cuadras: [
      { a: 0, b: 1, nombre: "Sucre" },
      { a: 2, b: 1, nombre: "Junín", medio: [{ x: 350, y: 200 }] },
      { a: 2, b: 3 },
    ],
    tarifas: TARIFAS, lineas: [],
  });
  const [viaje] = viajes(ciudad, { desde: en(100, 0), hasta: en(500, 400) });
  const [tramo] = aPie(viaje);
  assert.deepEqual([...tramo.trazo], [100, 0, 300, 0, 350, 200, 300, 400, 500, 400]);
  assert.deepEqual([tramo.metros, tramo.sube, tramo.baja], [812, 20, 20]);
  assert.deepEqual(tramo.calles, ["Sucre", "Junín"]);
});

test("destino al que no se llega: lista vacía", () => {
  const ciudad = calleRecta([0, 500, null, 9000, 9500], [linea([0, 1])]);
  assert.deepEqual(viajes(ciudad, { desde: en(0), hasta: en(9200) }), []);
  assert.deepEqual(viajes(ciudad, { desde: en(0), hasta: en(500, 9000) }), [], "a 8 km de toda calle");
});

test("hasta 25 minutos a pie para subir y hasta 45 si es todo caminando", () => {
  // En 25 minutos se hacen 2.098 metros; en 45, 3.777.
  const conParadaA = (metros: number) => calleRecta([0, metros, null, 9000], [linea([1, 2])]);
  assert.equal(viajes(conParadaA(2090), { desde: en(0), hasta: en(9000) }).length, 1);
  assert.equal(viajes(conParadaA(2110), { desde: en(0), hasta: en(9000) }).length, 0);
  const sinLineas = calleRecta([0, 1000, 2000, 3000, 4000], []);
  assert.equal(viajes(sinLineas, { desde: en(0), hasta: en(3770) })[0].vehiculos, 0);
  assert.equal(viajes(sinLineas, { desde: en(0), hasta: en(3785) }).length, 0);
});

test("todo bloqueado menos el teleférico", () => {
  const ciudad = calleRecta([0, null, 4000, null, 8000], [linea([0, 1, 2]), cable([0, 1, 2])]);
  const consulta = { desde: en(0), hasta: en(8000) };
  const modos = (salida: Viaje[]) => salida.flatMap(vehiculos).map((t) => ciudad.recorridos[t.recorrido].modo);
  assert.deepEqual(modos(viajes(ciudad, consulta)), ["teleferico", "micro"]);
  const bloqueos = [{ ...en(2000), radio: 100 }, { ...en(6000), radio: 100 }];
  assert.deepEqual(modos(viajes(ciudad, { ...consulta, bloqueos })), ["teleferico"]);
});

test("un bloqueo obliga a bajarse, cruzar a pie y volver a subir", () => {
  const ciudad = calleRecta([0, null, 3000, 3300, null, 9000], [linea([0, 1, 2, 3])]);
  const consulta = { desde: en(0), hasta: en(9000) };
  assert.equal(viajes(ciudad, consulta)[0].vehiculos, 1);
  const bloqueos = [{ ...en(3150, 1040), radio: 50 }];
  const [viaje, ...otros] = viajes(ciudad, { ...consulta, bloqueos });
  assert.equal(otros.length, 0);
  assert.deepEqual(vehiculos(viaje).map((t) => [t.subeEn, t.bajaEn]), [[0, 1], [2, 3]]);
  assert.deepEqual(aPie(viaje).map((t) => t.metros), [300]);
  assert.equal(viaje.centavos, 400);
  // El borde del círculo cuenta como bloqueo; un metro más allá ya no.
  const rozando = (radio: number) => viajes(ciudad, { ...consulta, bloqueos: [{ ...en(3150, 1040), radio }] })[0].vehiculos;
  assert.deepEqual([rozando(40), rozando(39)], [2, 1]);
});

test("el bloqueo se mira en el dibujo del recorrido, no en la recta entre paradas", () => {
  const ciudad = calleRecta([0, null, 4000], [linea([0, 1], { medios: [[{ x: 2000, y: 3000 }]] })]);
  const con = (p: Punto) => viajes(ciudad, { desde: en(0), hasta: en(4000), bloqueos: [{ ...p, radio: 100 }] }).length;
  assert.equal(con(en(2000, 1000)), 1);
  assert.equal(con(en(1000, 2000)), 0);
});

test("horario: antes de abrir se espera hasta una hora, y después de cerrar ya no hay", () => {
  const ciudad = calleRecta([0, null, 9000], [
    linea([0, 1], { horario: [[360, 1320], [420, 1500], null, [420, 1260]] }),
  ]);
  const alas = (minutos: number, dia: Momento["dia"] = 0) =>
    viajes(ciudad, { desde: en(0), hasta: en(9000), momento: { minutos, dia } }).map((v) => vehiculos(v)[0].espera);
  assert.deepEqual(alas(600), [300], "la mitad de lo que tarda en pasar uno");
  assert.deepEqual(alas(350), [600 + 300], "faltan 10 minutos para que abra");
  assert.deepEqual(alas(300), [3600 + 300]);
  assert.deepEqual(alas(299), []);
  assert.deepEqual(alas(1320), [300]);
  assert.deepEqual(alas(1321), []);
  assert.deepEqual(alas(600, 2), [], "domingo no hay");
  assert.deepEqual([alas(1260, 3), alas(1261, 3)], [[300], []], "en feriado cierra antes");
  assert.deepEqual(alas(30, 1), [300], "a la 0:30 todavía vale la franja que cierra a la 1:00");
  assert.deepEqual(alas(61, 1), []);
});

test("si cierra mientras se llega a la parada, no se puede subir", () => {
  const ciudad = calleRecta([0, 1000, null, 9000], [linea([1, 2], { horario: [[300, 720], null, null, null] })]);
  const quedan = (minutos: number) =>
    viajes(ciudad, { desde: en(0), hasta: en(9000), momento: { minutos, dia: 0 } }).length;
  // Son 715 segundos hasta la parada: saliendo a las 11:48 se llega justo; a las 11:49, no.
  assert.deepEqual([quedan(708), quedan(709)], [1, 0]);
});

test("con dos líneas que sirven se espera menos", () => {
  /** La línea que se toma pasa cada 10 minutos y tarda 120 segundos; la otra cambia. */
  const con = (otra: Partial<Linea>, consulta: Partial<Consulta> = {}) => {
    const ciudad = calleRecta([0, null, 9000], [linea([0, 1]), linea([0, 1], { cada: 700, ...otra })]);
    const [tramo] = viajes(ciudad, { desde: en(0), hasta: en(9000), ...consulta }).flatMap(vehiculos);
    assert.equal(tramo.recorrido, 0);
    return [tramo.tambien, tramo.espera];
  };
  const juntas = [[1], 162]; // 1 / (1/600 + 1/700) = 323 segundos entre uno y otro
  const sola = [[], 300];
  assert.deepEqual(con({ tiempos: [150] }), juntas, "tarda justo 1,25 veces");
  assert.deepEqual(con({ tiempos: [151] }), sola);
  assert.deepEqual(con({ modo: "minibus", tarifa: "minibus" }), sola, "cuesta otra cosa");
  const porZonas = { modo: "minibus", tarifa: "minibus" } as const;
  const zonas = [linea([0, 1], { ...porZonas, zonas: [0, 0] }), linea([0, 1], { ...porZonas, cada: 700, zonas: [0, 1] })];
  const [enZonas] = viajes(calleRecta([0, null, 9000], zonas), { desde: en(0), hasta: en(9000) }).flatMap(vehiculos);
  assert.deepEqual([enZonas.tambien, enZonas.espera], sola, "misma tarifa, pero se baja en otra zona");
  assert.deepEqual(con({ modo: "trufi" }, { modos: ["micro"] }), sola, "no se pidió ese modo");
  assert.deepEqual(con({ medios: [[{ x: 4000, y: 2000 }]] }, { bloqueos: [{ x: 4000, y: 2000, radio: 9 }] }), sola);
  assert.deepEqual(con({ horario: [[0, 599], null, null, null] }, { momento: { minutos: 600, dia: 0 } }), sola);
});

test("una ciudad mal armada se rechaza diciendo qué tiene", () => {
  const con = (tarifa: Tarifa, zonas = [0, 0]) => {
    const ciudad = armar({
      nudos: [[0, 0, 3600], [100, 0, 3600]], cuadras: [{ a: 0, b: 1 }], tarifas: [tarifa],
      lineas: [linea([0, 1], { tarifa: "x", zonas })],
    });
    return () => planear(ciudad, { desde: en(0, 0), hasta: en(100, 0) });
  };
  const base = { id: "x", nombre: "X", centavos: 200 };
  assert.throws(con({ ...base, id: "otra" }), /tarifa «x», que no existe/);
  assert.throws(con({ ...base, zonas: [[200]], transbordo: 100 }), /no se pueden combinar/);
  assert.throws(con({ ...base, zonas: [[200]] }, [0, 1]), /una zona que la tarifa «x» no tiene/);
  assert.throws(con(base, [0]), /le faltan o le sobran zonas/);
  assert.throws(con(base, [0, 40]), /solo entiende 31/);
  assert.throws(() => planear(calleRecta([0, 100], []), { desde: en(0), hasta: en(9), paso: 0 }), RangeError);
});

test("el horario de todo el día no se corta a medianoche", () => {
  const ciudad = calleRecta([0, 1000, null, 9000], [linea([1, 2], { horario: TODO_EL_DIA })]);
  assert.equal(viajes(ciudad, { desde: en(0), hasta: en(9000), momento: { minutos: 1435, dia: 0 } }).length, 1);
});
