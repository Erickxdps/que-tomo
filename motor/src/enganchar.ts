/**
 * De un punto tocado en el mapa al lugar más cercano de la calle más cercana.
 *
 * No se va a la esquina: en una cuadra de 200 metros eso regalaría o cobraría dos minutos. Para no
 * medir la distancia a las 100.000 cuadras, se reparten en una cuadrícula y se mira por anillos
 * alrededor del punto hasta que ningún casillero que falte pueda tener algo más cerca.
 */
import { alSegmento2, dondeCae } from "./geometria.ts";
import { segundosAPie } from "./paso.ts";
import type { Calles, Punto } from "./tipos.ts";

export interface Enganche {
  cuadra: number;
  /** En qué parte del largo de la cuadra: 0 en el extremo `a`, 1 en `b`. */
  fraccion: number;
  /** El punto de la calle, en metros enteros. */
  x: number;
  y: number;
  altura: number;
  /** Lo que se camina en línea recta entre el punto tocado y la calle. */
  segundos: number;
  toque: Punto;
}

/** Lado de cada casillero, en metros: más o menos una cuadra larga. */
const LADO = 120;

export interface Cuadricula {
  x0: number;
  y0: number;
  columnas: number;
  filas: number;
  /** Las cuadras del casillero i están en `cuadras`, de `inicio[i]` a `inicio[i + 1] - 1`. */
  inicio: Int32Array;
  cuadras: Int32Array;
}

/** Los puntos de una cuadra, extremos incluidos y de `a` hacia `b`: x0, y0, x1, y1… */
export function puntosDeCuadra(calles: Calles, c: number): number[] {
  const { a, b, x, y, trazo, trazoInicio } = calles;
  const puntos = [x[a[c]], y[a[c]]];
  for (let i = trazoInicio[c]; i < trazoInicio[c + 1]; i++) puntos.push(trazo[i]);
  puntos.push(x[b[c]], y[b[c]]);
  return puntos;
}

export function armarCuadricula(calles: Calles): Cuadricula {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let n = 0; n < calles.nudos; n++) {
    x0 = Math.min(x0, calles.x[n]);
    y0 = Math.min(y0, calles.y[n]);
    x1 = Math.max(x1, calles.x[n]);
    y1 = Math.max(y1, calles.y[n]);
  }
  const columnas = Math.floor((x1 - x0) / LADO) + 1;
  const filas = Math.floor((y1 - y0) / LADO) + 1;
  const columna = (x: number) => Math.min(columnas - 1, Math.max(0, Math.floor((x - x0) / LADO)));
  const fila = (y: number) => Math.min(filas - 1, Math.max(0, Math.floor((y - y0) / LADO)));

  /** Pasa por cada casillero que toca el rectángulo de cada segmento de cada cuadra. */
  const repartir = (anotar: (casillero: number, cuadra: number) => void) => {
    for (let c = 0; c < calles.cuadras; c++) {
      const p = puntosDeCuadra(calles, c);
      for (let i = 2; i < p.length; i += 2) {
        const hastaColumna = columna(Math.max(p[i - 2], p[i]));
        const hastaFila = fila(Math.max(p[i - 1], p[i + 1]));
        for (let f = fila(Math.min(p[i - 1], p[i + 1])); f <= hastaFila; f++) {
          for (let k = columna(Math.min(p[i - 2], p[i])); k <= hastaColumna; k++) anotar(f * columnas + k, c);
        }
      }
    }
  };

  // Primero se cuenta cuántas hay en cada casillero y después se colocan, todo en dos arreglos.
  const inicio = new Int32Array(columnas * filas + 1);
  repartir((casillero) => inicio[casillero + 1]++);
  for (let i = 0; i < columnas * filas; i++) inicio[i + 1] += inicio[i];
  const cuadras = new Int32Array(inicio[columnas * filas]);
  const lleno = inicio.slice();
  repartir((casillero, c) => (cuadras[lleno[casillero]++] = c));
  return { x0, y0, columnas, filas, inicio, cuadras };
}

