/**
 * Agregar a la red a pie los lugares que no son esquina: paradas a media cuadra y estaciones de teleférico.
 * Una parada parte en dos la cuadra que tiene al lado; una estación se une a ella con un pasillo.
 */
import { CLASE } from "../../motor/src/clases.ts";
import type { Cuadra, Red } from "./calles.ts";
import { largoDe } from "./geometria.ts";

const CELDA = 120;
/** Si el punto cae a menos de esto de una esquina, se usa la esquina. */
const YA_ES_ESQUINA = 8;
/** Lo que puede haber del dibujo de una calle a donde de verdad está. */
const SOBRE_LA_CALLE = 5;
/** Del carril del centro de una avenida al medio de la calle de su costado. */
const AL_COSTADO = 25;
/** En la calle del costado conviene esperar en la esquina, si está así de cerca. */
const HASTA_LA_ESQUINA = 60;

interface Cerca {
  cuadra: number;
  /** El punto más cercano está entre los puntos `i` e `i + 1` del trazo. */
  i: number;
  x: number;
  y: number;
  distancia: number;
}

export class Conector {
  private readonly red: Red;
  private readonly celdas = new Map<number, Set<number>>();
  private siguiente = -1;

  constructor(red: Red) {
    this.red = red;
    red.cuadras.forEach((_, i) => this.anotar(i));
  }

  private *celdasDe(c: Cuadra): Generator<number> {
    for (let i = 2; i < c.trazo.length; i += 2) {
      const x0 = Math.min(c.trazo[i - 2], c.trazo[i]);
      const x1 = Math.max(c.trazo[i - 2], c.trazo[i]);
      const y0 = Math.min(c.trazo[i - 1], c.trazo[i + 1]);
      const y1 = Math.max(c.trazo[i - 1], c.trazo[i + 1]);
      for (let cx = Math.floor(x0 / CELDA); cx <= Math.floor(x1 / CELDA); cx++) {
        for (let cy = Math.floor(y0 / CELDA); cy <= Math.floor(y1 / CELDA); cy++) yield cx * 100_000 + cy;
      }
    }
  }

  private anotar(indice: number): void {
    for (const celda of this.celdasDe(this.red.cuadras[indice])) {
      const lista = this.celdas.get(celda);
      if (lista) lista.add(indice);
      else this.celdas.set(celda, new Set([indice]));
    }
  }

  private masCercana(x: number, y: number, maximo: number): Cerca | null {
    let mejor: Cerca | null = null;
    const vistas = new Set<number>();
    for (let cx = Math.floor((x - maximo) / CELDA); cx <= Math.floor((x + maximo) / CELDA); cx++) {
      for (let cy = Math.floor((y - maximo) / CELDA); cy <= Math.floor((y + maximo) / CELDA); cy++) {
        for (const indice of this.celdas.get(cx * 100_000 + cy) ?? []) {
          if (vistas.has(indice)) continue;
          vistas.add(indice);
          const c = this.red.cuadras[indice];
          for (let i = 0; i + 3 < c.trazo.length; i += 2) {
            const dx = c.trazo[i + 2] - c.trazo[i];
            const dy = c.trazo[i + 3] - c.trazo[i + 1];
            const largo2 = dx * dx + dy * dy;
            const t = largo2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - c.trazo[i]) * dx + (y - c.trazo[i + 1]) * dy) / largo2));
            const px = Math.round(c.trazo[i] + t * dx);
            const py = Math.round(c.trazo[i + 1] + t * dy);
            const distancia = Math.hypot(px - x, py - y);
            if (distancia <= maximo && (!mejor || distancia < mejor.distancia)) {
              mejor = { cuadra: indice, i, x: px, y: py, distancia };
            }
          }
        }
      }
    }
    return mejor;
  }

  /** El nudo que queda en la cuadra más cercana a un punto, justo enfrente de él; `null` si no hay ninguna a mano. */
  enLaCuadra(x: number, y: number, maximo: number, yaEsEsquina = YA_ES_ESQUINA): number | null {
    const cerca = this.masCercana(x, y, maximo);
    if (!cerca) return null;
    const c = this.red.cuadras[cerca.cuadra];
    for (const nudo of [c.a, c.b]) {
      const p = this.red.nudos.get(nudo)!;
      if (Math.hypot(p.x - cerca.x, p.y - cerca.y) <= yaEsEsquina) return nudo;
    }
    const nudo = this.agregar(cerca.x, cerca.y);
    const corte = cerca.i + 2;
    const antes = [...c.trazo.slice(0, corte), cerca.x, cerca.y];
    const despues = [cerca.x, cerca.y, ...c.trazo.slice(corte)];
    this.red.cuadras[cerca.cuadra] = { ...c, b: nudo, trazo: antes, metros: largoDe(antes) };
    this.red.cuadras.push({ ...c, a: nudo, trazo: despues, metros: largoDe(despues) });
    this.anotar(this.red.cuadras.length - 1);
    return nudo;
  }

  /**
   * Dónde se espera a un vehículo que pasa por un punto con ese rumbo: en la misma calle o, si por ella no se camina,
   * como en los carriles del centro de la 6 de Marzo, en la que corre a su derecha.
   */
  dondeEsperar(x: number, y: number, dx: number, dy: number): number | null {
    return (
      this.enLaCuadra(x, y, SOBRE_LA_CALLE) ??
      this.enLaCuadra(x + AL_COSTADO * dy, y - AL_COSTADO * dx, AL_COSTADO, HASTA_LA_ESQUINA)
    );
  }

  /** Un nudo nuevo. Los números negativos no chocan con los de OpenStreetMap. */
  agregar(x: number, y: number): number {
    const nudo = this.siguiente--;
    this.red.nudos.set(nudo, { x, y });
    return nudo;
  }

  /** Un pasillo recto entre dos nudos. */
  unir(a: number, b: number): void {
    const p = this.red.nudos.get(a)!;
    const q = this.red.nudos.get(b)!;
    const trazo = [p.x, p.y, q.x, q.y];
    this.red.cuadras.push({ a, b, clase: CLASE.peatonal, nombre: "", metros: Math.hypot(p.x - q.x, p.y - q.y), trazo });
    this.anotar(this.red.cuadras.length - 1);
  }
}
