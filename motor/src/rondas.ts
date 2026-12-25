/**
 * El corazón: todas las maneras de llegar que valen la pena, por rondas.
 *
 * En la ronda k se sabe cómo llegar a cada parada usando k vehículos. Para la siguiente se recorre
 * cada recorrido una sola vez, de la primera parada a la última, llevando a bordo a quienes ya
 * subieron: en cada parada bajan todos (por si conviene) y suben los que llegaron ahí en la ronda
 * anterior. Después se camina a las paradas cercanas y se repite. Es la idea de RAPTOR, sin horarios de
 * salida y con tres cosas para comparar en vez de una: segundos, centavos y segundos a pie.
 *
 * Hay dos frentes por parada. En `bajadas` están las llegadas en vehículo; en `subidas`, las maneras de
 * estar parado ahí esperando el siguiente, después de caminar. No se pueden mezclar: quien acaba de
 * caminar 8 minutos desde otra parada no puede caminar otros 25 hasta el destino.
 */
import { aEstePaso, SIN_LLEGAR } from "./caminar.ts";
import { calcularCotas, type Cota } from "./cotas.ts";
import { Frentes } from "./frente.ts";
import type { Horarios } from "./horario.ts";
import { A_PIE_CON_TRANSBORDO, A_PIE_ENTRE_VEHICULOS, MAXIMO_VEHICULOS } from "./limites.ts";
import type { Pasajes } from "./pasajes.ts";
import type { Pasos } from "./pasos.ts";
import type { Red } from "./red.ts";

export interface EnVehiculo {
  recorrido: number;
  /** Posiciones dentro de `Recorrido.paradas`. */
  subeEn: number;
  bajaEn: number;
}

/** Un viaje antes de dibujarlo: qué se toma y cuánto cuesta. Sin vehículos es ir a pie. */
export interface Plan {
  segundos: number;
  centavos: number;
  aPie: number;
  vehiculos: EnVehiculo[];
  /** Segundos a pie antes de cada vehículo y después del último: una más que los vehículos. */
  caminatas: number[];
}

export interface Pedido {
  /** Segundos a pie desde el origen hasta cada parada y desde cada parada al destino; -1 si no se llega. */
  acceso: Int32Array;
  salida: Int32Array;
  /** Segundos yendo todo a pie; -1 si es demasiado. */
  todoAPie: number;
  /** Un 1 en cada recorrido que se puede usar. */
  sirve: Uint8Array;
  /** Un 1 en cada pasada desde la que un bloqueo no deja seguir. */
  cortada: Uint8Array;
  horarios: Horarios;
  paso: number;
  /** Segundos de más a pie que se perdonan al descartar un viaje. */
  holgura: number;
  /** Lo más que puede tardar un viaje, sabiendo lo que tarda el más rápido. */
  tope: (masRapido: number) => number;
}