/** Distancia al cuadrado de P a la cuadra. */
export function aLaCuadra2(calles: Calles, c: number, px: number, py: number): number {
  const { a, b, x, y, trazo, trazoInicio } = calles;
  let antesX = x[a[c]];
  let antesY = y[a[c]];
  let mejor = Infinity;
  for (let i = trazoInicio[c]; i < trazoInicio[c + 1]; i += 2) {
    mejor = Math.min(mejor, alSegmento2(px, py, antesX, antesY, trazo[i], trazo[i + 1]));
    antesX = trazo[i];
    antesY = trazo[i + 1];
  }
  return Math.min(mejor, alSegmento2(px, py, antesX, antesY, x[b[c]], y[b[c]]));
}

function cuadraMasCercana(calles: Calles, cuadricula: Cuadricula, px: number, py: number): number {
  const { x0, y0, columnas, filas, inicio, cuadras } = cuadricula;
  const columna = Math.min(columnas - 1, Math.max(0, Math.floor((px - x0) / LADO)));
  const fila = Math.min(filas - 1, Math.max(0, Math.floor((py - y0) / LADO)));
  let mejor = -1;
  let mejor2 = Infinity;
  for (let anillo = 0; ; anillo++) {
    const [oeste, este, sur, norte] = [columna - anillo, columna + anillo, fila - anillo, fila + anillo];
    for (let f = Math.max(0, sur); f <= Math.min(filas - 1, norte); f++) {
      // En las filas del medio solo faltan los dos bordes del anillo.
      const salto = f === sur || f === norte || anillo === 0 ? 1 : 2 * anillo;
      for (let k = oeste; k <= este; k += salto) {
        if (k < 0 || k >= columnas) continue;
        for (let i = inicio[f * columnas + k]; i < inicio[f * columnas + k + 1]; i++) {
          const d2 = aLaCuadra2(calles, cuadras[i], px, py);
          if (d2 < mejor2) {
            mejor2 = d2;
            mejor = cuadras[i];
          }
        }
      }
    }
    // Lo más cerca que puede estar algo de los casilleros que faltan, si es que falta alguno.
    const falta = Math.min(
      oeste > 0 ? px - (x0 + oeste * LADO) : Infinity,
      este < columnas - 1 ? x0 + (este + 1) * LADO - px : Infinity,
      sur > 0 ? py - (y0 + sur * LADO) : Infinity,
      norte < filas - 1 ? y0 + (norte + 1) * LADO - py : Infinity,
    );
    if (falta === Infinity || (falta > 0 && mejor2 <= falta * falta)) return mejor;
  }
}

/** `null` solo si la ciudad no tiene calles. */
export function enganchar(calles: Calles, cuadricula: Cuadricula, toque: Punto): Enganche | null {
  if (calles.cuadras === 0) return null;
  const c = cuadraMasCercana(calles, cuadricula, toque.x, toque.y);
  const p = puntosDeCuadra(calles, c);
  let largo = 0;
  let hastaAca = 0;
  let mejor2 = Infinity;
  let x = p[0];
  let y = p[1];
  for (let i = 2; i < p.length; i += 2) {
    const t = dondeCae(toque.x, toque.y, p[i - 2], p[i - 1], p[i], p[i + 1]);
    const cx = p[i - 2] + t * (p[i] - p[i - 2]);
    const cy = p[i - 1] + t * (p[i + 1] - p[i - 1]);
    const d2 = (cx - toque.x) ** 2 + (cy - toque.y) ** 2;
    const segmento = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (d2 < mejor2) {
      mejor2 = d2;
      hastaAca = largo + t * segmento;
      x = cx;
      y = cy;
    }
    largo += segmento;
  }
  const fraccion = largo === 0 ? 0 : hastaAca / largo;
  const desde = calles.altura[calles.a[c]];
  const hasta = calles.altura[calles.b[c]];
  return {
    cuadra: c,
    fraccion,
    x: Math.round(x),
    y: Math.round(y),
    altura: desde + fraccion * (hasta - desde),
    segundos: segundosAPie(Math.sqrt(mejor2), 0, false),
    toque: { x: Math.round(toque.x), y: Math.round(toque.y) },
  };
}
