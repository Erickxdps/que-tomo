/** Mide textos con la letra del letrero sin tocar la página: en un canvas que no se muestra. */
import { ANCHA, ANGOSTA, NORMAL, type Medir } from "./ajustar.ts";

export const LETRA = "Archivo";
export const PESO = 800;

/** El canvas solo entiende las palabras de CSS, no los porcentajes. */
const PALABRA = { [ANGOSTA]: "ultra-condensed", [NORMAL]: "normal", [ANCHA]: "expanded" } as const;

const guardados = new Map<string, number>();
let lienzo: CanvasRenderingContext2D | null = null;

export const medir: Medir = (texto, estirada) => {
  const clave = `${estirada} ${texto}`;
  let ancho = guardados.get(clave);
  if (ancho === undefined) {
    lienzo ??= document.createElement("canvas").getContext("2d")!;
    lienzo.font = `${PALABRA[estirada]} ${PESO} 100px ${LETRA}, sans-serif`;
    ancho = lienzo.measureText(texto).width;
    guardados.set(clave, ancho);
  }
  return ancho;
};

/** Hay que esperar la letra antes de medir: con la de reemplazo, los anchos no sirven. */
export async function cargarLetra(): Promise<void> {
  try {
    await document.fonts.load(`${PESO} 100px ${LETRA}`);
  } catch {
    // Sin la letra la página se lee igual, con la del sistema.
  }
  guardados.clear();
}
