/**
 * Las zonas del pasaje. En La Paz se paga «largo» al pasar la curva de Holguín, que es justo donde empieza el
 * macrodistrito Sur, y otro precio al cruzar entre El Alto y La Paz. Los límites salen de OpenStreetMap.
 */
import { aMetros } from "../../motor/src/marco.ts";
import type { Marco, Punto } from "../../motor/src/tipos.ts";
import { leerCrudo } from "./osm.ts";

export const ZONA = { elAlto: 0, centro: 1, sur: 2 } as const;

const EL_ALTO = 4499832;
const MACRODISTRITOS_DEL_SUR = [10012642, 10012641]; // Sur y Mallasa

/** Un límite viene cortado en vías sueltas: se unen por las puntas hasta cerrar el anillo. */
export function cerrarAnillos(tramos: Punto[][]): Punto[][] {
  const mismo = (p: Punto, q: Punto) => p.x === q.x && p.y === q.y;
  const sueltos = [...tramos];
  const anillos: Punto[][] = [];
  while (sueltos.length > 0) {
    let anillo = sueltos.shift()!;
    while (!mismo(anillo[0], anillo.at(-1)!)) {
      const i = sueltos.findIndex((t) => mismo(t[0], anillo.at(-1)!) || mismo(t.at(-1)!, anillo.at(-1)!));
      if (i < 0) throw new Error("Un límite no cierra");
      const [t] = sueltos.splice(i, 1);
      anillo = [...anillo, ...(mismo(t[0], anillo.at(-1)!) ? t : t.toReversed()).slice(1)];
    }
    anillos.push(anillo);
  }
  return anillos;
}

/** Se traza una línea hacia el este y se cuenta cuántas veces corta el borde: impar es adentro. */
export function dentro({ x, y }: Punto, anillo: Punto[]): boolean {
  let adentro = false;
  for (let i = 1; i < anillo.length; i++) {
    const p = anillo[i - 1];
    const q = anillo[i];
    if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) adentro = !adentro;
  }
  return adentro;
}

export function leerZonas(ruta: string, marco: Marco): (p: Punto) => number {
  const limites = leerCrudo(ruta).elements;
  const adentroDe = (id: number) => {
    const limite = limites.find((e) => e.id === id);
    if (!limite) throw new Error(`Falta el límite ${id} en ${ruta}`);
    const bordes = limite.members.filter((m: any) => m.type === "way");
    const anillos = cerrarAnillos(bordes.map((m: any) => m.geometry.map((p: any) => aMetros(marco, p.lat, p.lon))));
    // Un límite puede tener varias partes y también huecos: en un hueco se está dentro de dos anillos, y es afuera.
    return (p: Punto) => anillos.filter((a) => dentro(p, a)).length % 2 === 1;
  };
  const enElAlto = adentroDe(EL_ALTO);
  const enElSur = MACRODISTRITOS_DEL_SUR.map(adentroDe);
  return (p) => {
    if (enElAlto(p)) return ZONA.elAlto;
    return enElSur.some((adentro) => adentro(p)) ? ZONA.sur : ZONA.centro;
  };
}
