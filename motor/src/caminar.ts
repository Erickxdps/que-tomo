/**
 * Caminar por la red de calles: cuánto se tarda y por dónde se va.
 *
 * Es Dijkstra con límite. Desde el origen se busca hacia adelante y desde el destino hacia atrás,
 * porque subir cuesta más que bajar y no se puede dar vuelta el resultado. Los costos son los
 * segundos enteros de `Calles.ida`, a paso normal; el paso de cada persona se multiplica al final, así
 * lo calculado sirve para todas.
 */
import { puntosDeCuadra, type Enganche } from "./enganchar.ts";
import { A_PIE_EN_PUNTAS, A_PIE_TODO } from "./limites.ts";
import { Monton } from "./monton.ts";
import type { Calles, TramoAPie } from "./tipos.ts";

/** Costo de un nudo al que no se llegó. Es grande, pero dos juntos todavía entran en 32 bits. */
export const SIN_LLEGAR = 1_000_000_000;

/** Los segundos que toma a este paso algo que a paso normal toma `segundos`. */
export function aEstePaso(segundos: number, paso: number): number {
  return Math.round(segundos * paso);
}

/** Lo más que se puede tardar a paso normal para que a este paso no se pase del límite. */
export function limiteNormal(limite: number, paso: number): number {
  let normal = Math.floor((limite + 1) / paso);
  while (aEstePaso(normal, paso) > limite) normal--;
  return normal;
}

/** La red con los costos ordenados de las dos maneras en que hacen falta. */
export interface RedAPie {
  calles: Calles;
  /** Como `Calles.ida`, pero lo que cuesta venir del vecino. */
  vuelta: Uint16Array;
  /** Segundos de cada cuadra entera en cada sentido. */
  haciaB: Uint16Array;
  haciaA: Uint16Array;
}

export function armarRedAPie(calles: Calles): RedAPie {
  const { a, b, inicio, ida, cuadra } = calles;
  const haciaB = new Uint16Array(calles.cuadras);
  const haciaA = new Uint16Array(calles.cuadras);
  const vista = new Uint8Array(calles.cuadras);
  for (let n = 0; n < calles.nudos; n++) {
    for (let e = inicio[n]; e < inicio[n + 1]; e++) {
      const c = cuadra[e];
      // Una cuadra que da la vuelta y termina donde empezó aparece dos veces en el mismo nudo.
      if (a[c] === b[c] ? vista[c] === 0 : n === a[c]) haciaB[c] = ida[e];
      else haciaA[c] = ida[e];
      vista[c] = 1;
    }
  }
  const vuelta = new Uint16Array(ida.length);
  for (let n = 0; n < calles.nudos; n++) {
    for (let e = inicio[n]; e < inicio[n + 1]; e++) {
      const c = cuadra[e];
      vuelta[e] = n === a[c] ? haciaA[c] : haciaB[c];
    }
  }
  return { calles, vuelta, haciaB, haciaA };
}

/** Un Dijkstra que se puede repetir sin pedir memoria: solo limpia los nudos que tocó la vez anterior. */
export class Busqueda {
  readonly costo: Int32Array;
  /** De qué nudo se vino (o a cuál se va, si se buscó hacia atrás); -1 donde se empezó. */
  readonly previo: Int32Array;
  readonly porCuadra: Int32Array;
  /** Los nudos a los que se llegó, del más cercano al más lejano. */
  readonly alcanzados: Int32Array;
  cuantos = 0;
  private readonly monton: Monton;

  constructor(nudos: number) {
    this.costo = new Int32Array(nudos).fill(SIN_LLEGAR);
    this.previo = new Int32Array(nudos);
    this.porCuadra = new Int32Array(nudos);
    this.alcanzados = new Int32Array(nudos);
    this.monton = new Monton(nudos);
  }

  limpiar(): void {
    for (let i = 0; i < this.cuantos; i++) this.costo[this.alcanzados[i]] = SIN_LLEGAR;
    this.cuantos = 0;
  }

  /** Un nudo desde donde se empieza, con lo que ya costó llegar a él. */
  sembrar(nudo: number, costo: number, limite: number): void {
    if (costo > limite || costo >= this.costo[nudo]) return;
    this.costo[nudo] = costo;
    this.previo[nudo] = -1;
    this.porCuadra[nudo] = -1;
    this.monton.poner(nudo, costo);
  }

