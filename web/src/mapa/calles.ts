/** Las calles repartidas en cuadros de un kilómetro, para dibujar solo las que se ven. */
import { CLASE } from "../../../motor/src/clases.ts";
import type { Calles } from "../../../motor/src/tipos.ts";
import type { Caja } from "./camara.ts";

const CUADRO = 1000;

/** Las clases de calle que se dibujan igual, de la menos a la más importante. */
export const GRUPOS = [
  { clases: [CLASE.peatonal, CLASE.gradas, CLASE.servicio], metros: 3, desde: 0.16 },
  { clases: [CLASE.calle], metros: 7, desde: 0 },
  { clases: [CLASE.terciaria, CLASE.secundaria], metros: 11, desde: 0 },
  { clases: [CLASE.principal, CLASE.autopista], metros: 17, desde: 0 },
] as const;

const GRUPO_DE_CLASE = Object.values(CLASE)
  .sort((a, b) => a - b)
  .map((clase) => GRUPOS.findIndex(({ clases }) => (clases as readonly number[]).includes(clase)));

/** Columna y fila de un cuadro en un solo número: con textos, repartir las cuadras tarda tres veces más. */
const claveDe = (columna: number, fila: number): number => 1000 * (columna + 1) + fila + 1;

export class CallesEnCuadros {
  readonly #calles: Calles;
  readonly #cuadros = new Map<number, number[][]>();
  readonly #dibujos = new Map<number, Path2D>();

  constructor(calles: Calles) {
    this.#calles = calles;
    for (let c = 0; c < calles.cuadras; c++) {
      const clave = claveDe(Math.floor(calles.x[calles.a[c]] / CUADRO), Math.floor(calles.y[calles.a[c]] / CUADRO));
      let grupos = this.#cuadros.get(clave);
      if (!grupos) this.#cuadros.set(clave, (grupos = GRUPOS.map(() => [])));
      grupos[GRUPO_DE_CLASE[calles.clase[c]]].push(c);
    }
  }

  /** Los dibujos de un grupo que tocan la caja. Cada uno se arma la primera vez que se ve. */
  *dibujos(grupo: number, caja: Caja): Generator<Path2D> {
    for (const [clave, cuadras] of this.enCaja(caja)) {
      if (cuadras[grupo].length === 0) continue;
      const nombre = clave * GRUPOS.length + grupo;
      let dibujo = this.#dibujos.get(nombre);
      if (!dibujo) this.#dibujos.set(nombre, (dibujo = this.#dibujar(cuadras[grupo])));
      yield dibujo;
    }
  }

  /** Los cuadros que tocan la caja, con un cuadro de más: una cuadra puede salirse del suyo. */
  *enCaja({ oeste, sur, este, norte }: Caja): Generator<[number, number[][]]> {
    for (let cx = Math.floor(oeste / CUADRO) - 1; cx <= Math.floor(este / CUADRO) + 1; cx++) {
      for (let cy = Math.floor(sur / CUADRO) - 1; cy <= Math.floor(norte / CUADRO) + 1; cy++) {
        const cuadras = this.#cuadros.get(claveDe(cx, cy));
        if (cuadras) yield [claveDe(cx, cy), cuadras];
      }
    }
  }

  #dibujar(cuadras: number[]): Path2D {
    const { x, y, a, b, trazoInicio, trazo } = this.#calles;
    const dibujo = new Path2D();
    for (const c of cuadras) {
      dibujo.moveTo(x[a[c]], y[a[c]]);
      for (let i = trazoInicio[c]; i < trazoInicio[c + 1]; i += 2) dibujo.lineTo(trazo[i], trazo[i + 1]);
      dibujo.lineTo(x[b[c]], y[b[c]]);
    }
    return dibujo;
  }
}
