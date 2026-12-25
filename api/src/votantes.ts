/**
 * Cuántos celulares de una misma red opinan sobre cada bloqueo.
 *
 * Inventar otro número de celular es gratis; conseguir otra red, no tanto. Sin este tope, un solo programa podría
 * levantar todo lo que avisan los vecinos, o sostener contra ellos un bloqueo que no existe. Vive en la memoria de
 * cada servidor: la IP nunca se guarda en la base.
 */
import { ErrorDeApi } from "./errores.ts";

export class VotantesPorRed {
  #maximo: number;
  /** De cada bloqueo, los celulares que votaron desde cada IP. */
  #votaron = new Map<number, Map<string, Set<string>>>();

  constructor(maximo: number) {
    this.#maximo = maximo;
  }

  /** Falla si de esa IP ya votaron otros y no queda lugar. Quien ya votó puede cambiar de opinión. */
  anotar(bloqueo: number, ip: string, celular: Buffer): void {
    const redes = this.#votaron.get(bloqueo) ?? new Map<string, Set<string>>();
    const celulares = redes.get(ip) ?? new Set<string>();
    const cual = celular.toString("base64");
    if (!celulares.has(cual) && celulares.size >= this.#maximo) {
      throw new ErrorDeApi(429, "muchos-de-tu-red", "Desde tu misma conexión ya opinaron otros celulares sobre este bloqueo.");
    }
    this.#votaron.set(bloqueo, redes.set(ip, celulares.add(cual)));
  }

  /** Un bloqueo que se levantó ya no admite votos. */
  olvidar(bloqueo: number): void {
    this.#votaron.delete(bloqueo);
  }
}
