/** Todo lo que la persona eligió, y cómo cambia. Lo que se calcula con eso no se guarda aquí. */
import type { Bloqueo, Consulta, Modo, Punto } from "../../motor/src/tipos.ts";
import type { Momento } from "./momento.ts";

export interface Sitio extends Punto {
  nombre: string;
}

export interface Estado {
  desde: Sitio | null;
  hasta: Sitio | null;
  /** `null` es salir ahora. */
  salida: Momento | null;
  /** Los modos que la persona no quiere tomar. */
  sin: Modo[];
  despacio: boolean;
  bloqueos: (Bloqueo & { nombre: string })[];
  /** Cuál de los viajes se está mirando. */
  elegido: number;
  /** Mientras nadie cambie nada, lo que se ve es un ejemplo. */
  ejemplo: boolean;
}

export type Accion =
  | { hace: "poner"; punta: "desde" | "hasta"; sitio: Sitio }
  | { hace: "voltear" }
  | { hace: "salir"; salida: Momento | null }
  | { hace: "modo"; modo: Modo; va: boolean }
  | { hace: "despacio"; despacio: boolean }
  | { hace: "bloquear"; sitio: Sitio }
  | { hace: "desbloquear"; numero: number }
  | { hace: "elegir"; numero: number };

export const MODOS: Modo[] = ["teleferico", "pumakatari", "minibus", "micro", "trufi"];
/** Una cuadra y media: alcanza para tapar una avenida de dos calzadas sin tapar la paralela. */
export const RADIO_BLOQUEO = 90;
/** Lo que se alarga el paso de quien camina despacio. */
const PASO_DESPACIO = 1.35;

export const INICIAL: Estado = {
  desde: null,
  hasta: null,
  salida: null,
  sin: [],
  despacio: false,
  bloqueos: [],
  elegido: 0,
  ejemplo: false,
};

export function cambiar(estado: Estado, accion: Accion): Estado {
  if (accion.hace === "elegir") return { ...estado, elegido: accion.numero };
  // Todo lo demás cambia los viajes: se vuelve a mirar el primero.
  return { ...estado, elegido: 0, ...cambios(estado, accion) };
}

function cambios(estado: Estado, accion: Exclude<Accion, { hace: "elegir" }>): Partial<Estado> {
  switch (accion.hace) {
    case "poner":
      return { [accion.punta]: accion.sitio, ejemplo: false };
    case "voltear":
      return { desde: estado.hasta, hasta: estado.desde };
    case "salir":
      return { salida: accion.salida };
    case "modo": {
      const sin = accion.va ? estado.sin.filter((m) => m !== accion.modo) : [...estado.sin, accion.modo];
      // Sin ningún modo no queda viaje posible: el último no se puede quitar.
      return sin.length < MODOS.length ? { sin } : {};
    }
    case "despacio":
      return { despacio: accion.despacio };
    case "bloquear":
      return { bloqueos: [...estado.bloqueos, { ...accion.sitio, radio: RADIO_BLOQUEO }] };
    case "desbloquear":
      return { bloqueos: estado.bloqueos.filter((_, i) => i !== accion.numero) };
  }
}

/** Lo que se le pregunta al motor. `null` si falta el origen o el destino. */
export function consultaDe(estado: Estado, momento: Momento | null, bloqueos: Bloqueo[]): Consulta | null {
  const { desde, hasta, sin, despacio } = estado;
  if (!desde || !hasta) return null;
  return {
    desde: { x: desde.x, y: desde.y },
    hasta: { x: hasta.x, y: hasta.y },
    bloqueos: bloqueos.map(({ x, y, radio }) => ({ x, y, radio })),
    ...(momento && { momento }),
    ...(sin.length > 0 && { modos: MODOS.filter((m) => !sin.includes(m)) }),
    ...(despacio && { paso: PASO_DESPACIO }),
  };
}

/** Lee lo guardado en el celular. Lo que no tenga la forma esperada se ignora entero. */
export function leerEstado(guardado: string | null): Estado | null {
  if (!guardado) return null;
  try {
    const { desde, hasta, sin, despacio } = JSON.parse(guardado) as Partial<Estado>;
    const esSitio = (s: unknown): s is Sitio | null =>
      s === null ||
      (typeof s === "object" && Number.isFinite((s as Sitio).x) && Number.isFinite((s as Sitio).y) && typeof (s as Sitio).nombre === "string");
    if (!esSitio(desde) || !esSitio(hasta) || !Array.isArray(sin)) return null;
    return { ...INICIAL, desde, hasta, sin: MODOS.filter((m) => sin.includes(m)).slice(1 - MODOS.length), despacio: despacio === true };
  } catch {
    return null;
  }
}

/** Los bloqueos y la hora no se guardan: mañana ya no van a ser ciertos. */
export const guardarEstado = ({ desde, hasta, sin, despacio }: Estado): string =>
  JSON.stringify({ desde, hasta, sin, despacio });
