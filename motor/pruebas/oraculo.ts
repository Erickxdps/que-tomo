/**
 * La respuesta correcta, encontrada a la fuerza: se prueban todas las maneras de tomar hasta cuatro
 * vehículos, sin podar ninguna, y al final se dejan las que no son peores que otra en todo.
 *
 * No importa nada del motor, solo los tipos: las reglas del contrato están escritas aquí otra vez, de
 * la manera más directa. Si el motor y el oráculo se equivocan igual, no será por compartir código.
 */
import type { Bloqueo, Ciudad, Consulta, Punto, Recorrido } from "../src/tipos.ts";

export interface Respuesta {
  segundos: number;
  centavos: number;
  aPie: number;
  vehiculos: number;
}

export interface Distancias {
  /** Segundos a paso normal de un nudo a otro; el origen es el nudo n y el destino, el n + 1. */
  entre: (i: number, j: number) => number;
  origen: number;
  destino: number;
}

/** El punto más cercano de todas las cuadras, mirándolas una por una en pedacitos de segmento. */
export function pegar(ciudad: Ciudad, p: Punto): { cuadra: number; fraccion: number; lejos: number } {
  const { calles } = ciudad;
  let mejor = { cuadra: -1, fraccion: 0, lejos: Infinity };
  for (let c = 0; c < calles.cuadras; c++) {
    const puntos = [[calles.x[calles.a[c]], calles.y[calles.a[c]]]];
    for (let i = calles.trazoInicio[c]; i < calles.trazoInicio[c + 1]; i += 2) puntos.push([calles.trazo[i], calles.trazo[i + 1]]);
    puntos.push([calles.x[calles.b[c]], calles.y[calles.b[c]]]);
    const largos = puntos.slice(1).map((q, i) => Math.hypot(q[0] - puntos[i][0], q[1] - puntos[i][1]));
    const total = largos.reduce((s, l) => s + l, 0);
    let antes = 0;
    largos.forEach((l, i) => {
      const [ax, ay] = puntos[i];
      const [bx, by] = puntos[i + 1];
      let t = l === 0 ? 0 : ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / (l * l);
      t = Math.min(1, Math.max(0, t));
      const lejos = Math.hypot(ax + t * (bx - ax) - p.x, ay + t * (by - ay) - p.y);
      if (lejos < mejor.lejos - 1e-9) mejor = { cuadra: c, fraccion: total === 0 ? 0 : (antes + t * l) / total, lejos };
      antes += l;
    });
  }
  return mejor;
}

/** En llano, la función de Tobler da siempre esta velocidad. */
const EN_LLANO = (6 / 3.6) * Math.exp(-3.5 * 0.05);

/**
 * Bellman-Ford con el origen y el destino como dos nudos más: se repasan todas las cuadras hasta que ya no
 * mejora ninguna. Desde cada nudo se calcula la primera vez que alguien pregunta.
 */
export function medirDistancias(ciudad: Ciudad, desde: Punto, hasta: Punto): Distancias {
  const { calles } = ciudad;
  const n = calles.nudos;
  const [origen, destino] = [n, n + 1];
  const flechas: [de: number, a: number, segundos: number][] = [];
  const unir = (i: number, j: number, segundos: number) => flechas.push([i, j, segundos]);

  const cuesta = (c: number, desdeNudo: number): number => {
    for (let e = calles.inicio[desdeNudo]; e < calles.inicio[desdeNudo + 1]; e++) if (calles.cuadra[e] === c) return calles.ida[e];
    throw new Error("La cuadra no sale de ese nudo");
  };
  for (let i = 0; i < n; i++) for (let e = calles.inicio[i]; e < calles.inicio[i + 1]; e++) unir(i, calles.vecino[e], calles.ida[e]);

  const o = pegar(ciudad, desde);
  const d = pegar(ciudad, hasta);
  const rectaO = Math.round(o.lejos / EN_LLANO);
  const rectaD = Math.round(d.lejos / EN_LLANO);
  const [oa, ob] = [calles.a[o.cuadra], calles.b[o.cuadra]];
  const [da, db] = [calles.a[d.cuadra], calles.b[d.cuadra]];
  unir(origen, oa, rectaO + Math.round(cuesta(o.cuadra, ob) * o.fraccion));
  unir(origen, ob, rectaO + Math.round(cuesta(o.cuadra, oa) * (1 - o.fraccion)));
  unir(da, destino, rectaD + Math.round(cuesta(d.cuadra, da) * d.fraccion));
  unir(db, destino, rectaD + Math.round(cuesta(d.cuadra, db) * (1 - d.fraccion)));
  if (o.cuadra === d.cuadra) {
    const parte = d.fraccion - o.fraccion;
    unir(origen, destino, rectaO + Math.round(cuesta(o.cuadra, parte > 0 ? oa : ob) * Math.abs(parte)) + rectaD);
  }

  const filas = new Map<number, number[]>();
  const fila = (i: number): number[] => {
    const lejos: number[] = Array.from({ length: n + 2 }, () => Infinity);
    lejos[i] = 0;
    for (let mejoro = true; mejoro; ) {
      mejoro = false;
      // Una vez en cada orden, para que las mejoras corran para los dos lados.
      for (const lista of [flechas, alReves]) {
        for (const [de, a, segundos] of lista) {
          if (lejos[de] + segundos >= lejos[a]) continue;
          lejos[a] = lejos[de] + segundos;
          mejoro = true;
        }
      }
    }
    filas.set(i, lejos);
    return lejos;
  };
  const alReves = flechas.toReversed();
  return { entre: (i, j) => (filas.get(i) ?? fila(i))[j], origen, destino };
}

