/** Quitar de la red a pie lo que queda lejos de toda parada: nadie va a caminar hasta ahí para tomar algo. */
import { CLASE } from "../../motor/src/clases.ts";
import { segundosAPie } from "../../motor/src/paso.ts";
import type { Red } from "./calles.ts";

/** El motor camina hasta 25 minutos para subir al primer vehículo. Un poco más, por quien sale de media cuadra. */
const A_PIE_MAXIMO = 27 * 60;

export function recortar(red: Red, paradas: ReadonlySet<number>, altura: (nudo: number) => number): void {
  const alturas = new Map([...red.nudos.keys()].map((n) => [n, altura(n)]));
  const salidas = new Map<number, [vecino: number, segundos: number][]>();
  const agregar = (de: number, a: number, segundos: number) => {
    const lista = salidas.get(de);
    if (lista) lista.push([a, segundos]);
    else salidas.set(de, [[a, segundos]]);
  };
  for (const c of red.cuadras) {
    const sube = alturas.get(c.b)! - alturas.get(c.a)!;
    const gradas = c.clase === CLASE.gradas;
    // Alcanza con que se llegue en uno de los dos sentidos.
    const segundos = Math.min(segundosAPie(c.metros, sube, gradas), segundosAPie(c.metros, -sube, gradas));
    agregar(c.a, c.b, segundos);
    agregar(c.b, c.a, segundos);
  }
  // Dijkstra desde todas las paradas a la vez, con cubetas de un segundo: los tiempos son enteros y cortos.
  const mejor = new Map<number, number>([...paradas].map((p) => [p, 0]));
  const cubetas: number[][] = Array.from({ length: A_PIE_MAXIMO + 1 }, () => []);
  cubetas[0] = [...paradas];
  for (let t = 0; t <= A_PIE_MAXIMO; t++) {
    for (const n of cubetas[t]) {
      if (mejor.get(n)! < t) continue;
      for (const [vecino, segundos] of salidas.get(n) ?? []) {
        const llega = t + Math.max(1, segundos);
        if (llega <= A_PIE_MAXIMO && llega < (mejor.get(vecino) ?? Infinity)) {
          mejor.set(vecino, llega);
          cubetas[llega].push(vecino);
        }
      }
    }
  }
  red.cuadras = red.cuadras.filter((c) => mejor.has(c.a) && mejor.has(c.b));
  const quedan = new Set(red.cuadras.flatMap((c) => [c.a, c.b]));
  for (const n of red.nudos.keys()) if (!quedan.has(n)) red.nudos.delete(n);
}
