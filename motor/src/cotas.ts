/**
 * Lo mínimo que falta desde cada parada: segundos, centavos y segundos a pie hasta el destino.
 *
 * Sirve para dejar a tiempo lo que no va a ningún lado. Si alguien ya lleva 40 minutos y desde ahí
 * faltan al menos 20, se compara como un viaje de 60; sin esto, en cada ronda se exploraría media ciudad.
 * Se calcula del destino hacia atrás, igual que las rondas pero con cada cosa por su lado: el mínimo
 * de segundos puede venir de un camino y el de centavos de otro. Por eso es una cota y no una respuesta: lo
 * que falta de verdad nunca es menos, así que descartar con ella no pierde ningún viaje.
 */
import { SIN_LLEGAR, aEstePaso } from "./caminar.ts";
import { A_PIE_ENTRE_VEHICULOS, MAXIMO_VEHICULOS } from "./limites.ts";
import type { Pasos } from "./pasos.ts";
import type { Red } from "./red.ts";

/** Por parada. Con `SIN_LLEGAR` no hay manera de llegar. */
export interface Cota {
  segundos: Int32Array;
  centavos: Int32Array;
  aPie: Int32Array;
}

export interface Cotas {
  /** `alBajar[v][p]`: recién bajado en p, si se pueden tomar hasta v vehículos más. */
  alBajar: Cota[];
  /** `alEsperar[v][p]`: parado en p para tomar el próximo de hasta v vehículos. Con v = 0 no existe. */
  alEsperar: Cota[];
  /** `alSubir[v][i]`: lo mismo, pero tomando justo el recorrido de la pasada i. Aquí va por pasada. */
  alSubir: Cota[];
}

function nuevaCota(cuantas: number): Cota {
  return {
    segundos: new Int32Array(cuantas).fill(SIN_LLEGAR),
    centavos: new Int32Array(cuantas).fill(SIN_LLEGAR),
    aPie: new Int32Array(cuantas).fill(SIN_LLEGAR),
  };
}

export function calcularCotas(
  red: Red, pasos: Pasos, salida: Int32Array, sirve: Uint8Array, cortada: Uint8Array, paso: number,
): Cotas {
  const alFinal = nuevaCota(red.paradas);
  for (let p = 0; p < red.paradas; p++) {
    if (salida[p] < 0) continue;
    alFinal.segundos[p] = alFinal.aPie[p] = salida[p];
    alFinal.centavos[p] = 0;
  }
  const alBajar = [alFinal];
  const alEsperar = [nuevaCota(0)];
  const alSubir = [nuevaCota(0)];
  for (let v = 1; v <= MAXIMO_VEHICULOS; v++) {
    alSubir.push(subiendo(red, sirve, cortada, alBajar[v - 1]));
    alEsperar.push(esperando(red, alSubir[v]));
    if (v < MAXIMO_VEHICULOS) alBajar.push(caminando(red, pasos, paso, alFinal, alEsperar[v]));
  }
  return { alBajar, alEsperar, alSubir };
}

/** Cada recorrido de atrás para adelante: lo mejor que se puede hacer bajando en alguna parada que falta. */
function subiendo(red: Red, sirve: Uint8Array, cortada: Uint8Array, alBajar: Cota): Cota {
  const { parada, llegada, inicio } = red;
  const cota = nuevaCota(parada.length);
  for (let r = 0; r < red.recorridos.length; r++) {
    if (sirve[r] === 0) continue;
    const espera = red.espera[r];
    let segundos = SIN_LLEGAR;
    let centavos = SIN_LLEGAR;
    let aPie = SIN_LLEGAR;
    for (let i = inicio[r + 1] - 2; i >= inicio[r]; i--) {
      if (cortada[i] === 1) segundos = centavos = aPie = SIN_LLEGAR;
      else {
        const baja = parada[i + 1];
        segundos = Math.min(segundos, alBajar.segundos[baja]) + llegada[i + 1] - llegada[i];
        centavos = Math.min(centavos, alBajar.centavos[baja]);
        aPie = Math.min(aPie, alBajar.aPie[baja]);
      }
      if (aPie >= SIN_LLEGAR) continue;
      cota.segundos[i] = segundos + espera;
      cota.centavos[i] = centavos + red.pasajes.minimo[i];
      cota.aPie[i] = aPie;
    }
  }
  return cota;
}

/** En cada parada, lo mejor de lo que pasa por ella. */
function esperando(red: Red, alSubir: Cota): Cota {
  const cota = nuevaCota(red.paradas);
  for (let i = 0; i < red.parada.length; i++) {
    const p = red.parada[i];
    if (alSubir.segundos[i] < cota.segundos[p]) cota.segundos[p] = alSubir.segundos[i];
    if (alSubir.centavos[i] < cota.centavos[p]) cota.centavos[p] = alSubir.centavos[i];
    if (alSubir.aPie[i] < cota.aPie[p]) cota.aPie[p] = alSubir.aPie[i];
  }
  return cota;
}

/** Desde cada parada: irse caminando al destino o a otra parada a tomar algo. */
function caminando(red: Red, pasos: Pasos, paso: number, alFinal: Cota, alEsperar: Cota): Cota {
  const { desde, hasta, parada, segundos: tarda } = pasos;
  const cota = nuevaCota(red.paradas);
  for (let p = 0; p < red.paradas; p++) {
    if (!pasos.listos(p, paso)) {
      // Todavía no se sabe a dónde se llega desde aquí: lo único seguro es que no falta menos de nada.
      cota.segundos[p] = cota.centavos[p] = cota.aPie[p] = 0;
      continue;
    }
    let segundos = alFinal.segundos[p];
    let centavos = alFinal.centavos[p];
    let aPie = alFinal.aPie[p];
    for (let i = desde[p]; i < hasta[p]; i++) {
      const camina = aEstePaso(tarda[i], paso);
      if (camina > A_PIE_ENTRE_VEHICULOS) break;
      const q = parada[i];
      segundos = Math.min(segundos, camina + alEsperar.segundos[q]);
      centavos = Math.min(centavos, alEsperar.centavos[q]);
      aPie = Math.min(aPie, camina + alEsperar.aPie[q]);
    }
    cota.segundos[p] = segundos;
    cota.centavos[p] = centavos;
    cota.aPie[p] = aPie;
  }
  return cota;
}
