/** De los archivos crudos de OpenStreetMap a la `Ciudad` que usa el motor. */
import { aGrados, crearMarco } from "../../motor/src/marco.ts";
import type { Ciudad, Lugar, Marco, Modo, Punto, Recorrido, Relieve } from "../../motor/src/tipos.ts";
import { Alturas } from "./alturas.ts";
import { armarRed, type Red } from "./calles.ts";
import { armarCamino, enAvance, type Camino } from "./camino.ts";
import { Conector } from "./conectar.ts";
import { largoDe, simplificar } from "./geometria.ts";
import { sumarHitos, ubicarHitos, type FilaDeHito, type Hito } from "./hitos.ts";
import { armarLetrero, type Letrero } from "./letrero.ts";
import { armarLugares } from "./lugares.ts";
import { nombreDeEsquina } from "./nombres.ts";
import { leerRelaciones, leerSitios, leerVias } from "./osm.ts";
import { aMediaCuadra, aproximadasEn, elegirEsquinas, oficialesEn, paradasDelPumaKatari } from "./paradas.ts";
import { recortar } from "./recortar.ts";
import { armarRecorridos, viasDe, type Descartado, type RecorridoArmado } from "./recorridos.ts";
import { compactar } from "./red.ts";
import { RedDeRuedas } from "./ruedas.ts";
import { armarTarifas, cadaCuanto, horarioDe, leerServicio, lineaOficial, nombreOficial } from "./servicio.ts";
import { armarTeleferico, type LineaDeCable } from "./teleferico.ts";
import { SEGUNDOS_POR_PARADA } from "./tiempos.ts";
import { leerZonas } from "./zonas.ts";

export interface Receta {
  nombre: string;
  /** Sur, oeste, norte, este. */
  marco: [number, number, number, number];
  calles: string[];
  recorridos: string;
  sitios: string[];
  limites: string;
  alturas: { archivo: string; sur: number; oeste: number };
  servicio: string;
  hitos: FilaDeHito[];
}

export interface Informe {
  relaciones: number;
  descartados: Descartado[];
  lineas: number;
  soloUnSentido: string[];
  estabanAlReves: number;
  pedazosJuntados: number;
  kilometros: number;
}

/** Un lugar donde se sube y se baja, antes de tener número en la red compacta. */
interface Parada {
  /** Nudo de OpenStreetMap, o uno propio (negativo). */
  nudo: number;
  /** Metros y segundos desde la salida. */
  avance: number;
  segundos: number;
  x: number;
  y: number;
}

/** Hasta dónde se dibuja una curva con líneas rectas sin que se note. */
const TOLERANCIA = 3;
const PASO_DEL_RELIEVE = 75;
const NOMBRE_DEL_MODO: Record<Modo, string> = {
  teleferico: "Línea", pumakatari: "PumaKatari", micro: "Micro", minibus: "Minibús", trufi: "Trufi",
};

