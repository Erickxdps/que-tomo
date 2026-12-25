/**
 * La red por donde andan los vehículos: cada punto del mapa y hacia dónde se puede seguir desde ahí.
 * Las calles de un solo sentido también tienen su flecha al revés, marcada como contraruta: quien la use decide
 * cuánto le cuesta.
 */
import { CLASE } from "../../motor/src/clases.ts";
import { aMetros } from "../../motor/src/marco.ts";
import type { Marco } from "../../motor/src/tipos.ts";
import { claseDe } from "./calles.ts";
import type { Etiquetas, Via } from "./osm.ts";

/** 1: solo en el orden de los puntos. -1: solo al revés. 0: los dos sentidos. */
export function sentidoDe(e: Etiquetas): 1 | -1 | 0 {
  if (e.oneway === "-1") return -1;
  if (e.oneway === "yes" || e.oneway === "1" || e.oneway === "true") return 1;
  if (e.oneway === "no") return 0;
  if (e.junction === "roundabout" || e.junction === "circular" || e.highway === "motorway") return 1;
  return 0;
}

const CELDA = 100;

export class RedDeRuedas {
  /** De identificador de OpenStreetMap a número propio, y al revés. */
  readonly numero = new Map<number, number>();
  readonly osm: number[] = [];
  readonly x: number[] = [];
  readonly y: number[] = [];
  /** Las salidas del nudo n están en las posiciones `inicio[n]` a `inicio[n + 1] - 1`. */
  readonly inicio: Int32Array;
  readonly hacia: Int32Array;
  readonly metros: Float32Array;
  readonly via: Float64Array;
  readonly contraruta: Uint8Array;
  private readonly celdas = new Map<number, number[]>();

  /** @param siempre vías que se incluyen aunque no parezcan para vehículos, porque un recorrido las usa. */
  constructor(vias: ReadonlyMap<number, Via>, marco: Marco, siempre: ReadonlySet<number>) {
    const flechas: { de: number; a: number; metros: number; via: number; contraruta: number }[] = [];
    for (const v of vias.values()) {
      const clase = claseDe(v.etiquetas);
      const paraRuedas = clase !== undefined && clase <= CLASE.calle && v.etiquetas.access !== "no";
      if (!paraRuedas && !siempre.has(v.id)) continue;
      const sentido = sentidoDe(v.etiquetas);
      const numeros = v.nudos.map((n, i) => this.agregar(n, aMetros(marco, v.lat[i], v.lon[i])));
      for (let i = 1; i < numeros.length; i++) {
        const de = numeros[i - 1];
        const a = numeros[i];
        const metros = this.recta(de, a);
        flechas.push({ de, a, metros, via: v.id, contraruta: sentido < 0 ? 1 : 0 });
        flechas.push({ de: a, a: de, metros, via: v.id, contraruta: sentido > 0 ? 1 : 0 });
      }
    }
    this.inicio = new Int32Array(this.x.length + 1);
    for (const f of flechas) this.inicio[f.de + 1]++;
    for (let n = 0; n < this.x.length; n++) this.inicio[n + 1] += this.inicio[n];
    this.hacia = new Int32Array(flechas.length);
    this.metros = new Float32Array(flechas.length);
    this.via = new Float64Array(flechas.length);
    this.contraruta = new Uint8Array(flechas.length);
    const lugar = this.inicio.slice();
    for (const f of flechas) {
      const i = lugar[f.de]++;
      this.hacia[i] = f.a;
      this.metros[i] = f.metros;
      this.via[i] = f.via;
      this.contraruta[i] = f.contraruta;
    }
  }

  private agregar(nudo: number, { x, y }: { x: number; y: number }): number {
    let n = this.numero.get(nudo);
    if (n === undefined) {
      n = this.x.length;
      this.numero.set(nudo, n);
      this.osm.push(nudo);
      this.x.push(x);
      this.y.push(y);
      const celda = this.celda(x, y);
      const lista = this.celdas.get(celda);
      if (lista) lista.push(n);
      else this.celdas.set(celda, [n]);
    }
    return n;
  }

  private celda(x: number, y: number): number {
    return Math.floor(x / CELDA) * 100_000 + Math.floor(y / CELDA);
  }

  recta(a: number, b: number): number {
    return Math.hypot(this.x[a] - this.x[b], this.y[a] - this.y[b]);
  }

  /** Identificador de la vía que une dos nudos vecinos. Si hay dos, la que se puede tomar en ese sentido. */
  viaEntre(de: number, a: number): number {
    let encontrada = -1;
    for (let i = this.inicio[de]; i < this.inicio[de + 1]; i++) {
      if (this.hacia[i] !== a) continue;
      if (!this.contraruta[i]) return this.via[i];
      encontrada = this.via[i];
    }
    if (encontrada < 0) throw new Error(`No hay calle entre ${this.osm[de]} y ${this.osm[a]}`);
    return encontrada;
  }

  /** Nudos a `radio` metros o menos de un punto, del más cercano al más lejano. */
  cerca(x: number, y: number, radio: number): number[] {
    const salida: [number, number][] = [];
    for (let cx = x - radio; cx < x + radio + CELDA; cx += CELDA) {
      for (let cy = y - radio; cy < y + radio + CELDA; cy += CELDA) {
        for (const n of this.celdas.get(this.celda(cx, cy)) ?? []) {
          const d = Math.hypot(this.x[n] - x, this.y[n] - y);
          if (d <= radio) salida.push([d, n]);
        }
      }
    }
    return [...new Set(salida.sort((p, q) => p[0] - q[0]).map(([, n]) => n))];
  }
}
