/**
 * De todas las maneras de llegar, las pocas que se muestran.
 *
 * El frente puede tener cien viajes, casi todos parecidos. Primero se mira en cada tramo qué otras
 * líneas sirven igual, porque con tres líneas se espera menos que con una. Después se eligen cinco como
 * mucho: el mejor en total, el más rápido, el más barato, el que menos camina, el de menos vehículos y los
 * que sigan. Cada uno tiene que aportar algo frente a los que ya están, y a un precio razonable: nadie
 * quiere tardar una hora más para ahorrarse dos bolivianos. Si así quedan menos de tres, se agregan
 * alternativas que empiecen con otro vehículo, por si el primero no pasa.
 */
import type { Horarios } from "./horario.ts";
import { A_PIE_CON_TRANSBORDO } from "./limites.ts";
import { esperaMedia, pasajeEntero, type Red } from "./red.ts";
import type { EnVehiculo, Plan } from "./rondas.ts";
import type { Razon } from "./tipos.ts";

export const MAXIMO_VIAJES = 5;

/** Lo que tiene que mejorar un viaje, en al menos una cosa, para mostrarse al lado de otro. */
export const APORTE = { segundos: 3 * 60, centavos: 50, aPie: 4 * 60, vehiculos: 1 };

/** Otra línea sirve para el mismo tramo si no tarda más que tantas veces la elegida. */
export const MAS_LENTA = 1.25;

/**
 * Cuánto se puede acortar o alargar cada parte del viaje. No es estadística, porque nadie midió: es
 * que el vehículo llegue justo o que haya que esperar el intervalo entero, y que haya o no trancadera.
 * El teleférico casi no cambia: va por cable.
 */
export const RANGO = {
  aPie: { minimo: 0.9, maximo: 1.15 },
  espera: { minimo: 0, maximo: 2 },
  ruedas: { minimo: 0.85, maximo: 1.4 },
  teleferico: { minimo: 0.95, maximo: 1.1 },
};

/**
 * Para comparar viajes distintos se pasa todo a «segundos sentidos»: cuánto tiempo daría alguien por
 * ahorrarse un segundo de viaje, un centavo, un segundo a pie o un cambio de vehículo.
 */
const PESO = { segundos: 1, centavos: 3, aPie: 1, vehiculos: 5 * 60 };

/**
 * Lo que un viaje gana frente a otro, contado tantas veces, tiene que cubrir lo que pierde. Es generoso
 * porque los pesos son un promedio: hay quien cuida mucho más cada boliviano o cada cuadra.
 */
export const PACIENCIA = 4;

/**
 * Con menos viajes que estos no hay plan B, y hace falta: el minibús pasa lleno, o no pasa. Se completa con
 * alternativas que empiecen distinto, aunque no ganen en nada.
 */
export const MINIMO_VIAJES = 3;
/** Una alternativa puede sentirse hasta tantas veces peor que el mejor. Más que eso ya nadie la tomaría. */
export const PEOR_ALTERNATIVA = 1.3;

/** Lo que tarda como mucho un viaje que todavía vale la pena mostrar. */
export function tope(masRapido: number): number {
  return 2 * masRapido + 10 * 60;
}

export interface VehiculoElegido extends EnVehiculo {
  espera: number;
  segundos: number;
  metros: number;
  centavos: number;
  tambien: number[];
}

export interface Propuesta {
  segundos: number;
  minimo: number;
  maximo: number;
  centavos: number;
  aPie: number;
  vehiculos: VehiculoElegido[];
  caminatas: number[];
}

/** Lo que hace falta saber de la consulta para ver qué otras líneas sirven. */
export interface Condiciones {
  sirve: Uint8Array;
  cortada: Uint8Array;
  horarios: Horarios;
}

