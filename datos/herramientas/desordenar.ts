/**
 * ¿Qué tan bien se rearman los recorridos rotos, y qué aporta cada paso?
 *
 * Se toman los recorridos que en el mapa vienen enteros y en orden, se rompen a propósito, se vuelven a armar y se mide
 * cuánto se apartan del original. Después se repite saltándose un paso por vez.
 *
 * Uso: `node --max-old-space-size=900 datos/herramientas/desordenar.ts [fila] [veces]`. Sin nada hace las ocho filas y
 * tarda unos seis minutos; la más lenta es la quinta. Hacen falta los archivos de `datos/crudos/`.
 */
import { existsSync } from "node:fs";
import { azarCon } from "../../motor/herramientas/ciudad_grande.ts";
import { crearMarco } from "../../motor/src/marco.ts";
import { alSegmento2, avanceDe } from "../src/geometria.ts";
import { leerRelaciones, leerVias, type Relacion, type Via } from "../src/osm.ts";
import { rearmar } from "../src/rearmar.ts";
import { LA_PAZ } from "../src/recetas.ts";
import { armarRecorridos, nota, NOTA_MAXIMA, viasDe } from "../src/recorridos.ts";
import { RedDeRuedas } from "../src/ruedas.ts";
import { seguir } from "../src/seguir.ts";

const [soloLaFila, veces = 5] = process.argv.slice(2).map(Number);
/** La misma semilla da siempre los mismos destrozos. Cada recorrido se rompe varias veces, porque a veces hay suerte. */
const SEMILLA = 20_261_225;
/** A más metros que esto ya es otra calle; a menos puede ser la calzada de enfrente. */
const APARTE = 40;

type Paso = "rearmar" | "seguir" | "los dos sentidos" | "descartar";
/** En todas las filas se mezcla el orden de las calles. `voltear` y `borrar` dicen a qué parte se le hace algo más. */
const FILAS: { nombre: string; voltear: number; borrar: number; sin?: Paso }[] = [
  { nombre: "Mezclar el orden", voltear: 0, borrar: 0 },
  { nombre: "Mezclar y dar vuelta la mitad", voltear: 0.5, borrar: 0 },
  { nombre: "Mezclar, dar vuelta y borrar 10 %", voltear: 0.5, borrar: 0.1 },
  { nombre: "Mezclar, dar vuelta y borrar 20 %", voltear: 0.5, borrar: 0.2 },
  { nombre: "Con 10 %, sin juntar las puntas", voltear: 0.5, borrar: 0.1, sin: "rearmar" },
  { nombre: "Con 10 %, sin pasarlo por las calles", voltear: 0.5, borrar: 0.1, sin: "seguir" },
  { nombre: "Con 10 %, sin probar los dos sentidos", voltear: 0.5, borrar: 0.1, sin: "los dos sentidos" },
  { nombre: "Con 10 %, sin descartar nada", voltear: 0.5, borrar: 0.1, sin: "descartar" },
];

const faltan = [...LA_PAZ.calles, LA_PAZ.recorridos].filter((ruta) => !existsSync(ruta));
if (faltan.length > 0) {
  console.error(`No están los archivos crudos, que no van en git. Se bajan con «npm run bajar».\nFaltan:\n  ${faltan.join("\n  ")}`);
  process.exit(1);
}

const vias = leerVias(LA_PAZ.calles);
const relaciones = leerRelaciones(LA_PAZ.recorridos).relaciones.filter((r) => r.etiquetas.route !== "aerialway");
const publicas = new Set(relaciones.flatMap((r) => viasDe(r, vias).map((v) => v.id)));
const red = new RedDeRuedas(vias, crearMarco(...LA_PAZ.marco), publicas);

/** Los sanos: una sola tira de calles que se puede andar entera sin salirse. Cada relación se arma por su lado. */
const sanos = relaciones
  .map((r) => armarRecorridos([r], vias, red).armados[0])
  .filter((a) => a !== undefined && a.pedazos === 1 && a.nota < 0.01);

/** El mismo recorrido con sus vías en cualquier orden, algunas escritas al revés y otras borradas. */
function romper(r: Relacion, voltear: number, borrar: number, azar: () => number) {
  const miembros = r.miembros.filter((m) => m.tipo === "way");
  for (let i = miembros.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [miembros[i], miembros[j]] = [miembros[j], miembros[i]];
  }
  miembros.splice(0, Math.round(borrar * miembros.length));
  const rota = { ...r, miembros };
  // Solo cambia cómo están escritas en la lista: para dónde se puede ir por cada calle lo sabe `red`.
  const suyas = viasDe(rota, vias).map((v) => (azar() < voltear ? { ...v, nudos: v.nudos.toReversed() } : v));
  return { rota, suyas: new Map(suyas.map((v) => [v.id, v])) };
}

/** Los pasos de `armarRecorridos`, menos uno. No mira si es corto o si se repasa: estos venían enteros. */
function armarSin(paso: Paso, r: Relacion, suyas: ReadonlyMap<number, Via>): number[] | null {
  const lista = viasDe(r, suyas);
  const guia = paso === "rearmar" ? lista.flatMap((v) => v.nudos.map((n) => red.numero.get(n)!)) : rearmar(lista, red)!.nudos;
  if (paso === "seguir") return guia;
  const ids = new Set(lista.map((v) => v.id));
  const guias = paso === "los dos sentidos" ? [guia] : [guia, guia.toReversed()];
  const [mejor] = guias.map((g) => seguir(g, red, ids)).filter((s) => s !== null).sort((p, q) => nota(p) - nota(q));
  return !mejor || (paso !== "descartar" && nota(mejor) > NOTA_MAXIMA) ? null : mejor.nudos;
}

