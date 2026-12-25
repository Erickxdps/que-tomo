/**
 * Quién vota, sin saber quién es.
 *
 * La página inventa un número al azar la primera vez y lo manda en la cabecera `x-celular`. Aquí
 * se convierte de inmediato en un resumen con clave (HMAC) y es lo único que se guarda. La clave
 * no está en la base: con una copia de la base sola no se puede saber si un número votó.
 */
import { createHmac } from "node:crypto";
import { Type } from "@fastify/type-provider-typebox";

export const CabeceraDeCelular = Type.Object({
  "x-celular": Type.String({
    pattern: "^[0-9a-f]{32}$",
    description: "32 cifras hexadecimales al azar, siempre las mismas en este celular",
  }),
});

export function resumirCelular(clave: string, numero: string): Buffer {
  return createHmac("sha256", clave).update(numero).digest();
}
