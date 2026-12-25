/**
 * Ciudades de mentira para las pruebas: `armar` convierte una descripción corta en una `Ciudad`
 * completa, y `ciudadAlAzar` inventa descripciones con semilla. Son chicas a propósito, para que el
 * oráculo pueda probar todas las combinaciones, pero enredadas: paradas a pasos unas de otras, líneas que
 * dan la vuelta, tarifas que se cruzan y calles que suben más de lo que bajan.
 */
import { segundosAPie } from "../src/paso.ts";
import type { Bloqueo, Ciudad, Consulta, Horario, Modo, Punto, Recorrido, Tarifa } from "../src/tipos.ts";

export interface Linea {
  modo: Modo;
  tarifa: string;
  /** Números de nudo, en orden de paso. */
  paradas: number[];
  /** Segundos entre cada parada y la siguiente. */
  tiempos: number[];
  cada: number;
  horario?: Horario;
  linea?: string;
  por?: string[];
  /** La zona de cada parada; si falta, todas son la 0. */
  zonas?: number[];
  /** Puntos del trazo entre la parada i y la siguiente. */
  medios?: Punto[][];
}

export interface Descripcion {
  /** x, y, altura. */
  nudos: [number, number, number][];
  cuadras: { a: number; b: number; medio?: Punto[]; nombre?: string }[];
  tarifas: Tarifa[];
  lineas: Linea[];
}

export const TODO_EL_DIA: Horario = [[0, 1440], [0, 1440], [0, 1440], [0, 1440]];

export function armar({ nudos, cuadras, tarifas, lineas }: Descripcion): Ciudad {
  const nombres = ["", ...new Set(cuadras.map((c) => c.nombre ?? "").filter((n) => n !== ""))];
  const trazos = cuadras.map(({ a, b, medio = [] }) =>
    [{ x: nudos[a][0], y: nudos[a][1] }, ...medio, { x: nudos[b][0], y: nudos[b][1] }]);
  const metros = trazos.map((t) => Math.max(1, Math.round(largo(t))));

  const salidas: { vecino: number; ida: number; cuadra: number }[][] = nudos.map(() => []);
  cuadras.forEach(({ a, b }, c) => {
    const desnivel = nudos[b][2] - nudos[a][2];
    salidas[a].push({ vecino: b, ida: segundosAPie(metros[c], desnivel, false), cuadra: c });
    salidas[b].push({ vecino: a, ida: segundosAPie(metros[c], -desnivel, false), cuadra: c });
  });
  const aristas = salidas.flat();
  const inicio = [0];
  for (const s of salidas) inicio.push(inicio.at(-1)! + s.length);
  const trazoInicio = [0];
  for (const { medio = [] } of cuadras) trazoInicio.push(trazoInicio.at(-1)! + 2 * medio.length);

  const relieve = { paso: 100, columnas: 40, filas: 40 };
  return {
    nombre: "De mentira",
    fecha: "2026-01-01",
    marco: { lat0: -16.5, lon0: -68.2, metrosPorLat: 111195, metrosPorLon: 106600, ancho: 4000, alto: 4000 },
    calles: {
      nudos: nudos.length,
      x: Int32Array.from(nudos, (n) => n[0]),
      y: Int32Array.from(nudos, (n) => n[1]),
      altura: Int16Array.from(nudos, (n) => n[2]),
      inicio: Int32Array.from(inicio),
      vecino: Int32Array.from(aristas, (e) => e.vecino),
      ida: Uint16Array.from(aristas, (e) => e.ida),
      cuadra: Int32Array.from(aristas, (e) => e.cuadra),
      cuadras: cuadras.length,
      a: Int32Array.from(cuadras, (c) => c.a),
      b: Int32Array.from(cuadras, (c) => c.b),
      metros: Uint16Array.from(metros),
      clase: new Uint8Array(cuadras.length).fill(4),
      nombre: Uint16Array.from(cuadras, (c) => nombres.indexOf(c.nombre ?? "")),
      trazoInicio: Int32Array.from(trazoInicio),
      trazo: Int32Array.from(cuadras.flatMap((c) => (c.medio ?? []).flatMap((p) => [p.x, p.y]))),
      nombres,
    },
    recorridos: lineas.map((l, i) => armarRecorrido(l, i, nudos)),
    paradas: new Map(lineas.flatMap((l) => l.paradas.map((n): [number, string] => [n, `Parada ${n}`]))),
    tarifas: new Map(tarifas.map((t) => [t.id, t])),
    lugares: [],
    relieve: {
      ...relieve,
      alturas: Int16Array.from({ length: 1600 }, (_, i) => 3600 + (i % 40) * 5 + Math.floor(i / 40) * 3),
    },
  };
}

