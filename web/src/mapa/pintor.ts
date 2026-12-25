/** Dibuja el mapa en el canvas: el fondo guardado y encima lo que cambia. */
import type { Ciudad, Punto, Viaje } from "../../../motor/src/tipos.ts";
import type { BloqueoEnElMapa } from "../bloqueos/avisos.ts";
import { numeroDe, pintaDe } from "../lineas/pinta.ts";
import { LETRA } from "../letrero/medir.ts";
import { aLoLargo, trazoABordo } from "../viaje/posicion.ts";
import { acercar, aPantalla, cajaDe, encuadrar, limitar, type Caja, type Camara, type Vista } from "./camara.ts";
import { leerColores, type Colores } from "./colores.ts";
import { Fondo } from "./fondo.ts";
import { Rotulos } from "./rotulos.ts";

export interface Escena {
  viaje: Viaje | null;
  /** Recorridos que se miran sueltos, sin viaje. */
  recorridos: number[];
  desde: Punto | null;
  hasta: Punto | null;
  bloqueos: BloqueoEnElMapa[];
  /** Dónde va el viajero cuando se pasa el dedo por el perfil. */
  viajero: Punto | null;
}

/** Lo que dura el vuelo de la cámara de un viaje a otro. */
const VUELO = 420;
/** El bloqueo se ve aunque se mire la ciudad entera. */
const BLOQUEO_MINIMO = 9;
/** Dónde se prueba poner el número de la línea, en partes de su tramo: en el medio y, si está ocupado, a los lados. */
const LUGARES_DE_PLACA = [0.5, 0.35, 0.65, 0.2, 0.8];
/** Lo que tapan los botones y los créditos, en píxeles. Arriba hace falta lugar para la cabeza del alfiler. */
const MARGEN = { arriba: 46, derecha: 66, abajo: 66, izquierda: 26 };

export class Pintor {
  readonly #lienzo: HTMLCanvasElement;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #ciudad: Ciudad;
  readonly #fondo: Fondo;
  readonly #rotulos: Rotulos;
  readonly #lineas: Path2D[];
  #colores: Colores;
  #vista: Vista = { ancho: 1, alto: 1 };
  #densidad = 1;
  #camara: Camara;
  #escena: Escena = { viaje: null, recorridos: [], desde: null, hasta: null, bloqueos: [], viajero: null };
  #cuadro = 0;
  #vuelo: { de: Camara; a: Camara; empezo: number } | null = null;
  #enGesto = false;
  /** Se está mostrando todo. Si cambia el tamaño de la ventana, se vuelve a acomodar. */
  #todoALaVista = true;

  constructor(lienzo: HTMLCanvasElement, ciudad: Ciudad) {
    this.#lienzo = lienzo;
    this.#ctx = lienzo.getContext("2d")!;
    this.#ciudad = ciudad;
    this.#fondo = new Fondo(ciudad);
    this.#rotulos = new Rotulos(ciudad);
    this.#lineas = ciudad.recorridos.map(({ trazo }) => dibujoDe(trazo));
    this.#colores = leerColores(lienzo);
    this.#camara = { x: ciudad.marco.ancho / 2, y: ciudad.marco.alto / 2, escala: 0.03 };
  }

  get camara(): Camara {
    return this.#camara;
  }

  get vista(): Vista {
    return this.#vista;
  }

  poner(escena: Partial<Escena>): void {
    this.#escena = { ...this.#escena, ...escena };
    this.#pedir();
  }

