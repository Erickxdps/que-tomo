/** Lo que comparten las pruebas: una base limpia por archivo, una ciudad de mentira y un oyente de avisos. */
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import type { Pool } from "pg";
import { abrirBase } from "../src/base.ts";
import type { Ciudad, Consulta, Marco, Recorrido, Viaje } from "../src/motor.ts";
import { aGrados } from "../src/motor.ts";
import { crearServidor } from "../src/servidor.ts";
import type { App, Opciones } from "../src/servidor.ts";

const SOCKET = fileURLToPath(new URL("../../.postgres", import.meta.url));

/** Una base de PostgreSQL donde se puedan crear otras. */
const ADMINISTRACION =
  process.env["BASE_DE_PRUEBAS"] ?? `postgresql://quetomo@/postgres?host=${SOCKET}&port=5434`;

export interface BaseDePrueba {
  direccion: string;
  /** Otra conexión a la misma base, como si fuera otro servidor. Se cierra sola al final. */
  abrir(): Pool;
  borrar(): Promise<void>;
}

/**
 * Crea una base vacía. Si no hay PostgreSQL devuelve el motivo, para saltarse las pruebas diciéndolo. Con
 * `BASE_DE_PRUEBAS` puesta falla: quien la puso espera que se prueben.
 */
export async function crearBase(): Promise<BaseDePrueba | string> {
  const administracion = abrirBase(ADMINISTRACION, 1);
  const nombre = `prueba_${randomBytes(6).toString("hex")}`;
  try {
    await administracion.query(`create database ${nombre}`);
  } catch (error) {
    await administracion.end();
    if (process.env["BASE_DE_PRUEBAS"]) throw error;
    return `no hay PostgreSQL para probar (${(error as Error).message}); se crea con api/herramientas/base.sh`;
  }
  // Lo que va entre la última barra del comienzo y el signo de pregunta es el nombre de la base.
  const direccion = ADMINISTRACION.replace(/^(\w+:\/\/[^/]*\/)[^?]*/, `$1${nombre}`);
  const abiertas: Pool[] = [];
  return {
    direccion,
    abrir() {
      const bd = abrirBase(direccion, 4);
      abiertas.push(bd);
      return bd;
    },
    async borrar() {
      // Si una prueba falló dejando una conexión tomada, `end` no termina nunca: se espera un poco y
      // la base se borra igual, a la fuerza.
      const cerradas = Promise.all(abiertas.map((bd) => bd.end()));
      await Promise.race([cerradas, setTimeout(2_000, undefined, { ref: false })]);
      await administracion.query(`drop database ${nombre} with (force)`);
      await administracion.end();
    },
  };
}

/** Una carpeta que se borra sola al terminar el archivo de pruebas. */
export function carpetaTemporal(): string {
  const carpeta = mkdtempSync(join(tmpdir(), "que-tomo-"));
  process.on("exit", () => rmSync(carpeta, { recursive: true, force: true }));
  return carpeta;
}

// --- Ciudad de mentira ---

export const MARCO: Marco = {
  lat0: -16.6,
  lon0: -68.25,
  metrosPorLat: 111_195,
  metrosPorLon: 106_560,
  ancho: 20_000,
  alto: 15_000,
};

/** Grados de un punto dado en metros. */
export function en(x: number, y: number): { lat: number; lon: number } {
  return aGrados(MARCO, { x, y });
}

export function texto(x: number, y: number): string {
  const { lat, lon } = en(x, y);
  return `${lat.toFixed(7)},${lon.toFixed(7)}`;
}

function recorrido(datos: Partial<Recorrido> & Pick<Recorrido, "id" | "linea" | "desde" | "hasta">): Recorrido {
  return {
    modo: "minibus",
    nombre: "204",
    por: ["El Prado"],
    color: "#336699",
    tarifa: "minibus",
    cada: 300,
    horario: [[330, 1380], [360, 1320], null, [420, 1260]],
    paradas: Int32Array.of(0, 1, 2),
    llegada: Int32Array.of(0, 60, 130),
    // Entre una parada y otra hay un punto que solo dibuja la curva.
    trazo: Int32Array.of(1000, 1000, 1500, 1100, 2000, 1000, 2500, 1100, 3000, 1000),
    enTrazo: Int32Array.of(0, 2, 4),
    zona: Uint8Array.of(0, 0, 0),
    ...datos,
  };
}

