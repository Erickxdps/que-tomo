/** Qué calles y qué líneas toca un bloqueo. */
import type { Bloqueo, Ciudad, Punto, Recorrido, Viaje } from "../../../motor/src/tipos.ts";
import { trazoABordo } from "./posicion.ts";

/** Los nombres de las líneas con ruedas que pasan por algún bloqueo seguro, sin repetir la ida y la vuelta. */
export function lineasCortadas({ recorridos }: Pick<Ciudad, "recorridos">, todos: (Bloqueo & { dudoso?: boolean })[]): string[] {
  const bloqueos = todos.filter((b) => !b.dudoso);
  const cortadas = recorridos.filter((r) => r.modo !== "teleferico" && bloqueos.some((b) => pasaPor(r, b)));
  return [...new Set(cortadas.map((r) => r.nombre))];
}

export const pasaPor = ({ trazo }: Pick<Recorrido, "trazo">, bloqueo: Bloqueo): boolean =>
  masCerca(trazo, bloqueo).metros <= bloqueo.radio;

/**
 * El punto de la calle por donde va el viaje, si el dedo cayó a menos de `alcance` metros. Con la ciudad
 * entera a la vista, un dedo tapa medio kilómetro: quien toca su ruta quiere decir esa calle, no la de al lado.
 */
export function enLaRuta({ recorridos }: Pick<Ciudad, "recorridos">, viaje: Viaje, dedo: Punto, alcance: number): Punto | null {
  const cercanos = viaje.tramos.flatMap((t) => {
    if (t.tipo === "a-pie" || recorridos[t.recorrido].modo === "teleferico") return [];
    return [masCerca(trazoABordo(recorridos[t.recorrido], t), dedo)];
  });
  const [mejor] = cercanos.sort((a, b) => a.metros - b.metros);
  return mejor && mejor.metros <= alcance ? { x: mejor.x, y: mejor.y } : null;
}

/** El punto del trazo más cercano a otro, y a cuántos metros queda. */
export function masCerca(trazo: Int32Array, { x, y }: Punto): Punto & { metros: number } {
  let mejor = { x: trazo[0], y: trazo[1], metros: Math.hypot(trazo[0] - x, trazo[1] - y) };
  for (let i = 2; i < trazo.length; i += 2) {
    const [ax, ay] = [trazo[i - 2], trazo[i - 1]];
    const [dx, dy] = [trazo[i] - ax, trazo[i + 1] - ay];
    const largo = dx * dx + dy * dy;
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / largo));
    const punto = { x: ax + t * dx, y: ay + t * dy };
    const metros = Math.hypot(punto.x - x, punto.y - y);
    if (metros < mejor.metros) mejor = { ...punto, metros };
  }
  return mejor;
}
