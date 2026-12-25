/**
 * Seguir una guía por calles de verdad (lo que se llama «map matching»).
 *
 * La guía dice más o menos por dónde va el recorrido, pero puede estar dibujada sobre la calzada contraria,
 * tener saltos o venir en el otro sentido. Se busca el camino que un vehículo sí puede hacer y que menos se
 * aparta de ella: cada metro fuera de la guía cuesta como seis. Ir en contraruta solo se acepta por una vía que
 * está en la lista del recorrido, y cuesta como quince: así pasa media cuadra mal marcada, pero no una avenida.
 *
 * Para no tomar atajos, la guía se parte en controles cada 300 metros. En cada control hay varios candidatos
 * (los nudos cercanos, de las dos calzadas) y se guarda la mejor manera de llegar a cada uno. Al terminar se
 * vuelve hacia atrás eligiendo la cadena más barata: es el algoritmo de Viterbi, con un Dijkstra entre control
 * y control.
 */
import { alSegmento2 } from "./geometria.ts";
import type { RedDeRuedas } from "./ruedas.ts";

export interface Seguido {
  nudos: number[];
  metros: number;
  /** Metros por calles que no están en la guía. */
  fuera: number;
  enContra: number;
  /** Parte de la guía que quedó cubierta, de 0 a 1. */
  cubierto: number;
}

const CERCA = 30;
const CASTIGO = 6;
const CASTIGO_CONTRARUTA = 15;
const ENTRE_CONTROLES = 300;
const RADIO_CANDIDATOS = 40;
const MAX_CANDIDATOS = 10;
/** Costo máximo entre dos controles. */
const LIMITE = 6000;

/** @param propias vías que figuran en la lista del recorrido. */
export function seguir(guia: number[], red: RedDeRuedas, propias: ReadonlySet<number>): Seguido | null {
  const cercania = new Cercania(guia, red);
  const controles = elegirControles(guia, red);
  if (controles.length < 2) return null;

  interface Capa {
    costo: Map<number, number>;
    previo: Map<number, number>;
  }
  const capas: Capa[] = [];
  // El que está justo sobre la guía tiene ventaja frente al de la calle de al lado. Es el doble de la distancia porque
  // con una vez no alcanza: salir dos nudos más adelante empataría con salir del primero, y se perdería la punta.
  const alLado = (n: number, control: number) => 2 * red.recta(n, control);
  let partida = new Map<number, number>();
  for (const n of red.cerca(red.x[controles[0]], red.y[controles[0]], RADIO_CANDIDATOS).slice(0, MAX_CANDIDATOS)) {
    partida.set(n, alLado(n, controles[0]));
  }

  for (const control of controles.slice(1)) {
    const metas = red.cerca(red.x[control], red.y[control], RADIO_CANDIDATOS).slice(0, MAX_CANDIDATOS);
    const capa = avanzar(red, partida, new Set(metas), (n) => cercania.a(n) <= CERCA, propias);
    const llegadas = new Map<number, number>();
    for (const n of metas) {
      const costo = capa.costo.get(n);
      if (costo !== undefined && capa.listos.has(n)) llegadas.set(n, costo + alLado(n, control));
    }
    if (llegadas.size === 0) continue; // control inalcanzable: se salta, y lo dirá `cubierto`
    capas.push(capa);
    partida = llegadas;
  }
  if (capas.length === 0) return null;

  let nudo = [...partida].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  const alReves: number[] = [nudo];
  for (let k = capas.length - 1; k >= 0; k--) {
    for (let p = capas[k].previo.get(nudo); p !== undefined; p = capas[k].previo.get(nudo)) {
      nudo = p;
      alReves.push(nudo);
    }
  }
  const nudos = quitarIdasYVueltas(alReves.reverse());

  let metros = 0;
  let fuera = 0;
  let enContra = 0;
  for (let i = 1; i < nudos.length; i++) {
    const largo = red.recta(nudos[i - 1], nudos[i]);
    metros += largo;
    if (soloEnContra(red, nudos[i - 1], nudos[i])) enContra += largo;
    if (cercania.a(nudos[i - 1]) > CERCA || cercania.a(nudos[i]) > CERCA) fuera += largo;
  }
  const hecho = new Cercania(nudos, red);
  let largoGuia = 0;
  let cubierto = 0;
  for (let i = 1; i < guia.length; i++) {
    const largo = red.recta(guia[i - 1], guia[i]);
    largoGuia += largo;
    if (hecho.a(guia[i - 1]) <= CERCA && hecho.a(guia[i]) <= CERCA) cubierto += largo;
  }
  return { nudos, metros, fuera, enContra, cubierto: largoGuia === 0 ? 0 : cubierto / largoGuia };
}

function soloEnContra(red: RedDeRuedas, de: number, a: number): boolean {
  for (let e = red.inicio[de]; e < red.inicio[de + 1]; e++) if (red.hacia[e] === a && !red.contraruta[e]) return false;
  return true;
}

