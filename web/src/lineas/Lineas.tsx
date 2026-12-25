import { useMemo, useState } from "react";
import { simplificar } from "../../../motor/src/buscar.ts";
import type { Ciudad, Modo, Recorrido } from "../../../motor/src/tipos.ts";
import { MODOS } from "../estado.ts";
import { Letrero } from "../letrero/Letrero.tsx";
import { bolivianos, conPuntos, enumerar, hora } from "../textos.ts";
import { COMO_SE_LLAMA, porLinea } from "./pinta.ts";

/** Todos los letreros, como en el puesto del letrerista. */
export function Lineas({ ciudad, elegida }: { ciudad: Ciudad; elegida: string | null }) {
  const [texto, setTexto] = useState("");
  const lineas = useMemo(() => porLinea(ciudad.recorridos), [ciudad]);
  if (elegida) return <Linea ciudad={ciudad} recorridos={lineas.get(elegida) ?? []} />;

  const buscado = simplificar(texto);
  const calza = (rs: Recorrido[]) =>
    rs.some((r) => ` ${simplificar([r.nombre, r.desde, r.hasta, ...r.por].join(" "))}`.includes(` ${buscado}`));
  const visibles = [...lineas].filter(([, rs]) => calza(rs));
  return (
    <>
      <h2>{conPuntos(lineas.size)} líneas</h2>
      <label className="campo">
        Busca por número o por un lugar donde pase
        <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {visibles.length === 0 && <p className="nota">Ninguna línea de las que conozco pasa por «{texto.trim()}».</p>}
      {MODOS.map((modo) => (
        <Grupo key={modo} modo={modo} lineas={visibles.filter(([, rs]) => rs[0].modo === modo)} />
      ))}
    </>
  );
}

function Grupo({ modo, lineas }: { modo: Modo; lineas: [string, Recorrido[]][] }) {
  if (lineas.length === 0) return null;
  const orden = [...lineas].sort(([, [a]], [, [b]]) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  return (
    <section>
      <h3>{COMO_SE_LLAMA[modo].varios}</h3>
      <ul className="letreros">
        {orden.map(([linea, [primero]]) => (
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
  const precios = [...new Set(tarifa.zonas?.flat() ?? [tarifa.centavos])].sort((a, b) => a - b);
  const [habil] = primero.horario;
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
        Cuesta {precios.length === 1 ? bolivianos(precios[0]) : `entre ${bolivianos(precios[0])} y ${bolivianos(precios.at(-1)!)}, según hasta dónde vayas`}.
        {tarifa.transbordo !== undefined && ` Si vienes de otra línea del mismo sistema, pagas ${bolivianos(tarifa.transbordo)} más.`}
      </p>
      {habil && (
        <p>
          De lunes a viernes pasa de {hora(enCuartos(habil[0]))} a {hora(enCuartos(habil[1]))}, cada {Math.round(primero.cada / 60)} minutos más o menos.
        </p>
      )}
    </article>
  );
}

/** En el mapa hay horas como 22:02. Nadie corta el servicio a las 22:02. */
const enCuartos = (minutos: number): number => 15 * Math.round(minutos / 15);
