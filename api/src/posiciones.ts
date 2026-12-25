/** Entrar y salir del mapa: afuera se habla en grados, adentro en metros. */
import { ErrorDeApi } from "./errores.ts";
import { aGrados, aMetros } from "./motor.ts";
import type { Ciudad, Marco, Punto } from "./motor.ts";

/** Pasa a metros y falla si el punto cae fuera del mapa. */
export function dentroDelMapa(marco: Marco, lat: number, lon: number): Punto {
  const punto = aMetros(marco, lat, lon);
  if (punto.x < 0 || punto.y < 0 || punto.x > marco.ancho || punto.y > marco.alto) {
    throw new ErrorDeApi(400, "fuera-del-mapa", "Ese punto está fuera del mapa. Solo conocemos La Paz y El Alto.");
  }
  return punto;
}

/** Seis decimales son unos diez centímetros. */
function redondear(grados: number): number {
  return Math.round(grados * 1e6) / 1e6;
}

export function enGrados(marco: Marco, punto: Punto): { lat: number; lon: number } {
  const { lat, lon } = aGrados(marco, punto);
  return { lat: redondear(lat), lon: redondear(lon) };
}

/** De `x0, y0, x1, y1…` a `[[lat, lon], …]`. */
export function trazoEnGrados(marco: Marco, trazo: Int32Array): number[][] {
  const puntos: number[][] = [];
  for (let i = 0; i < trazo.length; i += 2) {
    const { lat, lon } = enGrados(marco, { x: trazo[i]!, y: trazo[i + 1]! });
    puntos.push([lat, lon]);
  }
  return puntos;
}

export function paradaEnGrados(ciudad: Ciudad, nudo: number): { nombre: string; lat: number; lon: number } {
  const { marco, calles, paradas } = ciudad;
  return {
    nombre: paradas.get(nudo) ?? "Parada sin nombre",
    ...enGrados(marco, { x: calles.x[nudo]!, y: calles.y[nudo]! }),
  };
}
