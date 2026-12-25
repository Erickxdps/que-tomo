/**
 * El letrero grande de arriba. Es el formulario: a los lados, de dónde se sale y a dónde se va; al
 * centro va el número que hay que tomar, que es justo lo que falta saber.
 */
import type { Recorrido } from "../../../motor/src/tipos.ts";
import type { Sitio } from "../estado.ts";
import { numeroDe, pintaDe } from "../lineas/pinta.ts";
import type { Punta } from "../mapa/gestos.ts";
import { Pintado } from "./Pintado.tsx";

interface Props {
  desde: Sitio | null;
  hasta: Sitio | null;
  /** Lo primero que hay que tomar. `null` si todavía no se sabe; `"a-pie"` si conviene caminar. */
  toma: Recorrido | "a-pie" | null;
  /** Cambia cada vez que se voltea el letrero, para repetir el giro. */
  vuelta: number;
  alCambiar(punta: Punta): void;
}

const ALTO = 58;

export function LetreroDelViaje({ desde, hasta, toma, vuelta, alCambiar }: Props) {
  const pinta = toma && toma !== "a-pie" ? pintaDe(toma) : null;
  const numero = toma === null ? "¿?" : toma === "a-pie" ? "A pie" : numeroDe(toma);
  return (
    <div className="letrero grande" key={vuelta} data-volteado={vuelta > 0 || undefined}>
      <Extremo titulo="Sales de" sitio={desde} falta="¿Dónde estás?" alTocar={() => alCambiar("desde")} />
      <div className="letrero-numero" style={pinta?.fondo ? { background: pinta.fondo, color: pinta.tinta } : undefined}>
        <span className="letrero-titulo">{toma === "a-pie" ? "Ve" : "Toma"}</span>
        <Pintado texto={numero} alto={ALTO} renglones={1} />
        <span className="solo-lector" role="status">
          {toma === null ? "" : toma === "a-pie" ? "Conviene ir a pie" : `Toma ${toma.nombre}`}
        </span>
      </div>
      <Extremo titulo="Vas a" sitio={hasta} falta="¿A dónde vas?" alTocar={() => alCambiar("hasta")} />
    </div>
  );
}

function Extremo({ titulo, sitio, falta, alTocar }: { titulo: string; sitio: Sitio | null; falta: string; alTocar(): void }) {
  const texto = sitio?.nombre ?? falta;
  return (
    <button
      type="button"
      className={sitio ? "letrero-punta" : "letrero-punta vacia"}
      aria-label={sitio ? `${titulo} ${sitio.nombre}. Cambiar` : falta}
      onClick={alTocar}
    >
      <span className="letrero-titulo">{titulo}</span>
      <Pintado texto={texto} alto={ALTO} />
    </button>
  );
}
