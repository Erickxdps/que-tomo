/**
 * Mapas de mentira para las pruebas. Se dibujan en metros, que es como uno los piensa, y salen en grados y con
 * etiquetas, como si vinieran de OpenStreetMap.
 */
import { aGrados, crearMarco } from "../../motor/src/marco.ts";
import type { Camino } from "../src/camino.ts";
import type { Etiquetas, Relacion, Via } from "../src/osm.ts";
import { RedDeRuedas } from "../src/ruedas.ts";

/** Un cuadrado de unos 11 km de lado. */
export const MARCO = crearMarco(-16.6, -68.2, -16.5, -68.1);

/** Dónde está cada nudo, en metros. */
export type Puntos = Record<number, [x: number, y: number]>;

export interface Calle {
  id: number;
  nudos: number[];
  /** Si no se dice otra cosa, es una calle común de doble vía. */
  etiquetas?: Etiquetas;
}

/** Nudos en fila hacia el este, uno cada `paso` metros. */
export function enFila(primero: number, cuantos: number, paso = 100, y = 1000): Puntos {
  return Object.fromEntries(Array.from({ length: cuantos }, (_, i) => [primero + i, [1000 + i * paso, y]]));
}

/** Los números de `desde` a `hasta`, con los dos incluidos; también hacia atrás. */
export function del(desde: number, hasta: number): number[] {
  const paso = desde <= hasta ? 1 : -1;
  return Array.from({ length: Math.abs(hasta - desde) + 1 }, (_, i) => desde + i * paso);
}

export function armarVias(puntos: Puntos, calles: Calle[]): Map<number, Via> {
  return new Map(calles.map(({ id, nudos, etiquetas }) => {
    const grados = nudos.map((n) => aGrados(MARCO, { x: puntos[n][0], y: puntos[n][1] }));
    const via = { id, nudos, lat: grados.map((g) => g.lat), lon: grados.map((g) => g.lon) };
    return [id, { ...via, etiquetas: { highway: "residential", ...etiquetas } }];
  }));
}

/** Las mismas calles, listas para andar en vehículo. `propios` y `delMapa` pasan de una numeración a la otra. */
export function armarRuedas(puntos: Puntos, calles: Calle[]) {
  const vias = armarVias(puntos, calles);
  const red = new RedDeRuedas(vias, MARCO, new Set());
  return {
    vias,
    red,
    propios: (nudos: number[]) => nudos.map((n) => red.numero.get(n)!),
    delMapa: (nudos: number[]) => nudos.map((n) => red.osm[n]),
  };
}

export function relacion(id: number, etiquetas: Etiquetas, vias: number[]): Relacion {
  return {
    id,
    etiquetas: { route: "bus", ...etiquetas },
    miembros: vias.map((via) => ({ tipo: "way", id: via, papel: "" })),
  };
}

/** Un camino por estos puntos a 5 metros por segundo. Los nudos se numeran desde 0, en orden de paso. */
export function caminoPor(puntos: [x: number, y: number][], calle: (i: number) => Etiquetas = () => ({})): Camino {
  const avance = new Float64Array(puntos.length);
  for (let i = 1; i < puntos.length; i++) {
    avance[i] = avance[i - 1] + Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]);
  }
  return {
    nudos: puntos.map((_, i) => i),
    trazo: puntos.flat(),
    avance,
    segundos: avance.map((metros) => metros / 5),
    vias: puntos.slice(1).map((_, i) => (
      { id: i, etiquetas: { highway: "residential", ...calle(i) }, nudos: [i, i + 1], lat: [], lon: [] }
    )),
  };
}
