/**
 * De la lista de vías de un recorrido a una sola línea que se puede seguir con el dedo.
 *
 * Los recorridos dibujados con cuidado vienen en orden y cada vía empieza donde termina la anterior. Los
 * viejos no: hay listas al revés, cortadas en dieciséis pedazos y con vías que faltan. Aquí solo se ponen
 * en fila; de qué lado de la avenida va el minibús lo decide después `seguir.ts`.
 *
 * 1. Las vías seguidas que se tocan forman un pedazo.
 * 2. Mientras quede más de un pedazo, se unen las dos puntas más cercanas.
 * 3. Lo que queda lejos de todo y es corto se descarta: es un desvío o un error.
 */
import type { Via } from "./osm.ts";
import type { RedDeRuedas } from "./ruedas.ts";

export interface Guia {
  /** Números de `RedDeRuedas`, en orden de paso. */
  nudos: number[];
  pedazos: number;
  /** Suma y máximo de los saltos en línea recta entre pedazos. */
  saltos: number;
  saltoMayor: number;
  /** Metros de vías que quedaron fuera. */
  descartado: number;
}

/** Dos puntas a más distancia que esto no son del mismo recorrido. */
const SALTO_MAXIMO = 900;

export function rearmar(vias: Via[], red: RedDeRuedas): Guia | null {
  const trozos = juntarSeguidas(vias).map((grupo) => nudosDe(grupo).map((n) => red.numero.get(n)!));
  if (trozos.length === 0) return null;
  const pedazos = trozos.length;
  let saltos = 0;
  let saltoMayor = 0;

  while (trozos.length > 1) {
    const union = puntasMasCercanas(trozos, red);
    if (union.metros > SALTO_MAXIMO) break;
    const { i, j } = union;
    // Se da vuelta el pedazo más corto: así manda el sentido en que venía el más largo.
    let a = trozos[i];
    let b = trozos[j];
    if (union.finDeI === union.finDeJ) {
      if (a.length < b.length) a = a.toReversed();
      else b = b.toReversed();
    }
    const aVaPrimero = red.recta(a.at(-1)!, b[0]) <= red.recta(b.at(-1)!, a[0]);
    trozos.splice(j, 1);
    trozos[i] = aVaPrimero ? [...a, ...b] : [...b, ...a];
    saltos += union.metros;
    saltoMayor = Math.max(saltoMayor, union.metros);
  }

  trozos.sort((a, b) => largo(b, red) - largo(a, red));
  const nudos = trozos[0].filter((n, i, todos) => i === 0 || n !== todos[i - 1]);
  return {
    nudos,
    pedazos,
    saltos,
    saltoMayor,
    descartado: trozos.slice(1).reduce((suma, t) => suma + largo(t, red), 0),
  };
}

function largo(nudos: number[], red: RedDeRuedas): number {
  let total = 0;
  for (let i = 1; i < nudos.length; i++) total += red.recta(nudos[i - 1], nudos[i]);
  return total;
}

function puntasMasCercanas(trozos: number[][], red: RedDeRuedas) {
  let mejor = { i: 0, j: 1, finDeI: true, finDeJ: false, metros: Infinity };
  for (let i = 0; i < trozos.length; i++) {
    for (let j = i + 1; j < trozos.length; j++) {
      for (const finDeI of [true, false]) {
        for (const finDeJ of [false, true]) {
          const metros = red.recta(trozos[i].at(finDeI ? -1 : 0)!, trozos[j].at(finDeJ ? -1 : 0)!);
          if (metros < mejor.metros) mejor = { i, j, finDeI, finDeJ, metros };
        }
      }
    }
  }
  return mejor;
}

/* ---------- vías que se tocan ---------- */

const cerrada = (v: Via) => v.nudos.length > 2 && v.nudos[0] === v.nudos.at(-1);

function juntarSeguidas(vias: Via[]): Via[][] {
  const grupos: Via[][] = [];
  let actual: Via[] = [];
  for (const v of vias) {
    const anterior = actual.at(-1);
    if (anterior?.id === v.id) continue;
    if (anterior && !anterior.nudos.some((n) => v.nudos.includes(n))) {
      grupos.push(actual);
      actual = [];
    }
    actual.push(v);
  }
  if (actual.length > 0) grupos.push(actual);
  return grupos;
}

/** Los nudos por donde se pasa al recorrer estas vías, que ya se tocan una con otra. */
function nudosDe(vias: Via[]): number[] {
  const nudos: number[] = [];
  const poner = (via: Via, entra: number, sale: number) => {
    const tramo = entra <= sale ? via.nudos.slice(entra, sale + 1) : via.nudos.slice(sale, entra + 1).reverse();
    for (const n of tramo) if (n !== nudos.at(-1)) nudos.push(n);
  };
  let entra = 0;
  if (vias.length > 1) {
    const [sale] = union(vias[0], vias[1], -1);
    entra = sale <= (vias[0].nudos.length - 1) / 2 && !cerrada(vias[0]) ? vias[0].nudos.length - 1 : 0;
  }
  vias.forEach((via, k) => {
    if (k === vias.length - 1) {
      const ultimo = via.nudos.length - 1;
      poner(via, entra, cerrada(via) ? entra : entra <= ultimo / 2 ? ultimo : 0);
      return;
    }
    const [sale, siguiente] = union(via, vias[k + 1], entra);
    poner(via, entra, sale);
    entra = siguiente;
  });
  return nudos;
}

/** El punto donde `a` sigue en `b`: mejor si es la punta de las dos, y si no, el más cercano a la entrada. */
function union(a: Via, b: Via, entra: number): [enA: number, enB: number] {
  const punta = (v: Via, k: number) => k === 0 || k === v.nudos.length - 1;
  let mejor: [number, number] = [0, 0];
  let menor = Infinity;
  a.nudos.forEach((n, i) => {
    const j = b.nudos.indexOf(n);
    if (j < 0) return;
    const costo = (punta(a, i) ? 0 : 1000) + (punta(b, j) ? 0 : 1000) + (i === entra ? 500 : 0) + Math.abs(i - entra) / 100;
    if (costo < menor) {
      menor = costo;
      mejor = [i, j];
    }
  });
  return mejor;
}
