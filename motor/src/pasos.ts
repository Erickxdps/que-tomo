/**
 * A qué otras paradas se llega caminando desde cada parada, en 8 minutos o menos.
 *
 * Calcularlo para las miles de paradas de la ciudad toma un rato que la primera consulta no tiene por
 * qué esperar: cada parada se calcula la primera vez que alguien se baja en ella y queda guardada.
 * Las listas van seguidas en un solo arreglo que crece, de la parada más cercana a la más lejana.
 */
import { Busqueda, limiteNormal, type RedAPie } from "./caminar.ts";
import { A_PIE_ENTRE_VEHICULOS } from "./limites.ts";
import type { Red } from "./red.ts";

export class Pasos {
  /** Los pasos de la parada p van de `desde[p]` a `hasta[p] - 1`. El primero es ella misma, con 0. */
  readonly desde: Int32Array;
  readonly hasta: Int32Array;
  parada = new Int32Array(1 << 14);
  /** Segundos a paso normal. */
  segundos = new Int32Array(1 << 14);

  private readonly red: Red;
  private readonly aPie: RedAPie;
  private readonly busqueda: Busqueda;
  /** Hasta cuántos segundos a paso normal se buscó desde cada parada; -1 si todavía no. */
  private readonly limite: Int32Array;
  private usados = 0;

  constructor(red: Red, aPie: RedAPie, busqueda: Busqueda) {
    this.red = red;
    this.aPie = aPie;
    this.busqueda = busqueda;
    this.desde = new Int32Array(red.paradas);
    this.hasta = new Int32Array(red.paradas);
    this.limite = new Int32Array(red.paradas).fill(-1);
  }

  /** ¿Ya está la lista de la parada, y alcanza para este paso? */
  listos(parada: number, paso: number): boolean {
    return this.limite[parada] >= limiteDePasos(paso);
  }

  /** Se asegura de que la lista de la parada esté y alcance para este paso. */
  preparar(parada: number, paso: number): void {
    if (this.listos(parada, paso)) return;
    const limite = limiteDePasos(paso);
    const { busqueda, red } = this;
    const { calles } = this.aPie;
    busqueda.limpiar();
    busqueda.sembrar(red.nudoDeParada[parada], 0, limite);
    busqueda.correr(calles, calles.ida, limite);
    this.desde[parada] = this.usados;
    for (let i = 0; i < busqueda.cuantos; i++) {
      const nudo = busqueda.alcanzados[i];
      if (red.paradaDeNudo[nudo] >= 0) this.anotar(red.paradaDeNudo[nudo], busqueda.costo[nudo]);
    }
    this.hasta[parada] = this.usados;
    this.limite[parada] = limite;
  }

  private anotar(parada: number, segundos: number): void {
    if (this.usados === this.parada.length) {
      this.parada = alDoble(this.parada);
      this.segundos = alDoble(this.segundos);
    }
    this.parada[this.usados] = parada;
    this.segundos[this.usados++] = segundos;
  }
}

/** A paso rápido se llega más lejos; a paso lento sobra lo del final de la lista. */
function limiteDePasos(paso: number): number {
  return paso >= 1 ? A_PIE_ENTRE_VEHICULOS : limiteNormal(A_PIE_ENTRE_VEHICULOS, paso);
}

function alDoble(arreglo: Int32Array<ArrayBuffer>): Int32Array<ArrayBuffer> {
  const mayor = new Int32Array(2 * arreglo.length);
  mayor.set(arreglo);
  return mayor;
}
