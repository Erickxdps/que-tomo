/** Cuánto tardan los vehículos con ruedas. */
import type { Clase } from "../../motor/src/clases.ts";
import type { Modo } from "../../motor/src/tipos.ts";

/**
 * Velocidad media en km/h por tipo de calle, contando semáforos, tráfico y la gente que sube y baja donde sea.
 * El orden es el de `CLASE`: autopista, principal, secundaria, terciaria, calle, servicio, peatonal, gradas.
 *
 * No hay una medición por calle. Se ajustaron para que los viajes publicados den parecido (ver
 * `herramientas/comprobar_tiempos.ts`) sin pasarse de lo que midió la alcaldía en 2025: 9,7 km/h en la vuelta
 * completa de un minibús, contando lo que espera en la terminal.
 */
const VELOCIDAD = [40, 17, 14, 12.5, 10, 8, 7, 7];

/** Un micro viejo y lleno va más lento que un minibús. El PumaKatari, entre parada y parada, va más rápido. */
const POR_MODO: Record<Modo, number> = { teleferico: 1, pumakatari: 1.35, micro: 0.85, minibus: 1, trufi: 1.05 };
export const SEGUNDOS_POR_PARADA = 22;

/** A 3.600 m un motor cargado sufre en las cuestas, y bajando fuerte se va frenando. */
function porLaCuesta(pendiente: number): number {
  return 1 + 3 * Math.max(0, pendiente - 0.02) + 1.5 * Math.max(0, -pendiente - 0.05);
}

export function segundosEnRuedas(metros: number, clase: Clase, pendiente: number, modo: Modo): number {
  const velocidad = (VELOCIDAD[clase] / 3.6) * POR_MODO[modo];
  return (metros / velocidad) * porLaCuesta(Math.min(0.2, Math.max(-0.2, pendiente)));
}
