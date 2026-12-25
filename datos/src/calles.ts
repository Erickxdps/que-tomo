/**
 * De las vías de OpenStreetMap a la red para caminar.
 *
 * El mapa trae 67.000 vías y 418.000 puntos. Para caminar solo importan las esquinas y lo que hay
 * entre ellas, así que se junta cada cadena de puntos sin cruces en una sola cuadra, se tira lo que
 * no se puede caminar y se quitan las veredas dibujadas aparte, que repiten la calle que tienen al lado.
 */
import { CLASE, type Clase } from "../../motor/src/clases.ts";
import { aMetros } from "../../motor/src/marco.ts";
import type { Marco } from "../../motor/src/tipos.ts";
import { largoDe, simplificar } from "./geometria.ts";
import type { Etiquetas, Via } from "./osm.ts";

const CLASES: Record<string, Clase> = {
  motorway: CLASE.autopista,
  motorway_link: CLASE.autopista,
  trunk: CLASE.principal,
  trunk_link: CLASE.principal,
  primary: CLASE.principal,
  primary_link: CLASE.principal,
  secondary: CLASE.secundaria,
  secondary_link: CLASE.secundaria,
  tertiary: CLASE.terciaria,
  tertiary_link: CLASE.terciaria,
  residential: CLASE.calle,
  unclassified: CLASE.calle,
  living_street: CLASE.calle,
  road: CLASE.calle,
  busway: CLASE.calle,
  service: CLASE.servicio,
  track: CLASE.servicio,
  pedestrian: CLASE.peatonal,
  footway: CLASE.peatonal,
  path: CLASE.peatonal,
  cycleway: CLASE.peatonal,
  steps: CLASE.gradas,
};

/** Clase de una vía, o `undefined` si es algo que no interesa (planeada, en obras). */
export function claseDe(etiquetas: Etiquetas): Clase | undefined {
  return CLASES[etiquetas.highway];
}

const CERRADO = new Set(["private", "no", "permit"]);
const VEREDA_APARTE = new Set(["sidewalk", "crossing", "traffic_island", "access_aisle"]);

export function seCamina(e: Etiquetas): boolean {
  const clase = claseDe(e);
  if (clase === undefined) return false;
  if (e.foot === "yes" || e.foot === "designated") return !VEREDA_APARTE.has(e.footway);
  if (clase === CLASE.autopista || e.motorroad === "yes") return false;
  if (VEREDA_APARTE.has(e.footway)) return false;
  // «foot=no» en una avenida con vereda quiere decir «no camines por la calzada».
  if (e.foot === "no" && !["both", "left", "right", "separate"].includes(e.sidewalk)) return false;
  return !CERRADO.has(e.access) || e.foot === "permissive";
}

export interface Cuadra {
  /** Nudos de OpenStreetMap en los extremos. */
  a: number;
  b: number;
  clase: Clase;
  nombre: string;
  metros: number;
  /** Con los extremos incluidos: x0, y0, x1, y1… */
  trazo: number[];
}

export interface Red {
  cuadras: Cuadra[];
  /** Posición en metros de cada nudo que quedó. */
  nudos: Map<number, { x: number; y: number }>;
}

/** Menos de esto no cambia ni el dibujo ni el tiempo. */
const TOLERANCIA = 2.5;
/** Entradas a garajes y patios: puntas sin nombre más cortas que esto no llevan a ningún lado. */
const PUNTA_MINIMA = 30;

/**
 * @param publicas vías por donde pasa algún recorrido. El mapa dice que las del aeropuerto son privadas, pero si
 *   entra un minibús, la gente llega.
 * @param fijos nudos que tienen que quedar aunque no sean esquina (las paradas).
 */
