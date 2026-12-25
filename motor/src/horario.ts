/**
 * Entre qué segundos del viaje se puede subir a cada recorrido.
 *
 * Todo lo demás supone que llegar antes a una parada nunca es peor. Con horario eso se rompe si al que
 * llega a las 5:58 se le dice «está cerrado» y al que llega a las 6:01 no. Por eso, si el recorrido
 * abre dentro de la primera hora desde que se sale, el que llega antes espera a que abra. Lo que abre
 * más tarde no cuenta: nadie quiere que a las 3 de la mañana le ofrezcan esperar hasta las 6.
 */
import { ESPERA_A_QUE_ABRA } from "./limites.ts";
import type { Consulta, Recorrido } from "./tipos.ts";

const DIA = 24 * 60;
const SIN_FIN = 1_000_000_000;

export interface Horarios {
  /** Segundo del viaje en que empieza a andar cada recorrido; 0 o menos si ya anda al salir. */
  abre: Int32Array;
  /** Último segundo en que se puede llegar a la parada y alcanzar a subir; -1 si no se puede. */
  cierra: Int32Array;
}

export function armarHorarios(recorridos: Recorrido[], momento: Consulta["momento"]): Horarios {
  const abre = new Int32Array(recorridos.length);
  const cierra = new Int32Array(recorridos.length).fill(momento ? -1 : SIN_FIN);
  if (!momento) return { abre, cierra };
  recorridos.forEach((r, i) => {
    const franja = r.horario[momento.dia];
    if (!franja) return;
    // Una franja puede pasar de medianoche (de 5:00 a 25:00): a la 0:30 todavía vale la de ayer. Ayer y
    // mañana se toman como si fueran días del mismo tipo.
    for (const dia of [-DIA, 0, DIA]) {
      const desde = (franja[0] + dia - momento.minutos) * 60;
      const hasta = (franja[1] + dia - momento.minutos) * 60;
      if (hasta < 0 || desde > ESPERA_A_QUE_ABRA) continue;
      abre[i] = desde;
      cierra[i] = franja[1] - franja[0] >= DIA ? SIN_FIN : hasta;
      return;
    }
  });
  return { abre, cierra };
}
