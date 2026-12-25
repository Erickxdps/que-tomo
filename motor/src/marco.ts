/**
 * De grados a metros y al revés.
 *
 * En una zona de 25 km la Tierra se puede tratar como plana: el error es de unos pocos metros en
 * los bordes, menos de lo que mide una calle. Así todas las cuentas de distancia son una resta.
 */
import type { Marco, Punto } from "./tipos.ts";

const METROS_POR_GRADO = 111_195;

export function crearMarco(sur: number, oeste: number, norte: number, este: number): Marco {
  const metrosPorLon = METROS_POR_GRADO * Math.cos((((sur + norte) / 2) * Math.PI) / 180);
  return {
    lat0: sur,
    lon0: oeste,
    metrosPorLat: METROS_POR_GRADO,
    metrosPorLon,
    ancho: Math.round((este - oeste) * metrosPorLon),
    alto: Math.round((norte - sur) * METROS_POR_GRADO),
  };
}

export function aMetros(marco: Marco, lat: number, lon: number): Punto {
  return {
    x: Math.round((lon - marco.lon0) * marco.metrosPorLon),
    y: Math.round((lat - marco.lat0) * marco.metrosPorLat),
  };
}

export function aGrados(marco: Marco, { x, y }: Punto): { lat: number; lon: number } {
  return { lat: marco.lat0 + y / marco.metrosPorLat, lon: marco.lon0 + x / marco.metrosPorLon };
}
