/**
 * El buscador: lugares, calles y esquinas.
 *
 * En La Paz casi nadie da un número de puerta: dice «Arce y Goitia» o «por la Ceja». Por eso las
 * esquinas se buscan escribiendo las dos calles, y de una calle repetida («Calle 3» hay en muchos
 * barrios) se ofrece cada barrio por separado.
 */
import { conY } from "./castellano.ts";
import { aLaCuadra2 } from "./enganchar.ts";
import type { Ciudad, Lugar, Punto } from "./tipos.ts";

export interface Hallado extends Punto {
  nombre: string;
  /** Lo que ayuda a distinguirlo: qué es y por dónde queda. */
  detalle: string;
}

export type Buscador = (texto: string, maximo?: number) => Hallado[];

interface Ficha {
  nombre: string;
  palabras: string[];
}

/** Dos calles (números en `nombres`) que se cruzan, y el nudo de cada una; es el mismo si `lejos` es 0. */
interface Cruce {
  a: number;
  b: number;
  enA: number;
  enB: number;
  lejos: number;
  /** Lo que suman de largo los dos nombres. */
  letras: number;
}

/** Algo que se puede ofrecer. El detalle se busca recién al final, solo para los que salen. */
interface Candidato extends Punto {
  nombre: string;
  tipo: string;
}

/** Palabras que la gente pone o se salta: «Av. Arce», «la Arce», «calle Arce». */
const DE_CALLE = new Set(["av", "avenida", "calle", "c", "pje", "pasaje", "cjon", "callejon", "la", "el"]);
/** Con lo que se empieza al decir un lugar: «por la Ceja», «en el Prado». */
const AL_EMPEZAR = /^(?:(?:por|en|a|la|el|los|las) )+(?=.)/;
/** La «e» solo une antes de «i» («Arce e Illimani»); en otro lado es el nombre de una calle: «Calle E y 3». */
const SEPARA_CALLES = /\s+(?:esq(?:uina|\.)?(?:\s+con)?|y|e(?=\s+h?[ií])|con|entre)\s+|\s+esq\.|\s*[&/,+]\s*/i;
/** Hasta cuántos metros se dice que un punto está en una calle o en una esquina. */
const AL_LADO = 130;
/** Dos calles se cruzan aunque sus esquinas no sean la misma, si están así de cerca (avenidas de dos calzadas). */
const CASI_CRUCE = 45;
/** El tipo que llevan los lugares de la lista «como se dicen». */
const CONOCIDO = "Lugar conocido";
/** Trozos de calle con el mismo nombre y más separados que esto son de barrios distintos. */
const OTRO_BARRIO = 700;
/** Una letra sola calza con miles de calles y separar cada una por barrios es lento: se separan solo las mejores. */
const CALLES_POR_BUSQUEDA = 40;
/** Nadie escribe más que esto para buscar un lugar; lo que sobra no se mira. */
const LETRAS_POR_BUSQUEDA = 100;