/** ¿Algún metro del trazo entre las paradas j y j + 1 toca un bloqueo? */
export function cortado(r: Recorrido, j: number, bloqueos: Bloqueo[]): boolean {
  if (r.modo === "teleferico") return false;
  const puntos: [number, number][] = [];
  for (let i = r.enTrazo[j]; i <= r.enTrazo[j + 1]; i++) puntos.push([r.trazo[2 * i], r.trazo[2 * i + 1]]);
  return bloqueos.some((b) =>
    puntos.some(([qx, qy], i) => {
      const [px, py] = puntos[Math.max(0, i - 1)];
      const l2 = (qx - px) ** 2 + (qy - py) ** 2;
      const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((b.x - px) * (qx - px) + (b.y - py) * (qy - py)) / l2));
      return (px + t * (qx - px) - b.x) ** 2 + (py + t * (qy - py) - b.y) ** 2 <= b.radio ** 2;
    }),
  );
}

/** Metros por el trazo desde la primera parada hasta la parada j. */
export function metrosHasta(r: Recorrido, j: number): number {
  let total = 0;
  for (let i = 1; i <= r.enTrazo[j]; i++) {
    total += Math.hypot(r.trazo[2 * i] - r.trazo[2 * i - 2], r.trazo[2 * i + 1] - r.trazo[2 * i - 1]);
  }
  return Math.round(total);
}

/**
 * Entre qué segundos del viaje se puede subir. Si abre en la próxima hora se espera; si la franja
 * pasa de medianoche, de madrugada vale la de la víspera.
 */
export function ventana(r: Recorrido, momento: Consulta["momento"]): [abre: number, cierra: number] | null {
  if (!momento) return [0, Infinity];
  const franja = r.horario[momento.dia];
  if (!franja) return null;
  if (franja[1] - franja[0] >= 1440) return [0, Infinity];
  for (const corrida of [-1440, 0, 1440]) {
    const abre = franja[0] + corrida - momento.minutos;
    const cierra = franja[1] + corrida - momento.minutos;
    if (cierra >= 0 && abre <= 60) return [Math.max(0, abre * 60), cierra * 60];
  }
  return null;
}

export function preguntarAlOraculo(ciudad: Ciudad, consulta: Consulta): Respuesta[] {
  const { paso = 1, bloqueos = [], modos, momento } = consulta;
  const { entre, origen, destino } = medirDistancias(ciudad, consulta.desde, consulta.hasta);
  const camina = (i: number, j: number, minutos: number): number => {
    const segundos = Math.round(entre(i, j) * paso);
    return segundos <= minutos * 60 ? segundos : Infinity;
  };

  const lineas = ciudad.recorridos.flatMap((r) => {
    const abierto = ventana(r, momento);
    if (!abierto || (modos && !modos.includes(r.modo))) return [];
    const nudos = [...r.paradas];
    return [{
      tarifa: ciudad.tarifas.get(r.tarifa)!, abierto, nudos, llegada: [...r.llegada], espera: Math.round(r.cada / 2),
      zona: [...r.zona],
      cortado: nudos.map((_, j) => j + 1 < nudos.length && cortado(r, j, bloqueos)),
      alDestino: nudos.map((n) => camina(n, destino, 25)),
    }];
  });

  let frente: Respuesta[] = [];
  const noEsPeor = (p: Respuesta, q: Respuesta) =>
    p.segundos <= q.segundos && p.centavos <= q.centavos && p.aPie <= q.aPie && p.vehiculos <= q.vehiculos;
  const anotar = (r: Respuesta) => {
    for (const f of frente) if (noEsPeor(f, r)) return;
    frente = frente.filter((f) => !noEsPeor(r, f));
    frente.push(r);
  };

  const seguir = (donde: number, hasta: Respuesta, anterior: string | null): void => {
    for (const l of lineas) {
      for (let i = 0; i + 1 < l.nudos.length; i++) {
        const pie = camina(donde, l.nudos[i], anterior === null ? 25 : 8);
        const llego = hasta.segundos + pie;
        if (pie === Infinity || llego > l.abierto[1]) continue;
        const sale = Math.max(llego, l.abierto[0]) + l.espera;
        const { tarifa } = l;
        const entrada = anterior === tarifa.id && pie <= 300 ? (tarifa.transbordo ?? tarifa.centavos) : tarifa.centavos;
        for (let j = i + 1; j < l.nudos.length && !l.cortado[j - 1]; j++) {
          const ahora: Respuesta = {
            segundos: sale + l.llegada[j] - l.llegada[i],
            centavos: hasta.centavos + (tarifa.zonas ? tarifa.zonas[l.zona[i]][l.zona[j]] : entrada),
            aPie: hasta.aPie + pie,
            vehiculos: hasta.vehiculos + 1,
          };
          const falta = l.alDestino[j];
          if (falta < Infinity) {
            anotar({
              segundos: ahora.segundos + falta, centavos: ahora.centavos, aPie: ahora.aPie + falta,
              vehiculos: ahora.vehiculos,
            });
          }
          if (ahora.vehiculos < 4) seguir(l.nudos[j], ahora, tarifa.id);
        }
      }
    }
  };
  const nada: Respuesta = { segundos: 0, centavos: 0, aPie: 0, vehiculos: 0 };
  const aPie = camina(origen, destino, 45);
  if (aPie < Infinity) anotar({ ...nada, segundos: aPie, aPie });
  seguir(origen, nada, null);
  return frente;
}
