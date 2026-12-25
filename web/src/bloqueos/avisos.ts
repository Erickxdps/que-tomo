/** Los bloqueos que avisa la gente. Llegan solos por una conexión que queda abierta. */
import type { Punto } from "../../../motor/src/tipos.ts";

export type TipoDeBloqueo = "bloqueo" | "marcha" | "obras" | "accidente" | "derrumbe" | "feria";

export interface BloqueoAvisado {
  id: number;
  tipo: TipoDeBloqueo;
  lat: number;
  lon: number;
  radio: number;
  estado: "sin-confirmar" | "confirmado" | "levantado";
  aFavor: number;
  enContra: number;
}

export const TIPOS: Record<TipoDeBloqueo, string> = {
  bloqueo: "Bloqueo",
  marcha: "Marcha",
  obras: "Obras",
  accidente: "Accidente",
  derrumbe: "Derrumbe",
  feria: "Feria",
};

/** La parte de `EventSource` que se usa. En las pruebas se cambia por una de mentira. */
export interface Conexion {
  addEventListener(tipo: string, oye: (evento: { data: string }) => void): void;
  onerror: (() => void) | null;
  readonly readyState: number;
  close(): void;
}

const CERRADA = 2;
/** Si el servidor rechaza la conexión, el navegador no insiste. Se insiste aquí, sin apuro. */
const REINTENTO = 20_000;
/** Más que esto sin respuesta ya es falta de señal. */
const ESPERA_MAXIMA = 15_000;

export class Avisos {
  readonly #base: string;
  readonly #celular: string;
  readonly #conectar: (url: string) => Conexion;
  #vigentes = new Map<number, BloqueoAvisado>();
  #alCambiar: (lista: BloqueoAvisado[]) => void = () => {};

  constructor(base: string, celular: string, conectar = (url: string) => new EventSource(url) as unknown as Conexion) {
    this.#base = base;
    this.#celular = celular;
    this.#conectar = conectar;
  }

  /** Avisa con la lista completa cada vez que cambia. Devuelve cómo dejar de oír. */
  oir(alCambiar: (lista: BloqueoAvisado[]) => void): () => void {
    this.#alCambiar = alCambiar;
    let conexion: Conexion;
    let espera: ReturnType<typeof setTimeout> | undefined;

    const abrir = () => {
      conexion = this.#conectar(`${this.#base}/bloqueos/flujo`);
      const al = (tipo: string, hacer: (dato: never) => void) =>
        conexion.addEventListener(tipo, ({ data }) => {
          hacer(JSON.parse(data) as never);
          alCambiar([...this.#vigentes.values()]);
        });
      al("foto", ({ bloqueos }: { bloqueos: BloqueoAvisado[] }) => (this.#vigentes = new Map(bloqueos.map((b) => [b.id, b]))));
      al("cambio", (bloqueo: BloqueoAvisado) => this.#vigentes.set(bloqueo.id, bloqueo));
      al("fuera", ({ id }: { id: number }) => this.#vigentes.delete(id));
      conexion.onerror = () => {
        if (conexion.readyState === CERRADA) espera = setTimeout(abrir, REINTENTO);
      };
    };
    abrir();
    return () => {
      clearTimeout(espera);
      conexion.close();
    };
  }

  /** Si alguien ya avisó uno a la vuelta, el servidor los junta y devuelve ese. */
  avisar(tipo: TipoDeBloqueo, { lat, lon }: { lat: number; lon: number }): Promise<BloqueoAvisado> {
    return this.#mandar("/bloqueos", { tipo, lat, lon });
  }

  votar(id: number, sigue: boolean): Promise<BloqueoAvisado> {
    return this.#mandar(`/bloqueos/${id}/votos`, { sigue });
  }

  async #mandar(ruta: string, cuerpo: unknown): Promise<BloqueoAvisado> {
    const respuesta = await fetch(this.#base + ruta, {
      method: "POST",
      headers: { "content-type": "application/json", "x-celular": this.#celular },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(ESPERA_MAXIMA),
    }).catch(() => {
      throw new Error("No se pudo mandar. Revisa tu señal y prueba de nuevo.");
    });
    if (respuesta.ok) {
      // No se espera a que vuelva por la otra conexión: quien avisa tiene que verlo al momento.
      const bloqueo = (await respuesta.json()) as BloqueoAvisado;
      if (bloqueo.estado === "levantado") this.#vigentes.delete(bloqueo.id);
      else this.#vigentes.set(bloqueo.id, bloqueo);
      this.#alCambiar([...this.#vigentes.values()]);
      return bloqueo;
    }
    const { error } = (await respuesta.json().catch(() => ({}))) as { error?: { mensaje?: string } };
    throw new Error(error?.mensaje ?? "El servidor no respondió bien. Prueba de nuevo en un momento.");
  }
}

const CAJON = "que-tomo-celular";

/** Un número al azar que identifica a este navegador, para que vote una sola vez. No dice de quién es. */
export function numeroDeCelular(): string {
  try {
    const guardado = localStorage.getItem(CAJON);
    if (guardado && /^[0-9a-f]{32}$/.test(guardado)) return guardado;
  } catch {
    // Si no se puede guardar, vale por esta visita.
  }
  const nuevo = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    localStorage.setItem(CAJON, nuevo);
  } catch {
    // Igual sirve hasta cerrar la página.
  }
  return nuevo;
}

const VOTOS = "que-tomo-votos";
/** Un bloqueo dura unas horas: con recordar los últimos alcanza. */
const SE_RECUERDAN = 50;

/** Lo que dijo esta persona de cada bloqueo. Queda en su navegador, para no preguntarle otra vez al recargar. */
export function leerVotos(): Map<number, boolean> {
  try {
    return new Map(JSON.parse(localStorage.getItem(VOTOS) ?? "[]") as [number, boolean][]);
  } catch {
    return new Map();
  }
}

export function guardarVotos(votos: ReadonlyMap<number, boolean>): void {
  if (votos.size === 0) return;
  try {
    localStorage.setItem(VOTOS, JSON.stringify([...votos].slice(-SE_RECUERDAN)));
  } catch {
    // Vale hasta cerrar la página.
  }
}

export interface BloqueoEnElMapa extends Punto {
  radio: number;
  /** Lo avisó una sola persona: se dibuja, pero no cambia los viajes. */
  dudoso?: boolean;
}
