/** Dónde se está en cada segundo del viaje. Con esto el punto del mapa sigue al dedo sobre el perfil. */
import type { Ciudad, Perfil, Punto, Recorrido, TramoEnVehiculo, Viaje } from "../../../motor/src/tipos.ts";

export interface Posicion extends Punto {
  tramo: number;
  esperando: boolean;
}

export function posicionEn(ciudad: Ciudad, viaje: Viaje, segundo: number): Posicion {
  let empieza = 0;
  for (const [i, tramo] of viaje.tramos.entries()) {
    const espera = tramo.tipo === "en-vehiculo" ? tramo.espera : 0;
    const termina = empieza + espera + tramo.segundos;
    if (segundo > termina && i < viaje.tramos.length - 1) {
      empieza = termina;
      continue;
    }
    const dentro = Math.min(tramo.segundos, Math.max(0, segundo - empieza - espera));
    const punto =
      tramo.tipo === "a-pie"
        ? aLoLargo(tramo.trazo, 0, tramo.trazo.length / 2 - 1, tramo.segundos === 0 ? 1 : dentro / tramo.segundos)
        : enRecorrido(ciudad.recorridos[tramo.recorrido], tramo, dentro);
    return { ...punto, tramo: i, esperando: segundo < empieza + espera };
  }
  throw new RangeError("Un viaje tiene por lo menos un tramo");
}

function enRecorrido({ llegada, enTrazo, trazo }: Recorrido, { subeEn, bajaEn }: TramoEnVehiculo, dentro: number): Punto {
  const ahora = llegada[subeEn] + dentro;
  let j = subeEn;
  while (j + 1 < bajaEn && llegada[j + 1] <= ahora) j++;
  const dura = llegada[j + 1] - llegada[j];
  return aLoLargo(trazo, enTrazo[j], enTrazo[j + 1], dura === 0 ? 1 : Math.min(1, (ahora - llegada[j]) / dura));
}

/** El punto que queda a tal parte del camino entre dos puntos del trazo. */
export function aLoLargo(trazo: Int32Array, desde: number, hasta: number, parte: number): Punto {
  const metros = [0];
  for (let i = desde + 1; i <= hasta; i++) {
    metros.push(metros.at(-1)! + Math.hypot(trazo[2 * i] - trazo[2 * i - 2], trazo[2 * i + 1] - trazo[2 * i - 1]));
  }
  const busco = parte * metros.at(-1)!;
  let k = 1;
  while (k < metros.length - 1 && metros[k] < busco) k++;
  const p = 2 * (desde + k);
  if (metros.length < 2) return { x: trazo[2 * desde], y: trazo[2 * desde + 1] };
  const largo = metros[k] - metros[k - 1];
  const t = largo === 0 ? 1 : (busco - metros[k - 1]) / largo;
  return { x: trazo[p - 2] + t * (trazo[p] - trazo[p - 2]), y: trazo[p - 1] + t * (trazo[p + 1] - trazo[p - 1]) };
}

/** El pedazo del dibujo del recorrido que se hace a bordo. */
export const trazoABordo = ({ trazo, enTrazo }: Recorrido, { subeEn, bajaEn }: TramoEnVehiculo): Int32Array =>
  trazo.subarray(2 * enTrazo[subeEn], 2 * enTrazo[bajaEn] + 2);

export function alturaEnElMomento({ tramos }: Perfil, segundo: number): number {
  for (const [i, { puntos }] of tramos.entries()) {
    if (segundo > puntos[puntos.length - 2] && i < tramos.length - 1) continue;
    let k = 2;
    while (k < puntos.length - 2 && puntos[k] < segundo) k += 2;
    const dura = puntos[k] - puntos[k - 2];
    const t = dura === 0 ? 1 : Math.min(1, Math.max(0, (segundo - puntos[k - 2]) / dura));
    return puntos[k - 1] + t * (puntos[k + 1] - puntos[k - 1]);
  }
  return 0;
}
