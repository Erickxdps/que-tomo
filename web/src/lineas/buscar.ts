/** Buscar una línea por su número, por su clase o por un lugar donde pare. */
import { simplificar } from "../../../motor/src/buscar.ts";
import type { Ciudad, Recorrido } from "../../../motor/src/tipos.ts";
import { COMO_SE_LLAMA, porLinea } from "./pinta.ts";

export interface Ficha {
  linea: string;
  recorridos: Recorrido[];
  /** Con un espacio adelante, para buscar comienzos de palabra. */
  nombre: string;
  todo: string;
}

/** Palabras que se escriben y no distinguen una línea de otra. */
const SOBRAN = new Set(["la", "el", "los", "las", "de", "del", "por", "linea", "lineas"]);

export function ficharLineas({ recorridos, paradas }: Pick<Ciudad, "recorridos" | "paradas">): Ficha[] {
  const juntar = (partes: Iterable<string>) => ` ${simplificar([...new Set(partes)].join(" "))}`;
  return [...porLinea(recorridos)].map(([linea, rs]) => {
    const { uno, varios } = COMO_SE_LLAMA[rs[0].modo];
    // «PumaKatari» también se escribe en dos palabras.
    const separado = uno.replace(/(?<=[a-z])(?=[A-Z])/, " ");
    const donde = rs.flatMap((r) => [r.nombre, r.desde, r.hasta, ...r.por, ...[...r.paradas].map((p) => paradas.get(p) ?? "")]);
    return { linea, recorridos: rs, nombre: juntar([rs[0].nombre]), todo: juntar([uno, varios, separado, ...donde]) };
  });
}

export function buscarLineas(fichas: Ficha[], texto: string): Ficha[] {
  const palabras = simplificar(texto).split(" ").filter((p) => p !== "" && !SOBRAN.has(p));
  const con = (donde: "nombre" | "todo") => fichas.filter((f) => palabras.every((p) => f[donde].includes(` ${p}`)));
  // «21» es una línea que empieza así, no todas las que paran en la Calle 21.
  const porNumero = /^\d+$/.test(palabras.join("")) ? con("nombre") : [];
  return porNumero.length > 0 ? porNumero : con("todo");
}
