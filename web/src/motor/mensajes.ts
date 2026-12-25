/** Lo que se dicen la página y el obrero, el hilo aparte que hace las cuentas. */
import type { Hallado } from "../../../motor/src/buscar.ts";
import type { Ciudad, Consulta, Perfil, Viaje } from "../../../motor/src/tipos.ts";

export interface Pedidos {
  viajes: { pide: Consulta; da: Respuesta };
  buscar: { pide: string; da: Hallado[] };
}

export interface Respuesta {
  viajes: Viaje[];
  /** El perfil de cada viaje, en el mismo orden. */
  perfiles: Perfil[];
}

/** El primer mensaje: el archivo de la ciudad, tal como bajó. */
export interface Abrir {
  tipo: "abrir";
  bytes: ArrayBuffer;
}

export type Pregunta = { [T in keyof Pedidos]: { id: number; tipo: T; pide: Pedidos[T]["pide"] } }[keyof Pedidos];

export type DelObrero =
  | { tipo: "ciudad"; ciudad: Ciudad }
  | { tipo: "sin-ciudad"; razon: string }
  | { tipo: "respuesta"; id: number; da: unknown }
  | { tipo: "error"; id: number; razon: string };
