/**
 * Los recorridos en arreglos planos, para que la búsqueda no salte de objeto en objeto.
 *
 * Una «pasada» es un recorrido pasando por una parada. Las de un recorrido están seguidas y en orden,
 * así que recorrer una línea es avanzar por un pedazo de arreglo. Las paradas se renumeran de 0 en
 * adelante, porque son unas pocas miles entre 60.000 nudos.
 */
import { armarPasajes, type Pasajes } from "./pasajes.ts";
import type { Ciudad, Recorrido } from "./tipos.ts";

export interface Red {
  recorridos: Recorrido[];
  /** Las pasadas del recorrido r van de `inicio[r]` a `inicio[r + 1] - 1`. */
  inicio: Int32Array;
  parada: Int32Array;
  /** Segundos desde la primera parada del recorrido. */
  llegada: Int32Array;
  /** Metros desde la primera parada, siguiendo el trazo. */
  metros: Int32Array;
  /** Lo que se espera en promedio cada recorrido. */
  espera: Int32Array;
  conRuedas: Uint8Array;

  paradas: number;
  nudoDeParada: Int32Array;
  /** -1 si en ese nudo no para nada. */
  paradaDeNudo: Int32Array;
  /** Por la parada p pasan `pasada[pasaInicio[p]]` … `pasada[pasaInicio[p + 1] - 1]`. */
  pasaInicio: Int32Array;
  pasada: Int32Array;
  recorridoDePasada: Int32Array;

  pasajes: Pasajes;
}

/** Lo que se espera en promedio si pasa uno cada tantos segundos. */
export function esperaMedia(cada: number): number {
  return Math.round(cada / 2);
}

export function armarRed(ciudad: Ciudad): Red {
  const { recorridos, calles } = ciudad;
  const inicio = new Int32Array(recorridos.length + 1);
  recorridos.forEach((r, i) => (inicio[i + 1] = inicio[i] + r.paradas.length));
  const pasadas = inicio[recorridos.length];

  const parada = new Int32Array(pasadas);
  const llegada = new Int32Array(pasadas);
  const metros = new Int32Array(pasadas);
  const recorridoDePasada = new Int32Array(pasadas);
  const paradaDeNudo = new Int32Array(calles.nudos).fill(-1);
  const nudoDeParada: number[] = [];
  recorridos.forEach((r, i) => {
    let hastaAca = 0;
    for (let j = 0; j < r.paradas.length; j++) {
      const nudo = r.paradas[j];
      if (paradaDeNudo[nudo] < 0) paradaDeNudo[nudo] = nudoDeParada.push(nudo) - 1;
      if (j > 0) hastaAca += largoDelTrazo(r.trazo, r.enTrazo[j - 1], r.enTrazo[j]);
      const p = inicio[i] + j;
      parada[p] = paradaDeNudo[nudo];
      llegada[p] = r.llegada[j];
      metros[p] = Math.round(hastaAca);
      recorridoDePasada[p] = i;
    }
  });

  const pasaInicio = new Int32Array(nudoDeParada.length + 1);
  for (const p of parada) pasaInicio[p + 1]++;
  for (let p = 0; p < nudoDeParada.length; p++) pasaInicio[p + 1] += pasaInicio[p];
  const lleno = pasaInicio.slice();
  const pasada = new Int32Array(pasadas);
  for (let i = 0; i < pasadas; i++) pasada[lleno[parada[i]]++] = i;

  return {
    recorridos,
    inicio,
    parada,
    llegada,
    metros,
    espera: Int32Array.from(recorridos, (r) => esperaMedia(r.cada)),
    conRuedas: Uint8Array.from(recorridos, (r) => (r.modo === "teleferico" ? 0 : 1)),
    paradas: nudoDeParada.length,
    nudoDeParada: Int32Array.from(nudoDeParada),
    paradaDeNudo,
    pasaInicio,
    pasada,
    recorridoDePasada,
    pasajes: armarPasajes(ciudad, inicio),
  };
}

/** Metros del trazo entre dos de sus puntos. */
function largoDelTrazo(trazo: Int32Array, desde: number, hasta: number): number {
  let total = 0;
  for (let i = desde + 1; i <= hasta; i++) {
    total += Math.hypot(trazo[2 * i] - trazo[2 * i - 2], trazo[2 * i + 1] - trazo[2 * i - 1]);
  }
  return total;
}

/** Lo que cuesta ir de una pasada a otra del mismo recorrido, sin transbordo. */
export function pasajeEntero({ pasajes, recorridoDePasada }: Red, subio: number, bajo: number): number {
  const { zonas, zona, precio, tarifaDeRecorrido } = pasajes;
  const tarifa = tarifaDeRecorrido[recorridoDePasada[subio]];
  return precio[(tarifa * zonas + zona[subio]) * zonas + zona[bajo]];
}
