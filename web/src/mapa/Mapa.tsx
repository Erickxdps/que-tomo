import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import type { Ciudad, Punto } from "../../../motor/src/tipos.ts";
import { aPantalla } from "./camara.ts";
import { alCambiarTema } from "./colores.ts";
import { oirGestos, type Punta } from "./gestos.ts";
import { Pintor, type Escena } from "./pintor.ts";

export interface ManejoDelMapa {
  /** Mueve al viajero sin volver a armar la página: pasa muchas veces por segundo. */
  viajero(donde: Punto | null): void;
  mostrarTodo(): void;
  mostrar(donde: Punto): void;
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
  alMover(): void;
  children: ReactNode;
}

/** A cuántos píxeles del dedo se agarra una punta del viaje, o su ruta. */
const AGARRE = 24;

export function Mapa({ ciudad, escena, encuadre, ref, alTocar, alArrastrar, alMover, children }: Props) {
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
      if (contentRect.width > 0) p.medir(contentRect.width, contentRect.height);
    });
    medida.observe(caja.current!);
    const dejarTema = alCambiarTema(() => p.cambioDeColores());
    const dejarGestos = oirGestos(lienzo.current!, p, {
      tocar: (donde, en) => ahora.current.alTocar(donde, en, AGARRE / p.camara.escala),
      arrastrar: (punta, donde, termino) => ahora.current.alArrastrar(punta, donde, termino),
      mover: () => ahora.current.alMover(),
      puntaEn: (en) => {
        const { desde, hasta } = ahora.current.escena;
        // El alfiler del destino se agarra por la cabeza, que está más arriba que el punto.
        const lejos = (punta: Punto | null, arriba: number) => {
          if (!punta) return Infinity;
          const q = aPantalla(p.camara, p.vista, punta);
          return Math.hypot(q.x - en.x, q.y - arriba - en.y);
        };
        if (lejos(hasta, 20) < AGARRE) return "hasta";
        return lejos(desde, 0) < AGARRE ? "desde" : null;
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
  useEffect(() => pintor.current?.mostrarTodo(!sinMovimiento()), [encuadre]);

  useImperativeHandle(ref, () => ({
    viajero: (viajero) => pintor.current?.poner({ viajero }),
    mostrarTodo: () => pintor.current?.mostrarTodo(!sinMovimiento()),
    mostrar: ({ x, y }) =>
      pintor.current?.mostrar({ oeste: x - 500, este: x + 500, sur: y - 500, norte: y + 500 }, !sinMovimiento()),
  }));

  return (
    <div className="mapa" ref={caja}>
      <canvas
        ref={lienzo}
        tabIndex={0}
        role="application"
        aria-label="Mapa de La Paz y El Alto. Se mueve con las flechas y se acerca con más y menos."
      />
      <div className="mapa-botones">
        <button type="button" onClick={() => pintor.current?.acercarAlCentro(1.7, !sinMovimiento())} aria-label="Acercar el mapa">
          +
        </button>
        <button type="button" onClick={() => pintor.current?.acercarAlCentro(1 / 1.7, !sinMovimiento())} aria-label="Alejar el mapa">
          −
        </button>
        <button type="button" onClick={() => pintor.current?.mostrarTodo(!sinMovimiento())} aria-label="Ver todo el viaje">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
          </svg>
        </button>
      </div>
      {children}
      <p className="mapa-credito">
        Mapa: ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}

export const sinMovimiento = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
