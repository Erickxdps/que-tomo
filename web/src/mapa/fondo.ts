/**
 * El relieve y las calles, dibujados una vez y guardados como imagen.
 *
 * Son 68.000 cuadras: dibujarlas en cada cuadro trabaría un celular modesto. Se guarda una imagen más
 * grande que la ventana; al mover el mapa solo se la corre o se la estira, y se vuelve a dibujar bien
 * cuando el dedo se queda quieto o la imagen ya no alcanza.
 */
import type { Ciudad } from "../../../motor/src/tipos.ts";
import { aMundo, type Camara, type Vista } from "./camara.ts";
import { CallesEnCuadros, GRUPOS } from "./calles.ts";
import type { Colores } from "./colores.ts";
import { sombrear } from "./sombras.ts";

/** Cuántas veces la ventana mide la imagen guardada, a lo ancho y a lo alto. */
const HOLGADO = 1.5;

export class Fondo {
  readonly #ciudad: Ciudad;
  readonly #calles: CallesEnCuadros;
  readonly #imagen = document.createElement("canvas");
  #relieve: HTMLCanvasElement | null = null;
  #hechaPara: { camara: Camara; vista: Vista } | null = null;

  constructor(ciudad: Ciudad) {
    this.#ciudad = ciudad;
    this.#calles = new CallesEnCuadros(ciudad.calles);
  }

  cambioDeColores(): void {
    this.#relieve = null;
    this.#hechaPara = null;
  }

  /** ¿La imagen guardada está a la escala justa y tapa toda la ventana? */
  sirve(camara: Camara, vista: Vista): boolean {
    const hecha = this.#hechaPara;
    if (!hecha || hecha.vista.ancho !== vista.ancho || hecha.vista.alto !== vista.alto) return false;
    const sobra = (lado: number) => ((HOLGADO - 1) * lado) / 2 / camara.escala;
    return (
      Math.abs(hecha.camara.escala / camara.escala - 1) < 1e-6 &&
      Math.abs(hecha.camara.x - camara.x) <= sobra(vista.ancho) &&
      Math.abs(hecha.camara.y - camara.y) <= sobra(vista.alto)
    );
  }

  hacer(camara: Camara, vista: Vista, densidad: number, colores: Colores): void {
    const ancho = Math.ceil(vista.ancho * HOLGADO * densidad);
    const alto = Math.ceil(vista.alto * HOLGADO * densidad);
    if (this.#imagen.width !== ancho) this.#imagen.width = ancho;
    if (this.#imagen.height !== alto) this.#imagen.height = alto;
    const ctx = this.#imagen.getContext("2d")!;
    const grande = { ancho: vista.ancho * HOLGADO, alto: vista.alto * HOLGADO };
    const escala = camara.escala * densidad;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${colores.alto.join()})`;
    ctx.fillRect(0, 0, ancho, alto);
    // Desde aquí se dibuja en metros, con el norte arriba.
    ctx.setTransform(escala, 0, 0, -escala, ancho / 2 - camara.x * escala, alto / 2 + camara.y * escala);

    const { paso, columnas, filas } = this.#ciudad.relieve;
    ctx.imageSmoothingQuality = "high";
    ctx.save();
    ctx.scale(1, -1);
    ctx.drawImage(this.#sombras(colores), -paso / 2, -(filas - 0.5) * paso, columnas * paso, filas * paso);
    ctx.restore();

    const arriba = aMundo(camara, grande, { x: 0, y: 0 });
    const abajo = aMundo(camara, grande, { x: grande.ancho, y: grande.alto });
    const caja = { oeste: arriba.x, norte: arriba.y, este: abajo.x, sur: abajo.y };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    GRUPOS.forEach(({ metros, desde }, grupo) => {
      if (camara.escala < desde) return;
      ctx.strokeStyle = grupo === GRUPOS.length - 1 ? colores.avenida : colores.calle;
      ctx.lineWidth = Math.max(metros, [0.5, 0.45, 0.9, 1.6][grupo] / camara.escala);
      for (const dibujo of this.#calles.dibujos(grupo, caja)) ctx.stroke(dibujo);
    });
    this.#hechaPara = { camara, vista };
  }

  /** Pega la imagen guardada donde le toca, corrida o estirada si la cámara ya se movió. */
  pegar(ctx: CanvasRenderingContext2D, camara: Camara, vista: Vista): void {
    const hecha = this.#hechaPara;
    if (!hecha) return;
    const veces = camara.escala / hecha.camara.escala;
    const ancho = hecha.vista.ancho * HOLGADO * veces;
    const alto = hecha.vista.alto * HOLGADO * veces;
    const x = vista.ancho / 2 + (hecha.camara.x - camara.x) * camara.escala - ancho / 2;
    const y = vista.alto / 2 - (hecha.camara.y - camara.y) * camara.escala - alto / 2;
    ctx.drawImage(this.#imagen, x, y, ancho, alto);
  }

  #sombras({ bajo, alto, fuerza }: Colores): HTMLCanvasElement {
    if (!this.#relieve) {
      const { relieve } = this.#ciudad;
      this.#relieve = document.createElement("canvas");
      this.#relieve.width = relieve.columnas;
      this.#relieve.height = relieve.filas;
      const puntos = sombrear(relieve, bajo, alto, fuerza);
      this.#relieve.getContext("2d")!.putImageData(new ImageData(puntos, relieve.columnas, relieve.filas), 0, 0);
    }
    return this.#relieve;
  }
}