export function armarCiudad(receta: Receta): { ciudad: Ciudad; informe: Informe } {
  const marco = crearMarco(...receta.marco);
  const vias = leerVias(receta.calles);
  const { fecha, relaciones } = leerRelaciones(receta.recorridos);
  const sitios = leerSitios(receta.sitios);
  const servicio = leerServicio(receta.servicio);
  const alturas = Alturas.leer(receta.alturas.archivo, receta.alturas.sur, receta.alturas.oeste);
  const altura = (x: number, y: number) => {
    const g = aGrados(marco, { x, y });
    return alturas.en(g.lat, g.lon);
  };
  const zonaDe = leerZonas(receta.limites, marco);

  // Lo que va por la calle.
  const deRuedas = relaciones.filter((r) => r.etiquetas.route !== "aerialway");
  const publicas = new Set(deRuedas.flatMap((r) => viasDe(r, vias).map((v) => v.id)));
  const ruedas = new RedDeRuedas(vias, marco, publicas);
  const { armados, descartados } = armarRecorridos(deRuedas, vias, ruedas);
  const caminos = armados.map((a) => armarCamino(a.nudos, a.modo, ruedas, vias, altura));

  // Las esquinas donde se sube a los que paran donde sea. La red se arma dos veces: la primera para saber qué es
  // esquina; la segunda, sin borrar las elegidas.
  const valor = valorDeEsquina(armarRed(vias.values(), marco, publicas));
  const conEsquinas = [...armados.keys()].filter((i) => armados[i].modo !== "pumakatari");
  const esquinas = elegirEsquinas(conEsquinas.map((i) => caminos[i]), valor);
  const oficiales = paradasDelPumaKatari(sitios, marco);
  const delPuma = new Map(
    [...armados.keys()].filter((i) => armados[i].modo === "pumakatari").map((i) => {
      const suyas = oficialesEn(caminos[i], oficiales);
      return [i, { suyas, aproximadas: aproximadasEn(caminos[i], suyas.map((p) => p.avance), valor) }];
    }),
  );
  const fijos = new Set([
    ...conEsquinas.flatMap((i, k) => esquinas[k].map((n) => caminos[i].nudos[n])),
    ...[...delPuma].flatMap(([i, { aproximadas }]) => aproximadas.map((n) => caminos[i].nudos[n])),
  ]);
  const red = armarRed(vias.values(), marco, publicas, fijos);
  const conector = new Conector(red);
  const nombres = new Map<number, string>();

  const paradasDe: Parada[][] = armados.map(() => []);
  const enEsquina = (c: Camino, n: number): Parada => {
    const [x, y] = [c.trazo[2 * n], c.trazo[2 * n + 1]];
    const nudo = red.nudos.has(c.nudos[n]) ? c.nudos[n] : enLaCalle(conector, x, y);
    return { nudo, avance: c.avance[n], segundos: c.segundos[n], x, y };
  };
  conEsquinas.forEach((i, k) => {
    const enMedio = aMediaCuadra(caminos[i], esquinas[k]).flatMap((metros) => enElMedio(conector, red, caminos[i], metros) ?? []);
    paradasDe[i] = [...esquinas[k].map((n) => enEsquina(caminos[i], n)), ...enMedio].sort((p, q) => p.avance - q.avance);
  });
  /** Donde para un minibús o donde el mapa pone una parada: ahí no hay nada que confirmar. */
  const seguras = new Set(paradasDe.flat().map((p) => p.nudo));

  const nudoOficial = new Map<string, number>();
  const porConfirmar = new Set<number>();
  for (const [i, { suyas, aproximadas }] of delPuma) {
    const c = caminos[i];
    const paradas = suyas.map(({ parada, avance, x, y }): Parada => {
      let nudo = nudoOficial.get(parada.id);
      if (nudo === undefined) {
        nudo = enLaCalle(conector, x, y);
        nudoOficial.set(parada.id, nudo);
        seguras.add(nudo);
        if (parada.nombre && !nombres.has(nudo)) nombres.set(nudo, parada.nombre);
      }
      return { nudo, avance, segundos: enAvance(c, avance, c.segundos), x, y };
    });
    for (const n of aproximadas) {
      const parada = enEsquina(c, n);
      porConfirmar.add(parada.nudo);
      paradas.push(parada);
    }
    paradas.sort((p, q) => p.avance - q.avance);
    paradasDe[i] = paradas.map((p, orden) => ({ ...p, segundos: p.segundos + orden * SEGUNDOS_POR_PARADA }));
  }

  // El teleférico: cada estación es un nudo propio, unido a la calle y a las otras líneas de la misma estación.
  const cables = armarTeleferico(relaciones.filter((r) => r.etiquetas.route === "aerialway"), sitios, marco);
  const andenes = ponerEstaciones(cables, conector, red, nombres);

  const usados = new Set([...paradasDe.flat().map((p) => p.nudo), ...andenes.flat()]);
  recortar(red, usados, (n) => altura(red.nudos.get(n)!.x, red.nudos.get(n)!.y));
  const { calles, numero } = compactar(red, (_, x, y) => altura(x, y));

  const delMapa = armarLugares(sitios, marco);
  const hitos = ubicarHitos(delMapa, receta.hitos);
  const lugares = sumarHitos(delMapa, hitos);
  const zonas = delMapa.filter((l) => l.tipo === "Zona" || l.tipo === "Plaza");
  const letreros = caminos.map((c, i) =>
    armarLetrero(c, hitos, zonas, paradasDe[i].map((p) => p.avance), [armados[i].desde, armados[i].hasta]),
  );
  nombrarEsquinas(red, usados, hitos, zonas, nombres);
  for (const n of porConfirmar) if (!seguras.has(n)) nombres.set(n, `${nombres.get(n)} (parada por confirmar)`);

  const recorridos: Recorrido[] = [];
  cables.forEach((cable, k) => recorridos.push(...delCable(cable, andenes[k], numero, servicio)));
  armados.forEach((a, i) => {
    const paradas = sinRepetirSeguidas(paradasDe[i]);
    if (paradas.length < 2) {
      descartados.push({ id: a.relacion.id, nombre: a.relacion.etiquetas.name ?? a.numero, motivo: "no se encontraron sus paradas" });
      return;
    }
    const { trazo, enTrazo } = trazoConParadas(caminos[i], paradas);
    const zona = Uint8Array.from(paradas, (p) => (a.modo === "pumakatari" ? 0 : zonaDe(p)));
    recorridos.push({
      id: `r${a.relacion.id}${recorridos.some((r) => r.id === `r${a.relacion.id}`) ? "v" : ""}`,
      linea: a.linea,
      modo: a.modo,
      ...nombreYLetrero(a, letreros[i], paradas, nombres),
      color: a.modo === "pumakatari" ? colorDe(a.relacion.etiquetas.colour) : "",
      tarifa: a.modo,
      cada: cadaCuanto(servicio, a.modo),
      horario: horarioDe(servicio, a.modo, a.relacion.etiquetas),
      paradas: Int32Array.from(paradas, (p) => numero.get(p.nudo)!),
      llegada: Int32Array.from(paradas, (p) => Math.round(p.segundos - paradas[0].segundos)),
      zona,
      trazo,
      enTrazo,
    });
  });
  recorridos.sort((a, b) => a.linea.localeCompare(b.linea, "es", { numeric: true }) || a.id.localeCompare(b.id));

  const porLinea = Map.groupBy(recorridos, (r) => r.linea);
  // De una relación pueden salir dos recorridos, la ida y la vuelta: en el informe cuenta una vez.
  const relacionesCon = (cumple: (a: RecorridoArmado) => boolean) =>
    new Set(armados.filter(cumple).map((a) => a.relacion.id)).size;
  const ciudad: Ciudad = {
    nombre: receta.nombre,
    fecha: fecha.slice(0, 10),
    marco,
    calles,
    recorridos,
    paradas: new Map([...usados].filter((n) => numero.has(n)).map((n) => [numero.get(n)!, nombres.get(n) ?? ""])),
    tarifas: new Map(armarTarifas(servicio).map((t) => [t.id, t])),
    lugares,
    relieve: armarRelieve(marco, altura),
  };
  return {
    ciudad,
    informe: {
      relaciones: relaciones.length,
      descartados,
      lineas: porLinea.size,
      soloUnSentido: [...porLinea].filter(([, rs]) => rs.length === 1).map(([linea]) => linea),
      estabanAlReves: relacionesCon((a) => a.estabaAlReves),
      pedazosJuntados: relacionesCon((a) => a.pedazos > 1),
      kilometros: Math.round(recorridos.reduce((s, r) => s + largoDe(r.trazo), 0) / 1000),
    },
  };
}

