import { ajustar } from "./ajustar.ts";
import { medir } from "./medir.ts";
import { usarAncho } from "../usarAncho.ts";

interface Props {
  texto: string;
  /** Alto disponible, en píxeles. */
  alto: number;
  renglones?: number;
}

/** Texto en mayúsculas estirado hasta llenar su lugar, como lo pinta un letrerista. */
export function Pintado({ texto, alto, renglones = 2 }: Props) {
  const [caja, ancho] = usarAncho<HTMLSpanElement>();
  const ajuste = ancho > 0 ? ajustar(texto.toLocaleUpperCase("es"), ancho, alto, medir, renglones) : null;
  return (
    <span className="pintado" ref={caja} style={{ height: alto }} aria-hidden="true">
      {ajuste?.renglones.map(({ texto: renglon, estirada }, i) => (
        <span key={i} style={{ fontSize: ajuste.letra, fontStretch: `${estirada}%` }}>
          {renglon}
        </span>
      ))}
    </span>
  );
}