function armarRecorrido(l: Linea, numero: number, nudos: Descripcion["nudos"]): Recorrido {
  const llegada = [0];
  const trazo = [nudos[l.paradas[0]][0], nudos[l.paradas[0]][1]];
  const enTrazo = [0];
  l.tiempos.forEach((t, i) => {
    llegada.push(llegada[i] + t);
    for (const p of l.medios?.[i] ?? []) trazo.push(p.x, p.y);
    const n = nudos[l.paradas[i + 1]];
    trazo.push(n[0], n[1]);
    enTrazo.push(trazo.length / 2 - 1);
  });
  return {
    id: `r${numero}`,
    linea: l.linea ?? `linea-${numero}`,
    modo: l.modo,
    nombre: `Línea ${numero}`,
    desde: "",
    hasta: "",
    por: l.por ?? [],
    color: "#000000",
    tarifa: l.tarifa,
    cada: l.cada,
    horario: l.horario ?? TODO_EL_DIA,
    paradas: Int32Array.from(l.paradas),
    llegada: Int32Array.from(llegada),
    trazo: Int32Array.from(trazo),
    enTrazo: Int32Array.from(enTrazo),
    zona: Uint8Array.from(l.zonas ?? l.paradas.map(() => 0)),
  };
}

function largo(puntos: Punto[]): number {
  let total = 0;
  for (let i = 1; i < puntos.length; i++) {
    total += Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y);
  }
  return total;
}

/** Números al azar que salen siempre iguales con la misma semilla (mulberry32). */
export class Azar {
  private s: number;

  constructor(semilla: number) {
    this.s = Math.imul(semilla, 0x9e3779b1) >>> 0;
  }