function elegirControles(guia: number[], red: RedDeRuedas): number[] {
  const controles = [guia[0]];
  let desde = 0;
  for (let i = 1; i < guia.length; i++) {
    desde += red.recta(guia[i - 1], guia[i]);
    if (desde >= ENTRE_CONTROLES) {
      controles.push(guia[i]);
      desde = 0;
    }
  }
  if (controles.at(-1) !== guia.at(-1)) controles.push(guia.at(-1)!);
  return controles;
}

/** Dijkstra desde varios comienzos a la vez, hasta cerrar todas las metas. */
function avanzar(
  red: RedDeRuedas,
  partida: Map<number, number>,
  metas: Set<number>,
  enGuia: (n: number) => boolean,
  propias: ReadonlySet<number>,
) {
  const costo = new Map(partida);
  const previo = new Map<number, number>();
  const listos = new Set<number>();
  const base = Math.min(...partida.values());
  const cola: [number, number][] = [];
  for (const [n, c] of partida) meter(cola, [c, n]);
  let faltan = metas.size;
  while (cola.length > 0 && faltan > 0) {
    const [c, n] = sacarMenor(cola);
    if (listos.has(n)) continue;
    listos.add(n);
    if (metas.has(n)) faltan--;
    const aqui = enGuia(n);
    for (let e = red.inicio[n]; e < red.inicio[n + 1]; e++) {
      if (red.contraruta[e] && !propias.has(red.via[e])) continue;
      const m = red.hacia[e];
      const porMetro = red.contraruta[e] ? CASTIGO_CONTRARUTA : aqui && enGuia(m) ? 1 : CASTIGO;
      const total = c + red.metros[e] * porMetro;
      if (total > base + LIMITE || total >= (costo.get(m) ?? Infinity)) continue;
      costo.set(m, total);
      previo.set(m, n);
      meter(cola, [total, m]);
    }
  }
  return { costo, previo, listos };
}

/** Entrar a una bocacalle y salir por donde se entró no es parte del recorrido. */
function quitarIdasYVueltas(nudos: number[]): number[] {
  const salida: number[] = [];
  for (const n of nudos) {
    if (salida.at(-1) === n) continue;
    if (salida.at(-2) === n) salida.pop();
    else salida.push(n);
  }
  return salida;
}

/** Distancia de un nudo a una línea, con cuadrícula para no mirar todos los segmentos. */
class Cercania {
  private readonly celdas = new Map<number, number[]>();
  private readonly guardado = new Map<number, number>();
  private readonly linea: number[];
  private readonly red: RedDeRuedas;
  private static readonly LADO = 60;

  constructor(linea: number[], red: RedDeRuedas) {
    this.linea = linea;
    this.red = red;
    for (let i = 1; i < linea.length; i++) {
      const [ax, ay, bx, by] = [red.x[linea[i - 1]], red.y[linea[i - 1]], red.x[linea[i]], red.y[linea[i]]];
      const pasos = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (Cercania.LADO / 2)));
      for (let k = 0; k <= pasos; k++) {
        const celda = this.celda(ax + ((bx - ax) * k) / pasos, ay + ((by - ay) * k) / pasos);
        const lista = this.celdas.get(celda);
        if (!lista) this.celdas.set(celda, [i]);
        else if (lista.at(-1) !== i) lista.push(i);
      }
    }
  }

  private celda(x: number, y: number): number {
    return Math.floor(x / Cercania.LADO) * 100_000 + Math.floor(y / Cercania.LADO);
  }

  /** Metros hasta la línea; más allá de una celda da infinito, que para lo que se usa es lo mismo. */
  a(n: number): number {
    const antes = this.guardado.get(n);
    if (antes !== undefined) return antes;
    const { x, y } = this.red;
    let menor = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of this.celdas.get(this.celda(x[n] + dx * Cercania.LADO, y[n] + dy * Cercania.LADO)) ?? []) {
          const [a, b] = [this.linea[i - 1], this.linea[i]];
          menor = Math.min(menor, alSegmento2(x[n], y[n], x[a], y[a], x[b], y[b]));
        }
      }
    }
    const metros = Math.sqrt(menor);
    this.guardado.set(n, metros);
    return metros;
  }
}

/* ---------- montículo binario de parejas [costo, nudo] ---------- */

function meter(cola: [number, number][], elemento: [number, number]): void {
  let i = cola.push(elemento) - 1;
  while (i > 0) {
    const padre = (i - 1) >> 1;
    if (cola[padre][0] <= elemento[0]) break;
    cola[i] = cola[padre];
    i = padre;
  }
  cola[i] = elemento;
}

function sacarMenor(cola: [number, number][]): [number, number] {
  const menor = cola[0];
  const ultimo = cola.pop()!;
  if (cola.length > 0) {
    let i = 0;
    while (true) {
      let hijo = 2 * i + 1;
      if (hijo >= cola.length) break;
      if (hijo + 1 < cola.length && cola[hijo + 1][0] < cola[hijo][0]) hijo++;
      if (cola[hijo][0] >= ultimo[0]) break;
      cola[i] = cola[hijo];
      i = hijo;
    }
    cola[i] = ultimo;
  }
  return menor;
}
