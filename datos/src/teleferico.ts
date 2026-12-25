/** Las líneas de teleférico: cable, estaciones en orden y pasillos entre líneas de una misma estación. */
import { aMetros } from "../../motor/src/marco.ts";
import type { Marco, Punto } from "../../motor/src/tipos.ts";
import { avanceDe, largoDe } from "./geometria.ts";
import { nombreDeEstacion } from "./nombres.ts";
import type { Relacion, Sitio } from "./osm.ts";

export interface Estacion extends Punto {
  nombre: string;
  /** Metros desde el inicio del cable. */
  avance: number;
}

export interface LineaDeCable {
  relacion: number;
  color: string;
  etiqueta: string;
  trazo: number[];
  estaciones: Estacion[];
}

/** Los tramos de cable vienen en cualquier orden y sentido: se unen por las puntas que coinciden. */
function unirTramos(tramos: Punto[][]): Punto[] {
  let [fila, ...sueltos] = tramos;
  while (sueltos.length > 0) {
    let mejor = { distancia: Infinity, i: 0, alFinal: true, vuelta: false };
    sueltos.forEach((t, i) => {
      for (const [alFinal, punta] of [[true, fila.at(-1)!], [false, fila[0]]] as const) {
        for (const [vuelta, otra] of [[!alFinal, t[0]], [alFinal, t.at(-1)!]] as const) {
          const distancia = Math.hypot(punta.x - otra.x, punta.y - otra.y);
          if (distancia < mejor.distancia) mejor = { distancia, i, alFinal, vuelta };
        }
      }
    });
    const [tramo] = sueltos.splice(mejor.i, 1);
    const derecho = mejor.vuelta ? tramo.toReversed() : tramo;
    fila = mejor.alFinal ? [...fila, ...derecho] : [...derecho, ...fila];
  }
  return fila;
}

export function armarTeleferico(relaciones: Relacion[], sitios: Sitio[], marco: Marco): LineaDeCable[] {
  const porNodo = new Map(sitios.map((s) => [s.id, s.etiquetas.name ?? ""]));
  const lineas = new Map<string, LineaDeCable>();
  for (const r of relaciones) {
    // «Línea Verde: Libertador → Irpavi». Los dos sentidos usan el mismo cable: alcanza con uno.
    const etiqueta = /^L[ií]nea\s+(\p{L}+):/u.exec(r.etiquetas.name ?? "")?.[1];
    if (!etiqueta || lineas.has(etiqueta)) continue;
    const tramos = r.miembros.flatMap((m) => (m.puntos ? [m.puntos.map((p) => aMetros(marco, p.lat, p.lon))] : []));
    if (tramos.length === 0) continue;
    const trazo: number[] = [];
    for (const p of unirTramos(tramos)) if (p.x !== trazo.at(-2) || p.y !== trazo.at(-1)) trazo.push(p.x, p.y);
    const estaciones: Estacion[] = [];
    for (const m of r.miembros) {
      if (m.tipo !== "node" || m.papel !== "stop") continue;
      const nombre = nombreDeEstacion(porNodo.get(`n${m.id}`) ?? "");
      const p = aMetros(marco, m.lat!, m.lon!);
      const { avance } = avanceDe(trazo, p.x, p.y);
      // En una curva el cable cambia de motor y la estación tiene dos andenes: es una sola estación.
      if (estaciones.some((e) => e.nombre === nombre)) continue;
      estaciones.push({ nombre, ...p, avance });
    }
    estaciones.sort((a, b) => a.avance - b.avance);
    lineas.set(etiqueta, { relacion: r.id, color: r.etiquetas.colour ?? "", etiqueta, trazo, estaciones });
  }
  return [...lineas.values()].filter((l) => l.estaciones.length >= 2 && largoDe(l.trazo) > 0);
}