export function buscarPlanes(red: Red, pasos: Pasos, pedido: Pedido): Plan[] {
  const { acceso, salida, sirve, cortada, horarios, paso, tope } = pedido;
  const subidas = new Frentes(red.paradas, red.pasajes.rebaja);
  const bajadas = new Frentes(red.paradas, red.pasajes.rebaja);
  const destino = new Destino(tope, pedido.holgura);
  if (pedido.todoAPie >= 0) destino.agregar(pedido.todoAPie, 0, pedido.todoAPie, 0, -1);
  const aBordo = new ABordo();
  const { alBajar, alEsperar, alSubir } = calcularCotas(red, pasos, salida, sirve, cortada, paso);

  /** ¿Sobra aunque lo que falta sea lo mínimo posible? `i` es la parada o la pasada, según la cota. */
  function sobraCon(cota: Cota, i: number, segundos: number, centavos: number, aPie: number): boolean {
    if (cota.aPie[i] >= SIN_LLEGAR) return true;
    return destino.sobra(segundos + cota.segundos[i], centavos + cota.centavos[i], aPie + cota.aPie[i]);
  }

  /** Deja una manera de estar en la parada lista para subir. */
  function esperarEn(
    parada: number, segundos: number, centavos: number, aPie: number, sistema: number, ronda: number, previa: number,
  ): void {
    if (sobraCon(alEsperar[MAXIMO_VEHICULOS - ronda], parada, segundos, centavos, aPie)) return;
    const nueva = subidas.agregar(parada, segundos, centavos, aPie, sistema);
    if (nueva < 0) return;
    subidas.ronda[nueva] = ronda;
    subidas.previa[nueva] = previa;
  }

  function recorrer(r: number, ronda: number): void {
    const { parada, llegada } = red;
    const { zona, precio, zonas } = red.pasajes;
    const ultima = red.inicio[r + 1] - 1;
    const tarifa = red.pasajes.tarifaDeRecorrido[r];
    const rebaja = red.pasajes.rebaja[tarifa];
    const sistema = rebaja > 0 ? tarifa : -1;
    const falta = alBajar[MAXIMO_VEHICULOS - ronda];
    const siSube = alSubir[MAXIMO_VEHICULOS - ronda + 1];
    const abre = horarios.abre[r];
    const cierra = horarios.cierra[r];

    aBordo.cuantos = 0;
    for (let i = red.inicio[r]; i <= ultima; i++) {
      const p = parada[i];
      if (i > red.inicio[r] && cortada[i - 1] === 1) aBordo.cuantos = 0;

      // Bajan todos.
      for (let q = 0; q < aBordo.cuantos; q++) {
        const segundos = aBordo.base[q] + llegada[i];
        const sube = aBordo.subio[q];
        const centavos = aBordo.pagado[q] + precio[(tarifa * zonas + zona[sube]) * zonas + zona[i]];
        const aPie = aBordo.aPie[q];
        if (sobraCon(falta, p, segundos, centavos, aPie)) continue;
        const nueva = bajadas.agregar(p, segundos, centavos, aPie, sistema);
        if (nueva < 0) continue;
        bajadas.ronda[nueva] = ronda;
        bajadas.previa[nueva] = aBordo.etiqueta[q];
        bajadas.subio[nueva] = sube;
        bajadas.bajo[nueva] = i;
        if (salida[p] >= 0) destino.agregar(segundos + salida[p], centavos, aPie + salida[p], ronda, nueva);
      }
      if (i === ultima) break;
      if (siSube.aPie[i] >= SIN_LLEGAR) continue;

      // Suben los que llegaron a esta parada en la ronda anterior.
      for (let e = subidas.primera[p]; e >= 0 && subidas.ronda[e] === ronda - 1; e = subidas.siguiente[e]) {
        if (subidas.segundos[e] > cierra) continue;
        const pagado = subidas.centavos[e];
        const aPie = subidas.aPie[e];
        if (sobraCon(siSube, i, subidas.segundos[e], pagado, aPie)) continue;
        aBordo.subir(
          red, tarifa, i, e,
          Math.max(subidas.segundos[e], abre) + red.espera[r] - llegada[i],
          pagado - (sistema >= 0 && subidas.sistema[e] === sistema ? rebaja : 0),
          aPie,
        );
      }
    }
  }

  function caminarAOtras(e: number, ronda: number): void {
    const p = red.parada[bajadas.bajo[e]];
    // Se pregunta otra vez: desde que se bajó aquí pueden haber aparecido viajes completos mejores.
    const falta = alBajar[MAXIMO_VEHICULOS - ronda];
    if (sobraCon(falta, p, bajadas.segundos[e], bajadas.centavos[e], bajadas.aPie[e])) return;
    pasos.preparar(p, paso);
    const { parada, segundos } = pasos;
    for (let i = pasos.desde[p]; i < pasos.hasta[p]; i++) {
      const camina = aEstePaso(segundos[i], paso);
      if (camina > A_PIE_ENTRE_VEHICULOS) break;
      esperarEn(
        parada[i],
        bajadas.segundos[e] + camina,
        bajadas.centavos[e],
        bajadas.aPie[e] + camina,
        camina <= A_PIE_CON_TRANSBORDO ? bajadas.sistema[e] : -1,
        ronda,
        e,
      );
    }
  }

  for (let p = 0; p < red.paradas; p++) {
    if (acceso[p] >= 0) esperarEn(p, acceso[p], 0, acceso[p], -1, 0, -1);
  }
  for (let ronda = 1; ronda <= MAXIMO_VEHICULOS; ronda++) {
    const desde = bajadas.cuantas;
    for (let r = 0; r < red.recorridos.length; r++) if (sirve[r] === 1) recorrer(r, ronda);
    if (ronda === MAXIMO_VEHICULOS) break;
    for (let e = desde; e < bajadas.cuantas; e++) if (bajadas.quitada[e] === 0) caminarAOtras(e, ronda);
  }
  return destino.planes(red, subidas, bajadas);
}