const sumar = (metros: number[]) => metros.reduce((s, m) => s + m, 0);
const largos = (nudos: number[]) => nudos.slice(1).map((n, i) => red.recta(nudos[i], n));

/** De cada cuadra de un recorrido, los metros que quedan lejos del otro. Se mira cada 20. */
function aparte(uno: number[], otro: number[]): number[] {
  const tramos = otro.length - 1;
  let ultimo = 0;
  // Casi siempre está junto al mismo tramo que recién: se busca desde ahí, uno adelante y uno atrás por vez.
  const estaCerca = (x: number, y: number) => {
    for (let k = 0; k < 2 * tramos; k++) {
      const i = ultimo + (k % 2 === 0 ? k / 2 : -(k + 1) / 2);
      if (i < 0 || i >= tramos) continue;
      const [a, b] = [otro[i], otro[i + 1]];
      if (alSegmento2(x, y, red.x[a], red.y[a], red.x[b], red.y[b]) > APARTE ** 2) continue;
      ultimo = i;
      return true;
    }
    return false;
  };
  return largos(uno).map((metros, i) => {
    const [a, b] = [uno[i], uno[i + 1]];
    const pasos = Math.ceil(metros / 20);
    const lejos = Array.from({ length: pasos }, (_, k) => (k + 0.5) / pasos)
      .filter((t) => !estaCerca(red.x[a] + t * (red.x[b] - red.x[a]), red.y[a] + t * (red.y[b] - red.y[a])));
    return pasos === 0 ? 0 : (metros * lejos.length) / pasos;
  });
}

/** Si se puede ir de un nudo al siguiente: hay una calle entre los dos y no va en contra. */
function sePuede(a: number, b: number): boolean {
  for (let i = red.inicio[a]; i < red.inicio[a + 1]; i++) if (red.hacia[i] === b && !red.contraruta[i]) return true;
  return false;
}

function vaParaElMismoLado(nuevo: number[], original: number[]): boolean {
  const trazo = original.flatMap((n) => [red.x[n], red.y[n]]);
  const [desde, hasta] = [nuevo[0], nuevo.at(-1)!].map((n) => avanceDe(trazo, red.x[n], red.y[n]).avance);
  return desde < hasta;
}

const parte = (cuanto: number, total: number) => (total === 0 ? "–" : `${((100 * cuanto) / total).toFixed(1).replace(".", ",")} %`);

function medir({ nombre, voltear, borrar, sin }: (typeof FILAS)[number]): string {
  const azar = azarCon(SEMILLA);
  const cuantos = { armados: 0, iguales: 0, alReves: 0, deUnSentido: 0 };
  const metros = { nuevos: 0, deMas: 0, imposibles: 0, originales: 0, faltaEnElMedio: 0, faltanLasPuntas: 0 };
  for (const { relacion, nudos: original, otroSentido } of sanos) {
    for (let vez = 0; vez < veces; vez++) {
      const { rota, suyas } = romper(relacion, voltear, borrar, azar);
      const nuevo = sin ? armarSin(sin, rota, suyas) : armarRecorridos([rota], suyas, red).armados[0]?.nudos;
      if (!nuevo) continue;
      const deMas = sumar(aparte(nuevo, original));
      const falta = aparte(original, nuevo);
      const enElMedio = sumar(falta.slice(Math.max(0, falta.indexOf(0)), falta.lastIndexOf(0) + 1));
      // Si las calles dejan ir para los dos lados, ninguno está al revés.
      const alReves = !otroSentido && !vaParaElMismoLado(nuevo, original);
      cuantos.armados++;
      if (!otroSentido) cuantos.deUnSentido++;
      if (alReves) cuantos.alReves++;
      if (deMas + sumar(falta) === 0 && !alReves) cuantos.iguales++;
      metros.nuevos += sumar(largos(nuevo));
      metros.deMas += deMas;
      metros.imposibles += sumar(largos(nuevo).filter((_, i) => !sePuede(nuevo[i], nuevo[i + 1])));
      metros.originales += sumar(largos(original));
      metros.faltaEnElMedio += enElMedio;
      metros.faltanLasPuntas += sumar(falta) - enElMedio;
    }
  }
  return `| ${[
    nombre, `${cuantos.armados} de ${sanos.length * veces}`, cuantos.iguales, parte(metros.deMas, metros.nuevos),
    parte(metros.faltaEnElMedio, metros.originales), parte(metros.faltanLasPuntas, metros.originales),
    parte(metros.imposibles, metros.nuevos), `${cuantos.alReves} de ${cuantos.deUnSentido}`,
  ].join(" | ")} |`;
}

const kilometros = Math.round(sumar(sanos.map((s) => s.metros)) / 1000);
const cuantasVeces = veces === 1 ? "una vez" : `${veces} veces`;
console.log(`${sanos.length} recorridos enteros y en orden (${kilometros} km), cada uno roto ${cuantasVeces}.\n`);
console.log(
  "| Destrozo | Se arman | Quedan iguales | Pasan por donde no era | Les falta en el medio | Les falta en las puntas | " +
    "Por donde no se puede ir | Salen al revés |",
);
console.log("|---|---|---|---|---|---|---|---|");
FILAS.forEach((fila, i) => {
  if (!soloLaFila || soloLaFila === i + 1) console.log(medir(fila));
});
