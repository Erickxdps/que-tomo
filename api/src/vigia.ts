/**
 * Mantiene en memoria los bloqueos vigentes y avisa cuando cambian.
 *
 * Usa una conexión propia con `LISTEN bloqueos`: el disparador de la tabla de votos manda un
 * `NOTIFY` en cada cambio y PostgreSQL se lo pasa a todos los servidores. Al recibirlo se vuelve a
 * leer la lista entera (son pocos) y se compara con la que había. Así, un aviso perdido o repetido
 * no deja la lista mal: la siguiente lectura la corrige.
 *
 * Se vuelve a leer en tres casos: cuando llega un aviso, cuando vence el próximo bloqueo (eso no
 * cambia ninguna tabla, así que nadie manda un aviso) y en cada latido, por si acaso.
 */
import type { FastifyBaseLogger } from "fastify";
import type { Pool, PoolClient } from "pg";
import { leerVigentes } from "./bloqueos.ts";
import type { BloqueoAvisado } from "./bloqueos.ts";

export type Cambio =
  /** La lista completa: reemplaza lo que se sabía. */
  | { tipo: "foto"; bloqueos: BloqueoAvisado[] }
  /** Uno nuevo o uno que ya estaba, con otros votos. */
  | { tipo: "cambio"; bloqueo: BloqueoAvisado }
  /** Uno que se levantó o venció. */
  | { tipo: "fuera"; id: number };

export interface OpcionesDeVigia {
  bd: Pool;
  registro: FastifyBaseLogger;
  alCambiar: (cambio: Cambio) => void;
  /** Milisegundos hasta el primer intento de reconexión; después se duplica. */
  primeraEspera?: number;
}

const ESPERA_MAXIMA = 30_000;

/** Margen para que, al sonar el reloj, el bloqueo ya esté vencido también para la base. */
const MARGEN_DE_VENCIMIENTO = 50;

/** Si el reloj de este servidor va adelantado, evita preguntarle a la base sin parar. */
const ESPERA_MINIMA_DE_VENCIMIENTO = 1_000;

export class Vigia {
  #opciones: OpcionesDeVigia;
  #espera: number;
  /** `null` mientras no hay conexión: la lista puede estar vieja y no se le muestra a nadie. */
  #vigentes: Map<number, BloqueoAvisado> | null = null;
  #cliente: PoolClient | null = null;
  #reconexion: NodeJS.Timeout | undefined;
  #vencimiento: NodeJS.Timeout | undefined;
  #leyendo = false;
  #leerOtraVez = false;
  #cerrado = false;

  constructor(opciones: OpcionesDeVigia) {
    this.#opciones = opciones;
    this.#espera = opciones.primeraEspera ?? 1_000;
  }

  /** Los bloqueos vigentes, o `null` si ahora no se puede saber. */
  foto(): BloqueoAvisado[] | null {
    return this.#vigentes && [...this.#vigentes.values()];
  }

  /** Nunca falla: si la base no responde, sigue intentando por su cuenta. */
  async conectar(): Promise<void> {
    let cliente: PoolClient | null = null;
    try {
      cliente = await this.#opciones.bd.connect();
      if (this.#cerrado) return cliente.release();
      const propio = cliente;
      this.#cliente = propio;
      propio.on("error", (error: Error) => this.#perder(propio, error));
      propio.on("end", () => this.#perder(propio, new Error("la base cerró la conexión")));
      propio.on("notification", () => void this.revisar());
      // Primero escuchar y después leer: al revés se perdería un cambio que ocurra en el medio.
      await propio.query("listen bloqueos");
      await this.revisar();
    } catch (error) {
      this.#perder(cliente, error);
    }
  }

  /** Vuelve a leer los bloqueos y avisa las diferencias. Si ya se está leyendo, lee una vez más al terminar. */
  async revisar(): Promise<void> {
    this.#leerOtraVez = true;
    const cliente = this.#cliente;
    if (this.#leyendo || !cliente) return;
    this.#leyendo = true;
    try {
      while (this.#leerOtraVez) {
        this.#leerOtraVez = false;
        const bloqueos = await leerVigentes(cliente);
        // Mientras se leía, la conexión pudo perderse.
        if (this.#cliente !== cliente) return;
        this.#actualizar(bloqueos);
      }
    } catch (error) {
      this.#perder(cliente, error);
    } finally {
      if (this.#cliente === cliente) this.#leyendo = false;
    }
  }

  cerrar(): void {
    this.#cerrado = true;
    clearTimeout(this.#reconexion);
    this.#soltar();
  }

  #actualizar(bloqueos: BloqueoAvisado[]): void {
    const { alCambiar, primeraEspera } = this.#opciones;
    const antes = this.#vigentes;
    this.#vigentes = new Map(bloqueos.map((bloqueo) => [bloqueo.id, bloqueo]));
    this.#espera = primeraEspera ?? 1_000;
    this.#programarVencimiento(bloqueos);
    if (antes) for (const cambio of comparar(antes, this.#vigentes)) alCambiar(cambio);
    else alCambiar({ tipo: "foto", bloqueos });
  }

  #programarVencimiento(bloqueos: BloqueoAvisado[]): void {
    clearTimeout(this.#vencimiento);
    if (bloqueos.length === 0) return;
    const proximo = Math.min(...bloqueos.map(({ vence }) => Date.parse(vence)));
    const falta = proximo - Date.now() + MARGEN_DE_VENCIMIENTO;
    this.#vencimiento = setTimeout(
      () => void this.revisar(),
      Math.max(falta, ESPERA_MINIMA_DE_VENCIMIENTO),
    );
  }

  /** La conexión falló: se suelta y se programa otra. Puede llamarse varias veces por la misma falla. */
  #perder(cliente: PoolClient | null, error: unknown): void {
    if (this.#cerrado || cliente !== this.#cliente) return;
    this.#soltar();
    this.#opciones.registro.warn({ err: error, espera: this.#espera }, "sin avisos de la base; se reintenta");
    this.#reconexion = setTimeout(() => void this.conectar(), this.#espera);
    this.#espera = Math.min(this.#espera * 2, ESPERA_MAXIMA);
  }

  #soltar(): void {
    clearTimeout(this.#vencimiento);
    this.#vigentes = null;
    this.#leyendo = false;
    const cliente = this.#cliente;
    this.#cliente = null;
    // `true`: se cierra. Si volviera al grupo, seguiría recibiendo avisos.
    cliente?.release(true);
  }
}

/** Qué cambió entre dos lecturas. */
export function comparar(
  antes: ReadonlyMap<number, BloqueoAvisado>,
  ahora: ReadonlyMap<number, BloqueoAvisado>,
): Cambio[] {
  const cambios: Cambio[] = [];
  for (const id of antes.keys()) {
    if (!ahora.has(id)) cambios.push({ tipo: "fuera", id });
  }
  for (const [id, bloqueo] of ahora) {
    const anterior = antes.get(id);
    if (!anterior || !sonIguales(anterior, bloqueo)) cambios.push({ tipo: "cambio", bloqueo });
  }
  return cambios;
}

/** Solo se mira lo que puede cambiar en un bloqueo que ya existe. */
function sonIguales(a: BloqueoAvisado, b: BloqueoAvisado): boolean {
  return (
    a.estado === b.estado && a.aFavor === b.aFavor && a.enContra === b.enContra && a.vence === b.vence
  );
}
