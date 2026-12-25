/**
 * `ciudad.json`: toda la ciudad en un archivo que un celular baja y abre rápido.
 *
 * Los textos van como JSON normal y los números en tiras de bytes (ver `bytes.ts`). Lo que se puede volver a
 * calcular no se guarda: el largo de cada cuadra sale de su dibujo y el tiempo a pie, de su pendiente.
 */
import { Escritor, Lector } from "./bytes.ts";
import { CLASE } from "./clases.ts";
import { segundosAPie } from "./paso.ts";
import type { Calles, Ciudad, Horario, Lugar, Marco, Modo, Recorrido, Relieve, Tarifa } from "./tipos.ts";

export const FORMATO = 1;

/** La licencia de OpenStreetMap pide que el archivo diga de dónde salió y en qué condiciones se puede usar. */
const LICENCIA =
  "Contains information from OpenStreetMap (https://www.openstreetmap.org/copyright), which is made available here " +
  "under the Open Database License (https://opendatacommons.org/licenses/odbl/1-0/). Terrain: SRTM, courtesy of the " +
  "U.S. Geological Survey, from https://registry.opendata.aws/terrain-tiles.";

interface RecorridoEscrito {
  id: string;
  linea: string;
  modo: Modo;
  nombre: string;
  desde: string;
  hasta: string;
  por: string[];
  color: string;
  tarifa: string;
  cada: number;
  horario: Horario;
  /** Cuántas paradas y cuántos puntos hay que leer de la tira. */
  paradas: number;
  puntos: number;
}

export interface CiudadEscrita {
  licencia: string;
  formato: number;
  nombre: string;
  fecha: string;
  marco: Marco;
  tarifas: Tarifa[];
  calles: { nudos: number; cuadras: number; tira: string; nombres: string[] };
  recorridos: RecorridoEscrito[];
  trazos: string;
  paradas: [nudo: number, nombre: string][];
  tipos: string[];
  lugares: [nombre: string, tipo: number, x: number, y: number, peso: number][];
  relieve: { paso: number; columnas: number; filas: number; tira: string };
}

export function empaquetar(ciudad: Ciudad): CiudadEscrita {
  const tipos = [...new Set(ciudad.lugares.map((l) => l.tipo))].sort();
  const trazos = new Escritor();
  const recorridos = ciudad.recorridos.map((r) => {
    escribirDiferencias(trazos, r.paradas);
    escribirDiferencias(trazos, r.llegada);
    escribirDiferencias(trazos, r.enTrazo);
    escribirDiferencias(trazos, r.zona);
    escribirPuntos(trazos, r.trazo);
    const { id, linea, modo, nombre, desde, hasta, por, color, tarifa, cada, horario } = r;
    const cuantos = { paradas: r.paradas.length, puntos: r.trazo.length / 2 };
    return { id, linea, modo, nombre, desde, hasta, por, color, tarifa, cada, horario, ...cuantos };
  });
  return {
    licencia: LICENCIA,
    formato: FORMATO,
    nombre: ciudad.nombre,
    fecha: ciudad.fecha,
    marco: ciudad.marco,
    tarifas: [...ciudad.tarifas.values()],
    calles: escribirCalles(ciudad.calles),
    recorridos,
    trazos: trazos.terminar(),
    paradas: [...ciudad.paradas].sort((a, b) => a[0] - b[0]),
    tipos,
    lugares: ciudad.lugares.map((l) => [l.nombre, tipos.indexOf(l.tipo), l.x, l.y, l.peso]),
    relieve: escribirRelieve(ciudad.relieve),
  };
}

