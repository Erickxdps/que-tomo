/**
 * El relieve visto desde arriba: la meseta de El Alto clara, el fondo del valle oscuro y las laderas
 * con luz del noroeste, como en los mapas de montaña.
 */
import type { Relieve } from "../../../motor/src/tipos.ts";

export type Color = [rojo: number, verde: number, azul: number];

/** Entre estas alturas cambia el tono. Fuera de ellas casi no hay ciudad. */
const FONDO = 3150;
const MESETA = 4100;
/** Cuánto se exageran las laderas. Sin esto, con una muestra cada 75 m, el relieve se ve plano. */
const EXAGERA = 1.6;
const EN_PLANO = Math.SQRT1_2;

/** Cuatro números por muestra (rojo, verde, azul y opaco), con la primera fila al norte. */
export function sombrear({ paso, columnas, filas, alturas }: Relieve, bajo: Color, alto: Color, fuerza: number): Uint8ClampedArray<ArrayBuffer> {
  const puntos = new Uint8ClampedArray(4 * columnas * filas);
  const en = (f: number, c: number) =>
    alturas[Math.min(filas - 1, Math.max(0, f)) * columnas + Math.min(columnas - 1, Math.max(0, c))];
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const alEste = (EXAGERA * (en(f, c + 1) - en(f, c - 1))) / (2 * paso);
      const alNorte = (EXAGERA * (en(f + 1, c) - en(f - 1, c))) / (2 * paso);
      // Luz del noroeste a 45 grados: el coseno del ángulo entre ella y la ladera.
      const luz = (0.5 * alEste - 0.5 * alNorte + EN_PLANO) / Math.hypot(alEste, alNorte, 1);
      const subida = Math.min(1, Math.max(0, (en(f, c) - FONDO) / (MESETA - FONDO)));
      const brillo = 1 + fuerza * (luz - EN_PLANO);
      const i = 4 * ((filas - 1 - f) * columnas + c);
      for (let k = 0; k < 3; k++) puntos[i + k] = brillo * (bajo[k] + (alto[k] - bajo[k]) * subida);
      puntos[i + 3] = 255;
    }
  }
  return puntos;
}
