/** De una lista de cuadras a los arreglos compactos que usa el motor. */
import { vecinos } from "../../motor/src/formato.ts";
import type { Calles } from "../../motor/src/tipos.ts";
import type { Red } from "./calles.ts";
import { calleCorta } from "./nombres.ts";
import { largoDe } from "./geometria.ts";

/**
 * Numerar los nudos siguiendo una curva de Hilbert: vecinos en el mapa quedan vecinos en la lista. Así las
 * diferencias entre uno y otro son chicas (el archivo pesa menos) y al calcular se salta menos por la memoria.
 */
function hilbert(x: number, y: number): number {
  let d = 0;
  for (let s = 16384; s > 0; s >>= 1) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = 32767 - x;
        y = 32767 - y;
      }
      [x, y] = [y, x];
    }
  }
  return d;
}

export function compactar(
  red: Red,
  alturaDe: (nudo: number, x: number, y: number) => number,
): { calles: Calles; numero: Map<number, number> } {
  const orden = [...red.nudos].sort((p, q) => hilbert(p[1].x, p[1].y) - hilbert(q[1].x, q[1].y) || p[0] - q[0]);
  const numero = new Map(orden.map(([osm], i) => [osm, i]));
  const x = Int32Array.from(orden, ([, p]) => p.x);
  const y = Int32Array.from(orden, ([, p]) => p.y);
  const altura = Int16Array.from(orden, ([osm, p]) => Math.round(alturaDe(osm, p.x, p.y)));

  // Los nombres más usados primero: a los números chicos les alcanza un byte.
  const usos = new Map<string, number>();
  for (const c of red.cuadras) {
    const corto = calleCorta(c.nombre);
    if (corto) usos.set(corto, (usos.get(corto) ?? 0) + 1);
  }
  const nombres = ["", ...[...usos].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0])).map(([n]) => n)];
  const numeroDeNombre = new Map(nombres.map((n, i) => [n, i]));

  const filas = red.cuadras
    .map((c) => {
      let a = numero.get(c.a)!;
      let b = numero.get(c.b)!;
      let puntos = c.trazo.slice(2, -2);
      if (a > b) {
        [a, b] = [b, a];
        const vuelta: number[] = [];
        for (let i = puntos.length - 2; i >= 0; i -= 2) vuelta.push(puntos[i], puntos[i + 1]);
        puntos = vuelta;
      }
      return { a, b, puntos, clase: c.clase, nombre: numeroDeNombre.get(calleCorta(c.nombre))! };
    })
    .filter((c) => c.a !== c.b)
    .sort((p, q) => p.a - q.a || p.b - q.b);

  const a = Int32Array.from(filas, (c) => c.a);
  const b = Int32Array.from(filas, (c) => c.b);
  const clase = Uint8Array.from(filas, (c) => c.clase);
  const metros = Uint16Array.from(filas, (c) =>
    Math.max(1, Math.round(largoDe([x[c.a], y[c.a], ...c.puntos, x[c.b], y[c.b]]))),
  );
  const trazoInicio = new Int32Array(filas.length + 1);
  filas.forEach((c, i) => (trazoInicio[i + 1] = trazoInicio[i] + c.puntos.length));
  const calles: Calles = {
    nudos: orden.length, x, y, altura,
    cuadras: filas.length, a, b, metros, clase,
    nombre: Uint16Array.from(filas, (c) => c.nombre),
    trazoInicio,
    trazo: Int32Array.from(filas.flatMap((c) => c.puntos)),
    nombres,
    ...vecinos(orden.length, a, b, metros, clase, altura),
  };
  return { calles, numero };
}