/** Lo más cercano por donde se pueda caminar. */
function enLaCalle(conector: Conector, x: number, y: number): number {
  const nudo = conector.enLaCuadra(x, y, 150);
  if (nudo === null) throw new Error(`No hay una calle para caminar cerca de (${x}, ${y})`);
  return nudo;
}

/** Más lejos que esto del dibujo ya no se entiende por dónde pasa. */
const LEJOS_DEL_DIBUJO = 45;

/** Una parada a media cuadra; `null` si ahí no hay por dónde llegar a pie. */
export function enElMedio(conector: Conector, red: Red, camino: Camino, metros: number): Parada | null {
  const [x, y] = puntoEn(camino, metros);
  const [masX, masY] = puntoEn(camino, metros + 20);
  const largo = Math.hypot(masX - x, masY - y) || 1;
  const [dx, dy] = [(masX - x) / largo, (masY - y) / largo];
  const nudo = conector.dondeEsperar(x, y, dx, dy);
  if (nudo === null) return null;
  // Puede quedar en una esquina que está un poco antes o un poco después.
  const p = red.nudos.get(nudo)!;
  const avance = metros + (p.x - x) * dx + (p.y - y) * dy;
  const [px, py] = puntoEn(camino, avance);
  if (Math.hypot(p.x - px, p.y - py) > LEJOS_DEL_DIBUJO) return null;
  return { nudo, avance, segundos: enAvance(camino, avance, camino.segundos), x: px, y: py };
}

