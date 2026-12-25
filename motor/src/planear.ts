/**
 * De la consulta a los viajes: junta todas las piezas.
 *
 * Lo que no cambia de una consulta a otra (los recorridos en arreglos, la cuadrícula de calles, los
 * pasos entre paradas) se prepara una vez por ciudad. Se guarda en un WeakMap: si la página suelta la
 * ciudad, la memoria se va con ella.
 */
import { armarRectangulos, cortar } from "./bloqueos.ts";
import {
  aEstePaso, armarRedAPie, buscarTodoAPie, Busqueda, caminarDesde, caminarHasta, limiteNormal, SIN_LLEGAR,
  tramoAlPrimero, tramoDelUltimo, tramoEntreNudos, tramoTodoAPie, type RedAPie, type TodoAPie,
} from "./caminar.ts";
import { completar, elegir, tope, type Propuesta } from "./elegir.ts";
import { armarCuadricula, enganchar, type Cuadricula, type Enganche } from "./enganchar.ts";
import { armarHorarios } from "./horario.ts";
import { A_PIE_ENTRE_VEHICULOS, HOLGURA } from "./limites.ts";
import { Pasos } from "./pasos.ts";
import { armarRed, type Red } from "./red.ts";
import { buscarPlanes, type Pedido, type Plan } from "./rondas.ts";
import type { Ciudad, Consulta, Razon, Tramo, TramoAPie, Viaje } from "./tipos.ts";

export interface Preparada {
  red: Red;
  aPie: RedAPie;
  cuadricula: Cuadricula;
  rectangulos: Int32Array;
  pasos: Pasos;
  /** Desde el origen, hasta el destino y para lo demás. */
  ida: Busqueda;
  vuelta: Busqueda;
  suelta: Busqueda;
}

const preparadas = new WeakMap<Ciudad, Preparada>();

/** Prepara la ciudad, o devuelve lo ya preparado. Llamarla antes adelanta trabajo a la primera consulta. */
export function preparar(ciudad: Ciudad): Preparada {
  let lista = preparadas.get(ciudad);
  if (!lista) {
    const { calles } = ciudad;
    const red = armarRed(ciudad);
    const aPie = armarRedAPie(calles);
    const suelta = new Busqueda(calles.nudos);
    lista = {
      red,
      aPie,
      cuadricula: armarCuadricula(calles),
      rectangulos: armarRectangulos(ciudad.recorridos),
      pasos: new Pasos(red, aPie, suelta),
      ida: new Busqueda(calles.nudos),
      vuelta: new Busqueda(calles.nudos),
      suelta,
    };
    preparadas.set(ciudad, lista);
  }
  return lista;
}

export interface Opciones {
  /** Segundos de más a pie que se perdonan al descartar. Con 0 el frente es exacto. */
  holgura?: number;
  /** Con `false` se guardan también los viajes demasiado lentos para mostrarlos. */
  conTope?: boolean;
}

export interface Busco {
  preparada: Preparada;
  origen: Enganche;
  destino: Enganche;
  todo: TodoAPie | null;
  pedido: Pedido;
  planes: Plan[];
}

/** Todo el frente, antes de elegir. `null` si la ciudad no tiene calles. */
export function buscar(ciudad: Ciudad, consulta: Consulta, opciones: Opciones = {}): Busco | null {
  const { paso = 1, modos, bloqueos = [], momento } = consulta;
  if (!(paso > 0)) throw new RangeError(`El paso tiene que ser mayor que cero: ${paso}`);
  const preparada = preparar(ciudad);
  const { red, aPie, cuadricula, ida, vuelta } = preparada;
  const origen = enganchar(ciudad.calles, cuadricula, consulta.desde);
  const destino = enganchar(ciudad.calles, cuadricula, consulta.hasta);
  if (!origen || !destino) return null;

  caminarDesde(aPie, ida, origen, paso);
  caminarHasta(aPie, vuelta, destino, paso);
  const todo = buscarTodoAPie(aPie, ida, vuelta, origen, destino, paso);
  const horarios = armarHorarios(ciudad.recorridos, momento);
  const pedido: Pedido = {
    acceso: porParada(red, ida, paso),
    salida: porParada(red, vuelta, paso),
    todoAPie: todo ? aEstePaso(todo.segundos, paso) : -1,
    sirve: Uint8Array.from(ciudad.recorridos, (r, i) =>
      (!modos || modos.includes(r.modo)) && horarios.cierra[i] >= 0 ? 1 : 0,
    ),
    cortada: cortar(red, preparada.rectangulos, bloqueos),
    horarios,
    paso,
    holgura: opciones.holgura ?? HOLGURA,
    tope: opciones.conTope === false ? () => Infinity : tope,
  };
  return { preparada, origen, destino, todo, pedido, planes: buscarPlanes(red, preparada.pasos, pedido) };
}

/** Los segundos a pie de cada parada, sacados de una búsqueda; -1 si no se llegó. */
function porParada(red: Red, busqueda: Busqueda, paso: number): Int32Array {
  return Int32Array.from(red.nudoDeParada, (nudo) => {
    const segundos = busqueda.costo[nudo];
    return segundos === SIN_LLEGAR ? -1 : aEstePaso(segundos, paso);
  });
}

/** Los viajes que se ofrecen, del más rápido al más lento. Lista vacía si no se puede llegar. */
export function planear(ciudad: Ciudad, consulta: Consulta, opciones: Opciones = {}): Viaje[] {
  const busco = buscar(ciudad, consulta, opciones);
  if (!busco) return [];
  const { red } = busco.preparada;
  const propuestas = busco.planes.map((plan) => completar(red, busco.pedido, plan));
  return elegir(propuestas).map(({ propuesta, razones }) => dibujar(busco, propuesta, razones));
}

/** Le pone a la propuesta las caminatas con su dibujo. Es lo único caro, y solo se hace con las elegidas. */
function dibujar(busco: Busco, propuesta: Propuesta, razones: Razon[]): Viaje {
  const { preparada, origen, destino, pedido, todo } = busco;
  const { red, aPie, ida, vuelta, suelta } = preparada;
  const { paso } = pedido;
  const tramos: Tramo[] = [];
  const caminar = (tramo: TramoAPie) => {
    // Quien ya está en la parada no camina.
    if (tramo.segundos > 0 || tramo.metros > 0) tramos.push(tramo);
  };

  let antes = -1;
  for (const vehiculo of propuesta.vehiculos) {
    const { paradas } = red.recorridos[vehiculo.recorrido];
    const sube = paradas[vehiculo.subeEn];
    if (antes < 0) caminar(tramoAlPrimero(aPie, ida, origen, sube, paso));
    else if (antes !== sube) {
      caminar(tramoEntreNudos(aPie, suelta, antes, sube, limiteNormal(A_PIE_ENTRE_VEHICULOS, paso), paso));
    }
    tramos.push({ tipo: "en-vehiculo", ...vehiculo });
    antes = paradas[vehiculo.bajaEn];
  }
  if (antes >= 0) caminar(tramoDelUltimo(aPie, vuelta, destino, antes, paso));
  else tramos.push(tramoTodoAPie(aPie, ida, vuelta, origen, destino, todo!, paso));

  return {
    razones,
    segundos: propuesta.segundos,
    minimo: propuesta.minimo,
    maximo: propuesta.maximo,
    centavos: propuesta.centavos,
    aPie: propuesta.aPie,
    sube: tramos.reduce((suma, t) => suma + (t.tipo === "a-pie" ? t.sube : 0), 0),
    vehiculos: propuesta.vehiculos.length,
    tramos,
  };
}
