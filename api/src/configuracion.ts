/** Lee las variables de entorno y se queja al arrancar, no después. Están explicadas en `.env.ejemplo`. */
import { fileURLToPath } from "node:url";

export interface Configuracion {
  puerto: number;
  direccion: string;
  baseDeDatos: string;
  claveCelulares: string;
  proxys: string[];
  archivoCiudad: string;
}

/** La base que crea `herramientas/base.sh`. */
const SOCKET_DEL_PROYECTO = fileURLToPath(new URL("../../.postgres", import.meta.url));
const CIUDAD_DEL_PROYECTO = fileURLToPath(new URL("../../web/publico/ciudad.json", import.meta.url));

export function leerConfiguracion(entorno: Record<string, string | undefined>): Configuracion {
  const claveCelulares = entorno["CLAVE_CELULARES"] ?? "";
  if (claveCelulares.length < 32) {
    throw new Error("Falta CLAVE_CELULARES (32 letras o más). Para crear una: openssl rand -hex 32");
  }
  const puerto = Number(entorno["PUERTO"] || 3000);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65_535) {
    throw new Error("PUERTO tiene que ser un número de 1 a 65535");
  }
  return {
    puerto,
    direccion: entorno["DIRECCION"] || "127.0.0.1",
    baseDeDatos:
      entorno["BASE_DE_DATOS"] || `postgresql://quetomo@/quetomo?host=${SOCKET_DEL_PROYECTO}&port=5434`,
    claveCelulares,
    proxys: (entorno["PROXYS"] ?? "").split(",").map((una) => una.trim()).filter(Boolean),
    archivoCiudad: entorno["CIUDAD"] || CIUDAD_DEL_PROYECTO,
  };
}
