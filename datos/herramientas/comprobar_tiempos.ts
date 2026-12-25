/**
 * Compara los tiempos calculados con viajes que alguien midió y publicó. Las fuentes están en `docs/FUENTES.md`.
 * Con `--escribir` guarda la tabla que muestra la página en «Los datos».
 */
import { readFileSync, writeFileSync } from "node:fs";
import { abrirCiudad } from "../../motor/src/formato.ts";
import type { Ciudad, Modo, Recorrido } from "../../motor/src/tipos.ts";

const archivo = new URL("../../web/publico/ciudad.json", import.meta.url);
const tabla = new URL("../../web/src/datos/comparaciones.json", import.meta.url);
const ciudad = abrirCiudad(JSON.parse(readFileSync(archivo, "utf8")));

/** Línea, lugares donde se sube y se baja, y los minutos publicados: poco tráfico y hora pico. */
const VIAJES: [linea: string, sube: string, baja: string, menos: number, mas: number, cuando: string][] = [
  ["minibus-54", "Ceja", "Pérez Velasco", 20, 20, "ANF, 2014"],
  ["minibus-731", "Ventilla", "Ceja", 45, 45, "Página Siete, 2021"],
  ["pumakatari-chasquipampa", "Camacho", "Chasquipampa", 66, 67, "La Razón, 2014"],
  ["pumakatari-achumani", "San Pedro", "San Miguel", 55, 55, "Página Siete, 2019, en hora pico"],
  ["minibus-922", "Plaza Isabel La Católica", "Cota Cota", 30, 40, "un blog, 2014"],
  ["minibus-212", "Aeropuerto", "Obelisco", 40, 60, "dos guías de viaje, 2026"],
];

function masCerca(r: Recorrido, x: number, y: number): { i: number; metros: number } {
  let mejor = { i: 0, metros: Infinity };
  r.paradas.forEach((n, i) => {
    const metros = Math.hypot(ciudad.calles.x[n] - x, ciudad.calles.y[n] - y);
    if (metros < mejor.metros) mejor = { i, metros };
  });
  return mejor;
}

const lugar = (c: Ciudad, nombre: string) => {
  const l = c.lugares.find((x) => x.nombre === nombre);
  if (!l) throw new Error(`No está ${nombre}`);
  return l;
};

const comparaciones: { sube: string; baja: string; calculado: number; publicado: string; fuente: string }[] = [];
for (const [linea, sube, baja, menos, mas, cuando] of VIAJES) {
  const candidatos = ciudad.recorridos
    .filter((r) => r.linea === linea)
    .map((r) => {
      const a = masCerca(r, lugar(ciudad, sube).x, lugar(ciudad, sube).y);
      const b = masCerca(r, lugar(ciudad, baja).x, lugar(ciudad, baja).y);
      return { a, b, minutos: (r.llegada[b.i] - r.llegada[a.i]) / 60, lejos: a.metros + b.metros };
    })
    .filter((c) => c.b.i > c.a.i)
    .sort((p, q) => p.lejos - q.lejos);
  const [mejor] = candidatos;
  const publicado = menos === mas ? `${menos}` : `${menos} a ${mas}`;
  if (!mejor) console.log(`${linea}: ${sube} → ${baja}: no hay ese sentido en el mapa (publicado ${publicado})`);
  else {
    comparaciones.push({ sube, baja, calculado: Math.round(mejor.minutos), publicado, fuente: cuando });
    console.log(
      `${linea}: ${sube} → ${baja}: ${Math.round(mejor.minutos)} min calculados, ${publicado} publicados (${cuando}); ` +
        `las paradas quedan a ${Math.round(mejor.a.metros)} y ${Math.round(mejor.b.metros)} m`,
    );
  }
}

if (process.argv.includes("--escribir")) writeFileSync(tabla, `${JSON.stringify(comparaciones, null, 2)}\n`);

const MEDIDAS: Partial<Record<Modo, number>> = { minibus: 9.7, micro: 7.5, pumakatari: 10.1, trufi: 10.8 };
for (const modo of ["pumakatari", "micro", "minibus", "trufi"] as const) {
  let metros = 0;
  let segundos = 0;
  for (const r of ciudad.recorridos.filter((x) => x.modo === modo)) {
    for (let i = 2; i < r.trazo.length; i += 2) metros += Math.hypot(r.trazo[i] - r.trazo[i - 2], r.trazo[i + 1] - r.trazo[i - 1]);
    segundos += r.llegada.at(-1)!;
  }
  console.log(
    `${modo}: ${((metros / segundos) * 3.6).toFixed(1)} km/h en marcha; la vuelta completa medida en 2025, con la espera en la terminal, da ${MEDIDAS[modo]}`,
  );
}