  /** @param costos `Calles.ida` para ir hacia adelante, `RedAPie.vuelta` para ir hacia atrás. */
  correr({ inicio, vecino, cuadra }: Calles, costos: Uint16Array, limite: number): void {
    const { costo, previo, porCuadra, monton } = this;
    for (let n = monton.sacar(); n >= 0; n = monton.sacar()) {
      this.alcanzados[this.cuantos++] = n;
      const hastaAca = costo[n];
      for (let e = inicio[n]; e < inicio[n + 1]; e++) {
        const total = hastaAca + costos[e];
        const m = vecino[e];
        if (total > limite || total >= costo[m]) continue;
        costo[m] = total;
        previo[m] = n;
        porCuadra[m] = cuadra[e];
        monton.poner(m, total);
      }
    }
  }
}

/** Lo que se tarda, saliendo del punto tocado, en llegar a cada extremo de la cuadra donde se enganchó. */
function alSalir({ haciaA, haciaB }: RedAPie, e: Enganche): [a: number, b: number] {
  return [
    e.segundos + Math.round(haciaA[e.cuadra] * e.fraccion),
    e.segundos + Math.round(haciaB[e.cuadra] * (1 - e.fraccion)),
  ];
}

/** Lo que se tarda desde cada extremo de la cuadra hasta el punto tocado. */
function alLlegar({ haciaA, haciaB }: RedAPie, e: Enganche): [a: number, b: number] {
  return [
    e.segundos + Math.round(haciaB[e.cuadra] * e.fraccion),
    e.segundos + Math.round(haciaA[e.cuadra] * (1 - e.fraccion)),
  ];
}

export function caminarDesde(red: RedAPie, busqueda: Busqueda, origen: Enganche, paso: number): void {
  const limite = limiteNormal(A_PIE_EN_PUNTAS, paso);
  const [a, b] = alSalir(red, origen);
  busqueda.limpiar();
  busqueda.sembrar(red.calles.a[origen.cuadra], a, limite);
  busqueda.sembrar(red.calles.b[origen.cuadra], b, limite);
  busqueda.correr(red.calles, red.calles.ida, limite);
}

export function caminarHasta(red: RedAPie, busqueda: Busqueda, destino: Enganche, paso: number): void {
  const limite = limiteNormal(A_PIE_EN_PUNTAS, paso);
  const [a, b] = alLlegar(red, destino);
  busqueda.limpiar();
  busqueda.sembrar(red.calles.a[destino.cuadra], a, limite);
  busqueda.sembrar(red.calles.b[destino.cuadra], b, limite);
  busqueda.correr(red.calles, red.vuelta, limite);
}

/** El viaje entero a pie. Se va por el árbol del origen hasta `sale` y por el del destino desde `entra`. */
export interface TodoAPie {
  /** A paso normal. */
  segundos: number;
  /** Los dos nudos donde se juntan los árboles; -1 si no se sale de la cuadra. */
  sale: number;
  entra: number;
  /** La cuadra entre los dos, o -1 si son el mismo nudo. */
  cuadra: number;
}

/**
 * Las dos búsquedas llegan a 25 minutos y el límite a pie es de 45, así que cualquier camino que
 * sirva tiene una cuadra con una punta alcanzada desde el origen y la otra desde el destino. (Salvo que
 * se toque a más de dos kilómetros de toda calle; ahí no se ofrece nada.)
 */
export function buscarTodoAPie(
  red: RedAPie, ida: Busqueda, vuelta: Busqueda, origen: Enganche, destino: Enganche, paso: number,
): TodoAPie | null {
  const { inicio, vecino, ida: costos, cuadra } = red.calles;
  let mejor: TodoAPie = { segundos: SIN_LLEGAR, sale: -1, entra: -1, cuadra: -1 };
  if (origen.cuadra === destino.cuadra) {
    const parte = destino.fraccion - origen.fraccion;
    const entera = parte > 0 ? red.haciaB[origen.cuadra] : red.haciaA[origen.cuadra];
    mejor.segundos = origen.segundos + Math.round(entera * Math.abs(parte)) + destino.segundos;
  }
  for (let i = 0; i < ida.cuantos; i++) {
    const n = ida.alcanzados[i];
    const hastaAca = ida.costo[n];
    if (hastaAca + vuelta.costo[n] < mejor.segundos) {
      mejor = { segundos: hastaAca + vuelta.costo[n], sale: n, entra: n, cuadra: -1 };
    }
    for (let e = inicio[n]; e < inicio[n + 1]; e++) {
      const total = hastaAca + costos[e] + vuelta.costo[vecino[e]];
      if (total < mejor.segundos) mejor = { segundos: total, sale: n, entra: vecino[e], cuadra: cuadra[e] };
    }
  }
  return aEstePaso(mejor.segundos, paso) <= A_PIE_TODO ? mejor : null;
}

