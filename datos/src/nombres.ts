/** Nombres como los diría alguien de La Paz: cortos y sin repetir. */
import { conY } from "../../motor/src/castellano.ts";

const ABREVIATURAS: [RegExp, string][] = [
  [/^avenida\s+/i, "Av. "],
  [/^av\.?\s+/i, "Av. "],
  [/^calle\s+(?=\d)/i, "Calle "],
  [/^calle\s+/i, ""],
  [/^pasaje\s+/i, "Pje. "],
  [/^callej[oó]n\s+/i, "Cjón. "],
  [/^plaza\s+/i, "Plaza "],
  [/^autopista\s+.*/i, "Autopista"],
  [/^rotonda\s+/i, "Rotonda "],
];

/**
 * «Calle 11 - Mia Duberty Linndeman» es «la 11» para todo el mundo. En «Calle 22-A Panamá» la letra es parte del
 * número y se queda, y sin un guion o un punto que los separe no se sabe: la «Calle 4 Vientos» se llama así.
 */
const CON_NUMERO_Y_NOMBRE = /^((?:Calle|Av\.|Pje\.|Cjón\.) \d+(?: ?[A-Z])?) ?[-–.,] ?\p{L}[\p{L}.].*$/u;

export function calleCorta(nombre: string): string {
  const limpio = nombre.replace(/\s+/g, " ").trim();
  const abreviatura = ABREVIATURAS.find(([forma]) => forma.test(limpio));
  const corto = abreviatura ? limpio.replace(...abreviatura) : limpio;
  return corto.replace(CON_NUMERO_Y_NOMBRE, "$1");
}

/** «Av. Camacho y Loayza», «Colón e Indaburo». La calle por donde se va siempre primero. */
export function nombreDeEsquina(propia: string, otras: string[]): string {
  const una = calleCorta(propia);
  const otra = otras.map(calleCorta).find((n) => n !== "" && n !== una);
  if (una === "" || !otra) return otra ?? una;
  return conY(una, otra);
}

/** «Estación Buenos Aires / Quta Uma» → «Buenos Aires». */
export function nombreDeEstacion(nombre: string): string {
  return nombre
    .replace(/^estaci[oó]n\s+/i, "")
    .split(/\s+[/-]\s+/)[0]
    .trim();
}

/** «PumaKatari - Calle 18 Irpavi (R-Chasquipampa-IDA)» → «Calle 18 Irpavi». Alguna dice «PumaKatati» o no cierra. */
export function nombreDeParada(nombre: string): string {
  return nombre
    .replace(/\bpuma\s*kata[rt]i\b/gi, "")
    .replace(/\bla\s*paz\s*bus\b/gi, "")
    .replace(/\s*\((?:r-|p\.|ida|vuelta|achumani|irpavi|san pedro|la portada|villa salom|chasquipampa|mallasa|inca)[^)]*(\)|$)/gi, "")
    .replace(/[\s\-–:]*\b(ida|vuelta)$/i, "")
    .replace(/^[\s\-–:]*(parada\b)?[\s\-–:]*(de\s+)?/i, "")
    .replace(/[\s\-–:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}
