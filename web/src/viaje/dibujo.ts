/** Las cuentas del perfil: del viaje a los trazos que se dibujan. No toca la página. */
import { alturaEn } from "../../../motor/src/perfil.ts";
import type { Ciudad, Perfil, Viaje } from "../../../motor/src/tipos.ts";
import { posicionEn } from "./posicion.ts";

/** Lo que tienen en común los perfiles que se comparan: minutos a lo ancho, metros a lo alto. */
export interface Escala {
  dura: number;
  minimo: number;
  maximo: number;
}

export interface Cuadro {
  ancho: number;
  alto: number;
  /** Espacio libre arriba y abajo del dibujo, y a los lados. */
  arriba: number;
  abajo: number;
  lados: number;
}

/** Menos desnivel que este se ve como lo que es: casi plano. */
const DESNIVEL_MINIMO = 300;
/** Cada cuántos segundos se mira el suelo que pasa debajo del cable. */
const BAJO_EL_CABLE = 15;

export function escalaDe(viajes: Viaje[], perfiles: Perfil[]): Escala {
  const minimo = Math.min(...perfiles.map((p) => p.minimo));
  const maximo = Math.max(...perfiles.map((p) => p.maximo));
  const falta = Math.max(0, DESNIVEL_MINIMO - (maximo - minimo)) / 2;
  return { dura: Math.max(...viajes.map((v) => v.segundos)), minimo: minimo - falta, maximo: maximo + falta };
}

export interface Trazador {
  x: (segundo: number) => number;
  y: (metros: number) => number;
}

export function trazador({ dura, minimo, maximo }: Escala, { ancho, alto, arriba, abajo, lados }: Cuadro): Trazador {
  return {
    x: (segundo) => lados + (segundo / dura) * (ancho - 2 * lados),
    y: (metros) => arriba + ((maximo - metros) / (maximo - minimo)) * (alto - arriba - abajo),
  };
}

export type Clase = "a-pie" | "espera" | "vehiculo";

export interface Trozo {
  tramo: number;
  clase: Clase;
  /** Para el atributo `d` de un `<path>`. */
  d: string;
  desde: number;
  hasta: number;
}

/** El viaje partido en lo que se camina, lo que se espera y lo que se va a bordo. */
export function trozosDe(viaje: Viaje, perfil: Perfil, { x, y }: Trazador): Trozo[] {
  return perfil.tramos.flatMap(({ tramo, puntos }): Trozo[] => {
    const t = viaje.tramos[tramo];
    const [desde, hasta] = [puntos[0], puntos[puntos.length - 2]];
    if (t.tipo === "a-pie") return [{ tramo, clase: "a-pie", d: linea(puntos, x, y), desde, hasta }];
    // El primer punto es cuando se llega a la parada y el segundo, cuando se sube.
    const sale = puntos[2];
    return [
      { tramo, clase: "espera", d: linea(puntos.subarray(0, 4), x, y), desde, hasta: sale },
      { tramo, clase: "vehiculo", d: linea(puntos.subarray(2), x, y), desde: sale, hasta },
    ];
  });
}

/** El terreno, de punta a punta del viaje. Debajo del teleférico se ve la ciudad que pasa. */
export function suelo(ciudad: Ciudad, viaje: Viaje, perfil: Perfil, { x, y }: Trazador, fondo: number): string {
  const puntos: number[] = [];
  for (const { tramo, puntos: suyos } of perfil.tramos) {
    const t = viaje.tramos[tramo];
    if (t.tipo === "a-pie" || ciudad.recorridos[t.recorrido].modo !== "teleferico") {
      puntos.push(...suyos);
      continue;
    }
    const [sale, llega] = [suyos[2], suyos[suyos.length - 2]];
    puntos.push(...suyos.subarray(0, 4));
    for (let s = sale + BAJO_EL_CABLE; s < llega; s += BAJO_EL_CABLE) {
      const p = posicionEn(ciudad, viaje, s);
      puntos.push(s, alturaEn(ciudad.relieve, p.x, p.y));
    }
    puntos.push(llega, suyos[suyos.length - 1]);
  }
  const ultimo = puntos[puntos.length - 2];
  return `${linea(puntos, x, y)}L${corto(x(ultimo))} ${corto(fondo)}L${corto(x(puntos[0]))} ${corto(fondo)}Z`;
}

const corto = (n: number): string => String(Math.round(n * 10) / 10);

function linea(puntos: ArrayLike<number>, x: (n: number) => number, y: (n: number) => number): string {
  let d = "";
  let antes = -Infinity;
  for (let i = 0; i < puntos.length; i += 2) {
    const px = x(puntos[i]);
    // Dos puntos en el mismo píxel no se distinguen. El último va siempre, para que los trozos se toquen.
    if (i > 0 && i < puntos.length - 2 && px - antes < 0.7) continue;
    d += `${i === 0 ? "M" : "L"}${corto(px)} ${corto(y(puntos[i + 1]))}`;
    antes = px;
  }
  return d;
}
