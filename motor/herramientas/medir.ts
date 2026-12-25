/**
 * Cuánto tarda el motor. Uso: node motor/herramientas/medir.ts [ciudad.json] [consultas]
 * Sin archivo se mide con una ciudad inventada, más grande y con más combinaciones que la de verdad.
 *
 * Mide lo que siente quien usa la página: preparar la ciudad, la primera consulta (sin pasos
 * calculados) y, con todo ya caliente, consultas al azar y un dedo que arrastra el destino.
 */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { abrirCiudad } from "../src/formato.ts";
import { buscar, planear, preparar } from "../src/planear.ts";
import type { Consulta, Punto } from "../src/tipos.ts";
import { armarCiudadGrande, azarCon, puntoAlAzar } from "./ciudad_grande.ts";

const argumentos = process.argv.slice(2);
const archivo = argumentos.find((a) => a.endsWith(".json"));
const cuantas = Number(argumentos.find((a) => a !== archivo) ?? 300);
const ciudad = archivo ? abrirCiudad(JSON.parse(readFileSync(archivo, "utf8"))) : armarCiudadGrande();
const azar = azarCon(7);

function tarda(hacer: () => void): number {
  const antes = performance.now();
  hacer();
  return performance.now() - antes;
}

function resumir(nombre: string, tiempos: number[]): void {
  const orden = tiempos.toSorted((p, q) => p - q);
  const en = (parte: number) => orden[Math.floor(parte * (orden.length - 1))].toFixed(1).padStart(7);
  console.log(`${nombre.padEnd(34)} mediana ${en(0.5)} ms   p95 ${en(0.95)} ms   máximo ${en(1)} ms`);
}

const { calles, recorridos } = ciudad;
let red!: ReturnType<typeof preparar>["red"];
const preparacion = tarda(() => (red = preparar(ciudad).red));
console.log(
  `${calles.nudos} nudos, ${calles.cuadras} cuadras, ${recorridos.length} recorridos, ` +
    `${red.parada.length} pasadas por ${red.paradas} paradas`,
);
console.log(`Preparar la ciudad: ${preparacion.toFixed(0)} ms`);

/** En la ciudad de verdad, un punto a 800 metros o menos de alguna parada. */
function punto(): Punto {
  if (!archivo) return puntoAlAzar(azar);
  const nudo = red.nudoDeParada[Math.floor(azar() * red.paradas)];
  const [lejos, rumbo] = [800 * Math.sqrt(azar()), 2 * Math.PI * azar()];
  return {
    x: Math.round(calles.x[nudo] + lejos * Math.cos(rumbo)),
    y: Math.round(calles.y[nudo] + lejos * Math.sin(rumbo)),
  };
}

const consultas: Consulta[] = Array.from({ length: cuantas }, () => ({ desde: punto(), hasta: punto() }));
console.log(`Primera consulta: ${tarda(() => planear(ciudad, consultas[0])).toFixed(0)} ms`);
resumir("Las 20 siguientes, sin pasos", consultas.slice(1, 21).map((c) => tarda(() => planear(ciudad, c))));

const { pasos } = preparar(ciudad);
const todos = tarda(() => {
  for (let p = 0; p < red.paradas; p++) pasos.preparar(p, 1);
});
console.log(`Los pasos que faltaban: ${todos.toFixed(0)} ms`);

resumir("Al azar", consultas.map((c) => tarda(() => planear(ciudad, c))));
const conTodo: Consulta[] = consultas.map((c) => ({
  ...c, momento: { minutos: 480, dia: 0 }, bloqueos: Array.from({ length: 10 }, () => ({ ...punto(), radio: 150 })),
}));
resumir("Al azar, con horario y 10 bloqueos", conTodo.map((c) => tarda(() => planear(ciudad, c))));
// El dedo va en línea recta entre dos puntos cualesquiera, con el origen quieto.
const [{ desde, hasta: p }, { hasta: q }] = consultas;
const arrastre = Array.from({ length: cuantas }, (_, i) => ({
  desde,
  hasta: {
    x: Math.round(p.x + ((q.x - p.x) * i) / cuantas),
    y: Math.round(p.y + ((q.y - p.y) * i) / cuantas),
  },
}));
resumir("Arrastrando el destino", arrastre.map((c) => tarda(() => planear(ciudad, c))));

const planes = consultas.map((c) => buscar(ciudad, c)!.planes.length).toSorted((p, q) => p - q);
const viajes = consultas.map((c) => planear(ciudad, c).length);
console.log(
  `Viajes en el frente: mediana ${planes[planes.length >> 1]}, máximo ${planes.at(-1)}. ` +
    `Ofrecidos: ${(viajes.reduce((s, v) => s + v, 0) / viajes.length).toFixed(1)} en promedio, ` +
    `${viajes.filter((v) => v === 0).length} consultas sin viaje`,
);