export const CIUDAD: Ciudad = {
  nombre: "Ciudad de mentira",
  fecha: "2026-12-01",
  marco: MARCO,
  calles: {
    nudos: 3,
    x: Int32Array.of(1000, 2000, 3000),
    y: Int32Array.of(1000, 1000, 1000),
    altura: Int16Array.of(3600, 3610, 3620),
    inicio: Int32Array.of(0, 1, 3, 4),
    vecino: Int32Array.of(1, 0, 2, 1),
    ida: Uint16Array.of(800, 780, 800, 780),
    cuadra: Int32Array.of(0, 0, 1, 1),
    cuadras: 2,
    a: Int32Array.of(0, 1),
    b: Int32Array.of(1, 2),
    metros: Uint16Array.of(1000, 1000),
    clase: Uint8Array.of(4, 4),
    nombre: Uint16Array.of(1, 2),
    trazoInicio: Int32Array.of(0, 0, 0),
    trazo: new Int32Array(),
    nombres: ["", "Avenida Arce", "Calle Goitia"],
  },
  recorridos: [
    recorrido({ id: "r1", linea: "minibus-204", desde: "San Pedro", hasta: "Villa Fátima" }),
    recorrido({ id: "r2", linea: "minibus-204", desde: "Villa Fátima", hasta: "San Pedro" }),
    recorrido({ id: "r3", linea: "teleferico-roja", modo: "teleferico", tarifa: "por-zonas", nombre: "Línea Roja", desde: "Central", hasta: "16 de Julio", zona: Uint8Array.of(0, 1, 1) }),
  ],
  paradas: new Map([[0, "Plaza San Pedro"], [1, "El Prado"]]),
  tarifas: new Map([
    ["minibus", { id: "minibus", nombre: "Minibús", centavos: 240 }],
    ["por-zonas", { id: "por-zonas", nombre: "Por zonas", centavos: 200, zonas: [[200, 350], [350, 300]] }],
  ]),
  lugares: [
    { nombre: "Plaza Murillo", tipo: "Plaza", x: 5000, y: 5000, peso: 95 },
    { nombre: "Obrero", tipo: "Hospital", x: 5100, y: 5200, peso: 50 },
    { nombre: "Calle Murillo", tipo: "Calle", x: 5200, y: 5000, peso: 90 },
    { nombre: "Murillo", tipo: "Barrio", x: 5300, y: 5000, peso: 1 },
    { nombre: "Museo Ñusta Áurea", tipo: "Museo", x: 5400, y: 5000, peso: 10 },
    { nombre: "Murillo Alto", tipo: "Barrio", x: 5500, y: 5000, peso: 5 },
  ],
  relieve: { paso: 10_000, columnas: 2, filas: 2, alturas: Int16Array.of(3600, 3600, 3600, 3600) },
};

export const VIAJE: Viaje = {
  razones: ["mas-rapido"],
  segundos: 700,
  minimo: 500,
  maximo: 1000,
  centavos: 240,
  aPie: 100,
  sube: 5,
  vehiculos: 1,
  tramos: [
    { tipo: "a-pie", segundos: 100, metros: 120, sube: 5, baja: 2, calles: ["Calle Murillo"], trazo: Int32Array.of(900, 1000, 1000, 1000) },
    { tipo: "en-vehiculo", recorrido: 0, subeEn: 1, bajaEn: 2, espera: 150, segundos: 70, metros: 1020, centavos: 240, tambien: [2] },
  ],
};

// --- Servidor ---

export const CLAVE = "clave-de-prueba-de-mas-de-32-letras";

export function servidorDePrueba(bd: Pool, opciones: Partial<Opciones> = {}): Promise<App> {
  return crearServidor({ bd, ciudad: CIUDAD, planear: () => [VIAJE], claveCelulares: CLAVE, ...opciones });
}

