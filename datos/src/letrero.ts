/**
 * Lo que diría el letrero del parabrisas: de dónde sale, a dónde va y por qué lugares conocidos pasa. El mapa casi
 * nunca lo dice, o dice el nombre de la calle donde termina.
 */
import { CLASE } from "../../motor/src/clases.ts";
import type { Lugar } from "../../motor/src/tipos.ts";
import { claseDeRuedas, type Camino } from "./camino.ts";
import { avanceDe } from "./geometria.ts";
import type { Hito } from "./hitos.ts";

export interface Letrero {
  desde: string;
  hasta: string;
  por: string[];
}

/** A esta distancia del camino se puede decir que «pasa por» un lugar: una zona es más ancha que una plaza. */
const JUNTO = 260;
const EN_LA_PUNTA = 650;
const SEPARADOS = 650;
const CUANTOS = 8;
const AUTOPISTA_MINIMA = 2500;
/** «Pasa por» quiere decir que ahí se puede bajar: por la Autopista se ve Munaypata, pero no se para. */
const CON_PARADA = 320;

interface Paso {
  nombre: string;
  fama: number;
  avance: number;
  distancia: number;
}

/**
 * @param paradas a cuántos metros de la salida está cada parada.
 * @param pistas lo que dice el mapa sobre el origen y el destino, si dice algo.
 */
export function armarLetrero(
  camino: Camino, hitos: Hito[], zonas: Lugar[], paradas: number[], pistas: [desde: string, hasta: string],
): Letrero {
  const largo = camino.avance.at(-1)!;
  const pasos: Paso[] = hitos.map((h) => ({ nombre: h.nombre, fama: h.fama, ...avanceDe(camino.trazo, h.x, h.y) }));
  const punta = (cual: 0 | 1): string => {
    const x = camino.trazo.at(cual === 0 ? 0 : -2)!;
    const y = camino.trazo.at(cual === 0 ? 1 : -1)!;
    const lejos = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    const cerca = <T extends { x: number; y: number }>(lista: T[], costo: (t: T) => number) =>
      lista.filter((t) => lejos(t) < EN_LA_PUNTA).sort((p, q) => costo(p) - costo(q))[0];
    const segunElMapa = hitos.filter((h) => lejos(h) < 3000 && plano(pistas[cual]).includes(plano(h.nombre)));
    const hito = segunElMapa.sort((p, q) => q.nombre.length - p.nombre.length)[0] ?? cerca(hitos, (h) => lejos(h) - 120 * h.fama);
    if (hito) return hito.nombre;
    const pista = pistas[cual].replace(/^zona\s+/i, "");
    return pista && !/^(jurisdicci|calle|av)/i.test(pista) ? pista : (cerca(zonas, lejos)?.nombre ?? "");
  };
  const desde = punta(0);
  const hasta = punta(1);

  const autopista = enAutopista(camino);
  if (autopista) pasos.push({ nombre: "Autopista", fama: 3, avance: autopista, distancia: 0 });
  const elegidos: Paso[] = [];
  const candidatos = pasos
    .filter((p) => p.distancia <= JUNTO && p.avance > SEPARADOS / 2 && largo - p.avance > SEPARADOS / 2)
    .filter((p) => p.nombre === "Autopista" || paradas.some((m) => Math.abs(m - p.avance) < CON_PARADA))
    .sort((p, q) => q.fama - p.fama || p.distancia - q.distancia);
  for (const p of candidatos) {
    if (elegidos.length === CUANTOS) break;
    if (p.nombre === desde || p.nombre === hasta) continue;
    if (elegidos.some((e) => Math.abs(e.avance - p.avance) < SEPARADOS / (p.fama === 3 ? 2 : 1))) continue;
    elegidos.push(p);
  }
  return { desde, hasta, por: elegidos.sort((p, q) => p.avance - q.avance).map((p) => p.nombre) };
}

const plano = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Metro que queda a la mitad de la Autopista, o 0 si no va por ella. */
function enAutopista(camino: Camino): number {
  let metros = 0;
  let suma = 0;
  camino.vias.forEach((via, i) => {
    if (claseDeRuedas(via) !== CLASE.autopista) return;
    const tramo = camino.avance[i + 1] - camino.avance[i];
    metros += tramo;
    suma += tramo * camino.avance[i];
  });
  return metros >= AUTOPISTA_MINIMA ? suma / metros : 0;
}
