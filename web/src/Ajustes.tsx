import type { Dispatch } from "react";
import type { Momento } from "../../motor/src/tipos.ts";
import { MODOS, type Accion, type Estado } from "./estado.ts";
import { COMO_SE_LLAMA } from "./lineas/pinta.ts";
import { hora } from "./textos.ts";

const DIAS = ["Lunes a viernes", "Sábado", "Domingo", "Feriado"];

/** Cuándo se sale, en qué se quiere ir y a qué paso se camina. */
export function Ajustes({ estado, ahora, hacer }: { estado: Estado; ahora: Momento; hacer: Dispatch<Accion> }) {
  const { salida, sin, despacio } = estado;
  const momento = salida ?? ahora;
  const conDosCifras = hora(momento.minutos).padStart(5, "0");
  return (
    <div className="ajustes" id="ajustes">
      <fieldset>
        <legend>¿Cuándo sales?</legend>
        <label className="marca">
          <input type="radio" name="cuando" checked={!salida} onChange={() => hacer({ hace: "salir", salida: null })} />
          Ahora
        </label>
        <label className="marca">
          <input type="radio" name="cuando" checked={!!salida} onChange={() => hacer({ hace: "salir", salida: ahora })} />
          A otra hora
        </label>
        {salida && (
          <div className="cuando">
            <input
              type="time"
              aria-label="Hora de salida"
              value={conDosCifras}
              onChange={(e) => {
                const [horas, minutos] = e.target.value.split(":").map(Number);
                if (Number.isFinite(horas + minutos)) hacer({ hace: "salir", salida: { ...salida, minutos: 60 * horas + minutos } });
              }}
            />
            <select
              aria-label="Día"
              value={salida.dia}
              onChange={(e) => hacer({ hace: "salir", salida: { ...salida, dia: Number(e.target.value) as Momento["dia"] } })}
            >
              {DIAS.map((dia, i) => (
                <option key={dia} value={i}>
                  {dia}
                </option>
              ))}
            </select>
          </div>
        )}
      </fieldset>
      <fieldset>
        <legend>¿En qué puedes ir?</legend>
        {MODOS.map((modo) => (
          <label className="marca" key={modo}>
            <input
              type="checkbox"
              checked={!sin.includes(modo)}
              onChange={(e) => hacer({ hace: "modo", modo, va: e.target.checked })}
            />
            {COMO_SE_LLAMA[modo].uno}
          </label>
        ))}
      </fieldset>
      <label className="marca">
        <input type="checkbox" checked={despacio} onChange={(e) => hacer({ hace: "despacio", despacio: e.target.checked })} />
        Camino despacio
      </label>
    </div>
  );
}
