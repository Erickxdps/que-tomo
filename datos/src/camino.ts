/** El camino de un vehículo, punto por punto: por qué calle va, cuántos metros lleva y cuánto tardó. */
import { CLASE, type Clase } from "../../motor/src/clases.ts";
import type { Modo } from "../../motor/src/tipos.ts";
import { claseDe } from "./calles.ts";
import type { Via } from "./osm.ts";
import type { RedDeRuedas } from "./ruedas.ts";
import { segundosEnRuedas } from "./tiempos.ts";

export interface Camino {
  /** Identificadores de OpenStreetMap. */
  nudos: number[];
  /** x0, y0, x1, y1… */
  trazo: number[];
  /** Metros y segundos desde la salida hasta cada punto. */
  avance: Float64Array;
  segundos: Float64Array;
  /** `vias[i]` es la calle entre el punto i y el i + 1. */
  vias: Via[];
}

export function claseDeRuedas(via: Via): Clase {
  return claseDe(via.etiquetas) ?? CLASE.servicio;
}

/** Cada cuántos metros se mira la pendiente. Con tramos más cortos, el error de las alturas parece una cuesta. */
const PARA_LA_PENDIENTE = 120;

export function armarCamino(
  nudos: number[],
  modo: Modo,
  red: RedDeRuedas,
  vias: ReadonlyMap<number, Via>,
  altura: (x: number, y: number) => number,
): Camino {
  const n = nudos.length;
  const camino: Camino = {
    nudos: nudos.map((k) => red.osm[k]),
    trazo: nudos.flatMap((k) => [red.x[k], red.y[k]]),
    avance: new Float64Array(n),
    segundos: new Float64Array(n),
    vias: [],
  };
  for (let i = 1; i < n; i++) {
    camino.avance[i] = camino.avance[i - 1] + red.recta(nudos[i - 1], nudos[i]);
    camino.vias.push(vias.get(red.viaEntre(nudos[i - 1], nudos[i]))!);
  }
  let desde = 0;
  while (desde < n - 1) {
    let hasta = desde + 1;
    while (hasta < n - 1 && camino.avance[hasta] - camino.avance[desde] < PARA_LA_PENDIENTE) hasta++;
    const largo = Math.max(1, camino.avance[hasta] - camino.avance[desde]);
    const de = nudos[desde];
    const a = nudos[hasta];
    const pendiente = (altura(red.x[a], red.y[a]) - altura(red.x[de], red.y[de])) / Math.max(largo, PARA_LA_PENDIENTE / 2);
    for (let i = desde; i < hasta; i++) {
      const metros = camino.avance[i + 1] - camino.avance[i];
      camino.segundos[i + 1] = camino.segundos[i] + segundosEnRuedas(metros, claseDeRuedas(camino.vias[i]), pendiente, modo);
    }
    desde = hasta;
  }
  return camino;
}

/** El valor de `tabla` (metros o segundos) en un punto que queda a `avance` metros de la salida. */
export function enAvance(camino: Camino, avance: number, tabla: Float64Array): number {
  let i = 1;
  while (i < camino.avance.length - 1 && camino.avance[i] < avance) i++;
  const largo = camino.avance[i] - camino.avance[i - 1];
  const t = largo === 0 ? 0 : (avance - camino.avance[i - 1]) / largo;
  return tabla[i - 1] + Math.min(1, Math.max(0, t)) * (tabla[i] - tabla[i - 1]);
}
