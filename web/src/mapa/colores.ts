/** Los colores del mapa salen de la hoja de estilos, así cambian solos entre el día y la noche. */
import type { Color } from "./sombras.ts";

export interface Colores {
  papel: string;
  tinta: string;
  calle: string;
  avenida: string;
  asfalto: string;
  franja: string;
  bajo: Color;
  alto: Color;
  fuerza: number;
}

export function leerColores(elemento: Element): Colores {
  const estilo = getComputedStyle(elemento);
  const leer = (nombre: string) => estilo.getPropertyValue(`--${nombre}`).trim();
  return {
    papel: leer("papel"),
    tinta: leer("tinta"),
    calle: leer("calle"),
    avenida: leer("avenida"),
    asfalto: leer("asfalto"),
    franja: leer("franja"),
    bajo: enNumeros(leer("relieve-bajo")),
    alto: enNumeros(leer("relieve-alto")),
    fuerza: Number(leer("relieve-fuerza")),
  };
}

const enNumeros = (color: string): Color => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Color;

/** Avisa cuando cambia el tema: el del aparato o el que ponga la página donde esté metida esta. */
export function alCambiarTema(avisar: () => void): () => void {
  const oscuro = matchMedia("(prefers-color-scheme: dark)");
  const atributo = new MutationObserver(avisar);
  oscuro.addEventListener("change", avisar);
  atributo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    oscuro.removeEventListener("change", avisar);
    atributo.disconnect();
  };
}
