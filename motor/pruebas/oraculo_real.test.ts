/**
 * Motor contra oráculo en pedazos de la ciudad de verdad. El oráculo prueba todas las combinaciones, así
 * que no puede con La Paz entera: se corta una ventana del mapa, se dejan unas pocas líneas de las que pasan
 * por ahí y unas pocas de sus paradas. Las calles, las pendientes, los trazos, las zonas y los pasajes son los reales.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { abrirCiudad, vecinos } from "../src/formato.ts";
import { puntosDeCuadra } from "../src/enganchar.ts";
import { planear } from "../src/planear.ts";
import type { Ciudad, Consulta, Punto, Recorrido } from "../src/tipos.ts";
import { Azar } from "./ciudad_chica.ts";
import { calentar, enOrden, preguntarAlMotor } from "./comparar.ts";
import { preguntarAlOraculo } from "./oraculo.ts";
import { verificarViaje } from "./verificar.ts";

const ARCHIVO = new URL("../../web/publico/ciudad.json", import.meta.url);
const MITAD = 1200;
/** Con `RECORTES=100 node --test …` se revisa más a fondo, en unos minutos. */
const RECORTES = Number(process.env.RECORTES ?? 10);

/** Lo que queda de la ciudad en una ventana alrededor de un punto; `null` si pasan menos de tres líneas. */
function recortar(ciudad: Ciudad, centro: Punto, azar: Azar): Ciudad | null {
  const { calles } = ciudad;
  const adentro = (n: number) =>
    Math.abs(calles.x[n] - centro.x) <= MITAD && Math.abs(calles.y[n] - centro.y) <= MITAD;

  // De cada línea, el pedazo seguido más largo que está en la ventana, con cinco paradas como mucho.
  const pedazos = ciudad.recorridos.flatMap((r): Recorrido[] => {
    let mejor: [number, number] = [0, 0];
    for (let i = 0, desde = 0; i <= r.paradas.length; i++) {
      if (i < r.paradas.length && adentro(r.paradas[i])) continue;
      if (i - desde > mejor[1] - mejor[0]) mejor = [desde, i];
      desde = i + 1;
    }
    const todas = Array.from({ length: mejor[1] - mejor[0] }, (_, i) => mejor[0] + i);
    if (todas.length < 2) return [];
    while (todas.length > 5) todas.splice(azar.entero(1, todas.length - 2), 1);
    const [i0, i1] = [r.enTrazo[todas[0]], r.enTrazo[todas.at(-1)!]];
    return [{
      ...r,
      paradas: Int32Array.from(todas, (j) => r.paradas[j]),
      llegada: Int32Array.from(todas, (j) => r.llegada[j] - r.llegada[todas[0]]),
      zona: Uint8Array.from(todas, (j) => r.zona[j]),
      enTrazo: Int32Array.from(todas, (j) => r.enTrazo[j] - i0),
      trazo: r.trazo.slice(2 * i0, 2 * i1 + 2),
    }];
  });
  while (pedazos.length > 5) pedazos.splice(azar.entero(0, pedazos.length - 1), 1);
  if (pedazos.length < 3) return null;

  const conParada = pedazos.flatMap((r) => [...r.paradas]);
  const cuadras = Array.from({ length: calles.cuadras }, (_, c) => c)
    .filter((c) => adentro(calles.a[c]) && adentro(calles.b[c]));
  const nudos = [...new Set([...conParada, ...cuadras.flatMap((c) => [calles.a[c], calles.b[c]])])].sort((p, q) => p - q);
  const nuevo = new Map(nudos.map((n, i) => [n, i]));
  const de = (origen: ArrayLike<number>) => cuadras.map((c) => origen[c]);
  const altura = Int16Array.from(nudos, (n) => calles.altura[n]);
  const a = Int32Array.from(de(calles.a), (n) => nuevo.get(n)!);
  const b = Int32Array.from(de(calles.b), (n) => nuevo.get(n)!);
  const metros = Uint16Array.from(de(calles.metros));
  const clase = Uint8Array.from(de(calles.clase));
  const medios = cuadras.map((c) => puntosDeCuadra(calles, c).slice(2, -2));
  const trazoInicio = new Int32Array(cuadras.length + 1);
  medios.forEach((m, c) => (trazoInicio[c + 1] = trazoInicio[c] + m.length));
  return {
    ...ciudad,
    calles: {
      nudos: nudos.length, cuadras: cuadras.length, a, b, metros, clase, altura, trazoInicio,
      x: Int32Array.from(nudos, (n) => calles.x[n]), y: Int32Array.from(nudos, (n) => calles.y[n]),
      trazo: Int32Array.from(medios.flat()), nombre: Uint16Array.from(de(calles.nombre)), nombres: calles.nombres,
      ...vecinos(nudos.length, a, b, metros, clase, altura),
    },
    recorridos: pedazos.map((r) => ({ ...r, paradas: r.paradas.map((n) => nuevo.get(n)!) })),
  };
}

test("en pedazos de la ciudad de verdad, el frente también es el del oráculo", { skip: !existsSync(ARCHIVO) && "falta ciudad.json" }, () => {
  const ciudad = abrirCiudad(JSON.parse(readFileSync(ARCHIVO, "utf8")));
  const { calles, recorridos } = ciudad;
  const azar = new Azar(2026);
  let recortes = 0;
  let viajes = 0;
  for (let intento = 0; recortes < RECORTES && intento < 20 * RECORTES; intento++) {
    const nudo = azar.uno([...azar.uno(recorridos).paradas]);
    const centro = { x: calles.x[nudo], y: calles.y[nudo] };
    const pedazo = recortar(ciudad, centro, azar);
    if (!pedazo) continue;
    recortes++;
    if (azar.pasa(0.7)) calentar(pedazo);
    const punto = (): Punto => ({ x: centro.x + azar.entero(-MITAD, MITAD), y: centro.y + azar.entero(-MITAD, MITAD) });
    const junto = (n: number): Punto =>
      ({ x: pedazo.calles.x[n] + azar.entero(-150, 150), y: pedazo.calles.y[n] + azar.entero(-150, 150) });
    for (let i = 0; i < 3; i++) {
      // Entre dos puntos cualquiera casi siempre conviene caminar: para que haya con qué comparar, dos de cada tres
      // consultas van de una punta a la otra de una línea.
      const { paradas } = azar.uno(pedazo.recorridos);
      const consulta: Consulta =
        i < 2 ? { desde: junto(paradas[0]), hasta: junto(paradas.at(-1)!) } : { desde: punto(), hasta: punto() };
      if (i > 0) consulta.bloqueos = [{ ...punto(), radio: 150 }];
      if (i > 1) consulta.momento = { minutos: azar.entero(300, 1380), dia: azar.uno([0, 1, 2, 3]) };
      const cual = `alrededor de ${JSON.stringify(centro)}: ${JSON.stringify(consulta)}`;
      const oraculo = preguntarAlOraculo(pedazo, consulta);
      assert.deepEqual(enOrden(preguntarAlMotor(pedazo, consulta, { holgura: 0, conTope: false })), enOrden(oraculo), cual);
      for (const viaje of planear(pedazo, consulta)) verificarViaje(pedazo, consulta, viaje);
      viajes += oraculo.filter((o) => o.vehiculos > 0).length;
    }
  }
  assert.ok(recortes === RECORTES && viajes > RECORTES, `${recortes} recortes, ${viajes} viajes en vehículo`);
});