  medir(ancho: number, alto: number): void {
    this.#vista = { ancho, alto };
    this.#densidad = Math.min(2, devicePixelRatio || 1);
    this.#lienzo.width = Math.round(ancho * this.#densidad);
    this.#lienzo.height = Math.round(alto * this.#densidad);
    if (this.#todoALaVista) this.mostrarTodo(false);
    else this.#camara = limitar(this.#camara, this.#vista, this.#ciudad.marco);
    this.#pedir();
  }

  cambioDeColores(): void {
    this.#colores = leerColores(this.#lienzo);
    this.#fondo.cambioDeColores();
    this.#pedir();
  }

  mover(camara: Camara, enGesto: boolean): void {
    this.#vuelo = null;
    this.#todoALaVista = false;
    this.#enGesto = enGesto;
    this.#camara = limitar(camara, this.#vista, this.#ciudad.marco);
    this.#pedir();
  }

  soltar(): void {
    this.#enGesto = false;
    this.#pedir();
  }

  acercarAlCentro(veces: number, volando: boolean): void {
    this.#ir(acercar(this.#camara, this.#vista, veces, { x: this.#vista.ancho / 2, y: this.#vista.alto / 2 }), volando);
  }

  mostrar(caja: Caja, volando: boolean): void {
    this.#ir(encuadrar(this.#vista, caja, MARGEN), volando);
  }

  /** Muestra entero lo que haya: el viaje, las líneas que se miran o la ciudad. */
  mostrarTodo(volando: boolean): void {
    const { viaje, recorridos, desde, hasta } = this.#escena;
    const trazos: ArrayLike<number>[] = viaje
      ? viaje.tramos.map((t) => (t.tipo === "a-pie" ? t.trazo : trazoABordo(this.#ciudad.recorridos[t.recorrido], t)))
      : recorridos.map((r) => this.#ciudad.recorridos[r].trazo);
    for (const punta of [desde, hasta]) if (punta && recorridos.length === 0) trazos.push([punta.x, punta.y]);
    if (trazos.length === 0) trazos.push(...this.#ciudad.recorridos.map((r) => r.trazo));
    this.mostrar(cajaDe(trazos), volando);
    this.#todoALaVista = true;
  }

  #ir(a: Camara, volando: boolean): void {
    this.#todoALaVista = false;
    const destino = limitar(a, this.#vista, this.#ciudad.marco);
    this.#vuelo = volando ? { de: this.#camara, a: destino, empezo: performance.now() } : null;
    if (!volando) this.#camara = destino;
    this.#pedir();
  }

  #pedir(): void {
    if (this.#cuadro === 0) this.#cuadro = requestAnimationFrame((ahora) => this.#dibujar(ahora));
  }

  apagar(): void {
    cancelAnimationFrame(this.#cuadro);
    this.#cuadro = -1;
  }

  #volar(ahora: number): void {
    if (!this.#vuelo) return;
    const { de, a, empezo } = this.#vuelo;
    const t = Math.min(1, Math.max(0, (ahora - empezo) / VUELO));
    const suave = 1 - (1 - t) ** 3;
    this.#camara = {
      x: de.x + (a.x - de.x) * suave,
      y: de.y + (a.y - de.y) * suave,
      escala: de.escala * (a.escala / de.escala) ** suave,
    };
    if (t === 1) this.#vuelo = null;
  }

  #dibujar(ahora: number): void {
    this.#cuadro = 0;
    this.#volar(ahora);
    const quieta = !this.#vuelo && !this.#enGesto;
    const ctx = this.#ctx;
    if (quieta && !this.#fondo.sirve(this.#camara, this.#vista)) {
      this.#fondo.hacer(this.#camara, this.#vista, this.#densidad, this.#colores);
    }
    ctx.setTransform(this.#densidad, 0, 0, this.#densidad, 0, 0);
    ctx.fillStyle = `rgb(${this.#colores.alto.join()})`;
    ctx.fillRect(0, 0, this.#vista.ancho, this.#vista.alto);
    this.#fondo.pegar(ctx, this.#camara, this.#vista);

    this.#apartar();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    this.#red();
    this.#viaje();
    this.#bloqueos();
    this.#puntas();
    this.#nombres();
    this.#viajero();
    if (this.#vuelo) this.#pedir();
  }

  /** Todo lo que mide en metros se dibuja con la cámara puesta; los anchos se dan en píxeles. */
  #enMetros(dibujar: (pixeles: (n: number) => number) => void): void {
    const ctx = this.#ctx;
    const { x, y, escala } = this.#camara;
    const e = escala * this.#densidad;
    ctx.save();
    ctx.setTransform(e, 0, 0, -e, (this.#vista.ancho * this.#densidad) / 2 - x * e, (this.#vista.alto * this.#densidad) / 2 + y * e);
    dibujar((n) => n / escala);
    ctx.restore();
  }

  #red(): void {
    const { viaje, recorridos } = this.#escena;
    const ctx = this.#ctx;
    const { tinta, papel } = this.#colores;
    const sueltas = !viaje && recorridos.length === 0;
    this.#enMetros((px) => {
      const trazar = (r: number, ancho: number, color: string) => {
        ctx.lineWidth = px(ancho);
        ctx.strokeStyle = color;
        ctx.stroke(this.#lineas[r]);
      };
      const todos = this.#ciudad.recorridos;
      if (sueltas) {
        ctx.globalAlpha = 0.4;
        todos.forEach((r, i) => r.color || trazar(i, 1.2, tinta));
        ctx.globalAlpha = 1;
      }
      // El teleférico siempre se ve: es lo que todos usan para ubicarse.
      ctx.globalAlpha = sueltas ? 1 : 0.35;
      for (const modo of ["pumakatari", "teleferico"] as const) {
        if (modo === "pumakatari" && !sueltas) continue;
        todos.forEach((r, i) => r.modo === modo && trazar(i, modo === "teleferico" ? 5 : 3.4, sueltas ? tinta : papel));
        todos.forEach((r, i) => r.modo === modo && trazar(i, modo === "teleferico" ? 3 : 1.8, r.color));
      }
      ctx.globalAlpha = 1;
      for (const r of recorridos) this.#vehiculo(this.#lineas[r], todos[r].color, px);
    });
    for (const r of recorridos) for (const nudo of this.#ciudad.recorridos[r].paradas) this.#parada(nudo, 2.6);
  }

  #vehiculo(linea: Path2D, color: string, px: (n: number) => number): void {
    const ctx = this.#ctx;
    const { papel, tinta } = this.#colores;
    const capas: [number, string][] = [[11, papel], [8, tinta]];
    if (color) capas.push([5, color]);
    for (const [ancho, pinta] of capas) {
      ctx.lineWidth = px(ancho);
      ctx.strokeStyle = pinta;
      ctx.stroke(linea);
    }
  }

  #viaje(): void {
    const { viaje } = this.#escena;
    if (!viaje) return;
    const ctx = this.#ctx;
    const { recorridos } = this.#ciudad;
    this.#enMetros((px) => {
      for (const t of viaje.tramos) {
        if (t.tipo === "a-pie") this.#pasoDeCebra(dibujoDe(t.trazo), px);
      }
      for (const t of viaje.tramos) {
        if (t.tipo === "en-vehiculo") {
          this.#vehiculo(dibujoDe(trazoABordo(recorridos[t.recorrido], t)), recorridos[t.recorrido].color, px);
        }
      }
    });
    for (const t of viaje.tramos) {
      if (t.tipo === "a-pie") continue;
      const { paradas } = recorridos[t.recorrido];
      this.#parada(paradas[t.subeEn], 4.5);
      this.#parada(paradas[t.bajaEn], 4.5);
    }
    ctx.font = `700 14px ${LETRA}, sans-serif`;
    for (const t of viaje.tramos) {
      if (t.tipo === "a-pie") continue;
      const r = recorridos[t.recorrido];
      const trazo = trazoABordo(r, t);
      LUGARES_DE_PLACA.some((parte) => this.#placa(numeroDe(r), pintaDe(r), aLoLargo(trazo, 0, trazo.length / 2 - 1, parte)));
    }
    for (const t of viaje.tramos) {
      const trazo = t.tipo === "a-pie" ? t.trazo : trazoABordo(recorridos[t.recorrido], t);
      this.#rotulos.ocupar(enPantalla(trazo, this.#camara, this.#vista));
    }
  }

  #pasoDeCebra(camino: Path2D, px: (n: number) => number): void {
    const ctx = this.#ctx;
    const { asfalto, franja, papel } = this.#colores;
    ctx.save();
    for (const [ancho, color] of [[11, papel], [9, asfalto]] as const) {
      ctx.lineWidth = px(ancho);
      ctx.strokeStyle = color;
      ctx.stroke(camino);
    }
    ctx.lineCap = "butt";
    ctx.lineWidth = px(7);
    ctx.strokeStyle = franja;
    ctx.setLineDash([px(3), px(3)]);
    ctx.stroke(camino);
    ctx.restore();
  }

  #parada(nudo: number, radio: number): void {
    const { x, y } = this.#ciudad.calles;
    const p = aPantalla(this.#camara, this.#vista, { x: x[nudo], y: y[nudo] });
    this.#circulo(p, radio, this.#colores.papel, 2);
  }

  #circulo({ x, y }: Punto, radio: number, relleno: string, borde: number): void {
    const ctx = this.#ctx;
    ctx.beginPath();
    ctx.arc(x, y, radio, 0, 2 * Math.PI);
    ctx.fillStyle = relleno;
    ctx.fill();
    ctx.lineWidth = borde;
    ctx.strokeStyle = this.#colores.tinta;
    ctx.stroke();
  }

  /** El número de la línea sobre su tramo, como una placa. Devuelve `false` si ahí no hay lugar. */
  #placa(texto: string, { fondo, tinta }: { fondo: string; tinta: string }, en: Punto): boolean {
    const ctx = this.#ctx;
    const colores = this.#colores;
    const p = aPantalla(this.#camara, this.#vista, en);
    const ancho = ctx.measureText(texto).width + 14;
    const [x, y] = [p.x - ancho / 2, p.y - 12];
    if (!this.#rotulos.reservar(x, y, ancho, 24)) return false;
    ctx.beginPath();
    ctx.roundRect(x, y, ancho, 24, 4);
    ctx.fillStyle = fondo || colores.papel;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = colores.tinta;
    ctx.stroke();
    ctx.fillStyle = fondo ? tinta : colores.tinta;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, p.x, p.y + 1);
    return true;
  }

  /** Guarda el lugar de lo que siempre se tiene que ver, para que ningún texto lo tape. */
  #apartar(): void {
    const { desde, hasta, bloqueos } = this.#escena;
    const guardar = (donde: Punto, izquierda: number, arriba: number, ancho: number, alto: number) => {
      const { x, y } = aPantalla(this.#camara, this.#vista, donde);
      this.#rotulos.reservar(x - izquierda, y - arriba, ancho, alto);
    };
    this.#rotulos.empezar();
    if (desde) guardar(desde, 9, 9, 18, 18);
    if (hasta) guardar(hasta, 13, 36, 26, 38);
    for (const b of bloqueos) {
      const radio = this.#radio(b);
      guardar(b, radio, radio, 2 * radio, 2 * radio);
    }
  }

  #radio = ({ radio }: BloqueoEnElMapa): number => Math.max(BLOQUEO_MINIMO, radio * this.#camara.escala);

  /** Un bloqueo es un círculo con rayas en diagonal, como la cinta de peligro. */
  #bloqueos(): void {
    const ctx = this.#ctx;
    const { tinta, papel } = this.#colores;
    for (const b of this.#escena.bloqueos) {
      const p = aPantalla(this.#camara, this.#vista, b);
      const radio = this.#radio(b);
      if (b.dudoso) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.lineCap = "butt";
        this.#circulo(p, radio, papel, 3);
        ctx.restore();
        continue;
      }
      ctx.save();
      this.#circulo(p, radio, papel, 3);
      ctx.clip();
      ctx.beginPath();
      for (let d = -2 * radio; d < 2 * radio; d += 7) {
        ctx.moveTo(p.x + d, p.y + radio);
        ctx.lineTo(p.x + d + 2 * radio, p.y - radio);
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = tinta;
      ctx.stroke();
      ctx.restore();
    }
  }

  #puntas(): void {
    const { desde, hasta } = this.#escena;
    const { tinta, papel } = this.#colores;
    if (desde) {
      const p = aPantalla(this.#camara, this.#vista, desde);
      this.#circulo(p, 8, tinta, 3);
      this.#circulo(p, 3.5, papel, 0.01);
    }
    if (hasta) this.#alfiler(aPantalla(this.#camara, this.#vista, hasta));
  }

  #alfiler({ x, y }: Punto): void {
    const ctx = this.#ctx;
    const { tinta, papel } = this.#colores;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 4, y - 9, x - 12, y - 14, x - 12, y - 23);
    ctx.arc(x, y - 23, 12, Math.PI, 0);
    ctx.bezierCurveTo(x + 12, y - 14, x + 4, y - 9, x, y);
    ctx.closePath();
    ctx.fillStyle = tinta;
    ctx.strokeStyle = papel;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - 23, 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = papel;
    ctx.fill();
  }

  #nombres(): void {
    const ctx = this.#ctx;
    const { tinta, papel } = this.#colores;
    ctx.font = `600 13px ${LETRA}, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = papel;
    ctx.fillStyle = tinta;
    const { ancho, alto } = this.#vista;
    for (const rotulo of this.#rotulos.visibles(this.#camara.escala)) {
      const p = aPantalla(this.#camara, this.#vista, rotulo);
      if (p.x < 0 || p.y < Rotulos.alto || p.x > ancho || p.y > alto - Rotulos.alto) continue;
      const largo = ctx.measureText(rotulo.texto).width;
      if (p.x - largo / 2 < 2 || p.x + largo / 2 > ancho - 2) continue;
      if (!this.#rotulos.reservar(p.x - largo / 2, p.y - Rotulos.alto / 2, largo, Rotulos.alto)) continue;
      ctx.strokeText(rotulo.texto, p.x, p.y);
      ctx.fillText(rotulo.texto, p.x, p.y);
    }
  }

  #viajero(): void {
    const { viajero } = this.#escena;
    if (!viajero) return;
    const p = aPantalla(this.#camara, this.#vista, viajero);
    this.#circulo(p, 11, this.#colores.papel, 3);
    this.#circulo(p, 5, this.#colores.tinta, 0.01);
  }
}

/** El trazo en píxeles, con puntos de más donde la línea es larga. */
function enPantalla(trazo: ArrayLike<number>, camara: Camara, vista: Vista): Punto[] {
  const puntos: Punto[] = [];
  for (let i = 0; i < trazo.length; i += 2) {
    const p = aPantalla(camara, vista, { x: trazo[i], y: trazo[i + 1] });
    const antes = puntos.at(-1);
    if (antes) {
      const partes = Math.min(200, Math.floor(Math.hypot(p.x - antes.x, p.y - antes.y) / 10));
      for (let k = 1; k < partes; k++) {
        puntos.push({ x: antes.x + ((p.x - antes.x) * k) / partes, y: antes.y + ((p.y - antes.y) * k) / partes });
      }
    }
    puntos.push(p);
  }
  return puntos;
}

function dibujoDe(trazo: ArrayLike<number>): Path2D {
  const dibujo = new Path2D();
  for (let i = 0; i < trazo.length; i += 2) {
    if (i === 0) dibujo.moveTo(trazo[0], trazo[1]);
    else dibujo.lineTo(trazo[i], trazo[i + 1]);
  }
  return dibujo;
}
