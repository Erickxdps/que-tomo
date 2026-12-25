import { readFileSync } from "node:fs";
import { abrirCiudad } from "../../motor/src/formato.ts";
import { perfil } from "../../motor/src/perfil.ts";
import { planear } from "../../motor/src/planear.ts";
import type { Ciudad, Perfil, Viaje } from "../../motor/src/tipos.ts";

let abierta: Ciudad | undefined;

/** La ciudad de verdad, la misma que baja el celular. */
export function ciudadReal(): Ciudad {
  abierta ??= abrirCiudad(JSON.parse(readFileSync(new URL("../publico/ciudad.json", import.meta.url), "utf8")));
  return abierta;
}

export function lugar(nombre: string): { x: number; y: number } {
  const encontrado = ciudadReal().lugares.find((l) => l.nombre === nombre);
  if (!encontrado) throw new Error(`No está ${nombre}`);
  return { x: encontrado.x, y: encontrado.y };
}

export function viajes(desde: string, hasta: string): { viajes: Viaje[]; perfiles: Perfil[] } {
  const ciudad = ciudadReal();
  const lista = planear(ciudad, { desde: lugar(desde), hasta: lugar(hasta) });
  return { viajes: lista, perfiles: lista.map((v) => perfil(ciudad, v)) };
}
