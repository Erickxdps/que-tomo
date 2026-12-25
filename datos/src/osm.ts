/** Leer lo que baja de OpenStreetMap (formato JSON de Overpass) con nombres propios. */
import { readFileSync } from "node:fs";

export type Etiquetas = Record<string, string>;

export interface Via {
  id: number;
  etiquetas: Etiquetas;
  nudos: number[];
  lat: number[];
  lon: number[];
}

export interface Miembro {
  tipo: "node" | "way" | "relation";
  id: number;
  papel: string;
  lat?: number;
  lon?: number;
  /** El dibujo, si el miembro es una vía. */
  puntos?: { lat: number; lon: number }[];
}

export interface Relacion {
  id: number;
  etiquetas: Etiquetas;
  miembros: Miembro[];
}

export interface Sitio {
  id: string;
  etiquetas: Etiquetas;
  lat: number;
  lon: number;
}

interface Crudo {
  osm3s: { timestamp_osm_base: string };
  elements: any[];
}

export function leerCrudo(ruta: string): Crudo {
  return JSON.parse(readFileSync(ruta, "utf8")) as Crudo;
}

/** Las vías de varios cuadros; las que cruzan un borde vienen repetidas y se cuentan una vez. */
export function leerVias(rutas: string[]): Map<number, Via> {
  const vias = new Map<number, Via>();
  for (const ruta of rutas) {
    for (const v of leerCrudo(ruta).elements) {
      if (v.type !== "way" || vias.has(v.id)) continue;
      vias.set(v.id, {
        id: v.id,
        etiquetas: v.tags ?? {},
        nudos: v.nodes,
        lat: v.geometry.map((p: { lat: number }) => p.lat),
        lon: v.geometry.map((p: { lon: number }) => p.lon),
      });
    }
  }
  return vias;
}

export function leerRelaciones(ruta: string): { fecha: string; relaciones: Relacion[] } {
  const crudo = leerCrudo(ruta);
  return {
    fecha: crudo.osm3s.timestamp_osm_base,
    relaciones: crudo.elements.map((r) => ({
      id: r.id,
      etiquetas: r.tags ?? {},
      miembros: r.members.map((m: any) => ({
        tipo: m.type, id: m.ref, papel: m.role, lat: m.lat, lon: m.lon, puntos: m.geometry,
      })),
    })),
  };
}

export function leerSitios(rutas: string[]): Sitio[] {
  const sitios = new Map<string, Sitio>();
  for (const ruta of rutas) {
    for (const s of leerCrudo(ruta).elements) {
      const lat = s.lat ?? s.center?.lat;
      const lon = s.lon ?? s.center?.lon;
      if (lat === undefined || !s.tags) continue;
      const id = `${s.type[0]}${s.id}`;
      sitios.set(id, { id, etiquetas: s.tags, lat, lon });
    }
  }
  return [...sitios.values()];
}
