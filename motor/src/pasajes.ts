/**
 * Cuánto se paga, en tablas que la búsqueda puede leer sin pensar.
 *
 * Hay dos maneras de cobrar y no se mezclan. En el teleférico se paga menos si se viene de otra línea del
 * mismo sistema. En el minibús depende de dónde se sube y dónde se baja: pasar la curva de Holguín es
 * otro precio. Para lo segundo la ciudad se parte en unas pocas zonas y cada tarifa tiene su tabla.
 */
import type { Ciudad, Recorrido, Tarifa } from "./tipos.ts";

export interface Pasajes {
  tarifaDeRecorrido: Int32Array;
  /** Por tarifa: cuánto menos se paga con transbordo; 0 si no hay. */
  rebaja: Int32Array;
  /** Cuántas zonas hay en toda la ciudad. */
  zonas: number;
  /** Zona de cada pasada. */
  zona: Uint8Array;
  /** Qué zonas quedan después de cada pasada en su recorrido: el bit z es la zona z. */
  zonasDelante: Int32Array;
  /** Pasaje entero de la tarifa t entre las zonas a y b: `precio[(t * zonas + a) * zonas + b]`. */
  precio: Int32Array;
  /** Lo menos que se puede pagar subiendo en cada pasada, contando el transbordo. */
  minimo: Int32Array;
}

/** Los pasajes que se pueden pagar en un recorrido según dónde se sube y se baja, del más barato al más caro. */
export function preciosDe({ zona }: Pick<Recorrido, "zona">, { centavos, zonas }: Tarifa): number[] {
  if (!zonas) return [centavos];
  const precios = [...zona].flatMap((sube, i) => [...zona.subarray(i + 1)].map((baja) => zonas[sube][baja]));
  return [...new Set(precios)].sort((a, b) => a - b);
}

/** Las zonas que quedan por delante se anotan en los bits de un entero. */
const MAXIMO_ZONAS = 31;

/** @param inicio las pasadas del recorrido r van de `inicio[r]` a `inicio[r + 1] - 1`. */
export function armarPasajes({ recorridos, tarifas }: Ciudad, inicio: Int32Array): Pasajes {
  const lista = [...tarifas.values()];
  const numero = new Map(lista.map((t, i) => [t.id, i]));
  for (const t of lista) {
    if (t.zonas && t.transbordo !== undefined) {
      throw new Error(`La tarifa «${t.id}» tiene zonas y transbordo, y no se pueden combinar`);
    }
  }
  for (const r of recorridos) {
    const tarifa = tarifas.get(r.tarifa);
    if (!tarifa) throw new Error(`El recorrido ${r.id} usa la tarifa «${r.tarifa}», que no existe`);
    if (r.zona.length !== r.paradas.length) throw new Error(`Al recorrido ${r.id} le faltan o le sobran zonas`);
    const tabla = tarifa.zonas;
    const conocida = (z: number) => tabla![z] !== undefined && r.zona.every((otra) => tabla![z][otra] !== undefined);
    if (tabla && !r.zona.every(conocida)) {
      throw new Error(`El recorrido ${r.id} pasa por una zona que la tarifa «${r.tarifa}» no tiene`);
    }
  }

  const pasadas = inicio[recorridos.length];
  const zona = new Uint8Array(pasadas);
  recorridos.forEach((r, i) => zona.set(r.zona, inicio[i]));
  const zonas = zona.reduce((mayor, z) => Math.max(mayor, z), 0) + 1;
  if (zonas > MAXIMO_ZONAS) throw new Error(`Hay ${zonas} zonas y el motor solo entiende ${MAXIMO_ZONAS}`);

  const precio = new Int32Array(lista.length * zonas * zonas);
  lista.forEach((t, i) => {
    for (let a = 0; a < zonas; a++) {
      for (let b = 0; b < zonas; b++) {
        // Si la tabla no llega hasta esta zona, ningún recorrido de la tarifa pasa por ella.
        precio[(i * zonas + a) * zonas + b] = t.zonas?.[a]?.[b] ?? t.centavos;
      }
    }
  });

  const tarifaDeRecorrido = Int32Array.from(recorridos, (r) => numero.get(r.tarifa)!);
  const rebaja = Int32Array.from(lista, (t) => t.centavos - (t.transbordo ?? t.centavos));
  const zonasDelante = new Int32Array(pasadas);
  const minimo = new Int32Array(pasadas);
  recorridos.forEach((_, r) => {
    const tarifa = tarifaDeRecorrido[r];
    for (let i = inicio[r + 1] - 2; i >= inicio[r]; i--) {
      zonasDelante[i] = zonasDelante[i + 1] | (1 << zona[i + 1]);
      let menor = Infinity;
      for (let z = 0; z < zonas; z++) {
        if (zonasDelante[i] & (1 << z)) menor = Math.min(menor, precio[(tarifa * zonas + zona[i]) * zonas + z]);
      }
      minimo[i] = menor - rebaja[tarifa];
    }
  });
  return { tarifaDeRecorrido, rebaja, zonas, zona, zonasDelante, precio, minimo };
}