/** Quienes van en el vehículo mientras se avanza por un recorrido. */
class ABordo {
  cuantos = 0;
  /** Segundo en que habrían salido de la primera parada: sumando `llegada` da la hora en cada una. */
  base = new Int32Array(256);
  /** Lo gastado antes de subir, con la rebaja del transbordo ya restada. El pasaje se suma al bajar. */
  pagado = new Int32Array(256);
  aPie = new Int32Array(256);
  subio = new Int32Array(256);
  etiqueta = new Int32Array(256);

  /**
   * Sube alguien, salvo que otro que ya va a bordo le gane en todo hasta el final; y se saca a los que
   * el nuevo les gana. Van en el mismo vehículo, así que el que está adelante en tiempo o a pie lo sigue
   * estando. Lo único que puede darse vuelta es el pasaje: ver `pagaMenos`.
   */
  subir(red: Red, tarifa: number, i: number, etiqueta: number, base: number, pagado: number, aPie: number): void {
    const { pasajes } = red;
    const zona = pasajes.zona[i];
    const delante = pasajes.zonasDelante[i];
    for (let q = 0; q < this.cuantos; q++) {
      if (
        this.base[q] <= base &&
        this.aPie[q] <= aPie &&
        pagaMenos(pasajes, tarifa, delante, this.pagado[q], pasajes.zona[this.subio[q]], pagado, zona)
      ) {
        return;
      }
    }
    let quedan = 0;
    for (let q = 0; q < this.cuantos; q++) {
      const sobra =
        base <= this.base[q] &&
        aPie <= this.aPie[q] &&
        pagaMenos(pasajes, tarifa, delante, pagado, zona, this.pagado[q], pasajes.zona[this.subio[q]]);
      if (!sobra) this.copiar(q, quedan++);
    }
    this.cuantos = quedan + 1;
    if (this.cuantos > this.base.length) this.crecer();
    this.base[quedan] = base;
    this.pagado[quedan] = pagado;
    this.aPie[quedan] = aPie;
    this.subio[quedan] = i;
    this.etiqueta[quedan] = etiqueta;
  }

  private copiar(desde: number, hasta: number): void {
    if (desde === hasta) return;
    this.base[hasta] = this.base[desde];
    this.pagado[hasta] = this.pagado[desde];
    this.aPie[hasta] = this.aPie[desde];
    this.subio[hasta] = this.subio[desde];
    this.etiqueta[hasta] = this.etiqueta[desde];
  }

  private crecer(): void {
    const doble = (v: Int32Array<ArrayBuffer>): Int32Array<ArrayBuffer> => {
      const mayor = new Int32Array(2 * v.length);
      mayor.set(v);
      return mayor;
    };
    this.base = doble(this.base);
    this.pagado = doble(this.pagado);
    this.aPie = doble(this.aPie);
    this.subio = doble(this.subio);
    this.etiqueta = doble(this.etiqueta);
  }
}

/**
 * ¿El que llevaba gastado `pagado` y subió en la zona `zona` paga lo mismo o menos que el otro, se baje
 * donde se baje? Hay que mirar cada zona que falta recorrer: subir antes de la curva puede ser más
 * barato hasta la próxima parada y más caro hasta la última.
 */