/** Minúsculas, sin tildes ni signos: «Plaza Murillo, La Paz» queda «plaza murillo la paz», y «1º de Mayo», «1 de mayo». */
export function simplificar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]+/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function crearBuscador(ciudad: Ciudad): Buscador {
  const { lugares, calles } = ciudad;
  const conocidos = lugares.filter((l) => l.tipo === CONOCIDO);
  const zonas = lugares.filter((l) => l.tipo === "Zona");
  // Son miles de lugares y pocos tipos: cada tipo se simplifica una vez.
  const palabrasDeTipo = new Map([...new Set(lugares.map((l) => l.tipo))].map((tipo) => [tipo, ficha(tipo).palabras]));
  const fichas = lugares.map((l): Ficha => ficha(l.nombre, palabrasDeTipo.get(l.tipo)));
  const fichasDeCalle = calles.nombres.map((n): Ficha => ficha(n));
  const esquinas = esquinasPorNombre(ciudad);
  const suyas = (nombre: number) => esquinas.nudo.subarray(esquinas.inicio[nombre], esquinas.inicio[nombre + 1]);
  // «a y a» calza con miles de calles de cada lado, y compararlas de a dos son millones de parejas. Por eso los
  // cruces de toda la ciudad se anotan una vez, y cada búsqueda los recorre una vez, diga lo que diga.
  const todosLosCruces = anotarCruces(ciudad);

  const conDetalle = ({ nombre, tipo, ...p }: Candidato): Hallado => {
    // Un lugar que todos conocen ubica mejor que el nombre oficial del barrio, aunque quede más lejos.
    const donde = tipo === CONOCIDO ? undefined : (masCerca(conocidos, p, 1800, nombre) ?? masCerca(zonas, p, 1800, nombre));
    return { nombre, detalle: donde ? `${tipo} cerca de ${donde.nombre}` : tipo, x: p.x, y: p.y };
  };

  const calleQueDice = (texto: string): number[] => {
    const buscado = simplificar(texto);
    const importan = sinTipo(buscado);
    if (importan !== "") return cuales(fichasDeCalle, importan.split(" ")).filter((n) => n > 0);
    // «Calle C»: todo parece relleno, pero la última palabra es el nombre y tiene que ser igual.
    const partes = buscado.split(" ");
    if (partes.length < 2) return [];
    const seLlama = ({ nombre }: Ficha) => sinTipo(nombre) === "" && nombre.split(" ").at(-1) === partes.at(-1);
    return fichasDeCalle.flatMap((f, n) => (n > 0 && seLlama(f) ? [n] : []));
  };

  /** De a uno, para no armar los miles que no van a salir. */
  function* cruces(texto: string): Generator<Candidato> {
    const lados = texto.split(SEPARA_CALLES).filter((l) => l.trim()).slice(0, 2);
    if (lados.length < 2) return;
    const [unas, otras] = lados.map((lado) => new Set(calleQueDice(lado)));
    if (unas.size === 0 || otras.size === 0) return;
    const enOrden = ({ a, b }: Cruce) => unas.has(a) && otras.has(b);
    const alReves = ({ a, b }: Cruce) => unas.has(b) && otras.has(a);
    const hallados = todosLosCruces.filter((c) => enOrden(c) || alReves(c));
    // Primero los cruces de verdad y los de calles con el nombre más corto, que es más parecido a lo escrito.
    hallados.sort((p, q) => p.lejos - q.lejos || p.letras - q.letras);
    for (const c of hallados) {
      // Se nombra en el orden en que se escribió.
      const [primera, segunda, nudo] = enOrden(c) ? [c.a, c.b, c.enA] : [c.b, c.a, c.enB];
      const nombre = conY(calles.nombres[primera], calles.nombres[segunda]);
      yield { nombre, tipo: "Esquina", x: calles.x[nudo], y: calles.y[nudo] };
    }
  }

  return (escrito, maximo = 8) => {
    const texto = escrito.slice(0, LETRAS_POR_BUSQUEDA);
    const buscado = simplificar(texto);
    if (!buscado) return [];
    const sinEmpezar = buscado.replace(AL_EMPEZAR, "");
    const encontrados: (Candidato & { nota: number })[] = [];
    // «La Ceja» tiene que dar «Ceja», pero «el alto» no tiene que dar «Alto Obrajes» antes que «El Alto».
    const conTodo = new Set(cuales(fichas, buscado.split(" ")));
    for (const i of sinEmpezar === buscado ? conTodo : cuales(fichas, sinEmpezar.split(" "))) {
      const { nombre, tipo, peso, x, y } = lugares[i];
      const simple = fichas[i].nombre;
      const nota = peso + (simple === sinEmpezar ? 110 : 40 * parecido(simple, buscado) - (conTodo.has(i) ? 0 : 80));
      encontrados.push({ nota, nombre, tipo, x, y });
    }

    // Una calle larga vale más que una corta, pero solo hasta cierto largo.
    const porLargo = (esquinasSuyas: number) => Math.min(70, esquinasSuyas);
    const susCalles = calleQueDice(texto).map((n) => {
      const { nombre } = fichasDeCalle[n];
      return { n, nota: 40 * Math.max(parecido(nombre, buscado), parecido(sinTipo(nombre), sinTipo(buscado))) };
    });
    susCalles.sort((p, q) => q.nota + porLargo(suyas(q.n).length) - p.nota - porLargo(suyas(p.n).length));
    for (const { n, nota } of susCalles.slice(0, CALLES_POR_BUSQUEDA)) {
      for (const trozo of porBarrio(ciudad, suyas(n))) {
        const medio = trozo[trozo.length >> 1];
        encontrados.push({
          nota: nota + porLargo(trozo.length), nombre: calles.nombres[n], tipo: "Calle", x: calles.x[medio], y: calles.y[medio],
        });
      }
    }
    encontrados.sort((p, q) => q.nota - p.nota);

    const lista: Candidato[] = [];
    const agregar = (candidatos: Iterable<Candidato>) => {
      for (const { nombre, tipo, x, y } of candidatos) {
        if (lista.length >= maximo) return;
        const repetido = lista.some((o) => o.nombre === nombre && Math.hypot(o.x - x, o.y - y) < 250);
        if (!repetido) lista.push({ nombre, tipo, x, y });
      }
    };
    agregar(cruces(texto));
    agregar(encontrados);
    return lista.map(conDetalle);
  };
}

