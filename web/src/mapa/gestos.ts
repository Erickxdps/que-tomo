/** Dedos, ratón y teclado sobre el mapa. */
import type { Punto } from "../../../motor/src/tipos.ts";
import { acercar, aMundo, correr } from "./camara.ts";
import type { Pintor } from "./pintor.ts";

export type Punta = "desde" | "hasta";

/** Una punta del viaje y dónde está ahora en la pantalla. */
export interface Agarrada {
  punta: Punta;
  en: Punto;
}

export interface Oidos {
  /** Un toque sin arrastrar. `en` va en píxeles del mapa. */
  tocar(donde: Punto, en: Punto): void;
  /** Qué punta del viaje está bajo el dedo, si hay alguna. */
  puntaEn(en: Punto): Agarrada | null;
  arrastrar(punta: Punta, donde: Punto, termino: boolean): void;
  /** El mapa se movió. */
  mover(): void;
}

/** Hasta aquí, un dedo tembloroso sigue siendo un toque. */
const TEMBLOR = 8;
const PASO_DE_TECLA = 70;

export function oirGestos(lienzo: HTMLCanvasElement, pintor: Pintor, oidos: Oidos): () => void {
  const dedos = new Map<number, Punto>();
  let empezo: Punto | null = null;
  let agarrada: Agarrada | null = null;
  let seMovio = false;

  const enElMapa = (e: MouseEvent): Punto => {
    const caja = lienzo.getBoundingClientRect();
    return { x: e.clientX - caja.left, y: e.clientY - caja.top };
  };
  const mundo = (en: Punto) => aMundo(pintor.camara, pintor.vista, en);
  /** Se corre lo mismo que el dedo: si se la tomó por un costado, no salta hasta él. */
  const arrastrar = ({ punta, en }: Agarrada, dedo: Punto, termino: boolean) =>
    oidos.arrastrar(punta, mundo({ x: en.x + dedo.x - empezo!.x, y: en.y + dedo.y - empezo!.y }), termino);

  const bajar = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const en = enElMapa(e);
    lienzo.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, en);
    if (dedos.size > 1) {
      // Con otro dedo ya es un pellizco. Lo que se venía arrastrando queda donde estaba, con el nombre de ese lugar.
      const [primero] = dedos.values();
      if (agarrada && seMovio) arrastrar(agarrada, primero, true);
      agarrada = null;
      seMovio = true;
      return;
    }
    empezo = en;
    seMovio = false;
    agarrada = oidos.puntaEn(en);
  };

  const mover = (e: PointerEvent) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) {
      lienzo.style.cursor = oidos.puntaEn(enElMapa(e)) ? "grab" : "";
      return;
    }
    const en = enElMapa(e);
    if (!seMovio && Math.hypot(en.x - empezo!.x, en.y - empezo!.y) < TEMBLOR) return;
    seMovio = true;
    if (agarrada) arrastrar(agarrada, en, false);
    else if (dedos.size === 1) {
      pintor.mover(correr(pintor.camara, en.x - antes.x, en.y - antes.y), true);
      oidos.mover();
    } else {
      const otro = [...dedos].find(([id]) => id !== e.pointerId)![1];
      const veces = distancia(en, otro) / Math.max(1, distancia(antes, otro));
      const medio = { x: (en.x + otro.x) / 2, y: (en.y + otro.y) / 2 };
      const corrida = correr(pintor.camara, (en.x - antes.x) / 2, (en.y - antes.y) / 2);
      pintor.mover(acercar(corrida, pintor.vista, veces, medio), true);
      oidos.mover();
    }
    dedos.set(e.pointerId, en);
  };

  const soltar = (e: PointerEvent) => {
    // Si el sistema cancela el gesto, puede no decir dónde: vale el último lugar que se conoce.
    const en = e.type === "pointercancel" ? dedos.get(e.pointerId) : enElMapa(e);
    if (!dedos.delete(e.pointerId) || !en) return;
    if (agarrada && seMovio) arrastrar(agarrada, en, true);
    else if (!seMovio && e.type === "pointerup") oidos.tocar(mundo(en), en);
    if (dedos.size === 0) {
      agarrada = null;
      pintor.soltar();
    }
  };

  let quieto: ReturnType<typeof setTimeout> | undefined;
  const rueda = (e: WheelEvent) => {
    e.preventDefault();
    const veces = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.0016));
    pintor.mover(acercar(pintor.camara, pintor.vista, veces, enElMapa(e)), true);
    oidos.mover();
    clearTimeout(quieto);
    quieto = setTimeout(() => pintor.soltar(), 140);
  };

  const dosToques = (e: MouseEvent) => {
    pintor.mover(acercar(pintor.camara, pintor.vista, 2, enElMapa(e)), false);
    oidos.mover();
  };

  const tecla = (e: KeyboardEvent) => {
    // Con esas teclas son atajos del navegador: volver atrás, agrandar la letra.
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter") {
      const { ancho, alto } = pintor.vista;
      const centro = { x: ancho / 2, y: alto / 2 };
      e.preventDefault();
      return oidos.tocar(mundo(centro), centro);
    }
    const flechas: Record<string, [number, number]> = {
      ArrowLeft: [PASO_DE_TECLA, 0],
      ArrowRight: [-PASO_DE_TECLA, 0],
      ArrowUp: [0, PASO_DE_TECLA],
      ArrowDown: [0, -PASO_DE_TECLA],
    };
    if (flechas[e.key]) pintor.mover(correr(pintor.camara, ...flechas[e.key]), false);
    else if (e.key === "+" || e.key === "=") pintor.acercarAlCentro(1.6, false);
    else if (e.key === "-") pintor.acercarAlCentro(1 / 1.6, false);
    else return;
    e.preventDefault();
    oidos.mover();
  };

  const cancelar = new AbortController();
  const { signal } = cancelar;
  lienzo.addEventListener("pointerdown", bajar, { signal });
  lienzo.addEventListener("pointermove", mover, { signal });
  lienzo.addEventListener("pointerup", soltar, { signal });
  lienzo.addEventListener("pointercancel", soltar, { signal });
  lienzo.addEventListener("wheel", rueda, { signal, passive: false });
  lienzo.addEventListener("dblclick", dosToques, { signal });
  lienzo.addEventListener("keydown", tecla, { signal });
  return () => {
    clearTimeout(quieto);
    cancelar.abort();
  };
}

const distancia = (a: Punto, b: Punto): number => Math.hypot(a.x - b.x, a.y - b.y);
