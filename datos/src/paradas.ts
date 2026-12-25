/**
 * Dónde se puede subir y bajar.
 *
 * El PumaKatari tiene paradas fijas y están en el mapa. Un minibús para donde se lo pidan: para él se eligen
 * esquinas cada tantos metros, y se busca que las líneas que comparten calle compartan también la esquina, porque
 * ahí es donde se cambia de una a otra.
 */
import { CLASE } from "../../motor/src/clases.ts";
import { aMetros } from "../../motor/src/marco.ts";
import type { Marco, Punto } from "../../motor/src/tipos.ts";
import { claseDeRuedas, type Camino } from "./camino.ts";
import { nombreDeParada } from "./nombres.ts";
import type { Sitio, Via } from "./osm.ts";

/** Una parada de un recorrido: qué lugar es y a cuántos metros de la salida está. */
export interface EnCamino {
  avance: number;
  x: number;
  y: number;
}

export interface Oficial extends Punto {
  id: string;
  nombre: string;
}

export function paradasDelPumaKatari(sitios: Sitio[], marco: Marco): Oficial[] {
  const salida: Oficial[] = [];
  for (const s of sitios) {
    const e = s.etiquetas;
    const esParada = e.highway === "bus_stop" || e.public_transport === "platform" || e.public_transport === "stop_position";
    const esDeAqui =
      /puma\s*katari|la\s*paz\s*bus/i.test(`${e.name ?? ""} ${e.network ?? ""} ${e.operator ?? ""}`) ||
      /-\s*(ida|vuelta)$/i.test(e.network ?? "");
    if (!esParada || !esDeAqui) continue;
    salida.push({ id: s.id, nombre: nombreDeParada(e.name ?? ""), ...aMetros(marco, s.lat, s.lon) });
  }
  return salida;
}

const JUNTO_AL_CAMINO = 32;
/** Puesta sobre la misma calle y no en la vereda: no se puede saber de qué lado está. */
const SOBRE_LA_CALLE = 5;
const MISMA_PARADA = 90;

/**
 * Las paradas oficiales por las que pasa un camino. En Bolivia se maneja por la derecha, así que solo sirven las que
 * quedan a la derecha del que avanza: la de enfrente es para la vuelta.
 */
export function oficialesEn(camino: Camino, oficiales: Oficial[]): (EnCamino & { parada: Oficial })[] {
  const t = camino.trazo;
  const encontradas: (EnCamino & { parada: Oficial; distancia: number })[] = [];
  for (const parada of oficiales) {
    let mejor: (EnCamino & { distancia: number }) | null = null;
    const cerrar = () => {
      if (mejor) encontradas.push({ ...mejor, parada });
      mejor = null;
    };
    for (let i = 0; i + 1 < camino.avance.length; i++) {
      const [ax, ay, bx, by] = [t[2 * i], t[2 * i + 1], t[2 * i + 2], t[2 * i + 3]];
      const dx = bx - ax;
      const dy = by - ay;
      const largo2 = dx * dx + dy * dy;
      if (largo2 === 0) continue;
      const r = Math.min(1, Math.max(0, ((parada.x - ax) * dx + (parada.y - ay) * dy) / largo2));
      const x = ax + r * dx;
      const y = ay + r * dy;
      const distancia = Math.hypot(parada.x - x, parada.y - y);
      if (distancia > JUNTO_AL_CAMINO) {
        cerrar();
        continue;
      }
      const aLaDerecha = dx * (parada.y - ay) - dy * (parada.x - ax) <= 0;
      if (!aLaDerecha && distancia > SOBRE_LA_CALLE) continue;
      if (!mejor || distancia < (mejor as { distancia: number }).distancia) {
        mejor = { avance: camino.avance[i] + r * Math.sqrt(largo2), x, y, distancia };
      }
    }
    cerrar();
  }
  // El poste y el punto donde se detiene el bus vienen por separado: es la misma parada. Queda la que tiene nombre.
  encontradas.sort((a, b) => a.avance - b.avance);
  const salida: typeof encontradas = [];
  for (const e of encontradas) {
    const anterior = salida.at(-1);
    if (!anterior || e.avance - anterior.avance > MISMA_PARADA) salida.push(e);
    else if (anterior.parada.nombre === "" && e.parada.nombre !== "") salida[salida.length - 1] = e;
  }
  return salida;
}

/** Más de esto sin una parada oficial quiere decir que en el mapa faltan, no que el bus no pare. */
const HUECO = 1100;
const ENTRE_APROXIMADAS = 450;
const CRUCE_CON_NOMBRES = 5;

