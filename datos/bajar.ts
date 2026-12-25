/**
 * Baja los archivos crudos a `datos/crudos/`: calles, recorridos, lugares y límites de OpenStreetMap, y alturas SRTM.
 * Son 70 MB y no van en git. Uso: `npm run bajar`. Lo que ya está no se vuelve a bajar.
 *
 * Overpass es un servidor gratuito que comparte mucha gente: se pide de a uno, con pausas, y si está ocupado se
 * espera. La ciudad va en seis cuadros porque entera no alcanza a responder.
 */
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as esperar } from "node:timers/promises";
import { LA_PAZ } from "./src/recetas.ts";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const ALTURAS = "https://s3.amazonaws.com/elevation-tiles-prod/skadi/S17/S17W069.hgt.gz";
const PAUSA = 6_000;
const INTENTOS = 4;

const [sur, oeste, norte, este] = LA_PAZ.marco;
const caja = LA_PAZ.marco.join();
/** Los recorridos se buscan en una caja más grande: algunos empiezan fuera del mapa. */
const cajaDeRecorridos = [sur - 0.02, oeste - 0.09, norte + 0.04, este + 0.02].map((n) => n.toFixed(2)).join();

const NO_SON_CALLES = "proposed|construction|raceway|corridor|elevator|platform|bus_stop|rest_area|services|abandoned|razed";
const conNombre = (...filtros: string[]) => `(${filtros.map((f) => `nwr["name"]${f}(${caja});`).join("")});out center tags;`;

const CONSULTAS: Record<string, string> = {
  recorridos: `relation["type"="route"]["route"~"^(bus|minibus|share_taxi|aerialway)$"](${cajaDeRecorridos});out body geom;`,
  lugares_1: conNombre('["amenity"]', '["healthcare"]', '["public_transport"="station"]', '["aerialway"="station"]', '["place"]'),
  lugares_2: conNombre(
    '["tourism"]', '["leisure"]', '["shop"~"^(mall|supermarket|department_store|marketplace)$"]', '["office"]', '["historic"]',
    '["aeroway"~"^(aerodrome|terminal)$"]', '["building"]',
  ),
  paradas: `(${[
    'node["highway"="bus_stop"]', 'node["public_transport"]', 'node["aerialway"="station"]', 'way["aerialway"="station"]',
    'way["public_transport"="station"]', 'way["aerialway"~"gondola|cable_car"]',
  ].map((f) => `${f}(${caja});`).join("")});out center tags;`,
  // El Alto y los dos macrodistritos del sur de La Paz: con esto se sabe qué pasaje se cobra.
  limites: "relation(id:4499832,10012642,10012641);out geom;",
};
for (const fila of [0, 1]) {
  for (const columna of [0, 1, 2]) {
    const cuadro = [
      sur + (fila * (norte - sur)) / 2, oeste + (columna * (este - oeste)) / 3,
      sur + ((fila + 1) * (norte - sur)) / 2, oeste + ((columna + 1) * (este - oeste)) / 3,
    ].map((n) => n.toFixed(3)).join();
    CONSULTAS[`calles_${fila}${columna}`] = `way["highway"]["highway"!~"^(${NO_SON_CALLES})$"](${cuadro});out body geom;`;
  }
}

const carpeta = new URL("crudos/", import.meta.url).pathname;
mkdirSync(carpeta, { recursive: true });

/** Escribe con otro nombre y lo cambia al final: un archivo a medias nunca queda como bueno. */
function guardar(nombre: string, contenido: string | Buffer): void {
  writeFileSync(`${carpeta}${nombre}.parte`, contenido);
  renameSync(`${carpeta}${nombre}.parte`, carpeta + nombre);
  console.log(`${nombre}: ${Math.round(contenido.length / 1024)} KB`);
}

async function pedirAOverpass(consulta: string): Promise<string> {
  for (let intento = 1; ; intento++) {
    const respuesta = await fetch(OVERPASS, {
      method: "POST",
      headers: { "user-agent": "transit-coverage-check/0.1" },
      body: new URLSearchParams({ data: `[out:json][timeout:90][maxsize:400000000];${consulta}` }),
    });
    const texto = await respuesta.text();
    if (respuesta.ok) {
      // Si se queda sin tiempo responde 200 con lo que alcanzó y una nota.
      const { elements, remark } = JSON.parse(texto) as { elements: unknown[]; remark?: string };
      if (elements.length > 0 && !remark) return texto;
      if (intento === INTENTOS) throw new Error(`Overpass respondió incompleto: ${remark ?? "sin elementos"}`);
    } else if (![429, 502, 503, 504].includes(respuesta.status) || intento === INTENTOS) {
      throw new Error(`Overpass respondió ${respuesta.status}`);
    }
    await esperar(30_000 * intento);
  }
}

const pedidos = process.argv.slice(2);
for (const [nombre, consulta] of Object.entries(CONSULTAS)) {
  const archivo = `${nombre}.json`;
  if ((pedidos.length > 0 && !pedidos.includes(nombre)) || existsSync(carpeta + archivo)) continue;
  guardar(archivo, await pedirAOverpass(consulta));
  await esperar(PAUSA);
}
const alturas = ALTURAS.split("/").at(-1)!;
if ((pedidos.length === 0 || pedidos.includes("alturas")) && !existsSync(carpeta + alturas)) {
  const respuesta = await fetch(ALTURAS);
  if (!respuesta.ok) throw new Error(`Las alturas respondieron ${respuesta.status}`);
  guardar(alturas, Buffer.from(await respuesta.arrayBuffer()));
}
