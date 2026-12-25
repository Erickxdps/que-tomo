/** Cuentas chicas con puntos y segmentos, en metros. Las usan el enganche a la calle y los bloqueos. */

/** En qué parte del segmento AB (0 en A, 1 en B) queda el punto más cercano a P. */
export function dondeCae(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  if (largo2 === 0) return 0;
  const t = ((px - ax) * dx + (py - ay) * dy) / largo2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Distancia de P al segmento AB, al cuadrado: para comparar no hace falta la raíz. */
export function alSegmento2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const t = dondeCae(px, py, ax, ay, bx, by);
  const ex = ax + t * (bx - ax) - px;
  const ey = ay + t * (by - ay) - py;
  return ex * ex + ey * ey;
}
