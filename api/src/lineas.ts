/** Las líneas de la ciudad: cada una junta sus recorridos (ida, vuelta y variantes). */
import type { Static } from "@fastify/type-provider-typebox";
import type { LineaSalida, LineasSalida } from "./esquemas.ts";
import { preciosDe } from "./motor.ts";
import type { Ciudad, Recorrido } from "./motor.ts";
import { paradaEnGrados, trazoEnGrados } from "./posiciones.ts";

export type Lineas = Map<string, Recorrido[]>;

export function juntarLineas(ciudad: Ciudad): Lineas {
  return Map.groupBy(ciudad.recorridos, (recorrido) => recorrido.linea);
}

export function listarLineas(lineas: Lineas): Static<typeof LineasSalida> {
  return {
    lineas: [...lineas].map(([id, recorridos]) => ({
      ...encabezado(id, recorridos),
      recorridos: recorridos.length,
    })),
  };
}

export function describirLinea(
  ciudad: Ciudad,
  id: string,
  recorridos: Recorrido[],
): Static<typeof LineaSalida> {
  return {
    ...encabezado(id, recorridos),
    recorridos: recorridos.map((recorrido) => {
      const tarifa = ciudad.tarifas.get(recorrido.tarifa)!;
      const precios = preciosDe(recorrido, tarifa);
      const [habil, sabado, domingo, feriado] = recorrido.horario;
      return {
        id: recorrido.id,
        desde: recorrido.desde,
        hasta: recorrido.hasta,
        por: recorrido.por,
        tarifa: { nombre: tarifa.nombre, centavos: precios[0]!, varia: precios.length > 1 },
        cada: recorrido.cada,
        horario: { habil, sabado, domingo, feriado },
        paradas: [...recorrido.paradas].map((nudo) => paradaEnGrados(ciudad, nudo)),
        trazo: trazoEnGrados(ciudad.marco, recorrido.trazo),
      };
    }),
  };
}

/** El nombre y el color son los mismos en todos los recorridos de una línea. */
function encabezado(id: string, recorridos: Recorrido[]) {
  const { modo, nombre, color } = recorridos[0]!;
  return { id, modo, nombre, color };
}
