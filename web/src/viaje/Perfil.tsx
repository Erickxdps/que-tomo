/** El viaje visto de costado. Al pasar el dedo, dice por dónde se va en cada minuto. */
import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Ciudad, Perfil as Alturas, Viaje } from "../../../motor/src/tipos.ts";
import { conArticulo, numeroDe } from "../lineas/pinta.ts";
import { altura, conPuntos, hora } from "../textos.ts";
import { usarAncho } from "../usarAncho.ts";
import { sinMovimiento } from "../mapa/Mapa.tsx";
import { suelo, trazador, trozosDe, type Escala, type Trozo } from "./dibujo.ts";
import { alturaEnElMomento, posicionEn } from "./posicion.ts";

interface Props {
  ciudad: Ciudad;
  viaje: Viaje;
  perfil: Alturas;
  escala: Escala;
  /** A qué hora se sale, en minutos del día. */
  sale: number;
  /** Recorre el viaje una vez al entrar, para mostrar que el mapa y el perfil son el mismo camino. */
  pasearAlEntrar: boolean;
  /** Avisa qué segundo del viaje se está mirando, o `null` si ninguno. */
  alMirar(segundo: number | null): void;
}

const ALTO = 168;
const CUADRO = { alto: ALTO, arriba: 32, abajo: 30, lados: 14 };
/** Lo que dura el paseo de punta a punta, en milisegundos. */
const PASEO = 2600;
/** Lo que espera antes de salir, mientras el mapa termina de acomodarse. */
const ANTES_DE_SALIR = 600;

export function Perfil({ ciudad, viaje, perfil, escala, sale, pasearAlEntrar, alMirar }: Props) {
  const [caja, ancho] = usarAncho<HTMLDivElement>();
  const [segundo, setSegundo] = useState<number | null>(null);
  const [paseando, setPaseando] = useState(() => pasearAlEntrar && !sinMovimiento());
  const total = viaje.segundos;

  const mirar = (nuevo: number | null) => {
    setSegundo(nuevo);
    alMirar(nuevo);
  };
  const avanzar = useEffectEvent((parte: number) => mirar(parte < 1 ? Math.max(0, parte) * total : null));

  // Al cambiar de viaje, el nuevo empieza sin nadie en camino.
  const anterior = useRef(viaje);
  useEffect(() => {
    if (anterior.current === viaje) return;
    anterior.current = viaje;
    setSegundo(null);
    setPaseando(false);
  }, [viaje]);

  useEffect(() => {
    if (!paseando) return;
    let cuadro = 0;
    let empezo = 0;
    const paso = (ahora: number) => {
      empezo ||= ahora + ANTES_DE_SALIR;
      const parte = (ahora - empezo) / PASEO;
      avanzar(parte);
      if (parte < 1) cuadro = requestAnimationFrame(paso);
      else setPaseando(false);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [paseando]);

  const dibujo = useMemo(() => {
    if (ancho === 0) return null;
    // El viaje que se mira ocupa todo el ancho; en la lista, en cambio, todos comparten la escala de tiempo.
    const t = trazador({ ...escala, dura: total }, { ...CUADRO, ancho });
    return { ...t, trozos: trozosDe(viaje, perfil, t), suelo: suelo(ciudad, viaje, perfil, t, ALTO - CUADRO.abajo + 8) };
  }, [ancho, ciudad, viaje, perfil, escala, total]);

  const enElDedo = (e: PointerEvent<SVGSVGElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const parte = (e.clientX - left - CUADRO.lados) / (width - 2 * CUADRO.lados);
    setPaseando(false);
    mirar(Math.min(1, Math.max(0, parte)) * total);
  };
  const conTeclas = (e: KeyboardEvent) => {
    const pasos: Record<string, number> = { ArrowRight: 60, ArrowUp: 60, ArrowLeft: -60, ArrowDown: -60, PageUp: 600, PageDown: -600 };
    if (e.key === "Home") mirar(0);
    else if (e.key === "End") mirar(total);
    else if (pasos[e.key]) mirar(Math.min(total, Math.max(0, (segundo ?? 0) + pasos[e.key])));
    else return;
    setPaseando(false);
    e.preventDefault();
  };

  const [primero, ultimo] = [alturaEnElMomento(perfil, 0), alturaEnElMomento(perfil, total)];
  const donde = segundo === null ? null : posicionEn(ciudad, viaje, segundo);
  const metros = segundo === null ? 0 : alturaEnElMomento(perfil, segundo);
  const queHace = donde && comoVa(ciudad, viaje, donde.tramo, donde.esperando);
  const minuto = Math.round((segundo ?? 0) / 60);

  return (
    <section className="perfil" aria-label="Alturas del viaje">
      <div className="perfil-dice">
        <p>
          {queHace ? (
            <>
              <strong>Minuto {minuto}.</strong> {queHace}, a {altura(metros)}
            </>
          ) : (
            desnivel(primero, ultimo)
          )}
        </p>
        {!sinMovimiento() && (
          <button type="button" onClick={() => setPaseando(true)} disabled={paseando}>
            Recorrer
          </button>
        )}
      </div>
      <div ref={caja}>
        {dibujo && (
          <svg
            width={ancho}
            height={ALTO}
            role="slider"
            tabIndex={0}
            aria-label="Minuto del viaje"
            aria-valuemin={0}
            aria-valuemax={Math.round(total / 60)}
            aria-valuenow={minuto}
            aria-valuetext={queHace ? `Minuto ${minuto}: ${queHace}, a ${conPuntos(Math.round(metros))} metros` : desnivel(primero, ultimo)}
            onPointerDown={enElDedo}
            onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons > 0) && enElDedo(e)}
            onPointerLeave={(e) => e.pointerType === "mouse" && mirar(null)}
            onKeyDown={conTeclas}
          >
            <path className="suelo" d={dibujo.suelo} />
            <Trozos ciudad={ciudad} viaje={viaje} trozos={dibujo.trozos} />
            <Nombres ciudad={ciudad} viaje={viaje} perfil={perfil} trozos={dibujo.trozos} x={dibujo.x} y={dibujo.y} />
            <text className="perfil-hora" x={CUADRO.lados} y={ALTO - 5}>
              {hora(sale)}
            </text>
            <text className="perfil-hora" x={ancho - CUADRO.lados} y={ALTO - 5} textAnchor="end">
              {hora(sale + total / 60)}
            </text>
            {segundo !== null && (
              <g className="viajero">
                <line x1={dibujo.x(segundo)} x2={dibujo.x(segundo)} y1={14} y2={ALTO - CUADRO.abajo + 8} />
                <circle cx={dibujo.x(segundo)} cy={dibujo.y(metros)} r={7} />
              </g>
            )}
          </svg>
        )}
      </div>
    </section>
  );
}

