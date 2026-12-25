import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import type { Ciudad, Punto } from "../../../motor/src/tipos.ts";
import { aPantalla } from "./camara.ts";
import { alCambiarTema } from "./colores.ts";
import { oirGestos, type Agarrada, type Punta } from "./gestos.ts";
import { Pintor, type Escena } from "./pintor.ts";

export interface ManejoDelMapa {
  /** Mueve al viajero sin volver a armar la página: pasa muchas veces por segundo. */
  viajero(donde: Punto | null): void;
  /** Le da el teclado. */
  enfocar(): void;
}

interface Props {
  ciudad: Ciudad;
  escena: Omit<Escena, "viajero">;
  /** Cuando cambia, el mapa vuela a mostrar todo lo que haya. */
  encuadre: string;
  ref: Ref<ManejoDelMapa>;
  /** `alcance` son los metros que tapa la yema del dedo con el mapa a esta escala. */
  alTocar(donde: Punto, en: Punto, alcance: number): void;
  alArrastrar(punta: Punta, donde: Punto, termino: boolean): void;
  /** Lo que estaba en un lugar de la pantalla ya está en otro. */
  alMover(): void;
  /** Lo que va abajo, al lado del crédito. */
  pie: ReactNode;
  children: ReactNode;
}

/** A cuántos píxeles del dedo se agarra una punta del viaje, o su ruta. */
const AGARRE = 24;

export function Mapa({ ciudad, escena, encuadre, ref, alTocar, alArrastrar, alMover, pie, children }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const pintor = useRef<Pintor | null>(null);
  // Los gestos se conectan una sola vez; siempre leen lo último de aquí.
  const ahora = useRef({ escena, alTocar, alArrastrar, alMover });
  useEffect(() => {
    ahora.current = { escena, alTocar, alArrastrar, alMover };
  });

  useEffect(() => {
    const p = new Pintor(lienzo.current!, ciudad);
    pintor.current = p;
    const medida = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width === 0) return;
      p.medir(contentRect.width, contentRect.height);
      ahora.current.alMover();
    });
    medida.observe(caja.current!);
    const dejarTema = alCambiarTema(() => p.cambioDeColores());
    const dejarGestos = oirGestos(lienzo.current!, p, {
      tocar: (donde, en) => ahora.current.alTocar(donde, en, AGARRE / p.camara.escala),
      arrastrar: (punta, donde, termino) => ahora.current.alArrastrar(punta, donde, termino),
      mover: () => ahora.current.alMover(),
      puntaEn: (en) => {
        const { desde, hasta } = ahora.current.escena;
        const siEsta = (punta: Punta, donde: Punto | null, arriba: number): Agarrada | null => {
          if (!donde) return null;
          const q = aPantalla(p.camara, p.vista, donde);
          return Math.hypot(q.x - en.x, q.y - arriba - en.y) < AGARRE ? { punta, en: q } : null;
        };
        // El alfiler del destino se agarra por la cabeza, que está más arriba que el punto.
        return siEsta("hasta", hasta, 20) ?? siEsta("desde", desde, 0);
      },
    });
    return () => {
      medida.disconnect();
      dejarTema();
      dejarGestos();
      p.apagar();
    };
  }, [ciudad]);

  useEffect(() => pintor.current?.poner(escena), [escena]);
  const mostrarTodo = () => {
    pintor.current?.mostrarTodo(!sinMovimiento());
    ahora.current.alMover();
  };
  useEffect(mostrarTodo, [encuadre]);
  const acercar = (veces: number) => {
    pintor.current?.acercarAlCentro(veces, !sinMovimiento());
    alMover();
  };

  useImperativeHandle(ref, () => ({
    viajero: (viajero) => pintor.current?.poner({ viajero }),
    enfocar: () => lienzo.current?.focus({ preventScroll: true }),
  }));

  return (
    <div className="mapa" ref={caja}>
      <canvas
        ref={lienzo}
        tabIndex={0}
        role="application"
        aria-label="Mapa de La Paz y El Alto. Se mueve con las flechas, se acerca con más y menos, y con Enter se marca el centro."
      />
      <span className="mapa-mira" />
      <div className="mapa-botones">
        <button type="button" onClick={() => acercar(1.7)} aria-label="Acercar el mapa">
          +
        </button>
        <button type="button" onClick={() => acercar(1 / 1.7)} aria-label="Alejar el mapa">
          −
        </button>
        <button type="button" onClick={mostrarTodo} aria-label="Ver todo el viaje">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
          </svg>
        </button>
      </div>
      <div className="mapa-pie">
        {pie}
        <p className="mapa-credito">
          Datos de{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>
        </p>
      </div>
      {children}
    </div>
  );
}

export const sinMovimiento = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