/** Vuelve a contar el plan tramo por tramo, ahora con todas las líneas que sirven en cada uno. */
export function completar(red: Red, condiciones: Condiciones, plan: Plan): Propuesta {
  const { horarios } = condiciones;
  const { caminatas } = plan;
  let segundos = caminatas[0];
  let minimo = caminatas[0] * RANGO.aPie.minimo;
  let maximo = caminatas[0] * RANGO.aPie.maximo;
  let anterior = -1;

  const vehiculos = plan.vehiculos.map((v, i): VehiculoElegido => {
    const { recorrido } = v;
    const primera = red.inicio[recorrido];
    const subio = primera + v.subeEn;
    const bajo = primera + v.bajaEn;
    const aBordo = red.llegada[bajo] - red.llegada[subio];
    const metros = red.metros[bajo] - red.metros[subio];
    const tarifa = red.pasajes.tarifaDeRecorrido[recorrido];
    const conRebaja = anterior === tarifa && caminatas[i] <= A_PIE_CON_TRANSBORDO;
    anterior = tarifa;

    const abre = horarios.abre[recorrido];
    const listo = Math.max(segundos, abre);
    const tambien = otrasLineas(red, condiciones, subio, bajo, listo);
    let porSegundo = 1 / red.recorridos[recorrido].cada;
    for (const otra of tambien) porSegundo += 1 / red.recorridos[otra].cada;
    const media = esperaMedia(1 / porSegundo);

    const espera = listo - segundos + media;
    segundos += espera + aBordo + caminatas[i + 1];
    const marcha = red.conRuedas[recorrido] === 1 ? RANGO.ruedas : RANGO.teleferico;
    minimo = Math.max(minimo, abre) + media * RANGO.espera.minimo;
    minimo += aBordo * marcha.minimo + caminatas[i + 1] * RANGO.aPie.minimo;
    maximo = Math.max(maximo, abre) + media * RANGO.espera.maximo;
    maximo += aBordo * marcha.maximo + caminatas[i + 1] * RANGO.aPie.maximo;
    const centavos = pasajeEntero(red, subio, bajo) - (conRebaja ? red.pasajes.rebaja[tarifa] : 0);
    return { ...v, espera, segundos: aBordo, metros, centavos, tambien };
  });

  return {
    segundos,
    minimo: Math.round(minimo),
    maximo: Math.round(maximo),
    centavos: plan.centavos,
    aPie: plan.aPie,
    vehiculos,
    caminatas,
  };
}

/**
 * Otros recorridos que van de la misma parada a la misma parada. Tienen que ser del mismo sistema y
 * costar lo mismo, para que el pasaje que se muestra valga tome uno el que tome.
 */
function otrasLineas(red: Red, condiciones: Condiciones, subio: number, bajo: number, listo: number): number[] {
  const { parada, llegada, pasaInicio, pasada, recorridoDePasada } = red;
  const { sirve, cortada, horarios } = condiciones;
  const elegido = recorridoDePasada[subio];
  const tarifa = red.pasajes.tarifaDeRecorrido[elegido];
  const limite = MAS_LENTA * (llegada[bajo] - llegada[subio]);
  const cuesta = pasajeEntero(red, subio, bajo);
  const otras: number[] = [];
  for (let k = pasaInicio[parada[subio]]; k < pasaInicio[parada[subio] + 1]; k++) {
    const i = pasada[k];
    const r = recorridoDePasada[i];
    if (r === elegido || sirve[r] === 0 || red.pasajes.tarifaDeRecorrido[r] !== tarifa || otras.includes(r)) continue;
    if (horarios.abre[r] > listo || horarios.cierra[r] < listo) continue;
    // Hasta la próxima vez que pasa por la otra parada, si pasa y no hay un bloqueo en medio.
    for (let j = i; j + 1 < red.inicio[r + 1] && cortada[j] === 0; j++) {
      if (llegada[j + 1] - llegada[i] > limite) break;
      if (parada[j + 1] !== parada[bajo]) continue;
      if (pasajeEntero(red, i, j + 1) === cuesta) otras.push(r);
      break;
    }
  }
  return otras.sort((p, q) => p - q);
}

interface Medida {
  razon: Razon;
  de: (p: Propuesta) => number;
  aporte: number;
  peso: number;
}
const MEDIDAS: Medida[] = [
  { razon: "mas-rapido", de: (p) => p.segundos, aporte: APORTE.segundos, peso: PESO.segundos },
  { razon: "mas-barato", de: (p) => p.centavos, aporte: APORTE.centavos, peso: PESO.centavos },
  { razon: "menos-a-pie", de: (p) => p.aPie, aporte: APORTE.aPie, peso: PESO.aPie },
  { razon: "menos-vehiculos", de: (p) => p.vehiculos.length, aporte: APORTE.vehiculos, peso: PESO.vehiculos },
];

export function sentido(p: Propuesta): number {
  return MEDIDAS.reduce((suma, { de, peso }) => suma + peso * de(p), 0);
}

/** ¿Mejora a `otra` en algo que se note? */
export function aporta(nueva: Propuesta, otra: Propuesta): boolean {
  return MEDIDAS.some(({ de, aporte }) => de(otra) - de(nueva) >= aporte);
}