/** Cómo decir un punto cualquiera: «Av. Arce y Goitia», «Av. Arce» o «Cerca de Achachicala». */
export function nombrarPunto({ calles, lugares }: Ciudad, punto: Punto): string {
  const calle = calleMasCerca(calles, punto);
  if (calle > 0) {
    // En una avenida larga la calle sola dice poco: se busca su esquina más cercana.
    let otra = 0;
    let cerca = AL_LADO;
    for (let n = 0; n < calles.nudos; n++) {
      const lejos = Math.hypot(calles.x[n] - punto.x, calles.y[n] - punto.y);
      if (lejos >= cerca) continue;
      const suyas = callesEn(calles, n);
      if (suyas.length > 1 && suyas.includes(calle)) [otra, cerca] = [suyas.find((o) => o !== calle)!, lejos];
    }
    return otra === 0 ? calles.nombres[calle] : conY(calles.nombres[calle], calles.nombres[otra]);
  }
  const lugar = masCerca(lugares, punto, Infinity);
  return lugar ? `Cerca de ${lugar.nombre}` : "Punto en el mapa";
}

/** El número en `nombres` de la calle con nombre más cercana; 0 si no hay ninguna al lado. */
function calleMasCerca(calles: Ciudad["calles"], { x, y }: Punto): number {
  let nombre = 0;
  let menor2 = AL_LADO ** 2;
  for (let c = 0; c < calles.cuadras; c++) {
    // Si el extremo está más lejos que el largo de la cuadra y el límite juntos, no hace falta medir.
    if (calles.nombre[c] === 0 || Math.abs(calles.x[calles.a[c]] - x) > calles.metros[c] + AL_LADO) continue;
    const lejos2 = aLaCuadra2(calles, c, x, y);
    if (lejos2 < menor2) [nombre, menor2] = [calles.nombre[c], lejos2];
  }
  return nombre;
}

function masCerca(lugares: Lugar[], { x, y }: Punto, limite: number, menos = ""): Lugar | undefined {
  let mejor: Lugar | undefined;
  let cerca = limite;
  for (const l of lugares) {
    const lejos = Math.hypot(l.x - x, l.y - y);
    if (lejos < cerca && l.nombre !== menos) [mejor, cerca] = [l, lejos];
  }
  return mejor;
}

/** Las calles con nombre que pasan por un nudo, sin repetir. */
function callesEn(calles: Ciudad["calles"], nudo: number): number[] {
  const nombres: number[] = [];
  for (let i = calles.inicio[nudo]; i < calles.inicio[nudo + 1]; i++) {
    const nombre = calles.nombre[calles.cuadra[i]];
    if (nombre > 0 && !nombres.includes(nombre)) nombres.push(nombre);
  }
  return nombres;
}

/** El nombre de una calle, simplificado y sin «av», «calle»… «av aniceto arce» queda «aniceto arce». */
function sinTipo(simple: string): string {
  return simple.split(" ").filter((p) => !DE_CALLE.has(p)).join(" ");
}

function ficha(nombre: string, palabrasDeTipo: string[] = []): Ficha {
  const simple = simplificar(nombre);
  return { nombre: simple, palabras: [...simple.split(" "), ...palabrasDeTipo] };
}

/** Las fichas que tienen todas las palabras. Un número tiene que ser igual: «Calle 2» no es «Calle 21». */
function cuales(fichas: Ficha[], partes: string[]): number[] {
  const calzan = partes.map((parte) =>
    /^\d+$/.test(parte) ? (palabra: string) => palabra === parte : (palabra: string) => palabra.startsWith(parte));
  const encontradas: number[] = [];
  fichas.forEach(({ palabras }, i) => {
    if (calzan.every((calza) => palabras.some(calza))) encontradas.push(i);
  });
  return encontradas;
}

