import { useEffect, useMemo, useState } from "react";
import { aGrados, aMetros } from "../../../motor/src/marco.ts";
import { nombrarPunto } from "../../../motor/src/buscar.ts";
import type { Ciudad } from "../../../motor/src/tipos.ts";
import type { Marcado } from "../estado.ts";
import { cuantos } from "../textos.ts";
import { TIPOS, type TipoDeBloqueo } from "./avisos.ts";
import type { BloqueoDeTodos, Compartir } from "./usarAvisos.ts";

interface Props {
  ciudad: Ciudad;
  /** Los que marcó la persona en su mapa. */
  propios: Marcado[];
  avisados: BloqueoDeTodos[];
  compartir: Compartir | null;
  /** Cuántas líneas cortan los bloqueos seguros. */
  cortadas: number;
  alQuitar(bloqueo: Marcado): void;
}

/** Lo que queda a la vista el resultado de avisar o votar, en milisegundos. */
const SE_LEE = 10_000;

export function Bloqueos({ ciudad, propios, avisados, compartir, cortadas, alQuitar }: Props) {
  const [dice, setDice] = useState("");
  useEffect(() => {
    if (!dice) return;
    const reloj = setTimeout(() => setDice(""), SE_LEE);
    return () => clearTimeout(reloj);
  }, [dice]);
  // Buscar cómo se llama un lugar es recorrer toda la ciudad.
  const nombres = useMemo(
    () => new Map(avisados.map((b) => [b.id, nombrarPunto(ciudad, aMetros(ciudad.marco, b.lat, b.lon))])),
    [ciudad, avisados],
  );
  if (propios.length + avisados.length === 0) return dice && <p role="status">{dice}</p>;

  const mandar = async (pedido: Promise<string>) => {
    try {
      setDice(await pedido);
    } catch (error) {
      setDice(error instanceof Error ? error.message : String(error));
    }
  };
  const compartirPropio = async (mio: Marcado, tipo: TipoDeBloqueo): Promise<string> => {
    const deTodos = await compartir!.avisar(tipo, aGrados(ciudad.marco, mio));
    // Pasa a la lista de todos y la marca propia ya no hace falta. Pero si se juntó con otro aviso que no la tapa, se queda.
    const suyo = aMetros(ciudad.marco, deTodos.lat, deTodos.lon);
    if (Math.hypot(suyo.x - mio.x, suyo.y - mio.y) <= deTodos.radio) alQuitar(mio);
    return deTodos.estado === "confirmado"
      ? "Alguien ya lo había avisado. Contigo queda confirmado, y los viajes de todos lo esquivan."
      : "Avisaste a los demás. Cuando otra persona lo confirme, los viajes de todos lo van a esquivar.";
  };
  const opinar = async (id: number, sigue: boolean): Promise<string> => {
    await compartir!.votar(id, sigue);
    return sigue ? "Gracias por confirmar." : "Gracias por avisar que ya pasó.";
  };
  const seguros = propios.length + avisados.filter(esSeguro).length;
  return (
    <section className="bloqueos" aria-labelledby="bloqueos">
      <h2 id="bloqueos">Bloqueos</h2>
      <p>
        {seguros === 0
          ? "Por ahora los viajes no cambian."
          : cortadas === 0
            ? "Ninguna de las líneas que conozco pasa por ahí."
            : `${cuantos(cortadas, "línea no puede", "líneas no pueden")} pasar por ahí. Tus viajes lo esquivan.`}
      </p>
      <ul>
        {propios.map((b) => (
          <li key={`${b.x} ${b.y}`}>
            <h3>{b.nombre}</h3>
            <p className="nota">Lo marcaste tú.</p>
            <div className="controles">
              <button type="button" onClick={() => alQuitar(b)}>
                Quitar
              </button>
            </div>
            {compartir && <Avisar alAvisar={(tipo) => void mandar(compartirPropio(b, tipo))} />}
          </li>
        ))}
        {avisados.map((b) => (
          <li key={b.id}>
            <h3>
              {TIPOS[b.tipo]} {enEseLugar(nombres.get(b.id)!)}
            </h3>
            <p className="nota">{quienLoDice(b)}</p>
            <div className="controles">
              {b.tuVoto !== true && (
                <button type="button" onClick={() => void mandar(opinar(b.id, true))}>
                  Sigue ahí
                </button>
              )}
              {b.tuVoto !== false && (
                <button type="button" onClick={() => void mandar(opinar(b.id, false))}>
                  Ya pasó
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p role="status">{dice}</p>
    </section>
  );
}

/** Si cambia los viajes de esta persona: manda lo que ella vio y, si no dijo nada, que lo hayan confirmado. */
export const esSeguro = ({ estado, tuVoto }: BloqueoDeTodos): boolean => tuVoto ?? estado === "confirmado";

function quienLoDice({ estado, aFavor, enContra, tuVoto }: BloqueoDeTodos): string {
  if (tuVoto === false) return "Dijiste que ya pasó: tus viajes no lo esquivan. Se quita para todos cuando lo digan al menos tres personas.";
  const loVieron =
    estado === "confirmado" ? `Lo confirman ${cuantos(aFavor, "persona", "personas")}.`
    : tuVoto ? "Lo avisaste tú. Falta que otra persona lo confirme."
    : "Lo avisó una persona. Falta que alguien más lo confirme.";
  return enContra > 0 ? `${loVieron} ${cuantos(enContra, "persona dice", "personas dicen")} que ya pasó.` : loVieron;
}

/** Donde no hay una esquina con nombre, el lugar viene como «Cerca de…». */
const enEseLugar = (nombre: string): string => (nombre.startsWith("Cerca ") ? `c${nombre.slice(1)}` : `en ${nombre}`);

/** Qué es y el botón, por separado: con el teclado, la lista cambia de valor con solo recorrerla. */
function Avisar({ alAvisar }: { alAvisar(tipo: TipoDeBloqueo): void }) {
  const [tipo, setTipo] = useState<TipoDeBloqueo>("bloqueo");
  return (
    <div className="controles">
      <select aria-label="Qué es" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDeBloqueo)}>
        {Object.entries(TIPOS).map(([cual, nombre]) => (
          <option key={cual} value={cual}>
            {nombre}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => alAvisar(tipo)}>
        Avisar a los demás
      </button>
    </div>
  );
}
