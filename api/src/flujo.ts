/**
 * Las conexiones abiertas de `GET /api/bloqueos/flujo` (Server-Sent Events).
 *
 * Es HTTP común: una respuesta que no termina y a la que se le agregan líneas. El navegador la lee
 * con `EventSource` y se reconecta solo.
 */
import type { OutgoingHttpHeaders, ServerResponse } from "node:http";
import { ErrorDeApi } from "./errores.ts";
import type { BloqueoAvisado } from "./bloqueos.ts";
import type { Cambio } from "./vigia.ts";

export interface LimitesDeFlujo {
  porIp: number;
  total: number;
}

/** Si a un celular con mala señal se le juntan tantos bytes sin recibir, se lo desconecta. */
const PENDIENTE_MAXIMO = 256 * 1024;

export class Flujo {
  #limites: LimitesDeFlujo;
  #abiertas = new Set<ServerResponse>();
  /** Cuántas tiene cada IP ahora. Vive en memoria y se borra al desconectarse. */
  #porIp = new Map<string, number>();
  #cerrado = false;

  constructor(limites: LimitesDeFlujo) {
    this.#limites = limites;
  }

  get cuantas(): number {
    return this.#abiertas.size;
  }

  /** Falla si ya hay demasiadas conexiones. Se llama antes de empezar a responder. */
  revisarCupo(ip: string): void {
    if (this.#cerrado || this.#abiertas.size >= this.#limites.total) {
      throw new ErrorDeApi(503, "flujo-lleno", "Hay demasiada gente conectada. Prueba en un momento.");
    }
    if ((this.#porIp.get(ip) ?? 0) >= this.#limites.porIp) {
      throw new ErrorDeApi(429, "muchas-conexiones", "Hay demasiadas conexiones abiertas desde tu red.");
    }
  }

  /** `foto` es `null` si ahora no hay base; en ese caso llegará apenas vuelva. */
  abrir(
    ip: string,
    respuesta: ServerResponse,
    cabeceras: OutgoingHttpHeaders,
    foto: BloqueoAvisado[] | null,
  ): void {
    // Si ya se fue, su «close» ya pasó y nadie la sacaría de la cuenta.
    if (respuesta.destroyed) return;
    this.#abiertas.add(respuesta);
    this.#porIp.set(ip, (this.#porIp.get(ip) ?? 0) + 1);
    respuesta.once("close", () => {
      this.#abiertas.delete(respuesta);
      const quedan = this.#porIp.get(ip)! - 1;
      if (quedan > 0) this.#porIp.set(ip, quedan);
      else this.#porIp.delete(ip);
    });

    respuesta.writeHead(200, {
      ...cabeceras,
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      // Al terminar el flujo no queda nada más que pedir por esta conexión.
      connection: "close",
      // Para que nginx no junte los avisos antes de mandarlos.
      "x-accel-buffering": "no",
    });
    // Si el servidor se reinicia, que no vuelvan todos en el mismo segundo.
    respuesta.write(`retry: ${2_000 + Math.floor(Math.random() * 4_000)}\n\n`);
    if (foto) respuesta.write(comoTexto({ tipo: "foto", bloqueos: foto }));
  }

  mandar(cambio: Cambio): void {
    this.#escribirATodas(comoTexto(cambio));
  }

  /** Una línea que el navegador ignora: mantiene viva la conexión y descubre las que ya se cortaron. */
  latido(): void {
    this.#escribirATodas(": latido\n\n");
  }

  cerrar(): void {
    this.#cerrado = true;
    for (const respuesta of this.#abiertas) respuesta.end();
  }

  #escribirATodas(texto: string): void {
    for (const respuesta of this.#abiertas) {
      if (respuesta.writableLength > PENDIENTE_MAXIMO) respuesta.destroy();
      else respuesta.write(texto);
    }
  }
}

function comoTexto(cambio: Cambio): string {
  const datos =
    cambio.tipo === "foto"
      ? { bloqueos: cambio.bloqueos }
      : cambio.tipo === "cambio"
        ? cambio.bloqueo
        : { id: cambio.id };
  return `event: ${cambio.tipo}\ndata: ${JSON.stringify(datos)}\n\n`;
}
