/**
 * Pinta como los letreristas: la letra se estira o se aprieta hasta llenar el letrero.
 *
 * Archivo es una letra variable: su ancho va de 62 % a 125 %. Se busca primero en cuántos renglones
 * entra la letra más grande y después se le da a cada renglón el ancho que lo hace llegar de borde a borde.
 */

export const ANGOSTA = 62;
export const NORMAL = 100;
export const ANCHA = 125;
/** Un renglón y el espacio hasta el siguiente, en veces el tamaño de la letra. Alcanza para las tildes. */
export const INTERLINEA = 0.94;

/** Ancho en píxeles de un texto escrito a 100 px, con la letra angosta, normal o ancha. */
export type Medir = (texto: string, estirada: typeof ANGOSTA | typeof NORMAL | typeof ANCHA) => number;

export interface Renglon {
  texto: string;
  /** Para `font-stretch`, en porcentaje. */
  estirada: number;
}

export interface Ajuste {
  /** Tamaño de la letra, en píxeles. */
  letra: number;
  renglones: Renglon[];
}

export function ajustar(texto: string, ancho: number, alto: number, medir: Medir, maximo = 2): Ajuste {
  const palabras = texto.trim().split(/\s+/);
  let mejor = { letra: 0, disparejo: Infinity, partes: [texto.trim()] };
  for (const partes of repartir(palabras, maximo)) {
    const anchos = partes.map((parte) => medir(parte, ANGOSTA));
    const mayor = Math.max(...anchos);
    const letra = Math.min(alto / (partes.length * INTERLINEA), (100 * ancho) / mayor);
    const disparejo = mayor / Math.min(...anchos);
    if (letra > mejor.letra + 0.01 || (letra > mejor.letra - 0.01 && disparejo < mejor.disparejo)) {
      mejor = { letra, disparejo, partes };
    }
  }
  return {
    letra: mejor.letra,
    renglones: mejor.partes.map((parte) => ({ texto: parte, estirada: estirar(parte, (100 * ancho) / mejor.letra, medir) })),
  };
}

/** Todas las maneras de cortar las palabras en renglones, hasta `maximo`. */
function repartir(palabras: string[], maximo: number): string[][] {
  if (maximo <= 1 || palabras.length === 1) return [[palabras.join(" ")]];
  const maneras = [[palabras.join(" ")]];
  for (let corte = 1; corte < palabras.length; corte++) {
    const primero = palabras.slice(0, corte).join(" ");
    for (const resto of repartir(palabras.slice(corte), maximo - 1)) maneras.push([primero, ...resto]);
  }
  return maneras;
}

/** El estiramiento con el que el texto mide `ancho` a 100 px. Entre dos anchos conocidos cambia en línea recta. */
function estirar(texto: string, ancho: number, medir: Medir): number {
  const angosto = medir(texto, ANGOSTA);
  const normal = medir(texto, NORMAL);
  const abierto = medir(texto, ANCHA);
  const entre = (a: number, b: number, desde: number, hasta: number) => desde + ((ancho - a) / (b - a)) * (hasta - desde);
  const estirada = ancho <= normal ? entre(angosto, normal, ANGOSTA, NORMAL) : entre(normal, abierto, NORMAL, ANCHA);
  return Math.round(10 * Math.min(ANCHA, Math.max(ANGOSTA, estirada))) / 10;
}