/** Los tramos con su dibujo: paso de cebra, espera o el color de la línea. */
export function Trozos({ ciudad, viaje, trozos, fino = false }: { ciudad: Ciudad; viaje: Viaje; trozos: Trozo[]; fino?: boolean }) {
  const capas = (t: Trozo) => {
    if (t.clase === "a-pie") return ["asfalto", "franja"];
    return t.clase === "espera" ? ["espera"] : ["borde", "linea"];
  };
  const orden = ["espera", "a-pie", "vehiculo"];
  return (
    <g className={fino ? "trozos fino" : "trozos"}>
      {[...trozos]
        .sort((a, b) => orden.indexOf(a.clase) - orden.indexOf(b.clase))
        .flatMap((t) => {
          const tramo = viaje.tramos[t.tramo];
          const color = tramo.tipo === "en-vehiculo" ? ciudad.recorridos[tramo.recorrido].color : "";
          return capas(t).map((capa) => (
            <path
              key={`${t.tramo} ${capa}`}
              className={capa}
              d={t.d}
              style={capa === "linea" && color ? { stroke: color } : undefined}
            />
          ));
        })}
    </g>
  );
}

/** El nombre de cada línea arriba de su tramo, si cabe sin pisar al anterior. */
function Nombres({
  ciudad, viaje, perfil, trozos, x, y,
}: { ciudad: Ciudad; viaje: Viaje; perfil: Alturas; trozos: Trozo[]; x: (s: number) => number; y: (m: number) => number }) {
  let libre = 0;
  return trozos
    .filter((t) => t.clase === "vehiculo")
    .map((t) => {
      const tramo = viaje.tramos[t.tramo];
      if (tramo.tipo === "a-pie") return null;
      const nombre = numeroDe(ciudad.recorridos[tramo.recorrido]);
      const largo = nombre.length * 8.2 + 6;
      const medio = (x(t.desde) + x(t.hasta)) / 2;
      if (medio - largo / 2 < libre) return null;
      libre = medio + largo / 2;
      // Se mira el punto más alto de todo lo que queda debajo del texto, no solo el del medio.
      const porPixel = (t.hasta - t.desde) / (x(t.hasta) - x(t.desde));
      const alturas = [-0.5, -0.25, 0, 0.25, 0.5].map((parte) => {
        const momento = (t.desde + t.hasta) / 2 + parte * largo * porPixel;
        return y(alturaEnElMomento(perfil, Math.min(viaje.segundos, Math.max(0, momento))));
      });
      const techo = Math.min(...alturas);
      return (
        <text key={t.tramo} className="perfil-linea" x={medio} y={techo - 12} textAnchor="middle">
          {nombre}
        </text>
      );
    });
}

function comoVa(ciudad: Ciudad, viaje: Viaje, tramo: number, esperando: boolean): string {
  const t = viaje.tramos[tramo];
  if (t.tipo === "a-pie") return "A pie";
  const linea = conArticulo(ciudad.recorridos[t.recorrido]);
  return `${esperando ? "Esperando" : "En"} ${linea}`;
}

function desnivel(sale: number, llega: number): string {
  const metros = Math.round(Math.abs(sale - llega) / 10) * 10;
  if (metros < 40) return `Casi plano: todo el viaje cerca de los ${altura(sale)}.`;
  return `${llega < sale ? "Bajas" : "Subes"} ${conPuntos(metros)} metros: de ${conPuntos(10 * Math.round(sale / 10))} a ${altura(llega)}.`;
}
