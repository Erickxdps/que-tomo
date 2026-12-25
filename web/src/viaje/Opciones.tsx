import { useMemo } from "react";
import type { Ciudad, Viaje } from "../../../motor/src/tipos.ts";
import { Letrero, Placa } from "../letrero/Letrero.tsx";
import type { Respuesta } from "../motor/mensajes.ts";
import { bolivianos, duracion } from "../textos.ts";
import { usarAncho } from "../usarAncho.ts";
import { suelo, trazador, trozosDe, type Escala } from "./dibujo.ts";
import { claveDe, pasosDe, queToma, RAZONES, type Paso } from "./pasos.ts";
import { Trozos } from "./Perfil.tsx";

interface Props {
  ciudad: Ciudad;
  respuesta: Respuesta;
  escala: Escala;
  elegido: number;
  destino: string;
  alElegir(clave: string): void;
}

export function Opciones({ ciudad, respuesta, escala, elegido, destino, alElegir }: Props) {
  return (
    <ol className="opciones">
      {respuesta.viajes.map((viaje, i) => (
        <li key={claveDe(viaje)} className={i === elegido ? "opcion elegida" : "opcion"}>
          <button type="button" aria-expanded={i === elegido} onClick={() => alElegir(claveDe(viaje))}>
            <span className="opcion-tiempo">{duracion(viaje.segundos)}</span>
            <span className="opcion-precio">{viaje.centavos === 0 ? "Gratis" : bolivianos(viaje.centavos)}</span>
            <Miniatura ciudad={ciudad} respuesta={respuesta} numero={i} escala={escala} />
            <span className="opcion-lineas">
              {queToma(viaje).map((r, k) => (
                <Placa key={k} recorrido={ciudad.recorridos[r]} />
              ))}
              <span>{viaje.vehiculos === 0 ? "Todo a pie" : `${duracion(viaje.aPie)} a pie`}</span>
            </span>
            {viaje.razones.length > 0 && <span className="opcion-razon">{viaje.razones.map((r) => RAZONES[r]).join(". ")}</span>}
          </button>
          {i === elegido && <Pasos ciudad={ciudad} viaje={viaje} destino={destino} />}
        </li>
      ))}
    </ol>
  );
}

const CUADRO = { alto: 44, arriba: 7, abajo: 5, lados: 5 };

/** El mismo perfil, chico. Todos comparten la escala: el más largo a lo ancho es el que más tarda. */
function Miniatura({ ciudad, respuesta, numero, escala }: { ciudad: Ciudad; respuesta: Respuesta; numero: number; escala: Escala }) {
  const [caja, ancho] = usarAncho<HTMLSpanElement>();
  const [viaje, perfil] = [respuesta.viajes[numero], respuesta.perfiles[numero]];
  const dibujo = useMemo(() => {
    if (ancho === 0) return null;
    const t = trazador(escala, { ...CUADRO, ancho });
    return { trozos: trozosDe(viaje, perfil, t), suelo: suelo(ciudad, viaje, perfil, t, CUADRO.alto) };
  }, [ancho, ciudad, viaje, perfil, escala]);
  return (
    <span className="miniatura" ref={caja} aria-hidden="true">
      {dibujo && (
        <svg width={ancho} height={CUADRO.alto}>
          <path className="suelo" d={dibujo.suelo} />
          <Trozos ciudad={ciudad} viaje={viaje} trozos={dibujo.trozos} fino />
        </svg>
      )}
    </span>
  );
}

function Pasos({ ciudad, viaje, destino }: { ciudad: Ciudad; viaje: Viaje; destino: string }) {
  const pasos = pasosDe(ciudad, viaje, destino);
  return (
    <div className="pasos">
      <ol>
        {pasos.map((paso) => (
          <li key={paso.tramo} className={paso.tipo}>
            {paso.tipo === "a-pie" ? <APie paso={paso} /> : <ABordo ciudad={ciudad} paso={paso} />}
          </li>
        ))}
        <li className="llegada">
          <h3>Llegas a {destino}</h3>
        </li>
      </ol>
      <p className="nota">
        Puede tomar entre {duracion(viaje.minimo)} y {duracion(viaje.maximo)}, según la espera y el tráfico. Con trancadera, más.
      </p>
    </div>
  );
}

function APie({ paso }: { paso: Extract<Paso, { tipo: "a-pie" }> }) {
  return (
    <>
      <h3>{paso.titulo}</h3>
      <p>{paso.detalle}</p>
    </>
  );
}

function ABordo({ ciudad, paso }: { ciudad: Ciudad; paso: Extract<Paso, { tipo: "en-vehiculo" }> }) {
  const recorrido = ciudad.recorridos[paso.recorrido];
  return (
    <>
      <span className="riel" style={recorrido.color ? { background: recorrido.color } : undefined} />
      <Letrero recorrido={recorrido} />
      <dl>
        <div>
          <dt>Sube en</dt>
          <dd>{paso.sube}</dd>
        </div>
        <div>
          <dt>Baja en</dt>
          <dd>{paso.baja}</dd>
        </div>
      </dl>
      <p>
        Esperas unos {paso.espera} y vas {paso.aBordo} a bordo. Pagas {paso.paga}.
      </p>
      {paso.tambien && <p>También te sirve: {paso.tambien}.</p>}
    </>
  );
}