/** Una esquina vale más si se cruzan dos calles con nombre y si la que cruza es importante: así la nombra la gente. */
export function valorDeEsquina(red: Red): (nudo: number) => number {
  const esquinas = new Map<number, { salidas: number; nombres: Set<string>; clases: number[] }>();
  for (const c of red.cuadras) {
    for (const n of [c.a, c.b]) {
      let e = esquinas.get(n);
      if (!e) esquinas.set(n, (e = { salidas: 0, nombres: new Set(), clases: [] }));
      e.salidas++;
      if (c.nombre) e.nombres.add(c.nombre);
      e.clases.push(c.clase);
    }
  }
  return (nudo) => {
    const e = esquinas.get(nudo);
    if (!e || e.salidas < 3) return 0;
    const segunda = e.clases.sort((a, b) => a - b)[2];
    return 1 + (e.nombres.size > 1 ? 4 : 0) + Math.max(0, 5 - segunda);
  };
}

const PASILLO_MAXIMO = 260;

function ponerEstaciones(
  cables: LineaDeCable[], conector: Conector, red: Red, nombres: Map<number, string>,
): number[][] {
  const porNombre = new Map<string, number[]>();
  const andenes = cables.map((cable) =>
    cable.estaciones.map((e) => {
      const calle = enLaCalle(conector, e.x, e.y);
      const anden = conector.agregar(e.x, e.y);
      conector.unir(anden, calle);
      const nombre = nombreOficial(e.nombre);
      nombres.set(anden, nombre);
      porNombre.set(nombre, [...(porNombre.get(nombre) ?? []), anden]);
      return anden;
    }),
  );
  for (const mismos of porNombre.values()) {
    for (let i = 0; i < mismos.length; i++) {
      for (let j = i + 1; j < mismos.length; j++) {
        const p = red.nudos.get(mismos[i])!;
        const q = red.nudos.get(mismos[j])!;
        if (Math.hypot(p.x - q.x, p.y - q.y) <= PASILLO_MAXIMO) conector.unir(mismos[i], mismos[j]);
      }
    }
  }
  return andenes;
}

