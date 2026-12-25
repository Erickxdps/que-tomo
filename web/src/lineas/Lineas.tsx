import { useMemo, useState } from "react";
import { preciosDe } from "../../../motor/src/pasajes.ts";
import type { Ciudad, Modo, Recorrido } from "../../../motor/src/tipos.ts";
import { MODOS } from "../estado.ts";
import { Letrero } from "../letrero/Letrero.tsx";
import { bolivianos, conPuntos, duracion, enumerar } from "../textos.ts";
import { EL_ALTO } from "../viaje/pasos.ts";
import { buscarLineas, ficharLineas, type Ficha } from "./buscar.ts";
import { cuandoPasa } from "./horario.ts";
import { COMO_SE_LLAMA } from "./pinta.ts";

/** Todos los letreros, como en el puesto del letrerista. */
export function Lineas({ ciudad, elegida }: { ciudad: Ciudad; elegida: string | null }) {
  const [texto, setTexto] = useState("");
  const lineas = useMemo(() => ficharLineas(ciudad), [ciudad]);
  if (elegida) return <Linea ciudad={ciudad} recorridos={lineas.find((f) => f.linea === elegida)?.recorridos ?? []} />;

  const visibles = buscarLineas(lineas, texto);
  return (
    <>
      <h2>{conPuntos(lineas.length)} líneas</h2>
      <label className="campo">
        Busca por número o por un lugar donde pare
        <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {visibles.length === 0 && <p className="nota">Ninguna línea de las que conozco para en «{texto.trim()}».</p>}
      {MODOS.map((modo) => (
        <Grupo key={modo} modo={modo} lineas={visibles.filter((f) => f.recorridos[0].modo === modo)} />
      ))}
    </>
  );
}

function Grupo({ modo, lineas }: { modo: Modo; lineas: Ficha[] }) {
  if (lineas.length === 0) return null;
  const orden = [...lineas].sort((a, b) => a.recorridos[0].nombre.localeCompare(b.recorridos[0].nombre, "es", { numeric: true }));
  return (
    <section>
      <h3>{COMO_SE_LLAMA[modo].varios}</h3>
      <ul className="letreros">
        {orden.map(({ linea, recorridos: [primero] }) => (
          <li key={linea}>
            <a href={`#linea-${linea}`}>
              <Letrero recorrido={primero} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Linea({ ciudad, recorridos }: { ciudad: Ciudad; recorridos: Recorrido[] }) {
  const [primero] = recorridos;
  if (!primero) return <p className="nota">No conozco esa línea.</p>;
  const tarifa = ciudad.tarifas.get(primero.tarifa)!;
  const precios = [...new Set(recorridos.flatMap((r) => preciosDe(r, tarifa)))].sort((a, b) => a - b);
  const cruzaDeCiudad = recorridos.some(({ zona }) => zona.includes(EL_ALTO) && zona.some((z) => z !== EL_ALTO));
  return (
    <article className="linea">
      <p>
        <a href="#lineas">Todas las líneas</a>
      </p>
      <h2>{primero.nombre}</h2>
      <ul className="sentidos">
        {recorridos.map((r) => (
          <li key={r.id}>
            <Letrero recorrido={r} />
            {r.por.length > 0 && <p>Pasa por {enumerar(r.por)}.</p>}
          </li>
        ))}
      </ul>
      {recorridos.length === 1 && (
        <p className="nota">En el mapa solo está este sentido. La vuelta existe, pero todavía nadie la dibujó.</p>
      )}
      <p>
        Cuesta {precios.length === 1 ? bolivianos(precios[0]) : `entre ${bolivianos(precios[0])} y ${bolivianos(precios.at(-1)!)}, según dónde subas y bajes`}.
        {cruzaDeCiudad && " De El Alto a La Paz es lo que suelen cobrar: nadie publicó la tarifa de 2026."}
        {tarifa.transbordo !== undefined && ` Si vienes de otra línea del mismo sistema, pagas ${bolivianos(tarifa.transbordo)} más.`}
      </p>
      <p>
        {cuandoPasa(primero.horario)} {primero.modo !== "teleferico" && "En la calle puede variar. "}
        Se calcula una espera de {duracion(primero.cada / 2)}.
      </p>
    </article>
  );
}
