/** De qué color va cada línea y cómo se la nombra en corto. */
import type { Modo, Recorrido } from "../../../motor/src/tipos.ts";

export interface Pinta {
  /** Vacío: minibuses, micros y trufis no tienen color propio y van en blanco y negro. */
  fondo: string;
  /** Lo que se lee bien encima. */
  tinta: "#000" | "#fff";
}

/** Lo que tiene que contrastar un texto con su fondo para que lo lea casi cualquiera, según las pautas WCAG. */
const CONTRASTE = 4.5;

export function pintaDe({ color }: Pick<Recorrido, "color">): Pinta {
  const seLeeEnBlanco = color !== "" && 1.05 / (luminancia(color) + 0.05) >= CONTRASTE;
  return { fondo: color, tinta: seLeeEnBlanco ? "#fff" : "#000" };
}

/** Luminancia relativa, como la definen las pautas de accesibilidad WCAG. */
export function luminancia(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const COMO_SE_LLAMA: Record<Modo, { uno: string; varios: string; el: string }> = {
  teleferico: { uno: "Teleférico", varios: "Teleférico", el: "el teleférico" },
  pumakatari: { uno: "PumaKatari", varios: "PumaKatari", el: "el PumaKatari" },
  minibus: { uno: "Minibús", varios: "Minibuses", el: "el minibús" },
  micro: { uno: "Micro", varios: "Micros", el: "el micro" },
  trufi: { uno: "Trufi", varios: "Trufis", el: "el trufi" },
};

/** Los recorridos de cada línea: la ida y la vuelta juntas. */
export function porLinea(recorridos: Recorrido[]): Map<string, Recorrido[]> {
  const lineas = new Map<string, Recorrido[]>();
  for (const r of recorridos) lineas.set(r.linea, [...(lineas.get(r.linea) ?? []), r]);
  return lineas;
}

/** Lo que va en el centro del letrero: «212», «Amarilla», «Chasquipampa». */
export const numeroDe = ({ nombre }: Pick<Recorrido, "nombre">): string =>
  nombre.replace(/^(Línea|PumaKatari|Minibús|Micro|Trufi)\s+/, "");

/** Cómo se dice en una frase: «la Línea Amarilla», «el PumaKatari Chasquipampa», «el minibús 212». */
export function conArticulo({ nombre, modo }: Pick<Recorrido, "nombre" | "modo">): string {
  if (modo === "teleferico") return `la ${nombre}`;
  if (modo === "pumakatari") return `el ${nombre}`;
  return `${COMO_SE_LLAMA[modo].el} ${numeroDe({ nombre })}`;
}