export function armarRed(
  vias: Iterable<Via>, marco: Marco, publicas: ReadonlySet<number> = new Set(), fijos: ReadonlySet<number> = new Set(),
): Red {
  const abierta = (v: Via) =>
    seCamina(v.etiquetas) || (publicas.has(v.id) && CERRADO.has(v.etiquetas.access) && claseDe(v.etiquetas) !== CLASE.autopista);
  const usadas = [...vias].filter((v) => abierta(v) && v.nudos.length > 1);

  const usos = new Map<number, number>();
  for (const v of usadas) {
    v.nudos.forEach((n, i) => {
      const punta = i === 0 || i === v.nudos.length - 1;
      usos.set(n, (usos.get(n) ?? 0) + (punta ? 1 : 2));
    });
  }

  let cuadras: Cuadra[] = [];
  for (const v of usadas) {
    const clase = claseDe(v.etiquetas)!;
    const nombre = v.etiquetas.name ?? "";
    const trazo = v.nudos.flatMap((_, i) => {
      const p = aMetros(marco, v.lat[i], v.lon[i]);
      return [p.x, p.y];
    });
    const agregar = (i: number, j: number) =>
      cuadras.push({ a: v.nudos[i], b: v.nudos[j], clase, nombre, metros: 0, trazo: trazo.slice(2 * i, 2 * j + 2) });
    let desde = 0;
    for (let i = 1; i < v.nudos.length; i++) {
      if (i < v.nudos.length - 1 && usos.get(v.nudos[i])! <= 2 && !fijos.has(v.nudos[i])) continue;
      // Si vuelve a la misma esquina se corta a la mitad: una cuadra necesita dos puntas para poder recorrerse.
      const mitad = v.nudos[i] === v.nudos[desde] ? (desde + i) >> 1 : desde;
      if (mitad > desde) agregar(desde, mitad);
      agregar(mitad, i);
      desde = i;
    }
  }

  cuadras = juntarContinuas(cuadras, fijos);
  cuadras = quitarPuntas(cuadras, fijos);
  cuadras = juntarContinuas(cuadras, fijos);
  cuadras = quedarseConLaMasGrande(cuadras);

  const nudos = new Map<number, { x: number; y: number }>();
  for (const c of cuadras) {
    c.metros = Math.max(1, Math.round(largoDe(c.trazo)));
    c.trazo = simplificar(c.trazo, TOLERANCIA);
    nudos.set(c.a, { x: c.trazo[0], y: c.trazo[1] });
    nudos.set(c.b, { x: c.trazo.at(-2)!, y: c.trazo.at(-1)! });
  }
  return { cuadras, nudos };
}

function porNudo(cuadras: Cuadra[]): Map<number, number[]> {
  const mapa = new Map<number, number[]>();
  cuadras.forEach((c, i) => {
    for (const n of [c.a, c.b]) {
      const lista = mapa.get(n);
      if (lista) lista.push(i);
      else mapa.set(n, [i]);
    }
  });
  return mapa;
}

function alReves(trazo: number[]): number[] {
  const salida: number[] = [];
  for (let i = trazo.length - 2; i >= 0; i -= 2) salida.push(trazo[i], trazo[i + 1]);
  return salida;
}

/** Donde solo se tocan dos cuadras de la misma calle no hay esquina: se vuelven una. */
function juntarContinuas(cuadras: Cuadra[], fijos: ReadonlySet<number>): Cuadra[] {
  const vivas: (Cuadra | null)[] = [...cuadras];
  const mapa = porNudo(cuadras);
  for (const [nudo, juntas] of mapa) {
    if (juntas.length !== 2 || fijos.has(nudo)) continue;
    const [i, j] = juntas;
    const uno = vivas[i];
    const otro = vivas[j];
    if (!uno || !otro || i === j || uno.clase !== otro.clase || uno.nombre !== otro.nombre) continue;
    const primero = uno.b === nudo ? uno.trazo : alReves(uno.trazo);
    const segundo = otro.a === nudo ? otro.trazo : alReves(otro.trazo);
    const a = uno.b === nudo ? uno.a : uno.b;
    const b = otro.a === nudo ? otro.b : otro.a;
    if (a === b) continue; // un anillo necesita al menos dos nudos para poder recorrerse
    vivas[i] = { ...uno, a, b, trazo: [...primero, ...segundo.slice(2)] };
    vivas[j] = null;
    const deB = mapa.get(b)!;
    deB[deB.indexOf(j)] = i;
  }
  return vivas.filter((c) => c !== null);
}

function quitarPuntas(cuadras: Cuadra[], fijos: ReadonlySet<number>): Cuadra[] {
  const mapa = porNudo(cuadras);
  const suelto = (n: number) => mapa.get(n)!.length === 1 && !fijos.has(n);
  return cuadras.filter(
    (c) =>
      !(
        (c.clase === CLASE.servicio || c.clase === CLASE.peatonal) &&
        c.nombre === "" &&
        (suelto(c.a) || suelto(c.b)) &&
        largoDe(c.trazo) < PUNTA_MINIMA
      ),
  );
}

/** Islas del mapa a las que no se llega caminando: se tiran. */
function quedarseConLaMasGrande(cuadras: Cuadra[]): Cuadra[] {
  const jefe = new Map<number, number>();
  const buscar = (n: number): number => {
    let r = n;
    while (jefe.get(r) !== r) r = jefe.get(r)!;
    while (jefe.get(n) !== r) {
      const siguiente = jefe.get(n)!;
      jefe.set(n, r);
      n = siguiente;
    }
    return r;
  };
  for (const c of cuadras) for (const n of [c.a, c.b]) if (!jefe.has(n)) jefe.set(n, n);
  for (const c of cuadras) jefe.set(buscar(c.a), buscar(c.b));
  const tamano = new Map<number, number>();
  for (const c of cuadras) tamano.set(buscar(c.a), (tamano.get(buscar(c.a)) ?? 0) + 1);
  const mayor = [...tamano].sort((p, q) => q[1] - p[1])[0]?.[0];
  return cuadras.filter((c) => buscar(c.a) === mayor);
}