/** ¿Lo que gana frente a `otra` justifica lo que pierde? */
export function esRazonable(nueva: Propuesta, otra: Propuesta): boolean {
  let gana = 0;
  let pierde = 0;
  for (const { de, peso } of MEDIDAS) {
    const diferencia = peso * (de(otra) - de(nueva));
    if (diferencia > 0) gana += diferencia;
    else pierde -= diferencia;
  }
  return PACIENCIA * gana >= pierde;
}

/** Los viajes que se ofrecen, del más rápido al más lento, y por qué cada uno. */
export function elegir(propuestas: Propuesta[]): { propuesta: Propuesta; razones: Razon[] }[] {
  const limite = tope(Math.min(...propuestas.map((p) => p.segundos)));
  // En los empates decide lo que se siente mejor en total, así que se ordena por eso desde el principio.
  const quedan = propuestas.filter((p) => p.segundos <= limite).sort((p, q) => sentido(p) - sentido(q));
  const masRapidoPrimero = (p: Propuesta, q: Propuesta) => p.segundos - q.segundos || sentido(p) - sentido(q);
  const razonables = elegirRazonables(quedan).sort(masRapidoPrimero);
  return [...razonables, ...buscarAlternativas(quedan, razonables)]
    .sort(masRapidoPrimero)
    .map((propuesta) => ({ propuesta, razones: razonesDe(propuesta, razonables) }));
}

/** @param quedan de la que se siente mejor a la peor. */
export function elegirRazonables(quedan: Propuesta[]): Propuesta[] {
  const elegidas: Propuesta[] = [];
  const probar = (p: Propuesta) => {
    const cabe = elegidas.length < MAXIMO_VIAJES;
    if (cabe && elegidas.every((e) => aporta(p, e) && esRazonable(p, e))) elegidas.push(p);
  };

  // Primero el mejor en total. Después el mejor en cada cosa, sin contar los absurdos: si el más barato lo
  // es, se prueba con el más barato de los que no. Y al final los que quepan.
  quedan.slice(0, 1).forEach(probar);
  for (const { de } of MEDIDAS) {
    const razonables = quedan.filter((p) => elegidas.every((e) => esRazonable(p, e)));
    if (razonables.length > 0) probar(razonables.reduce((mejor, p) => (de(p) < de(mejor) ? p : mejor)));
  }
  quedan.forEach(probar);

  // Cada uno se comparó solo con los que ya estaban, y el que lo deja en ridículo pudo entrar después. Se
  // repasan del mejor al peor en total. Frente a uno peor siempre se es razonable, así que con mirar
  // a los anteriores basta, y el primero nunca sale.
  const ofrecidas: Propuesta[] = [];
  for (const p of elegidas.sort((p, q) => sentido(p) - sentido(q))) {
    if (ofrecidas.every((o) => esRazonable(p, o))) ofrecidas.push(p);
  }

  return ofrecidas;
}

/** Las que faltan para llegar a `MINIMO_VIAJES`, si las hay. `quedan` va de la que se siente mejor a la peor. */
export function buscarAlternativas(quedan: Propuesta[], elegidas: Propuesta[]): Propuesta[] {
  const alternativas: Propuesta[] = [];
  for (const p of quedan) {
    if (elegidas.length + alternativas.length >= MINIMO_VIAJES) break;
    if (sentido(p) > PEOR_ALTERNATIVA * sentido(quedan[0])) break;
    if ([...elegidas, ...alternativas].every((e) => empiezaDistinto(p, e))) alternativas.push(p);
  }
  return alternativas;
}

/** ¿Sirve `nueva` si no se puede tomar el primer vehículo de `otra`, ni los que dan lo mismo? */
export function empiezaDistinto(nueva: Propuesta, otra: Propuesta): boolean {
  const [suyo] = nueva.vehiculos;
  const [primero] = otra.vehiculos;
  if (!suyo || !primero) return suyo !== primero;
  return suyo.recorrido !== primero.recorrido && !primero.tambien.includes(suyo.recorrido);
}

/**
 * Una razón la tiene un solo viaje, el que gana en esa medida; si empatan varios, el más rápido de
 * ellos. Si todos son iguales en algo (todos cuestan lo mismo), eso no distingue a ninguno. Una
 * alternativa no está entre los razonables, así que no lleva razón.
 */
function razonesDe(propuesta: Propuesta, razonables: Propuesta[]): Razon[] {
  return MEDIDAS.filter(({ de }) => {
    const valores = razonables.map(de);
    const menor = Math.min(...valores);
    return valores.some((v) => v > menor) && razonables[valores.indexOf(menor)] === propuesta;
  }).map(({ razon }) => razon);
}
