/**
 * El cable del teleférico visto de costado.
 *
 * Entre dos estaciones no va en línea recta: se apoya en las torres, que están en lo alto del terreno, y
 * pasa tirante por encima de las hondonadas. Es la forma que toma un hilo estirado sobre los cerros.
 */
import { alturaEn } from "../../../motor/src/perfil.ts";
import type { Ciudad, Perfil, Viaje } from "../../../motor/src/tipos.ts";
import { posicionEn } from "./posicion.ts";

/** Lo que mide una torre, más o menos. Solo sirve para el dibujo. */
const TORRE = 18;
/** Cada cuántos segundos se mira el terreno. A 18 km/h son unos 75 m, lo mismo que la cuadrícula de alturas. */
const CADA = 15;

/** El mismo perfil, con los tramos de teleférico colgados de sus torres. */
export function tensar(ciudad: Ciudad, viaje: Viaje, perfil: Perfil): Perfil {
  const tramos = perfil.tramos.map(({ tramo, puntos }) => {
    const t = viaje.tramos[tramo];
    if (t.tipo === "a-pie" || ciudad.recorridos[t.recorrido].modo !== "teleferico") return { tramo, puntos };
    // El primer punto es la llegada a la estación; de ahí en adelante, uno por estación.
    const nuevos = [puntos[0], puntos[1], puntos[2], puntos[3]];
    for (let i = 2; i + 3 < puntos.length; i += 2) {
      const [sale, desde, llega, hasta] = puntos.subarray(i, i + 4);
      const apoyos: Apoyo[] = [[sale, desde]];
      for (let s = sale + CADA; s < llega; s += CADA) {
        const { x, y } = posicionEn(ciudad, viaje, s);
        // Cerca de las estaciones no hay torres: el cable sube de a poco.
        const torre = TORRE * Math.min(1, Math.min(s - sale, llega - s) / (3 * CADA));
        apoyos.push([s, alturaEn(ciudad.relieve, x, y) + torre]);
      }
      apoyos.push([llega, hasta]);
      nuevos.push(...hiloTirante(apoyos).slice(1).flat());
    }
    return { tramo, puntos: Float32Array.from(nuevos) };
  });
  const alturas = tramos.flatMap(({ puntos }) => [...puntos].filter((_, i) => i % 2 === 1));
  return { tramos, minimo: Math.min(perfil.minimo, ...alturas), maximo: Math.max(perfil.maximo, ...alturas) };
}

type Apoyo = [segundo: number, altura: number];

/** El hilo más corto que pasa por encima de todos los puntos: la mitad de arriba de su envolvente convexa. */
export function hiloTirante(puntos: Apoyo[]): Apoyo[] {
  const hilo: Apoyo[] = [];
  for (const p of puntos) {
    while (hilo.length > 1 && quedaDebajo(hilo.at(-2)!, hilo.at(-1)!, p)) hilo.pop();
    hilo.push(p);
  }
  return hilo;
}

function quedaDebajo([ax, ay]: Apoyo, [bx, by]: Apoyo, [cx, cy]: Apoyo): boolean {
  return (by - ay) * (cx - ax) <= (cy - ay) * (bx - ax);
}