/** Esquinas para rellenar los tramos donde el mapa no trae las paradas. Hay que mostrarlas como «por confirmar». */
export function aproximadasEn(camino: Camino, oficiales: number[], valor: (nudo: number) => number): number[] {
  const { avance, nudos } = camino;
  const final = avance.at(-1)!;
  const sirve = (i: number) => valor(nudos[i]) >= CRUCE_CON_NOMBRES && sePara(camino.vias[i - 1]) && sePara(camino.vias[i]);
  const elegidas: number[] = [];
  // El inicio y el final del recorrido también son paradas: si falta la oficial, el hueco llega hasta la punta.
  const marcas = [-ENTRE_APROXIMADAS, ...oficiales, final + ENTRE_APROXIMADAS];
  for (let k = 1; k < marcas.length; k++) {
    if (marcas[k] - marcas[k - 1] < HUECO) continue;
    let desde = marcas[k - 1];
    while (marcas[k] - desde > 1.6 * ENTRE_APROXIMADAS) {
      let mejor = -1;
      for (let i = 0; i < nudos.length; i++) {
        const lejos = avance[i] - desde;
        if (lejos < 0.75 * ENTRE_APROXIMADAS || lejos > 1.4 * ENTRE_APROXIMADAS || !sirve(i)) continue;
        if (mejor < 0 || valor(nudos[i]) > valor(nudos[mejor])) mejor = i;
      }
      if (mejor < 0) desde += ENTRE_APROXIMADAS / 2;
      else {
        elegidas.push(mejor);
        desde = avance[mejor];
      }
    }
  }
  return elegidas;
}

/* ---------- esquinas para los que paran donde sea ---------- */

/** Metros mínimos entre dos esquinas elegidas de un mismo recorrido. */
const SEPARACION = 130;

/** Ni en la autopista, ni en un puente, ni en un túnel. Antes de la salida y después de la llegada no hay calle. */
function sePara(via: Via | undefined): boolean {
  if (!via) return true;
  const { bridge = "no", tunnel = "no" } = via.etiquetas;
  return claseDeRuedas(via) !== CLASE.autopista && bridge === "no" && tunnel === "no";
}

/**
 * @param valor cuánto conviene una esquina (0: ahí no se puede parar). Lo decide quien conoce la red a pie.
 * @returns para cada camino, las posiciones elegidas dentro de `camino.nudos`.
 */
export function elegirEsquinas(caminos: Camino[], valor: (nudo: number) => number): number[][] {
  const pasan = new Map<number, { camino: number; i: number }[]>();
  caminos.forEach((c, camino) => {
    c.nudos.forEach((nudo, i) => {
      if (!sePara(c.vias[i - 1]) || !sePara(c.vias[i])) return;
      const lista = pasan.get(nudo);
      if (lista) lista.push({ camino, i });
      else pasan.set(nudo, [{ camino, i }]);
    });
  });

  const candidatas = [...pasan]
    .map(([nudo, pasos]) => ({ nudo, pasos, v: valor(nudo), lineas: new Set(pasos.map((p) => p.camino)).size }))
    .filter((c) => c.v > 0)
    .sort((a, b) => b.lineas - a.lineas || b.v - a.v || a.nudo - b.nudo);

  const elegidas: number[][] = caminos.map(() => []);
  const cabe = (camino: number, i: number) => {
    const { avance } = caminos[camino];
    return elegidas[camino].every((j) => Math.abs(avance[j] - avance[i]) >= SEPARACION);
  };
  for (const { pasos } of candidatas) {
    if (!pasos.every((p) => cabe(p.camino, p.i))) continue;
    for (const p of pasos) if (cabe(p.camino, p.i)) elegidas[p.camino].push(p.i);
  }

  caminos.forEach((c, k) => {
    const ultimo = c.nudos.length - 1;
    const mias = elegidas[k].sort((a, b) => a - b);
    // Las dos puntas siempre son parada, aunque no sean esquina.
    if (c.avance[mias[0] ?? ultimo] > SEPARACION / 2) mias.unshift(0);
    if (c.avance[ultimo] - c.avance[mias.at(-1)!] > SEPARACION / 2) mias.push(ultimo);
  });
  return elegidas;
}

/** Más metros que estos entre dos esquinas elegidas son demasiados para no parar. */
const SIN_ESQUINAS = 450;

/**
 * A cuántos metros de la salida hace falta una parada a media cuadra. Pasa en las avenidas largas sin bocacalles, y
 * donde el mapa dibuja aparte los carriles del centro, que no se cruzan con ninguna calle.
 */
export function aMediaCuadra({ avance, vias }: Camino, esquinas: number[]): number[] {
  const salida: number[] = [];
  for (let k = 1; k < esquinas.length; k++) {
    const desde = avance[esquinas[k - 1]];
    const largo = avance[esquinas[k]] - desde;
    const partes = Math.ceil(largo / SIN_ESQUINAS);
    for (let parte = 1; parte < partes; parte++) {
      const metros = desde + (parte * largo) / partes;
      if (sePara(vias[avance.findLastIndex((a) => a <= metros)])) salida.push(metros);
    }
  }
  return salida;
}
