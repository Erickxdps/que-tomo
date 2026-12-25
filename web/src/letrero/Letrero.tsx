import type { Recorrido } from "../../../motor/src/tipos.ts";
import { conArticulo, numeroDe, pintaDe } from "../lineas/pinta.ts";
import { Pintado } from "./Pintado.tsx";

/** El letrero del parabrisas: de dónde viene, qué línea es y a dónde va. */
export function Letrero({ recorrido, alto = 34 }: { recorrido: Recorrido; alto?: number }) {
  const { desde, hasta } = recorrido;
  const { fondo, tinta } = pintaDe(recorrido);
  return (
    <span className="letrero" role="img" aria-label={`Letrero: ${conArticulo(recorrido)}, de ${desde} a ${hasta}`}>
      <span className="letrero-punta">
        <Pintado texto={desde} alto={alto} />
      </span>
      <span className="letrero-numero" style={fondo ? { background: fondo, color: tinta } : undefined}>
        <Pintado texto={numeroDe(recorrido)} alto={alto} renglones={1} />
      </span>
      <span className="letrero-punta">
        <Pintado texto={hasta} alto={alto} />
      </span>
    </span>
  );
}

/** El número solo, para una lista: «212», «Amarilla». */
export function Placa({ recorrido }: { recorrido: Pick<Recorrido, "nombre" | "color"> }) {
  const { fondo, tinta } = pintaDe(recorrido);
  return (
    <span className="placa" style={fondo ? { background: fondo, color: tinta } : undefined}>
      {numeroDe(recorrido)}
    </span>
  );
}
