/** El viaje contado paso por paso, con las palabras de la calle. */
import type { Ciudad, Perfil, Razon, Recorrido, TramoAPie, TramoEnVehiculo, Viaje } from "../../../motor/src/tipos.ts";
import { numeroDe } from "../lineas/pinta.ts";
import { altura, bolivianos, conPuntos, distancia, duracion, enumerar } from "../textos.ts";

export type Paso =
  | { tipo: "a-pie"; tramo: number; titulo: string; detalle: string }
  | {
      tipo: "en-vehiculo";
      tramo: number;
      recorrido: number;
      sube: string;
      baja: string;
      espera: string;
      aBordo: string;
      paga: string;
      tambien: string;
    };

export const RAZONES: Record<Razon, string> = {
  "mas-rapido": "El más rápido",
  "mas-barato": "El más barato",
  "menos-a-pie": "Se camina menos",
  "menos-vehiculos": "Menos cambios",
};

/** Subidas y bajadas más chicas que estas no se sienten. */
const SE_SIENTE = 12;
/** En el viaje entero, menos metros que estos no se notan. */
const SE_NOTA = 40;
const CALLES_QUE_SE_NOMBRAN = 3;
/** El número que lleva El Alto en `Recorrido.zona`. */
export const EL_ALTO = 0;
/** Metros entre un vehículo y el siguiente para decir «cambia» en vez de «camina». */
const CAMBIO_AHI_MISMO = 80;

export function pasosDe(ciudad: Ciudad, viaje: Viaje, destino: string): Paso[] {
  return viaje.tramos.map((tramo, i): Paso => {
    if (tramo.tipo === "en-vehiculo") return aBordo(ciudad, tramo, i);
    const siguiente = viaje.tramos[i + 1];
    const hasta =
      siguiente?.tipo === "en-vehiculo" ? parada(ciudad, siguiente.recorrido, siguiente.subeEn) : destino;
    if (i > 0 && siguiente && tramo.metros <= CAMBIO_AHI_MISMO) {
      return { tipo: "a-pie", tramo: i, titulo: `Cambia en ${hasta}`, detalle: `Está a ${distancia(tramo.metros)}.` };
    }
    return {
      tipo: "a-pie",
      tramo: i,
      titulo: `Camina ${duracion(tramo.segundos)} hasta ${hasta}`,
      detalle: comoSeCamina(tramo),
    };
  });
}

function aBordo(ciudad: Ciudad, tramo: TramoEnVehiculo, i: number): Paso {
  const recorrido = ciudad.recorridos[tramo.recorrido];
  const otras = [...new Set(tramo.tambien.map((r) => numeroDe(ciudad.recorridos[r])))]
    .filter((n) => n !== numeroDe(recorrido))
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  return {
    tipo: "en-vehiculo",
    tramo: i,
    recorrido: tramo.recorrido,
    sube: parada(ciudad, tramo.recorrido, tramo.subeEn),
    baja: parada(ciudad, tramo.recorrido, tramo.bajaEn),
    espera: duracion(tramo.espera),
    aBordo: duracion(tramo.segundos),
    paga: `${cruzaDeCiudad(recorrido, tramo) ? "unos " : ""}${bolivianos(tramo.centavos)}`,
    tambien: enumerar(otras),
  };
}

/**
 * Nadie publicó cuánto se cobra en minibús de El Alto a La Paz: ese pasaje es lo que suelen pedir. El teleférico
 * también cruza, pero cobra lo mismo en todas partes y por eso sus paradas no llevan zona.
 */
const cruzaDeCiudad = ({ zona }: Recorrido, { subeEn, bajaEn }: TramoEnVehiculo): boolean =>
  (zona[subeEn] === EL_ALTO) !== (zona[bajaEn] === EL_ALTO);

function comoSeCamina({ metros, sube, baja, calles }: TramoAPie): string {
  const partes = [distancia(metros)];
  const nombradas = calles.slice(0, CALLES_QUE_SE_NOMBRAN);
  if (nombradas.length > 0) partes.push(`por ${enumerar(nombradas)}`);
  const cuesta =
    sube >= SE_SIENTE && sube >= baja ? `, subiendo ${Math.round(sube)} m` : baja >= 2 * SE_SIENTE ? `, bajando ${Math.round(baja)} m` : "";
  return `${partes.join(" ")}${cuesta}.`;
}

/** Las estaciones del teleférico se nombran como tales; las demás paradas son esquinas. */
export function parada(ciudad: Ciudad, recorrido: number, orden: number): string {
  const { modo, paradas } = ciudad.recorridos[recorrido];
  const nombre = ciudad.paradas.get(paradas[orden]) ?? "la parada";
  return modo === "teleferico" ? `la estación ${nombre}` : nombre;
}

/**
 * Distingue un viaje de otro por lo que se toma y dónde. Cuando pasa un minuto o alguien avisa un bloqueo llegan viajes
 * nuevos, y con esto se sigue mirando el mismo aunque cambie de lugar en la lista.
 */
export const claveDe = (viaje: Viaje): string =>
  viaje.tramos.flatMap((t) => (t.tipo === "en-vehiculo" ? [`${t.recorrido} ${t.subeEn} ${t.bajaEn}`] : [])).join(", ") || "a pie";

/** Cuánto se sube o se baja, contando lo que pasa en el medio: hay viajes que bajan a la ciudad y vuelven a subir. */
export function desnivel({ tramos }: Perfil): string {
  // Se redondean antes de restar, para que la cuenta dé con los números que se leen.
  const alturas = tramos.flatMap(({ puntos }) => [...puntos].filter((_, i) => i % 2 === 1)).map((m) => 10 * Math.round(m / 10));
  const [sale, llega] = [alturas[0], alturas.at(-1)!];
  const metros = Math.abs(sale - llega);
  // Lo más alto y lo más bajo, si pasan bastante de las puntas, en el orden en que tocan.
  const enElMedio = [Math.min(...alturas), Math.max(...alturas)]
    .filter((m) => m <= Math.min(sale, llega) - SE_NOTA || m >= Math.max(sale, llega) + SE_NOTA)
    .sort((a, b) => alturas.indexOf(a) - alturas.indexOf(b));
  if (metros < SE_NOTA && enElMedio.length === 0) return `Casi plano: todo el viaje cerca de los ${altura(sale)}.`;
  const deParteAParte =
    metros < SE_NOTA
      ? `Sales y llegas cerca de los ${altura(sale)}`
      : `${llega < sale ? "Bajas" : "Subes"} ${conPuntos(metros)} metros: de ${conPuntos(sale)} a ${altura(llega)}`;
  const pasando = enElMedio.length > 0 ? `, pasando por ${enumerar(enElMedio.map((m) => `los ${altura(m)}`))}` : "";
  return `${deParteAParte}${pasando}.`;
}

/** Los recorridos que un viaje usa, en orden. */
export const queToma = (viaje: Viaje): number[] =>
  viaje.tramos.flatMap((t) => (t.tipo === "en-vehiculo" ? [t.recorrido] : []));