  /** De 0 a 1, sin llegar a 1. */
  parte(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Un entero entre los dos, ambos incluidos. */
  entero(desde: number, hasta: number): number {
    return desde + Math.floor(this.parte() * (hasta - desde + 1));
  }

  uno<T>(cosas: readonly T[]): T {
    return cosas[this.entero(0, cosas.length - 1)];
  }

  pasa(probabilidad: number): boolean {
    return this.parte() < probabilidad;
  }
}

const TARIFAS: Tarifa[] = [
  // Ir no cuesta lo mismo que volver, y dos tramos cortos a veces salen menos que uno largo.
  { id: "minibus", nombre: "Minibús", centavos: 100, zonas: [[240, 300, 500], [350, 200, 260], [420, 310, 100]] },
  { id: "trufi", nombre: "Trufi", centavos: 200, zonas: [[300, 200, 450], [250, 350, 280], [200, 480, 320]] },
  { id: "micro", nombre: "Micro", centavos: 150 },
  { id: "pumakatari", nombre: "PumaKatari", centavos: 300, transbordo: 100 },
  { id: "teleferico", nombre: "Teleférico", centavos: 300, transbordo: 200 },
  // No existe en La Paz: transbordo gratis, para que la rebaja pese más que cualquier otra cosa.
  { id: "gratis", nombre: "Gratis", centavos: 250, transbordo: 0 },
];

export function ciudadAlAzar(semilla: number): Ciudad {
  const azar = new Azar(semilla);
  // Cuadradas o alargadas: en las alargadas no alcanza con caminar y hay que hacer varios transbordos.
  const [lado, filas] = azar.uno([[3, 3], [4, 4], [6, 2], [9, 2]]);
  const alargada = lado > 2 * filas;
  const entre = azar.uno([300, 420, 560]);
  const nudos: [number, number, number][] = [];
  for (let i = 0; i < lado * filas; i++) {
    nudos.push([
      200 + (i % lado) * entre + azar.entero(-60, 60),
      200 + Math.floor(i / lado) * entre + azar.entero(-60, 60),
      3600 + azar.entero(0, 60),
    ]);
  }
  const cuadras: Descripcion["cuadras"] = [];
  const cruzar = (a: number, b: number) => {
    if (azar.pasa(0.2)) return;
    const medio = azar.pasa(0.3)
      ? [{ x: Math.round((nudos[a][0] + nudos[b][0]) / 2) + azar.entero(-50, 50), y: Math.round((nudos[a][1] + nudos[b][1]) / 2) + azar.entero(-50, 50) }]
      : [];
    // La mitad al revés, para que ir de `a` hacia `b` no sea siempre ir al este o al norte.
    const [p, q] = azar.pasa(0.5) ? [a, b] : [b, a];
    cuadras.push({ a: p, b: q, medio, nombre: azar.uno(["", "Murillo", "Sucre", "Camacho"]) });
  };
  for (let i = 0; i < nudos.length; i++) {
    if (i % lado < lado - 1) cruzar(i, i + 1);
    if (i + lado < nudos.length) cruzar(i, i + lado);
  }
  if (cuadras.length === 0) cuadras.push({ a: 0, b: 1 });

  // Pocas esquinas con parada, para que las líneas se encuentren.
  const conParada = nudos.map((_, i) => i).filter((i) => i < 2 || azar.pasa(0.6));
  /** En las alargadas las líneas son cortas: para cruzar la ciudad hay que encadenar varias. */
  const cerca = (n: number) => conParada.filter((m) => m !== n && (!alargada || Math.abs((m % lado) - (n % lado)) <= 3));
  const modos: Record<string, Modo[]> = {
    minibus: ["minibus"], trufi: ["trufi", "minibus"], micro: ["micro"], pumakatari: ["pumakatari"], teleferico: ["teleferico"],
    gratis: ["teleferico", "pumakatari"],
  };
  // La ciudad en franjas, con algunas esquinas cambiadas: así hay líneas que salen de una zona y vuelven.
  const zonaDeNudo = nudos.map((_, i) => (azar.pasa(0.25) ? azar.entero(0, 2) : Math.floor((3 * (i % lado)) / lado)));
  const conZonas = new Set(TARIFAS.filter((t) => t.zonas).map((t) => t.id));

  const lineas = Array.from({ length: alargada ? azar.entero(5, 7) : azar.entero(3, 5) }, (): Linea => {
    const paradas = [azar.uno(conParada.filter((n) => cerca(n).length > 0))];
    const cuantas = azar.entero(2, alargada ? 3 : 5);
    while (paradas.length < cuantas) paradas.push(azar.uno(cerca(paradas.at(-1)!)));
    if (azar.pasa(0.25) && paradas.at(-1) !== paradas[0]) paradas.push(paradas[0]);
    const tarifa = azar.uno(TARIFAS).id;
    const abre = azar.entero(300, 520);
    const franja = (): Horario[0] => (azar.pasa(0.15) ? null : [abre, azar.entero(abre + 5, 1500)]);
    return {
      modo: azar.uno(modos[tarifa]),
      tarifa,
      paradas,
      tiempos: paradas.slice(1).map((n, i) => {
        const metros = Math.hypot(nudos[n][0] - nudos[paradas[i]][0], nudos[n][1] - nudos[paradas[i]][1]);
        return Math.round(metros / azar.entero(3, 9)) + azar.entero(0, 20);
      }),
      cada: azar.uno([12, 60, 121, 300, 601]),
      horario: [franja(), franja(), franja(), franja()],
      por: azar.pasa(0.5) ? ["Ceja", "Pérez Velasco"] : [],
      zonas: paradas.map((n) => (conZonas.has(tarifa) ? zonaDeNudo[n] : 0)),
      medios: paradas.slice(1).map(() =>
        azar.pasa(0.4) ? [{ x: azar.entero(100, 1500), y: azar.entero(100, 1500) }] : []),
    };
  });
  // Una melliza de otra línea, un poco más rápida o más lenta, para que en un tramo sirvan las dos.
  if (azar.pasa(0.5)) {
    const otra = azar.uno(lineas);
    const factor = azar.uno([0.9, 1.1, 1.4]);
    lineas.push({ ...otra, tiempos: otra.tiempos.map((t) => Math.round(t * factor)), cada: azar.uno([60, 300, 601]) });
  }
  return armar({ nudos, cuadras, tarifas: TARIFAS, lineas });
}

export interface Variante {
  conHorario: boolean;
  conBloqueos: boolean;
  conModos: boolean;
}

export function consultaAlAzar(azar: Azar, ciudad: Ciudad, variante: Variante): Consulta {
  const este = Math.max(...ciudad.calles.x) + 150;
  const norte = Math.max(...ciudad.calles.y) + 150;
  const punto = (): Punto => {
    if (azar.pasa(0.15)) {
      const n = azar.entero(0, ciudad.calles.nudos - 1);
      return { x: ciudad.calles.x[n], y: ciudad.calles.y[n] };
    }
    return { x: azar.entero(50, este), y: azar.entero(50, norte) };
  };
  // De tres pares de puntos, el más separado: en viajes de dos cuadras no hay nada que decidir.
  const pares = Array.from({ length: 3 }, () => ({ desde: punto(), hasta: punto() }));
  const lejos = ({ desde, hasta }: Consulta) => Math.hypot(desde.x - hasta.x, desde.y - hasta.y);
  const consulta: Consulta = pares.reduce((p, q) => (lejos(q) > lejos(p) ? q : p));
  if (variante.conHorario) consulta.momento = { minutos: azar.uno([azar.entero(280, 560), azar.entero(0, 1439)]), dia: azar.uno([0, 1, 2, 3]) };
  if (variante.conBloqueos) {
    consulta.bloqueos = Array.from({ length: azar.entero(1, 3) }, (): Bloqueo => ({ ...punto(), radio: azar.entero(20, 150) }));
  }
  if (variante.conModos) {
    consulta.modos = (["teleferico", "pumakatari", "micro", "minibus", "trufi"] as Modo[]).filter(() => azar.pasa(0.6));
  }
  if (azar.pasa(0.4)) consulta.paso = azar.uno([0.8, 1.15, 1.3, 2]);
  return consulta;
}
