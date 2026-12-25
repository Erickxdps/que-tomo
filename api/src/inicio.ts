/** Punto de entrada: `npm run inicio -w api`. Abre todo, atiende y, al recibir SIGTERM, cierra en orden. */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { abrirCiudad, planear, preparar } from "@que-tomo/motor";
import { abrirBase, migrar } from "./base.ts";
import { leerConfiguracion } from "./configuracion.ts";
import { crearServidor } from "./servidor.ts";

const SITIO = fileURLToPath(new URL("../../web/sitio", import.meta.url));

/** Lo que se espera a que terminen los pedidos en curso. Docker corta a la fuerza a los 10 segundos. */
const PACIENCIA_AL_CERRAR = 8_000;

const configuracion = leerConfiguracion(process.env);
const archivoCiudad = await readFile(configuracion.archivoCiudad);
const ciudad = abrirCiudad(JSON.parse(archivoCiudad.toString("utf8")));
// Se hace ahora para que no lo pague el primero que pida un viaje.
preparar(ciudad);

const bd = abrirBase(configuracion.baseDeDatos);
const nuevas = await migrar(bd);

const app = await crearServidor({
  bd,
  ciudad,
  planear,
  archivoCiudad,
  sitio: existsSync(SITIO) ? SITIO : undefined,
  claveCelulares: configuracion.claveCelulares,
  proxys: configuracion.proxys,
  registro: { nivel: "info" },
});
if (nuevas.length > 0) app.log.info({ migraciones: nuevas }, "base al día");
await app.listen({ port: configuracion.puerto, host: configuracion.direccion });

let cerrando = false;
async function cerrar(senal: string): Promise<void> {
  if (cerrando) return;
  cerrando = true;
  app.log.info({ senal }, "cerrando");
  setTimeout(() => {
    app.log.error("algo no terminó a tiempo; se corta");
    process.exit(1);
  }, PACIENCIA_AL_CERRAR).unref();
  await app.close();
  await bd.end();
}
process.on("SIGTERM", (senal) => void cerrar(senal));
process.on("SIGINT", (senal) => void cerrar(senal));
