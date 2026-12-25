/** Los lugares del buscador: qué es cada uno en palabras de todos los días y cuáles salen primero. */
import { aMetros } from "../../motor/src/marco.ts";
import type { Lugar, Marco } from "../../motor/src/tipos.ts";
import type { Etiquetas, Sitio } from "./osm.ts";

/** Etiqueta del mapa → tipo y peso. Gana la primera que coincida. */
const TIPOS: [clave: string, valor: string, tipo: string, peso: number][] = [
  ["aeroway", "aerodrome", "Aeropuerto", 100],
  ["aerialway", "station", "Teleférico", 95],
  ["amenity", "university", "Universidad", 80],
  ["amenity", "bus_station", "Terminal", 90],
  ["amenity", "hospital", "Hospital", 75],
  ["amenity", "marketplace", "Mercado", 70],
  ["shop", "mall", "Centro comercial", 70],
  ["leisure", "stadium", "Estadio", 70],
  ["place", "suburb", "Zona", 65],
  ["place", "quarter", "Zona", 60],
  ["place", "neighbourhood", "Zona", 55],
  ["place", "square", "Plaza", 60],
  ["tourism", "attraction", "Para visitar", 50],
  ["tourism", "viewpoint", "Mirador", 55],
  ["tourism", "museum", "Museo", 50],
  ["tourism", "zoo", "Zoológico", 60],
  ["amenity", "college", "Instituto", 45],
  ["amenity", "clinic", "Clínica", 45],
  ["amenity", "townhall", "Oficina pública", 45],
  ["amenity", "courthouse", "Juzgado", 45],
  ["office", "government", "Oficina pública", 42],
  ["amenity", "theatre", "Teatro", 42],
  ["amenity", "cinema", "Cine", 45],
  ["amenity", "embassy", "Embajada", 35],
  ["office", "diplomatic", "Embajada", 35],
  ["shop", "supermarket", "Supermercado", 40],
  ["leisure", "park", "Parque", 40],
  ["leisure", "sports_centre", "Centro deportivo", 35],
  ["amenity", "school", "Colegio", 35],
  ["amenity", "kindergarten", "Colegio", 15],
  ["amenity", "police", "Policía", 30],
  ["amenity", "library", "Biblioteca", 32],
  ["amenity", "place_of_worship", "Iglesia", 25],
  ["amenity", "doctors", "Consultorio", 20],
  ["healthcare", "", "Salud", 25],
  ["amenity", "bank", "Banco", 18],
  ["tourism", "hotel", "Hotel", 22],
  ["tourism", "hostel", "Hotel", 18],
  ["leisure", "pitch", "Cancha", 15],
  ["historic", "", "Para visitar", 25],
  ["amenity", "restaurant", "Restaurante", 10],
  ["amenity", "cafe", "Café", 10],
  ["amenity", "fast_food", "Restaurante", 8],
  ["amenity", "pharmacy", "Farmacia", 10],
  ["amenity", "fuel", "Surtidor", 15],
  ["amenity", "community_centre", "Sede social", 18],
  ["amenity", "arts_centre", "Centro cultural", 35],
  ["office", "", "Oficina", 12],
];

function clasificar(e: Etiquetas): { tipo: string; peso: number } | null {
  for (const [clave, valor, tipo, peso] of TIPOS) {
    if (e[clave] !== undefined && (valor === "" || e[clave] === valor)) return { tipo, peso };
  }
  return null;
}

export function armarLugares(sitios: Sitio[], marco: Marco): Lugar[] {
  const lugares: (Lugar & { id: string })[] = [];
  for (const s of sitios) {
    const clase = clasificar(s.etiquetas);
    const nombre = s.etiquetas.name?.replace(/\s+/g, " ").trim();
    if (!clase || !nombre || nombre.length < 3 || nombre.length > 70) continue;
    const { x, y } = aMetros(marco, s.lat, s.lon);
    if (x < 0 || y < 0 || x > marco.ancho || y > marco.alto) continue;
    // Lo que alguien se tomó el trabajo de enlazar a Wikipedia suele ser lo que más se busca.
    const conocido = s.etiquetas.wikidata || s.etiquetas.wikipedia ? 10 : 0;
    lugares.push({ id: s.id, nombre, tipo: clase.tipo, x, y, peso: clase.peso + conocido });
  }
  return quitarRepetidos(lugares);
}

/** Un hospital suele estar dos veces: el punto y el edificio. Mismo nombre a menos de 250 m es el mismo lugar. */
function quitarRepetidos(lugares: (Lugar & { id: string })[]): Lugar[] {
  const porNombre = new Map<string, Lugar[]>();
  const salida: Lugar[] = [];
  lugares.sort((a, b) => b.peso - a.peso || a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
  for (const { id: _, ...l } of lugares) {
    const clave = l.nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const otros = porNombre.get(clave) ?? [];
    if (otros.some((o) => Math.hypot(o.x - l.x, o.y - l.y) < 250)) continue;
    otros.push(l);
    porNombre.set(clave, otros);
    salida.push(l);
  }
  return salida;
}
