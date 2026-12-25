import { useState } from "react";
import { aGrados, aMetros } from "../../../motor/src/marco.ts";
import { nombrarPunto } from "../../../motor/src/buscar.ts";
import type { Ciudad } from "../../../motor/src/tipos.ts";
import type { Estado } from "../estado.ts";
import { cuantos } from "../textos.ts";
import { TIPOS, type TipoDeBloqueo } from "./avisos.ts";
import type { BloqueoDeTodos, Compartir } from "./usarAvisos.ts";

interface Props {
  ciudad: Ciudad;
  /** Los que marcó la persona en su mapa. */
  propios: Estado["bloqueos"];
  avisados: BloqueoDeTodos[];
  compartir: Compartir | null;
  /** Cuántas líneas cortan los bloqueos seguros. */
  cortadas: number;
  alQuitar(numero: number): void;
}

export function Bloqueos({ ciudad, propios, avisados, compartir, cortadas, alQuitar }: Props) {
  const [dice, setDice] = useState("");
  if (propios.length + avisados.length === 0) return null;
  const mandar = async (pedido: Promise<void>, listo: string) => {
    try {
      await pedido;
      setDice(listo);
    } catch (error) {
      setDice(error instanceof Error ? error.message : String(error));
    }
  };
  const compartirPropio = async (numero: number, tipo: TipoDeBloqueo) => {
    const { lat, lon } = aGrados(ciudad.marco, propios[numero]);
    // Al compartirlo pasa a la lista de todos: ya no hace falta la marca propia.
    await compartir!.avisar(tipo, { lat, lon });
    alQuitar(numero);
  };
  const seguros = propios.length + avisados.filter(esSeguro).length;
  return (
    <section className="bloqueos" aria-labelledby="bloqueos">
      <h2 id="bloqueos">Bloqueos</h2>
      <p>
        {seguros === 0
          ? "Mientras nadie más lo confirme, no cambia los viajes."
          : cortadas === 0
            ? "Ninguna de las líneas que conozco pasa por ahí."
            : `${cuantos(cortadas, "línea no pasa", "líneas no pasan")} por ahí. Los viajes de abajo ya buscan otro camino.`}
      </p>
      <ul>
        {propios.map((b, i) => (
          <li key={`${b.x} ${b.y}`}>
            <h3>{b.nombre}</h3>
            <p className="nota">Lo marcaste tú.</p>
            <div className="controles">
              <button type="button" onClick={() => alQuitar(i)}>
                Quitar
              </button>
              {compartir && (
                <Avisar alAvisar={(tipo) => void mandar(compartirPropio(i, tipo), "Avisaste a los demás. Cuando otra persona lo confirme, cambiará los viajes de todos.")} />
              )}
            </div>
          </li>
        ))}
        {avisados.map((b) => (
          <li key={b.id}>
            <h3>
              {TIPOS[b.tipo]} en {nombrarPunto(ciudad, aMetros(ciudad.marco, b.lat, b.lon))}
            </h3>
            <p className="nota">{quienLoDice(b)}</p>
            <div className="controles">
              {!b.mio && (
                <button type="button" onClick={() => void mandar(compartir!.votar(b.id, true), "Gracias por confirmar.")}>
                  Sigue ahí
                </button>
              )}
              <button type="button" onClick={() => void mandar(compartir!.votar(b.id, false), "Gracias por avisar que ya pasó.")}>
                Ya pasó
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p role="status">{dice}</p>
    </section>
  );
}

/** Un bloqueo cambia los viajes si lo confirmó alguien más o si lo vio la misma persona. */
export const esSeguro = ({ estado, mio }: BloqueoDeTodos): boolean => estado === "confirmado" || mio;

function quienLoDice({ estado, aFavor, mio }: BloqueoDeTodos): string {
  if (estado === "confirmado") return `Lo confirman ${cuantos(aFavor, "persona", "personas")}.`;
  return mio ? "Lo avisaste tú. Falta que otra persona lo confirme." : "Lo avisó una persona. Falta que alguien más lo confirme.";
}

function Avisar({ alAvisar }: { alAvisar(tipo: TipoDeBloqueo): void }) {
  return (
    <select
      aria-label="Avisar a los demás"
      value=""
      onChange={(e) => {
        if (e.target.value) alAvisar(e.target.value as TipoDeBloqueo);
      }}
    >
      <option value="">Avisar a los demás</option>
      {Object.entries(TIPOS).map(([tipo, nombre]) => (
        <option key={tipo} value={tipo}>
          {nombre}
        </option>
      ))}
    </select>
  );
}
