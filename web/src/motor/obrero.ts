/** Abre la ciudad y arma los viajes fuera del hilo de la página, para que el mapa nunca se trabe. */
import { crearBuscador, type Buscador } from "../../../motor/src/buscar.ts";
import { abrirCiudad } from "../../../motor/src/formato.ts";
import { perfil } from "../../../motor/src/perfil.ts";
import { planear, preparar } from "../../../motor/src/planear.ts";
import type { Ciudad, Consulta } from "../../../motor/src/tipos.ts";
import { tensar } from "../viaje/cable.ts";
import type { Abrir, DelObrero, Pregunta, Respuesta } from "./mensajes.ts";

let ciudad: Ciudad;
let buscador: Buscador | undefined;

const decir = (mensaje: DelObrero): void => self.postMessage(mensaje);
const mensajeDe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function abrir({ bytes }: Abrir): void {
  try {
    ciudad = abrirCiudad(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (error) {
    decir({ tipo: "sin-ciudad", razon: mensajeDe(error) });
    return;
  }
  // La página ya puede dibujar el mapa mientras aquí se prepara lo demás.
  decir({ tipo: "ciudad", ciudad });
  preparar(ciudad);
}

function armarViajes(consulta: Consulta): Respuesta {
  const viajes = planear(ciudad, consulta);
  return { viajes, perfiles: viajes.map((viaje) => tensar(ciudad, viaje, perfil(ciudad, viaje))) };
}

const buscar = (texto: string) => (buscador ??= crearBuscador(ciudad))(texto);

self.addEventListener("message", ({ data }: MessageEvent<Abrir | Pregunta>) => {
  if (data.tipo === "abrir") return abrir(data);
  try {
    decir({ tipo: "respuesta", id: data.id, da: data.tipo === "buscar" ? buscar(data.pide) : armarViajes(data.pide) });
  } catch (error) {
    decir({ tipo: "error", id: data.id, razon: mensajeDe(error) });
  }
  // Armar el buscador toma un rato: se deja listo recién cuando ya salió el primer viaje.
  buscador ??= crearBuscador(ciudad);
});