function pagaMenos(
  { zonas, precio }: Pasajes, tarifa: number, delante: number,
  pagado: number, zona: number, otroPagado: number, otraZona: number,
): boolean {
  if (zona === otraZona) return pagado <= otroPagado;
  const fila = (tarifa * zonas + zona) * zonas;
  const otraFila = (tarifa * zonas + otraZona) * zonas;
  for (let z = 0; z < zonas; z++) {
    if (delante & (1 << z) && pagado + precio[fila + z] > otroPagado + precio[otraFila + z]) return false;
  }
  return true;
}

interface Final {
  segundos: number;
  centavos: number;
  aPie: number;
  vehiculos: number;
  bajada: number;
}

/**
 * El frente del destino, el único con holgura: un viaje sobra si hay otro igual o mejor en tiempo, pasaje y
 * vehículos que camina a lo más `holgura` segundos más.
 *
 * Para no entrar basta eso, pero para sacar a uno que ya estaba hay que ganarle de verdad. Si también se
 * perdonara al sacar, los perdones se sumarían (B saca a A, C saca a B…) y nadie sabría cuánto se perdió.
 * Por lo mismo no hay holgura en los frentes de cada parada: se sumaría una por vehículo.
 */
class Destino {
  private finales: Final[] = [];
  private masRapido = Infinity;
  private limite = Infinity;
  private readonly tope: (masRapido: number) => number;
  private readonly holgura: number;

  constructor(tope: (masRapido: number) => number, holgura: number) {
    this.tope = tope;
    this.holgura = holgura;
  }

  /**
   * ¿Una manera de ir por la mitad ya es peor que un viaje completo? Entonces no hay para qué seguirla.
   * Se pregunta decenas de miles de veces. El viaje que descartó a la última suele descartar también a la
   * siguiente, así que pasa al primer lugar.
   */
  sobra(segundos: number, centavos: number, aPie: number): boolean {
    if (segundos > this.limite) return true;
    const { finales } = this;
    for (let i = 0; i < finales.length; i++) {
      const f = finales[i];
      if (f.segundos <= segundos && f.centavos <= centavos && f.aPie <= aPie + this.holgura) {
        finales[i] = finales[0];
        finales[0] = f;
        return true;
      }
    }
    return false;
  }

  agregar(segundos: number, centavos: number, aPie: number, vehiculos: number, bajada: number): void {
    // Las rondas van en orden, así que ninguno de los que están usa más vehículos que el nuevo.
    if (this.sobra(segundos, centavos, aPie)) return;
    this.finales = this.finales.filter(
      (f) =>
        f.vehiculos < vehiculos || f.segundos < segundos || f.centavos < centavos || f.aPie < aPie,
    );
    this.finales.push({ segundos, centavos, aPie, vehiculos, bajada });
    this.masRapido = Math.min(this.masRapido, segundos);
    this.limite = this.tope(this.masRapido);
  }

  planes(red: Red, subidas: Frentes, bajadas: Frentes): Plan[] {
    return this.finales
      .filter((f) => f.segundos <= this.limite)
      .map(({ segundos, centavos, aPie, bajada }) => {
        // Se camina hacia atrás por las etiquetas; los segundos a pie de cada una son los de todo lo anterior.
        const vehiculos: EnVehiculo[] = [];
        const caminatas: number[] = [];
        let despues = aPie;
        for (let b = bajada; b >= 0; b = subidas.previa[bajadas.previa[b]]) {
          const recorrido = red.recorridoDePasada[bajadas.bajo[b]];
          const primera = red.inicio[recorrido];
          vehiculos.unshift({ recorrido, subeEn: bajadas.subio[b] - primera, bajaEn: bajadas.bajo[b] - primera });
          caminatas.unshift(despues - bajadas.aPie[b]);
          despues = bajadas.aPie[b];
        }
        caminatas.unshift(despues);
        return { segundos, centavos, aPie, vehiculos, caminatas };
      })
      .sort((p, q) => p.segundos - q.segundos || p.centavos - q.centavos || p.aPie - q.aPie);
  }
}
