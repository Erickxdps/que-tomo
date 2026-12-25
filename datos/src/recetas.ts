/** Qué ciudad armar y con qué archivos. Otra ciudad es otra receta. */
import type { Receta } from "./armar.ts";
import { HITOS } from "./hitos.ts";

const crudo = (nombre: string) => new URL(`../crudos/${nombre}`, import.meta.url).pathname;

export const LA_PAZ: Receta = {
  nombre: "La Paz y El Alto",
  marco: [-16.63, -68.26, -16.44, -68.02],
  calles: ["00", "01", "02", "10", "11", "12"].map((cuadro) => crudo(`calles_${cuadro}.json`)),
  recorridos: crudo("recorridos.json"),
  sitios: [crudo("lugares_1.json"), crudo("lugares_2.json"), crudo("paradas.json")],
  limites: crudo("limites.json"),
  alturas: { archivo: crudo("S17W069.hgt.gz"), sur: -17, oeste: -69 },
  servicio: new URL("../servicio.json", import.meta.url).pathname,
  hitos: HITOS,
};
