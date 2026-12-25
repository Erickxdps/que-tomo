/** Hacia dónde mira el mapa. Todo en metros, con el norte arriba; la pantalla tiene la `y` al revés. */
import type { Marco, Punto } from "../../../motor/src/tipos.ts";

export interface Camara extends Punto {
  /** Píxeles por metro. */
  escala: number;
}

export interface Vista {
  ancho: number;
  alto: number;
}

export interface Caja {
  oeste: number;
  sur: number;
  este: number;
  norte: number;
}

const MAS_CERCA = 2.5;

export const aPantalla = (c: Camara, v: Vista, p: Punto): Punto => ({
  x: v.ancho / 2 + (p.x - c.x) * c.escala,
  y: v.alto / 2 - (p.y - c.y) * c.escala,
});

export const aMundo = (c: Camara, v: Vista, p: Punto): Punto => ({
  x: c.x + (p.x - v.ancho / 2) / c.escala,
  y: c.y - (p.y - v.alto / 2) / c.escala,
});

/** Mueve el mapa tantos píxeles. */
export const correr = (c: Camara, dx: number, dy: number): Camara => ({
  ...c,
  x: c.x - dx / c.escala,
  y: c.y + dy / c.escala,
});

/** Acerca o aleja sin que se mueva lo que está debajo del dedo. */
export function acercar(c: Camara, v: Vista, veces: number, dedo: Punto): Camara {
  const debajo = aMundo(c, v, dedo);
  const escala = c.escala * veces;
  return {
    escala,
    x: debajo.x - (dedo.x - v.ancho / 2) / escala,
    y: debajo.y + (dedo.y - v.alto / 2) / escala,
  };
}

/** Píxeles que hay que dejar libres en cada borde. */
export interface Margen {
  arriba: number;
  derecha: number;
  abajo: number;
  izquierda: number;
}

/** La cámara que muestra toda la caja dentro de los márgenes. */
export function encuadrar(v: Vista, { oeste, sur, este, norte }: Caja, margen: Margen): Camara {
  const cabe = (pixeles: number, metros: number) => Math.max(40, pixeles) / Math.max(300, metros);
  const escala = Math.min(
    cabe(v.ancho - margen.izquierda - margen.derecha, este - oeste),
    cabe(v.alto - margen.arriba - margen.abajo, norte - sur),
    MAS_CERCA,
  );
  return {
    x: (oeste + este) / 2 + (margen.derecha - margen.izquierda) / 2 / escala,
    y: (sur + norte) / 2 + (margen.arriba - margen.abajo) / 2 / escala,
    escala,
  };
}

/** El mapa siempre tapa toda la ventana: ni se aleja tanto ni se corre tanto que se le vea el borde. */
export function limitar(c: Camara, v: Vista, marco: Marco): Camara {
  const escala = Math.min(MAS_CERCA, Math.max(v.ancho / marco.ancho, v.alto / marco.alto, c.escala));
  const entre = (n: number, lado: number, todo: number) => {
    const medio = lado / 2 / escala;
    return Math.min(todo - medio, Math.max(medio, n));
  };
  return { x: entre(c.x, v.ancho, marco.ancho), y: entre(c.y, v.alto, marco.alto), escala };
}

export function cajaDe(trazos: Iterable<ArrayLike<number>>): Caja {
  const caja = { oeste: Infinity, sur: Infinity, este: -Infinity, norte: -Infinity };
  for (const trazo of trazos) {
    for (let i = 0; i < trazo.length; i += 2) {
      caja.oeste = Math.min(caja.oeste, trazo[i]);
      caja.este = Math.max(caja.este, trazo[i]);
      caja.sur = Math.min(caja.sur, trazo[i + 1]);
      caja.norte = Math.max(caja.norte, trazo[i + 1]);
    }
  }
  return caja;
}
