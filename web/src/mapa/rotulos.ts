/** Los nombres sobre el mapa. Se ponen por importancia y el que se encimaría con otro no se pone. */
import type { Ciudad, Lugar, Punto } from "../../../motor/src/tipos.ts";

export interface Rotulo extends Punto {
  texto: string;
}

/** Desde qué escala, en píxeles por metro, se ve cada tipo de lugar. */
const DESDE = { muyConocido: 0, conocido: 0.045, algoConocido: 0.085, zona: 0.17, plaza: 0.3 };
const ALTO = 17;
const AIRE = 5;
/** Cada cuántos píxeles se marca la ruta. */
const SOBRE_LA_RUTA = 10;

export class Rotulos {
  readonly #lugares: (Rotulo & { desde: number })[];
  #ocupado: [x0: number, y0: number, x1: number, y1: number][] = [];

  constructor({ lugares }: Ciudad) {
    this.#lugares = lugares
      .map((l) => ({ texto: l.nombre, x: l.x, y: l.y, desde: desdeQueEscala(l) }))
      .filter((l) => l.desde < Infinity)
      .sort((a, b) => a.desde - b.desde);
  }

  empezar(): void {
    this.#ocupado = [];
  }

  /** Marca un camino como ocupado, para que ningún nombre lo pise. Los puntos van en píxeles, seguidos. */
  ocupar(puntos: Punto[]): void {
    let antes: Punto | null = null;
    for (const p of puntos) {
      if (antes && Math.hypot(p.x - antes.x, p.y - antes.y) < SOBRE_LA_RUTA) continue;
      this.#ocupado.push([p.x - AIRE, p.y - AIRE, p.x + AIRE, p.y + AIRE]);
      antes = p;
    }
  }

  /** Reserva un rectángulo. Si pisa otro ya reservado, no lo reserva y devuelve `false`. */
  reservar(x: number, y: number, ancho: number, alto: number): boolean {
    const caja: [number, number, number, number] = [x - AIRE, y - AIRE, x + ancho + AIRE, y + alto + AIRE];
    if (this.#ocupado.some(([a, b, c, d]) => caja[0] < c && caja[2] > a && caja[1] < d && caja[3] > b)) return false;
    this.#ocupado.push(caja);
    return true;
  }

  *visibles(escala: number): Generator<Rotulo> {
    for (const l of this.#lugares) {
      if (l.desde > escala) return;
      yield l;
    }
  }

  static readonly alto = ALTO;
}

function desdeQueEscala({ nombre, tipo, peso }: Lugar): number {
  if (tipo === "Lugar conocido") return peso >= 130 ? DESDE.muyConocido : peso >= 120 ? DESDE.conocido : DESDE.algoConocido;
  // «PLAN 129» o «UV 4» son nombres de plano, no de barrio.
  if (tipo === "Zona") return /^(plan|uv|u\.v|distrito|manzan)/i.test(nombre) ? Infinity : DESDE.zona;
  return tipo === "Plaza" ? DESDE.plaza : Infinity;
}