function delCable(
  cable: LineaDeCable, andenes: number[], numero: Map<number, number>, servicio: ReturnType<typeof leerServicio>,
): Recorrido[] {
  const { color, segundos } = lineaOficial(servicio, cable.etiqueta, cable.estaciones.map((e) => e.nombre));
  const uno = (vuelta: boolean): Recorrido => {
    const estaciones = vuelta ? cable.estaciones.toReversed() : cable.estaciones;
    const largo = largoDe(cable.trazo);
    const puntos: number[] = [];
    for (let i = 0; i < cable.trazo.length; i += 2) {
      if (vuelta) puntos.unshift(cable.trazo[i], cable.trazo[i + 1]);
      else puntos.push(cable.trazo[i], cable.trazo[i + 1]);
    }
    const tiempos = vuelta ? segundos.toReversed() : segundos;
    let llegada = 0;
    const paradas: Parada[] = estaciones.map((e, i) => {
      if (i > 0) llegada += tiempos[i - 1];
      const nudo = (vuelta ? andenes.toReversed() : andenes)[i];
      return { nudo, avance: vuelta ? largo - e.avance : e.avance, segundos: llegada, x: e.x, y: e.y };
    });
    const { trazo, enTrazo } = trazoConParadas({ trazo: puntos, avance: avances(puntos) }, paradas);
    const nombres = estaciones.map((e) => nombreOficial(e.nombre));
    return {
      id: `r${cable.relacion}${vuelta ? "v" : ""}`,
      linea: `teleferico-${cable.etiqueta.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()}`,
      modo: "teleferico",
      nombre: `Línea ${cable.etiqueta}`,
      desde: nombres[0],
      hasta: nombres.at(-1)!,
      por: nombres.slice(1, -1),
      color,
      tarifa: "teleferico",
      cada: cadaCuanto(servicio, "teleferico"),
      horario: horarioDe(servicio, "teleferico", {}),
      paradas: Int32Array.from(paradas, (p) => numero.get(p.nudo)!),
      llegada: Int32Array.from(paradas, (p) => p.segundos),
      zona: new Uint8Array(paradas.length),
      trazo,
      enTrazo,
    };
  };
  return [uno(false), uno(true)];
}

function avances(trazo: number[]): Float64Array {
  const salida = new Float64Array(trazo.length / 2);
  for (let i = 1; i < salida.length; i++) {
    salida[i] = salida[i - 1] + Math.hypot(trazo[2 * i] - trazo[2 * i - 2], trazo[2 * i + 1] - trazo[2 * i - 1]);
  }
  return salida;
}

/** El dibujo del recorrido entre su primera y su última parada, con un punto justo en cada una. */
function trazoConParadas(
  camino: Pick<Camino, "trazo" | "avance">, paradas: Parada[],
): { trazo: Int32Array; enTrazo: Int32Array } {
  const trazo: number[] = [];
  const enTrazo: number[] = [];
  let i = 0;
  const { avance } = camino;
  paradas.forEach((p, k) => {
    const enElCamino = puntoEn(camino, p.avance);
    if (k > 0) {
      const tramo = puntoEn(camino, paradas[k - 1].avance);
      while (i < avance.length && avance[i] <= paradas[k - 1].avance) i++;
      for (; i < avance.length && avance[i] < p.avance; i++) tramo.push(camino.trazo[2 * i], camino.trazo[2 * i + 1]);
      tramo.push(...enElCamino);
      trazo.push(...simplificar(tramo, TOLERANCIA).slice(2));
    } else {
      trazo.push(...enElCamino);
    }
    enTrazo.push(trazo.length / 2 - 1);
  });
  return { trazo: Int32Array.from(trazo), enTrazo: Int32Array.from(enTrazo) };
}

function puntoEn({ trazo, avance }: Pick<Camino, "trazo" | "avance">, metros: number): number[] {
  let i = 1;
  while (i < avance.length - 1 && avance[i] < metros) i++;
  const largo = avance[i] - avance[i - 1];
  const t = largo === 0 ? 0 : Math.min(1, Math.max(0, (metros - avance[i - 1]) / largo));
  return [0, 1].map((e) => Math.round(trazo[2 * i - 2 + e] + t * (trazo[2 * i + e] - trazo[2 * i - 2 + e])));
}