export function abrirCiudad(escrita: CiudadEscrita): Ciudad {
  if (escrita.formato !== FORMATO) throw new Error(`No sé abrir una ciudad con formato ${escrita.formato}`);
  const trazos = new Lector(escrita.trazos);
  const recorridos = escrita.recorridos.map(({ paradas, puntos, ...resto }): Recorrido => ({
    ...resto,
    paradas: leerDiferencias(trazos, paradas),
    llegada: leerDiferencias(trazos, paradas),
    enTrazo: leerDiferencias(trazos, paradas),
    zona: Uint8Array.from(leerDiferencias(trazos, paradas)),
    trazo: leerPuntos(trazos, puntos),
  }));
  if (!trazos.termino) throw new Error("Sobran datos en los trazos");
  return {
    nombre: escrita.nombre,
    fecha: escrita.fecha,
    marco: escrita.marco,
    calles: leerCalles(escrita.calles),
    recorridos,
    paradas: new Map(escrita.paradas),
    tarifas: new Map(escrita.tarifas.map((t) => [t.id, t])),
    lugares: escrita.lugares.map(([nombre, tipo, x, y, peso]): Lugar => ({
      nombre, tipo: escrita.tipos[tipo], x, y, peso,
    })),
    relieve: leerRelieve(escrita.relieve),
  };
}

/* ---------- tiras ---------- */

function escribirDiferencias(tira: Escritor, numeros: ArrayLike<number>): void {
  let anterior = 0;
  for (let i = 0; i < numeros.length; i++) {
    tira.entero(numeros[i] - anterior);
    anterior = numeros[i];
  }
}

function leerDiferencias(tira: Lector, cuantos: number): Int32Array {
  const salida = new Int32Array(cuantos);
  let anterior = 0;
  for (let i = 0; i < cuantos; i++) salida[i] = anterior += tira.entero();
  return salida;
}

function escribirPuntos(tira: Escritor, trazo: ArrayLike<number>): void {
  for (let i = 0; i < trazo.length; i++) tira.entero(trazo[i] - (i < 2 ? 0 : trazo[i - 2]));
}

function leerPuntos(tira: Lector, puntos: number): Int32Array {
  const trazo = new Int32Array(puntos * 2);
  for (let i = 0; i < trazo.length; i++) trazo[i] = tira.entero() + (i < 2 ? 0 : trazo[i - 2]);
  return trazo;
}

/* ---------- calles ---------- */

function escribirCalles(c: Calles): CiudadEscrita["calles"] {
  const tira = new Escritor();
  escribirDiferencias(tira, c.x);
  escribirDiferencias(tira, c.y);
  escribirDiferencias(tira, c.altura);
  let a = 0;
  for (let q = 0; q < c.cuadras; q++) {
    if (c.b[q] <= c.a[q] || c.a[q] < a) throw new Error("Las cuadras tienen que ir ordenadas y con a < b");
    const puntos = (c.trazoInicio[q + 1] - c.trazoInicio[q]) / 2;
    tira.natural(c.a[q] - a);
    tira.natural(c.b[q] - c.a[q]);
    tira.natural(puntos * 8 + c.clase[q]);
    tira.natural(c.nombre[q]);
    a = c.a[q];
    let [x, y] = [c.x[a], c.y[a]];
    for (let i = c.trazoInicio[q]; i < c.trazoInicio[q + 1]; i += 2) {
      tira.entero(c.trazo[i] - x);
      tira.entero(c.trazo[i + 1] - y);
      [x, y] = [c.trazo[i], c.trazo[i + 1]];
    }
  }
  return { nudos: c.nudos, cuadras: c.cuadras, tira: tira.terminar(), nombres: c.nombres };
}

