/**
 * Un montículo binario que entrega siempre el nudo de menor costo. Guarda dónde está cada nudo, así
 * que cuando aparece un camino mejor se le baja el costo ahí mismo en vez de meterlo otra vez. Son
 * tres arreglos de enteros, sin objetos: Dijkstra lo usa miles de veces por consulta.
 */
export class Monton {
  private readonly nudos: Int32Array;
  private readonly costos: Int32Array;
  /** Posición de cada nudo en el montículo; -1 si no está. */
  private readonly lugar: Int32Array;
  private cuantos = 0;

  /** @param tope los nudos van de 0 a `tope - 1`. */
  constructor(tope: number) {
    this.nudos = new Int32Array(tope);
    this.costos = new Int32Array(tope);
    this.lugar = new Int32Array(tope).fill(-1);
  }

  get tamano(): number {
    return this.cuantos;
  }

  /** Mete un nudo o, si ya estaba, le baja el costo. Un costo mayor al que tenía no cambia nada. */
  poner(nudo: number, costo: number): void {
    let i = this.lugar[nudo];
    if (i < 0) i = this.cuantos++;
    else if (costo >= this.costos[i]) return;
    while (i > 0) {
      const padre = (i - 1) >> 1;
      if (this.costos[padre] <= costo) break;
      this.mover(padre, i);
      i = padre;
    }
    this.dejar(nudo, costo, i);
  }

  /** Saca el nudo de menor costo; -1 si no queda ninguno. */
  sacar(): number {
    if (this.cuantos === 0) return -1;
    const primero = this.nudos[0];
    this.lugar[primero] = -1;
    const ultimo = --this.cuantos;
    if (ultimo === 0) return primero;

    // El último ocupa el hueco de arriba y baja hasta donde le toca.
    const nudo = this.nudos[ultimo];
    const costo = this.costos[ultimo];
    let i = 0;
    for (;;) {
      let hijo = 2 * i + 1;
      if (hijo >= ultimo) break;
      if (hijo + 1 < ultimo && this.costos[hijo + 1] < this.costos[hijo]) hijo++;
      if (this.costos[hijo] >= costo) break;
      this.mover(hijo, i);
      i = hijo;
    }
    this.dejar(nudo, costo, i);
    return primero;
  }

  private mover(desde: number, hasta: number): void {
    this.dejar(this.nudos[desde], this.costos[desde], hasta);
  }

  private dejar(nudo: number, costo: number, i: number): void {
    this.nudos[i] = nudo;
    this.costos[i] = costo;
    this.lugar[nudo] = i;
  }
}
