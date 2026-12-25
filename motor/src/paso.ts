/**
 * Cuánto se tarda en caminar una cuadra según su pendiente.
 *
 * Es la función de Tobler, la que se usa para calcular tiempos a pie en la montaña: en plano da
 * unos 5 km/h, bajando un poco se va más rápido y subiendo fuerte se frena mucho. En La Paz esto
 * cambia todo: 300 metros en el mapa pueden ser 60 metros de subida.
 */

/** En gradas la fórmula exagera: nadie sube a menos de esta velocidad (metros por segundo en horizontal). */
const MINIMA_EN_GRADAS = 0.35;
const MINIMA = 0.2;

export function segundosAPie(metros: number, desnivel: number, gradas: boolean): number {
  if (metros <= 0) return 0;
  const pendiente = desnivel / metros;
  const velocidad = (6 / 3.6) * Math.exp(-3.5 * Math.abs(pendiente + 0.05));
  return Math.round(metros / Math.max(velocidad, gradas ? MINIMA_EN_GRADAS : MINIMA));
}
