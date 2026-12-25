/**
 * Los frentes: en cada parada, las maneras de llegar que no son peores que otra en todo.
 *
 * Una manera de llegar es una etiqueta: segundos, centavos y segundos a pie. Las etiquetas viven en
 * columnas de enteros y cada parada tiene su lista enlazada, así que agregar o quitar una es cambiar un
 * número. Una etiqueta quitada no se borra: puede ser parte de un viaje que siguió adelante.
 */
export class Frentes {
  /** La etiqueta más nueva de cada parada; -1 si no hay. Las de la última ronda están siempre primero. */
  readonly primera: Int32Array;
  siguiente: Int32Array;
  segundos: Int32Array;
  centavos: Int32Array;
  aPie: Int32Array;
  /** Tarifa con la que todavía se puede pagar transbordo; -1 si ninguna. */
  sistema: Int32Array;
  ronda: Int32Array;
  /** La etiqueta de donde viene esta, en los otros frentes: de una bajada a la subida y al revés. */
  previa: Int32Array;
  /** Pasada donde se subió y donde se bajó. Solo la tienen las bajadas. */
  subio: Int32Array;
  bajo: Int32Array;
  quitada: Uint8Array;
  cuantas = 0;

  private readonly rebaja: Int32Array;

  constructor(paradas: number, rebaja: Int32Array) {
    this.primera = new Int32Array(paradas).fill(-1);
    this.rebaja = rebaja;
    const lugar = 1 << 12;
    this.siguiente = new Int32Array(lugar);
    this.segundos = new Int32Array(lugar);
    this.centavos = new Int32Array(lugar);
    this.aPie = new Int32Array(lugar);
    this.sistema = new Int32Array(lugar);
    this.ronda = new Int32Array(lugar);
    this.previa = new Int32Array(lugar);
    this.subio = new Int32Array(lugar);
    this.bajo = new Int32Array(lugar);
    this.quitada = new Uint8Array(lugar);
  }

  /**
   * Agrega una etiqueta si aporta algo y quita las que quedan de sobra. Devuelve su número, o -1 si
   * no entró.
   *
   * El cuidado es el transbordo barato: si B puede pagar menos en el próximo vehículo y A no, que A sea
   * más barata hoy no alcanza; tiene que seguir siéndolo después de la rebaja de B.
   */
  agregar(parada: number, segundos: number, centavos: number, aPie: number, sistema: number): number {
    const conRebaja = centavos - (sistema < 0 ? 0 : this.rebaja[sistema]);
    for (let e = this.primera[parada]; e >= 0; e = this.siguiente[e]) {
      if (
        this.segundos[e] <= segundos &&
        this.aPie[e] <= aPie &&
        this.centavos[e] <= (this.sistema[e] === sistema ? centavos : conRebaja)
      ) {
        return -1;
      }
    }

    let antes = -1;
    for (let e = this.primera[parada]; e >= 0; e = this.siguiente[e]) {
      const suya = this.sistema[e];
      if (
        segundos <= this.segundos[e] &&
        aPie <= this.aPie[e] &&
        centavos <= this.centavos[e] - (suya < 0 || suya === sistema ? 0 : this.rebaja[suya])
      ) {
        this.quitada[e] = 1;
        if (antes < 0) this.primera[parada] = this.siguiente[e];
        else this.siguiente[antes] = this.siguiente[e];
      } else {
        antes = e;
      }
    }

    if (this.cuantas === this.segundos.length) this.crecer();
    const nueva = this.cuantas++;
    this.segundos[nueva] = segundos;
    this.centavos[nueva] = centavos;
    this.aPie[nueva] = aPie;
    this.sistema[nueva] = sistema;
    this.quitada[nueva] = 0;
    this.siguiente[nueva] = this.primera[parada];
    this.primera[parada] = nueva;
    return nueva;
  }

  vaciar(): void {
    this.primera.fill(-1);
    this.cuantas = 0;
  }

  private crecer(): void {
    const doble = (v: Int32Array): Int32Array => {
      const mayor = new Int32Array(2 * v.length);
      mayor.set(v);
      return mayor;
    };
    this.siguiente = doble(this.siguiente);
    this.segundos = doble(this.segundos);
    this.centavos = doble(this.centavos);
    this.aPie = doble(this.aPie);
    this.sistema = doble(this.sistema);
    this.ronda = doble(this.ronda);
    this.previa = doble(this.previa);
    this.subio = doble(this.subio);
    this.bajo = doble(this.bajo);
    const quitada = new Uint8Array(2 * this.quitada.length);
    quitada.set(this.quitada);
    this.quitada = quitada;
  }
}