/** Un `planear` que anota lo que le piden. */
export function planearAnotando(): { planear: Opciones["planear"]; consultas: Consulta[] } {
  const consultas: Consulta[] = [];
  return {
    consultas,
    planear: (_ciudad, consulta) => {
      consultas.push(consulta);
      return [VIAJE];
    },
  };
}

export function celularNuevo(): string {
  return randomBytes(16).toString("hex");
}

/** Cada celular sale a internet por su propia red, salvo que la prueba diga otra cosa. */
const ipDe = (celular: string) => `10.${[0, 2, 4].map((i) => parseInt(celular.slice(i, i + 2), 16)).join(".")}`;

export function avisar(
  app: App, x: number, y: number, celular = celularNuevo(), { tipo = "bloqueo", ip = ipDe(celular) } = {},
) {
  return app.inject({
    method: "POST",
    url: "/api/bloqueos",
    remoteAddress: ip,
    headers: { "x-celular": celular },
    payload: { tipo, ...en(x, y) },
  });
}

export function votar(app: App, id: number, sigue: boolean, celular = celularNuevo(), ip = ipDe(celular)) {
  return app.inject({
    method: "POST",
    url: `/api/bloqueos/${id}/votos`,
    remoteAddress: ip,
    headers: { "x-celular": celular },
    payload: { sigue },
  });
}

// --- Avisos al instante ---

export interface Evento {
  tipo: string;
  datos: any;
}

/** Escucha el flujo de avisos como lo haría el navegador. */
export class Oyente {
  eventos: Evento[] = [];
  /** Todo lo recibido, con latidos y todo. */
  crudo = "";
  estado = 0;
  cabeceras = new Headers();
  terminado = false;
  #corte = new AbortController();
  #despertar: (() => void)[] = [];

  static conectar(app: App): Promise<Oyente> {
    return Oyente.conectarA((app.server.address() as AddressInfo).port);
  }

  static async conectarA(puerto: number): Promise<Oyente> {
    const oyente = new Oyente();
    const respuesta = await fetch(`http://127.0.0.1:${puerto}/api/bloqueos/flujo`, { signal: oyente.#corte.signal });
    oyente.estado = respuesta.status;
    oyente.cabeceras = respuesta.headers;
    void oyente.#leer(respuesta);
    return oyente;
  }

  cortar(): void {
    this.#corte.abort();
  }

  /** Espera a que se cumpla algo; no espera ni un milisegundo de más. */
  async hasta(condicion: () => boolean, que: string, maximo = 5_000): Promise<void> {
    const limite = AbortSignal.timeout(maximo);
    while (!condicion()) {
      await new Promise<void>((listo, fallo) => {
        this.#despertar.push(listo);
        limite.addEventListener("abort", () => fallo(new Error(`No llegó: ${que}. Llegó: ${this.crudo}`)), { once: true });
      });
    }
  }

  /** El primer evento, desde la posición `desde`, de ese tipo. */
  async evento(tipo: string, desde = 0): Promise<any> {
    const buscar = () => this.eventos.slice(desde).find((evento) => evento.tipo === tipo);
    await this.hasta(() => buscar() !== undefined, tipo);
    return buscar()!.datos;
  }

  async #leer(respuesta: Response): Promise<void> {
    let pendiente = "";
    try {
      for await (const pedazo of respuesta.body!.pipeThrough(new TextDecoderStream())) {
        this.crudo += pedazo;
        pendiente += pedazo;
        const bloques = pendiente.split("\n\n");
        pendiente = bloques.pop()!;
        for (const bloque of bloques) {
          const partes = /^event: (.+)\ndata: (.+)$/.exec(bloque);
          if (partes) this.eventos.push({ tipo: partes[1]!, datos: JSON.parse(partes[2]!) });
        }
        this.#avisar();
      }
    } catch {
      // Se cortó: es lo que se quería probar.
    }
    this.terminado = true;
    this.#avisar();
  }

  #avisar(): void {
    for (const despertar of this.#despertar.splice(0)) despertar();
  }
}
