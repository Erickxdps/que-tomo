/** Cuentas chicas con listas de coordenadas x0, y0, x1, y1… en metros. */

export function largoDe(trazo: ArrayLike<number>): number {
  let total = 0;
  for (let i = 2; i < trazo.length; i += 2) {
    total += Math.hypot(trazo[i] - trazo[i - 2], trazo[i + 1] - trazo[i - 1]);
  }
  return total;
}

/** Distancia de un punto a un segmento, al cuadrado. */
export function alSegmento2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / largo2));
  const ex = ax + t * dx - px;
  const ey = ay + t * dy - py;
  return ex * ex + ey * ey;
}

/** El punto del trazo más cercano a (x, y): a cuántos metros del inicio está y a qué distancia. */
export function avanceDe(
  trazo: ArrayLike<number>, x: number, y: number,
): { avance: number; distancia: number; x: number; y: number } {
  let mejor = { avance: 0, distancia: Infinity, x, y };
  let recorrido = 0;
  for (let i = 0; i + 3 < trazo.length; i += 2) {
    const dx = trazo[i + 2] - trazo[i];
    const dy = trazo[i + 3] - trazo[i + 1];
    const largo = Math.hypot(dx, dy);
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((x - trazo[i]) * dx + (y - trazo[i + 1]) * dy) / (largo * largo)));
    const px = trazo[i] + t * dx;
    const py = trazo[i + 1] + t * dy;
    const distancia = Math.hypot(px - x, py - y);
    if (distancia < mejor.distancia) mejor = { avance: recorrido + t * largo, distancia, x: px, y: py };
    recorrido += largo;
  }
  return mejor;
}

/**
 * Douglas–Peucker: quita los puntos que no cambian el dibujo en más de `tolerancia` metros.
 * Con pila en vez de recursión, porque hay trazos de miles de puntos.
 */
export function simplificar(trazo: number[], tolerancia: number): number[] {
  const n = trazo.length / 2;
  if (n <= 2) return trazo;
  const queda = new Uint8Array(n);
  queda[0] = queda[n - 1] = 1;
  const pila: [number, number][] = [[0, n - 1]];
  while (pila.length > 0) {
    const [i, j] = pila.pop()!;
    let lejos = -1;
    let maximo = tolerancia * tolerancia;
    for (let k = i + 1; k < j; k++) {
      const d = alSegmento2(
        trazo[2 * k], trazo[2 * k + 1], trazo[2 * i], trazo[2 * i + 1], trazo[2 * j], trazo[2 * j + 1],
      );
      if (d > maximo) {
        maximo = d;
        lejos = k;
      }
    }
    if (lejos >= 0) {
      queda[lejos] = 1;
      pila.push([i, lejos], [lejos, j]);
    }
  }
  const salida: number[] = [];
  for (let k = 0; k < n; k++) if (queda[k]) salida.push(trazo[2 * k], trazo[2 * k + 1]);
  return salida;
}
