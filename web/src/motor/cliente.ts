/** La punta de la página: convierte los mensajes del obrero en promesas. */
import type { Ciudad } from "../../../motor/src/tipos.ts";
import type { DelObrero, Pedidos } from "./mensajes.ts";

/** La parte de `Worker` que se usa. En las pruebas se cambia por uno de mentira. */
export interface Obrero {
  postMessage(mensaje: unknown, cede?: ArrayBuffer[]): void;
  addEventListener(tipo: "message", oye: (evento: { data: DelObrero }) => void): void;
  addEventListener(tipo: "error", oye: () => void): void;
}

/** Llegó otro pedido igual antes de atender este. No es una falla: es que ya no hace falta. */
export class Reemplazado extends Error {}

interface Espera {
  cumplir: (da: never) => void;
  fallar: (error: Error) => void;
}

interface Turno {
  enCurso: boolean;
  siguiente: (Espera & { pide: unknown }) | null;
}

export class Motor {
  readonly ciudad: Promise<Ciudad>;
  readonly #obrero: Obrero;
  readonly #esperan = new Map<number, Espera & { tipo: keyof Pedidos }>();
  readonly #turnos: Record<keyof Pedidos, Turno> = {
    viajes: { enCurso: false, siguiente: null },
    buscar: { enCurso: false, siguiente: null },
  };
  #ultimo = 0;

  constructor(obrero: Obrero, archivo: Promise<ArrayBuffer>) {
    this.#obrero = obrero;
    this.ciudad = new Promise((cumplir, fallar) => {
      obrero.addEventListener("message", ({ data }) => {
        if (data.tipo === "ciudad") cumplir(data.ciudad);
        else if (data.tipo === "sin-ciudad") fallar(new Error(data.razon));
        else this.#recibir(data);
      });
      // Si el obrero ni siquiera arranca, no hay mensaje que lo diga.
      obrero.addEventListener("error", () => fallar(new Error("No se pudo preparar el mapa")));
      // Los bytes se ceden, no se copian: la página ya no los necesita.
      archivo.then((bytes) => obrero.postMessage({ tipo: "abrir", bytes }, [bytes])).catch(fallar);
    });
  }

  /**
   * Pide algo al obrero. De cada tipo va uno a la vez y espera uno solo, el más nuevo: al arrastrar el
   * destino por el mapa salen decenas de pedidos y solo importa el último.
   */
  pedir<T extends keyof Pedidos>(tipo: T, pide: Pedidos[T]["pide"]): Promise<Pedidos[T]["da"]> {
    return new Promise((cumplir, fallar) => {
      const turno = this.#turnos[tipo];
      const espera = { pide, cumplir: cumplir as Espera["cumplir"], fallar };
      if (turno.enCurso) {
        turno.siguiente?.fallar(new Reemplazado());
        turno.siguiente = espera;
      } else this.#mandar(tipo, espera);
    });
  }

  #mandar(tipo: keyof Pedidos, { pide, ...espera }: Espera & { pide: unknown }): void {
    const id = ++this.#ultimo;
    this.#turnos[tipo].enCurso = true;
    this.#esperan.set(id, { tipo, ...espera });
    this.#obrero.postMessage({ id, tipo, pide });
  }

  #recibir(data: Extract<DelObrero, { id: number }>): void {
    const espera = this.#esperan.get(data.id);
    if (!espera) return;
    this.#esperan.delete(data.id);
    if (data.tipo === "respuesta") espera.cumplir(data.da as never);
    else espera.fallar(new Error(data.razon));

    const turno = this.#turnos[espera.tipo];
    const { siguiente } = turno;
    turno.enCurso = false;
    turno.siguiente = null;
    if (siguiente) this.#mandar(espera.tipo, siguiente);
  }
}

export function crearMotor(): Motor {
  const obrero = new Worker(new URL("./obrero.ts", import.meta.url), { type: "module" });
  return new Motor(obrero as unknown as Obrero, bajarCiudad());
}

/** La baja la página y no el obrero, para aprovechar que `index.html` ya la pidió por adelantado. */
async function bajarCiudad(): Promise<ArrayBuffer> {
  const respuesta = await fetch("ciudad.json");
  if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}`);
  return respuesta.arrayBuffer();
}