function leerCalles({ nudos, cuadras, tira: texto, nombres }: CiudadEscrita["calles"]): Calles {
  const tira = new Lector(texto);
  const x = leerDiferencias(tira, nudos);
  const y = leerDiferencias(tira, nudos);
  const altura = Int16Array.from(leerDiferencias(tira, nudos));
  const a = new Int32Array(cuadras);
  const b = new Int32Array(cuadras);
  const metros = new Uint16Array(cuadras);
  const clase = new Uint8Array(cuadras);
  const nombre = new Uint16Array(cuadras);
  const trazoInicio = new Int32Array(cuadras + 1);
  const trazo: number[] = [];
  let anterior = 0;
  for (let q = 0; q < cuadras; q++) {
    a[q] = anterior += tira.natural();
    b[q] = a[q] + tira.natural();
    const cabeza = tira.natural();
    clase[q] = cabeza % 8;
    nombre[q] = tira.natural();
    let [px, py] = [x[a[q]], y[a[q]]];
    let largo = 0;
    for (let k = Math.floor(cabeza / 8); k > 0; k--) {
      const nx = px + tira.entero();
      const ny = py + tira.entero();
      largo += Math.hypot(nx - px, ny - py);
      trazo.push(nx, ny);
      [px, py] = [nx, ny];
    }
    largo += Math.hypot(x[b[q]] - px, y[b[q]] - py);
    metros[q] = Math.max(1, Math.round(largo));
    trazoInicio[q + 1] = trazo.length;
  }
  if (!tira.termino) throw new Error("Sobran datos en las calles");
  return {
    nudos, x, y, altura, cuadras, a, b, metros, clase, nombre, trazoInicio,
    trazo: Int32Array.from(trazo),
    nombres,
    ...vecinos(nudos, a, b, metros, clase, altura),
  };
}

/** Las cuadras vistas desde cada nudo, con lo que se tarda en caminarlas en cada sentido. */
export function vecinos(
  nudos: number, a: Int32Array, b: Int32Array, metros: Uint16Array, clase: Uint8Array, altura: Int16Array,
): Pick<Calles, "inicio" | "vecino" | "ida" | "cuadra"> {
  const inicio = new Int32Array(nudos + 1);
  for (let q = 0; q < a.length; q++) {
    inicio[a[q] + 1]++;
    inicio[b[q] + 1]++;
  }
  for (let n = 0; n < nudos; n++) inicio[n + 1] += inicio[n];
  const vecino = new Int32Array(a.length * 2);
  const ida = new Uint16Array(a.length * 2);
  const cuadra = new Int32Array(a.length * 2);
  const lugar = inicio.slice();
  for (let q = 0; q < a.length; q++) {
    const gradas = clase[q] === CLASE.gradas;
    const sube = altura[b[q]] - altura[a[q]];
    for (const [de, hacia, desnivel] of [[a[q], b[q], sube], [b[q], a[q], -sube]]) {
      const i = lugar[de]++;
      vecino[i] = hacia;
      ida[i] = segundosAPie(metros[q], desnivel, gradas);
      cuadra[i] = q;
    }
  }
  return { inicio, vecino, ida, cuadra };
}

/* ---------- relieve ---------- */

/** Cada altura se parece a la que tiene al lado y a la de abajo: se guarda la diferencia con lo que ellas predicen. */
function predicha(alturas: Int16Array, i: number, columnas: number): number {
  const oeste = i % columnas > 0 ? alturas[i - 1] : undefined;
  const sur = i >= columnas ? alturas[i - columnas] : undefined;
  if (oeste !== undefined && sur !== undefined) return oeste + sur - alturas[i - columnas - 1];
  return oeste ?? sur ?? 0;
}

function escribirRelieve(r: Relieve): CiudadEscrita["relieve"] {
  const tira = new Escritor();
  for (let i = 0; i < r.alturas.length; i++) tira.entero(r.alturas[i] - predicha(r.alturas, i, r.columnas));
  return { paso: r.paso, columnas: r.columnas, filas: r.filas, tira: tira.terminar() };
}

function leerRelieve({ paso, columnas, filas, tira: texto }: CiudadEscrita["relieve"]): Relieve {
  const tira = new Lector(texto);
  const alturas = new Int16Array(columnas * filas);
  for (let i = 0; i < alturas.length; i++) alturas[i] = tira.entero() + predicha(alturas, i, columnas);
  if (!tira.termino) throw new Error("Sobran datos en el relieve");
  return { paso, columnas, filas, alturas };
}
