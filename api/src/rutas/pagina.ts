/** La página ya armada y el archivo de la ciudad, que la página baja entero para funcionar sin conexión. */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import fastifyStatic from "@fastify/static";
import type { App, Piezas } from "../servidor.ts";

export async function rutasDePagina(app: App, { sitio, archivoCiudad, limites }: Piezas): Promise<void> {
  if (archivoCiudad) servirCiudad(app, archivoCiudad, limites.ciudadPorMinuto);
  if (sitio) await app.register(fastifyStatic, { root: sitio, dotfiles: "ignore" });
}

/**
 * El archivo pesa varios megas: se comprime una sola vez al arrancar y lleva una ETag sacada de su
 * contenido. Si el celular ya lo tiene, la respuesta es un 304 vacío. Al salir del contenido, la
 * ETag es la misma en todos los servidores.
 */
function servirCiudad(app: App, archivo: Buffer, maximoPorMinuto: number): void {
  const huella = createHash("sha256").update(archivo).digest("base64url").slice(0, 22);
  const comprimido = gzipSync(archivo);

  app.get("/ciudad.json", { config: { rateLimit: { max: maximoPorMinuto } } }, async (pedido, respuesta) => {
    const aceptaGzip = /\bgzip\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/.test(String(pedido.headers["accept-encoding"] ?? ""));
    const etag = aceptaGzip ? `"${huella}-gz"` : `"${huella}"`;
    // `no-cache` no es «no guardar»: es «guárdalo, pero pregunta si cambió antes de usarlo».
    respuesta.headers({ etag, vary: "accept-encoding", "cache-control": "no-cache" });
    if (coincide(pedido.headers["if-none-match"], etag)) return respuesta.code(304).send();

    respuesta.type("application/json; charset=utf-8");
    if (aceptaGzip) respuesta.header("content-encoding", "gzip");
    return respuesta.send(aceptaGzip ? comprimido : archivo);
  });
}

/** `if-none-match` puede traer varias etiquetas, y un proxy puede haberles puesto `W/` delante. */
function coincide(cabecera: string | undefined, etag: string): boolean {
  return (cabecera ?? "").split(",").some((una) => una.trim().replace(/^W\//, "") === etag);
}
