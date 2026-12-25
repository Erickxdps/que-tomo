/**
 * Qué tramos entre paradas quedan cortados por los bloqueos.
 *
 * Un tramo se corta si su dibujo entra al círculo; el recorrido no se cae entero, solo no se puede ir
 * a bordo por ahí. Casi todos los recorridos están lejos de casi todos los bloqueos, así que primero se
 * mira el rectángulo de cada recorrido y solo si se tocan se miden los segmentos.
 */
import { alSegmento2 } from "./geometria.ts";
import type { Red } from "./red.ts";
import type { Bloqueo, Recorrido } from "./tipos.ts";

/** Por recorrido: oeste, sur, este, norte. */
export function armarRectangulos(recorridos: Recorrido[]): Int32Array {
  const rectangulos = new Int32Array(4 * recorridos.length);
  recorridos.forEach(({ trazo }, r) => {
    let [oeste, sur, este, norte] = [trazo[0], trazo[1], trazo[0], trazo[1]];
    for (let i = 0; i < trazo.length; i += 2) {
      oeste = Math.min(oeste, trazo[i]);
      este = Math.max(este, trazo[i]);
      sur = Math.min(sur, trazo[i + 1]);
      norte = Math.max(norte, trazo[i + 1]);
    }
    rectangulos.set([oeste, sur, este, norte], 4 * r);
  });
  return rectangulos;
}

/** Un 1 en cada pasada desde la que no se puede seguir a bordo hasta la siguiente. */
export function cortar(red: Red, rectangulos: Int32Array, bloqueos: Bloqueo[]): Uint8Array {
  const cortada = new Uint8Array(red.parada.length);
  for (const { x, y, radio } of bloqueos) {
    red.recorridos.forEach((recorrido, r) => {
      if (red.conRuedas[r] === 0) return;
      if (x + radio < rectangulos[4 * r] || x - radio > rectangulos[4 * r + 2]) return;
      if (y + radio < rectangulos[4 * r + 1] || y - radio > rectangulos[4 * r + 3]) return;
      const { trazo, enTrazo } = recorrido;
      for (let j = 0; j + 1 < enTrazo.length; j++) {
        if (pasaPorElCirculo(trazo, enTrazo[j], enTrazo[j + 1], x, y, radio)) cortada[red.inicio[r] + j] = 1;
      }
    });
  }
  return cortada;
}

function pasaPorElCirculo(
  trazo: Int32Array, desde: number, hasta: number, x: number, y: number, radio: number,
): boolean {
  const radio2 = radio * radio;
  // Dos paradas en el mismo punto del trazo igual cuentan: el segmento es el punto.
  for (let i = desde; i < Math.max(hasta, desde + 1); i++) {
    const k = 2 * i;
    const fin = 2 * Math.min(i + 1, hasta);
    if (alSegmento2(x, y, trazo[k], trazo[k + 1], trazo[fin], trazo[fin + 1]) <= radio2) return true;
  }
  return false;
}
