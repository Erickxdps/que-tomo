/** Traduce entre lo que pide la gente (grados, textos) y lo que entiende el motor (metros, números). */
import type { Static } from "@fastify/type-provider-typebox";
import type { BloqueoAvisado } from "./bloqueos.ts";
import { DIAS } from "./esquemas.ts";
import type { Viaje as ViajeSalida, ViajesEntrada } from "./esquemas.ts";
import { aMetros } from "./motor.ts";
import type { Ciudad, Consulta, Modo, Recorrido, TramoEnVehiculo, Viaje } from "./motor.ts";
import { dentroDelMapa, paradaEnGrados, trazoEnGrados } from "./posiciones.ts";
import { enLaPaz } from "./reloj.ts";

export function armarConsulta(
  ciudad: Ciudad,
  pedido: Static<typeof ViajesEntrada>,
  bloqueos: BloqueoAvisado[],
  ahora: Date,
): Consulta {
  const consulta: Consulta = {
    desde: leerPosicion(ciudad, pedido.desde),
    hasta: leerPosicion(ciudad, pedido.hasta),
    bloqueos: bloqueos.map(({ lat, lon, radio }) => ({ ...aMetros(ciudad.marco, lat, lon), radio })),
  };
  if (pedido.modos) consulta.modos = [...new Set(pedido.modos.split(","))] as Modo[];
  if (pedido.hora || pedido.dia) consulta.momento = leerMomento(pedido.hora, pedido.dia, ahora);
  return consulta;
}

function leerPosicion(ciudad: Ciudad, texto: string) {
  const [lat, lon] = texto.split(",").map(Number);
  return dentroDelMapa(ciudad.marco, lat!, lon!);
}

/** Si dan solo la hora, es hoy; si dan solo el día, es a esta hora. */
function leerMomento(
  hora: string | undefined,
  dia: (typeof DIAS)[number] | undefined,
  ahora: Date,
): NonNullable<Consulta["momento"]> {
  const momento = enLaPaz(ahora);
  if (hora) {
    const [horas, minutos] = hora.split(":").map(Number);
    momento.minutos = horas! * 60 + minutos!;
  }
  if (dia) momento.dia = DIAS.indexOf(dia) as 0 | 1 | 2;
  return momento;
}

export function viajeEnGrados(ciudad: Ciudad, viaje: Viaje): Static<typeof ViajeSalida> {
  return {
    ...viaje,
    tramos: viaje.tramos.map((tramo) =>
      tramo.tipo === "a-pie"
        ? { ...tramo, trazo: trazoEnGrados(ciudad.marco, tramo.trazo) }
        : enVehiculo(ciudad, tramo),
    ),
  };
}

function enVehiculo(ciudad: Ciudad, tramo: TramoEnVehiculo) {
  const recorrido = ciudad.recorridos[tramo.recorrido]!;
  const { paradas, enTrazo, trazo } = recorrido;
  const primero = enTrazo[tramo.subeEn]!;
  const ultimo = enTrazo[tramo.bajaEn]!;
  return {
    ...tramo,
    recorrido: resumirRecorrido(recorrido),
    subeEn: paradaEnGrados(ciudad, paradas[tramo.subeEn]!),
    bajaEn: paradaEnGrados(ciudad, paradas[tramo.bajaEn]!),
    tambien: tramo.tambien.map((numero) => resumirRecorrido(ciudad.recorridos[numero]!)),
    // Solo la parte en que se va a bordo. Cada punto son dos números: x, y.
    trazo: trazoEnGrados(ciudad.marco, trazo.subarray(primero * 2, (ultimo + 1) * 2)),
  };
}

function resumirRecorrido({ id, linea, modo, nombre, desde, hasta, por, color }: Recorrido) {
  return { id, linea, modo, nombre, desde, hasta, por, color };
}