function sinRepetirSeguidas(paradas: Parada[]): Parada[] {
  return paradas.filter((p, i) => i === 0 || p.nudo !== paradas[i - 1].nudo);
}

/**
 * «Av. Camacho y Loayza». Donde hay una sola calle con nombre se agrega algo conocido que esté cerca y, si no hay, se
 * dice por la esquina de al lado: «Av. 6 de Marzo» sola no alcanza para encontrar una parada.
 */
export function nombrarEsquinas(
  red: Red, usados: ReadonlySet<number>, hitos: Hito[], zonas: Lugar[], nombres: Map<number, string>,
): void {
  const callesEn = new Map<number, Set<string>>();
  // Primero las más importantes: por ellas empieza el nombre.
  for (const { a, b, nombre } of red.cuadras.toSorted((p, q) => p.clase - q.clase)) {
    for (const n of [a, b]) {
      const suyas = callesEn.get(n) ?? new Set();
      callesEn.set(n, nombre === "" ? suyas : suyas.add(nombre));
    }
  }
  const esquinas = [...callesEn].filter(([, calles]) => calles.size > 1).map(([n, calles]) => ({ ...red.nudos.get(n)!, calles }));
  const nombrar = ([una = "", ...otras]: Set<string>, p: Punto): string => {
    if (otras.length > 0) return nombreDeEsquina(una, otras);
    const hito = masCerca(hitos, p, 300);
    const esquina = una && !hito ? masCerca(esquinas.filter((e) => e.calles.has(una)), p, 130) : undefined;
    if (esquina) return nombreDeEsquina(una, [...esquina.calles].filter((c) => c !== una));
    const lugar = hito ?? masCerca(zonas, p, una ? 300 : 900);
    if (una === "") return lugar ? `Cerca de ${lugar.nombre}` : "";
    return lugar ? `${nombreDeEsquina(una, [])} (${lugar.nombre})` : nombreDeEsquina(una, []);
  };
  for (const [n, calles] of callesEn) if (usados.has(n) && !nombres.has(n)) nombres.set(n, nombrar(calles, red.nudos.get(n)!));
}

function masCerca<T extends Punto>(lista: T[], p: Punto, radio: number): T | undefined {
  const lejos = (q: Punto) => Math.hypot(q.x - p.x, q.y - p.y);
  let mejor: T | undefined;
  for (const uno of lista) if (lejos(uno) < (mejor ? lejos(mejor) : radio)) mejor = uno;
  return mejor;
}

function nombreYLetrero(
  a: RecorridoArmado, letrero: Letrero, paradas: Parada[], nombres: Map<number, string>,
): Pick<Recorrido, "nombre" | "desde" | "hasta" | "por"> {
  const ruta = (a.relacion.etiquetas.ref ?? "").replace(/^puma\s*katari-?/i, "");
  return {
    nombre: `${NOMBRE_DEL_MODO[a.modo]} ${a.modo === "pumakatari" ? ruta : a.numero}`,
    desde: letrero.desde || nombres.get(paradas[0].nudo) || a.desde,
    hasta: letrero.hasta || nombres.get(paradas.at(-1)!.nudo) || a.hasta,
    por: letrero.por,
  };
}

function colorDe(etiqueta: string | undefined): string {
  return /^#[0-9a-f]{6}$/i.test(etiqueta ?? "") ? etiqueta!.toUpperCase() : "";
}

function armarRelieve(marco: Marco, altura: (x: number, y: number) => number): Relieve {
  const paso = PASO_DEL_RELIEVE;
  const columnas = Math.ceil(marco.ancho / paso) + 1;
  const filas = Math.ceil(marco.alto / paso) + 1;
  const alturas = new Int16Array(columnas * filas);
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) alturas[f * columnas + c] = Math.round(altura(c * paso, f * paso));
  }
  return { paso, columnas, filas, alturas };
}
