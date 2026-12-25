/**
 * Qué se anota en los registros. Se decide aquí para que nunca aparezca de dónde a dónde va
 * alguien: ni la dirección pedida (lleva la consulta), ni la IP, ni las cabeceras.
 */
import type { FastifyInstance, FastifyServerOptions } from "fastify";

export interface OpcionesDeRegistro {
  nivel: "info" | "warn" | "error";
  /** Para las pruebas. Si falta, sale por la salida estándar. */
  destino?: { write(linea: string): void };
}

export function opcionesDeRegistro(opciones: OpcionesDeRegistro | undefined): NonNullable<FastifyServerOptions["logger"]> {
  if (!opciones) return false;
  return {
    level: opciones.nivel,
    serializers: { err: resumirError },
    ...(opciones.destino && { stream: opciones.destino }),
  };
}

/** De un error de PostgreSQL se dejan fuera `detail` y `where`: traen los valores de la fila. */
function resumirError(error: Error & { code?: unknown }): { type: string; message: string; stack: string; code?: unknown } {
  return {
    type: error.name,
    message: error.message,
    stack: error.stack ?? "",
    ...(error.code !== undefined && { code: error.code }),
  };
}

/** Una línea por pedido, con la ruta como está escrita en el código: `/api/bloqueos/:id/votos`. */
export function registrarPedidos(app: FastifyInstance): void {
  app.addHook("onResponse", async (pedido, respuesta) => {
    pedido.log.info(
      {
        metodo: pedido.method,
        ruta: pedido.routeOptions.url ?? "(ninguna)",
        estado: respuesta.statusCode,
        ms: Math.round(respuesta.elapsedTime),
      },
      "pedido",
    );
  });
}