/** Va juntando pedazos de calle hasta tener un tramo con su dibujo, sus metros, su desnivel y sus calles. */
class Caminata {
  private readonly calles: Calles;
  private readonly puntos: number[];
  private readonly nombres: string[] = [];
  private metros = 0;
  private sube = 0;
  private baja = 0;

  constructor(calles: Calles, x: number, y: number) {
    this.calles = calles;
    this.puntos = [x, y];
  }

  /** En línea recta, para salir del punto tocado o llegar a él. Se supone llano. */
  recta(x: number, y: number): void {
    this.metros += Math.hypot(x - this.puntos.at(-2)!, y - this.puntos.at(-1)!);
    this.punto(x, y);
  }

  /** De una parte a otra de una cuadra. De 0 a 1 es entera, de `a` hacia `b`. */
  porCuadra(c: number, desde: number, hasta: number): void {
    const { a, b, altura, metros, nombre, nombres } = this.calles;
    const parte = Math.abs(hasta - desde);
    if (parte === 0) return;
    this.metros += metros[c] * parte;
    const desnivel = (altura[b[c]] - altura[a[c]]) * (hasta - desde);
    if (desnivel > 0) this.sube += desnivel;
    else this.baja -= desnivel;
    const calle = nombres[nombre[c]];
    if (nombre[c] !== 0 && this.nombres.at(-1) !== calle) this.nombres.push(calle);
    this.dibujar(puntosDeCuadra(this.calles, c), desde, hasta);
  }

  /** La cuadra entera entre dos nudos vecinos. */
  entreNudos(c: number, desde: number): void {
    if (this.calles.a[c] === desde) this.porCuadra(c, 0, 1);
    else this.porCuadra(c, 1, 0);
  }

  terminar(segundos: number): TramoAPie {
    if (this.puntos.length === 2) this.puntos.push(this.puntos[0], this.puntos[1]);
    return {
      tipo: "a-pie",
      segundos,
      metros: Math.round(this.metros),
      sube: Math.round(this.sube),
      baja: Math.round(this.baja),
      trazo: Int32Array.from(this.puntos),
      calles: this.nombres,
    };
  }

