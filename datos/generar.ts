/** Arma `web/publico/ciudad.json`. Uso: `npm run ciudad`; con `-- --detalle` dice qué se descartó y por qué. */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { empaquetar } from "../motor/src/formato.ts";
import { armarCiudad } from "./src/armar.ts";
import { LA_PAZ } from "./src/recetas.ts";

const opciones = process.argv.slice(2);
const destino = opciones.find((o) => !o.startsWith("--")) ?? new URL("../web/publico/ciudad.json", import.meta.url).pathname;
const { ciudad, informe } = armarCiudad(LA_PAZ);
const texto = JSON.stringify(empaquetar(ciudad));
writeFileSync(destino, texto);

const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
const pasadas = ciudad.recorridos.reduce((s, r) => s + r.paradas.length, 0);
console.log(`${destino}: ${kb(Buffer.byteLength(texto))}, ${kb(gzipSync(texto).length)} comprimido`);
console.log(`${ciudad.calles.nudos} esquinas, ${ciudad.calles.cuadras} cuadras, ${ciudad.lugares.length} lugares`);
console.log(
  `${informe.lineas} líneas, ${ciudad.recorridos.length} recorridos, ${informe.kilometros} km, ` +
    `${ciudad.paradas.size} paradas, ${pasadas} pasadas`,
);
console.log(
  `De ${informe.relaciones} relaciones: ${informe.pedazosJuntados} venían en pedazos, ${informe.estabanAlReves} al revés, ` +
    `${informe.descartados.length} se descartaron, ${informe.soloUnSentido.length} líneas con un solo sentido`,
);
if (opciones.includes("--detalle")) {
  for (const d of informe.descartados) console.log(`  ${d.id} ${d.nombre}: ${d.motivo}`);
}
