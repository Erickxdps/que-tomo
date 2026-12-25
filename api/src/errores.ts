/**
 * Todos los errores salen con la misma forma: `{ error: { codigo, mensaje } }`.
 * El código es para los programas y no cambia; el mensaje es para la persona.
 */
import { STATUS_CODES } from "node:http";
import type { Socket } from "node:net";
import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { esFallaDeConexion } from "./base.ts";

export class ErrorDeApi extends Error {
  estado: number;
  codigo: string;

  constructor(estado: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
  }
}

export function muchosPedidos(espera: number): ErrorDeApi {
  const segundos = Math.ceil(espera / 1000);
  const cuanto = segundos <= 60 ? `${segundos} segundos` : `${Math.ceil(segundos / 60)} minutos`;
  return new ErrorDeApi(429, "muchos-pedidos", `Demasiados pedidos seguidos. Espera ${cuanto}.`);
}

/** Errores que detecta Fastify antes de llegar a una ruta. */
const POR_ESTADO: Record<number, [codigo: string, mensaje: string]> = {
  400: ["pedido-invalido", "El pedido está mal escrito."],
  413: ["muy-grande", "El pedido es demasiado grande."],
  414: ["muy-largo", "La dirección es demasiado larga."],
  415: ["tipo-no-aceptado", "El cuerpo tiene que ser JSON (content-type: application/json)."],
  408: ["muy-lento", "El pedido tardó demasiado en llegar."],
  431: ["cabeceras-muy-grandes", "Las cabeceras del pedido son demasiado grandes."],
};

function traducir(error: unknown): ErrorDeApi {
  if (error instanceof ErrorDeApi) return error;
  if (esFallaDeConexion(error)) {
    return new ErrorDeApi(503, "sin-base", "La base de datos no responde. Prueba de nuevo en un momento.");
  }
  const { validation, statusCode } = error as Partial<FastifyError>;
  if (validation?.[0]) return new ErrorDeApi(400, "dato-invalido", explicar(validation[0]));
  if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
    const [codigo, mensaje] = POR_ESTADO[statusCode] ?? POR_ESTADO[400]!;
    return new ErrorDeApi(statusCode, codigo, mensaje);
  }
  return new ErrorDeApi(500, "error-interno", "Algo falló de nuestro lado. Prueba de nuevo en un momento.");
}

type Falla = NonNullable<FastifyError["validation"]>[number];

/** Pasa a palabras una falla del validador. La descripción de cada dato está en su esquema. */
function explicar(falla: Falla): string {
  const { params, instancePath, keyword } = falla;
  if (keyword === "required") return `Falta «${params["missingProperty"]}».`;
  if (keyword === "additionalProperties") {
    return `No conocemos el dato «${String(params["additionalProperty"]).slice(0, 40)}».`;
  }
  const dato = instancePath.split("/")[1];
  const { description } = (falla as Falla & { parentSchema?: { description?: string } }).parentSchema ?? {};
  if (!dato) return "Falta el cuerpo del pedido o no es un objeto JSON.";
  return `«${dato}» no sirve.${description ? ` Tiene que ser: ${description}.` : ""}`;
}

export function responderError(error: unknown, pedido: FastifyRequest, respuesta: FastifyReply): void {
  const { estado, codigo, message: mensaje } = traducir(error);
  // Los errores de quien pide no se registran: su texto puede llevar una posición. Tampoco si el celular se quedó sin
  // señal mientras mandaba: ahí no falló el servidor.
  if (estado >= 500 && !pedido.raw.readableAborted) pedido.log.error({ err: error }, "el pedido falló");
  respuesta.code(estado).send({ error: { codigo, mensaje } });
}

/** Lo que llegó ni siquiera se entiende como HTTP: no hay pedido ni respuesta, solo la conexión. */
export function responderErrorDeConexion(error: Error & { code?: string }, conexion: Socket): void {
  if (error.code === "ECONNRESET" || !conexion.writable) {
    conexion.destroy();
    return;
  }
  const estado =
    error.code === "HPE_HEADER_OVERFLOW" ? 431 : error.code === "ERR_HTTP_REQUEST_TIMEOUT" ? 408 : 400;
  const [codigo, mensaje] = POR_ESTADO[estado]!;
  const cuerpo = JSON.stringify({ error: { codigo, mensaje } });
  conexion.end(
    `HTTP/1.1 ${estado} ${STATUS_CODES[estado]}\r\n` +
      "content-type: application/json; charset=utf-8\r\n" +
      `content-length: ${Buffer.byteLength(cuerpo)}\r\n` +
      `connection: close\r\n\r\n${cuerpo}`,
  );
}