  private dibujar(p: number[], desde: number, hasta: number): void {
    const largos = [0];
    for (let i = 2; i < p.length; i += 2) {
      largos.push(largos.at(-1)! + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    }
    const total = largos.at(-1)!;
    const adentro: number[] = [];
    for (let i = 0; i < largos.length; i++) {
      const parte = total === 0 ? 0 : largos[i] / total;
      if (parte > Math.min(desde, hasta) && parte < Math.max(desde, hasta)) adentro.push(i);
    }
    if (hasta < desde) adentro.reverse();
    for (const i of adentro) this.punto(p[2 * i], p[2 * i + 1]);
    // Si se termina a media cuadra, la punta es el enganche y la pone quien llama.
    if (hasta === 0) this.punto(p[0], p[1]);
    if (hasta === 1) this.punto(p.at(-2)!, p.at(-1)!);
  }

  /** Un punto más del dibujo; los metros ya se contaron. */
  punto(x: number, y: number): void {
    if (this.puntos.at(-2) !== x || this.puntos.at(-1) !== y) this.puntos.push(x, y);
  }
}

/** Del punto tocado a la calle y por ella hasta el extremo `nudo` de la cuadra. */
function salir(red: RedAPie, origen: Enganche, nudo: number): Caminata {
  const { calles } = red;
  const caminata = new Caminata(calles, origen.toque.x, origen.toque.y);
  caminata.recta(origen.x, origen.y);
  const [a, b] = alSalir(red, origen);
  const c = origen.cuadra;
  const haciaA = calles.a[c] === calles.b[c] ? a <= b : nudo === calles.a[c];
  caminata.porCuadra(c, origen.fraccion, haciaA ? 0 : 1);
  return caminata;
}

/** Del extremo `nudo` de la cuadra del destino al punto tocado. */
function llegar(red: RedAPie, caminata: Caminata, destino: Enganche, nudo: number): void {
  const { calles } = red;
  const [a, b] = alLlegar(red, destino);
  const c = destino.cuadra;
  const desdeA = calles.a[c] === calles.b[c] ? a <= b : nudo === calles.a[c];
  caminata.porCuadra(c, desdeA ? 0 : 1, destino.fraccion);
  caminata.punto(destino.x, destino.y);
  caminata.recta(destino.toque.x, destino.toque.y);
}

/** Los nudos por donde pasa el árbol de una búsqueda, desde `nudo` hasta donde se empezó a buscar. */
function rama(busqueda: Busqueda, nudo: number): number[] {
  const nudos = [nudo];
  for (let n = busqueda.previo[nudo]; n >= 0; n = busqueda.previo[n]) nudos.push(n);
  return nudos;
}

/** Del origen al nudo, por el árbol que dejó `caminarDesde`. */
function desdeElOrigen(red: RedAPie, ida: Busqueda, origen: Enganche, nudo: number): Caminata {
  const nudos = rama(ida, nudo).reverse();
  const caminata = salir(red, origen, nudos[0]);
  for (let i = 1; i < nudos.length; i++) caminata.entreNudos(ida.porCuadra[nudos[i]], nudos[i - 1]);
  return caminata;
}

/** Del nudo al destino, por el árbol que dejó `caminarHasta`. */
function hastaElDestino(
  red: RedAPie, caminata: Caminata, vuelta: Busqueda, destino: Enganche, nudo: number,
): void {
  const nudos = rama(vuelta, nudo);
  for (let i = 1; i < nudos.length; i++) caminata.entreNudos(vuelta.porCuadra[nudos[i - 1]], nudos[i - 1]);
  llegar(red, caminata, destino, nudos.at(-1)!);
}

export function tramoAlPrimero(
  red: RedAPie, ida: Busqueda, origen: Enganche, nudo: number, paso: number,
): TramoAPie {
  return desdeElOrigen(red, ida, origen, nudo).terminar(aEstePaso(ida.costo[nudo], paso));
}

export function tramoDelUltimo(
  red: RedAPie, vuelta: Busqueda, destino: Enganche, nudo: number, paso: number,
): TramoAPie {
  const caminata = new Caminata(red.calles, red.calles.x[nudo], red.calles.y[nudo]);
  hastaElDestino(red, caminata, vuelta, destino, nudo);
  return caminata.terminar(aEstePaso(vuelta.costo[nudo], paso));
}

/** Entre dos paradas. Vuelve a buscar el camino: solo hace falta para los pocos viajes que se muestran. */
export function tramoEntreNudos(
  red: RedAPie, busqueda: Busqueda, desde: number, hasta: number, limite: number, paso: number,
): TramoAPie {
  const { calles } = red;
  busqueda.limpiar();
  busqueda.sembrar(desde, 0, limite);
  busqueda.correr(calles, calles.ida, limite);
  const caminata = new Caminata(calles, calles.x[desde], calles.y[desde]);
  const nudos = rama(busqueda, hasta).reverse();
  for (let i = 1; i < nudos.length; i++) caminata.entreNudos(busqueda.porCuadra[nudos[i]], nudos[i - 1]);
  return caminata.terminar(aEstePaso(busqueda.costo[hasta], paso));
}

export function tramoTodoAPie(
  red: RedAPie, ida: Busqueda, vuelta: Busqueda, origen: Enganche, destino: Enganche, todo: TodoAPie,
  paso: number,
): TramoAPie {
  let caminata: Caminata;
  if (todo.sale < 0) {
    caminata = new Caminata(red.calles, origen.toque.x, origen.toque.y);
    caminata.recta(origen.x, origen.y);
    caminata.porCuadra(origen.cuadra, origen.fraccion, destino.fraccion);
    caminata.punto(destino.x, destino.y);
    caminata.recta(destino.toque.x, destino.toque.y);
  } else {
    caminata = desdeElOrigen(red, ida, origen, todo.sale);
    if (todo.cuadra >= 0) caminata.entreNudos(todo.cuadra, todo.sale);
    hastaElDestino(red, caminata, vuelta, destino, todo.entra);
  }
  return caminata.terminar(aEstePaso(todo.segundos, paso));
}