/** 3: el nombre es justo lo buscado. 2: empieza así. 1: lo tiene más adelante. 0: tiene las palabras sueltas. */
function parecido(nombre: string, buscado: string): number {
  if (nombre === buscado) return 3;
  if (nombre.startsWith(buscado)) return 2;
  return nombre.includes(` ${buscado}`) ? 1 : 0;
}

/** Para cada nombre de calle, las esquinas por donde pasa: posiciones `inicio[n]` a `inicio[n + 1] - 1`. */
function esquinasPorNombre({ calles }: Ciudad): { inicio: Int32Array; nudo: Int32Array } {
  const inicio = new Int32Array(calles.nombres.length + 1);
  for (let c = 0; c < calles.cuadras; c++) inicio[calles.nombre[c] + 1] += 2;
  for (let n = 1; n < inicio.length; n++) inicio[n] += inicio[n - 1];
  const nudo = new Int32Array(2 * calles.cuadras);
  const siguiente = inicio.slice();
  for (let c = 0; c < calles.cuadras; c++) {
    nudo[siguiente[calles.nombre[c]]++] = calles.a[c];
    nudo[siguiente[calles.nombre[c]]++] = calles.b[c];
  }
  return { inicio, nudo };
}

/** Todos los cruces de la ciudad: calles que comparten un nudo, o que pasan a menos de `CASI_CRUCE`. */
function anotarCruces({ calles }: Ciudad): Cruce[] {
  const { x, y, nombres } = calles;
  const cruces: Cruce[] = [];
  const anotar = (a: number, b: number, enA: number, enB: number, lejos: number) =>
    cruces.push({ a, b, enA, enB, lejos, letras: nombres[a].length + nombres[b].length });

  const suyas = Array.from({ length: calles.nudos }, (_, n) => callesEn(calles, n));
  suyas.forEach((aqui, n) => {
    for (let i = 1; i < aqui.length; i++) for (let j = 0; j < i; j++) anotar(aqui[j], aqui[i], n, n, 0);
  });

  // Para no comparar todos los nudos con todos, se ponen en casilleros de `CASI_CRUCE` de lado: lo que está así de
  // cerca de un nudo cae en el suyo o en los ocho de alrededor. Muchos casilleros comparten número, y no importa:
  // igual se mide la distancia. Cada nudo se compara con los ya puestos, y así cada pareja se mira una sola vez.
  const ultimo = new Int32Array(1 << 16).fill(-1);
  const anterior = new Int32Array(calles.nudos);
  const casillero = (columna: number, fila: number) => (columna * 613 + fila) & 0xffff;
  for (let n = 0; n < calles.nudos; n++) {
    if (suyas[n].length === 0) continue;
    const columna = Math.floor(x[n] / CASI_CRUCE);
    const fila = Math.floor(y[n] / CASI_CRUCE);
    for (let c = columna - 1; c <= columna + 1; c++) {
      for (let f = fila - 1; f <= fila + 1; f++) {
        for (let m = ultimo[casillero(c, f)]; m >= 0; m = anterior[m]) {
          const lejos = Math.hypot(x[m] - x[n], y[m] - y[n]);
          if (lejos >= CASI_CRUCE) continue;
          // Si una de las dos llega hasta el otro nudo, el cruce de verdad está ahí mismo y ya se anotó.
          for (const a of suyas[n]) {
            if (suyas[m].includes(a)) continue;
            for (const b of suyas[m]) if (!suyas[n].includes(b)) anotar(a, b, n, m, lejos);
          }
        }
      }
    }
    const suyo = casillero(columna, fila);
    anterior[n] = ultimo[suyo];
    ultimo[suyo] = n;
  }
  return cruces;
}

/** Separa las esquinas de una calle en trozos lejanos entre sí, del más largo al más corto. */
function porBarrio({ calles }: Ciudad, nudos: Int32Array): number[][] {
  const trozos: number[][] = [];
  for (const n of [...new Set(nudos)].sort((p, q) => calles.x[p] - calles.x[q] || calles.y[p] - calles.y[q])) {
    const cerca = trozos.filter((t) =>
      t.some((o) => Math.abs(calles.x[o] - calles.x[n]) + Math.abs(calles.y[o] - calles.y[n]) < OTRO_BARRIO),
    );
    if (cerca.length === 0) trozos.push([n]);
    else {
      const [primero, ...demas] = cerca;
      primero.push(n);
      for (const otro of demas) {
        primero.push(...otro);
        trozos.splice(trozos.indexOf(otro), 1);
      }
    }
  }
  return trozos.sort((p, q) => q.length - p.length);
}
