import { useEffect, useMemo, useState } from "react";
import type { Consulta } from "../../motor/src/tipos.ts";
import { Reemplazado, type Motor } from "./motor/cliente.ts";
import type { Respuesta } from "./motor/mensajes.ts";
import type { Momento } from "./momento.ts";

export interface Resultado {
  respuesta: Respuesta;
  /** A esa hora no pasaba nada: los viajes son para otra. */
  otraHora: Momento | null;
}

/** Si a la hora pedida no hay con qué ir, se muestra cómo sería a esta: ocho de la mañana de un día hábil. */
export const DE_DIA: Momento = { minutos: 8 * 60, dia: 0 };

/** Pide los viajes cada vez que cambia la consulta. Mientras llegan los nuevos se siguen viendo los de antes. */
export function usarViajes(motor: Motor, consulta: Consulta | null): { resultado: Resultado | null; falla: string | null } {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  // Dos consultas iguales son la misma, aunque sean objetos distintos.
  const clave = JSON.stringify(consulta);
  const estable = useMemo(() => JSON.parse(clave) as Consulta | null, [clave]);

  useEffect(() => {
    if (!estable) {
      setResultado(null);
      return;
    }
    let vale = true;
    pedir(motor, estable).then(
      (nuevo) => {
        if (!vale) return;
        setResultado(nuevo);
        setFalla(null);
      },
      (error: unknown) => {
        if (vale && !(error instanceof Reemplazado)) setFalla(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      vale = false;
    };
  }, [motor, estable]);

  return { resultado, falla };
}

async function pedir(motor: Motor, consulta: Consulta): Promise<Resultado> {
  const respuesta = await motor.pedir("viajes", consulta);
  const hayVehiculo = respuesta.viajes.some((v) => v.vehiculos > 0);
  if (hayVehiculo || !consulta.momento) return { respuesta, otraHora: null };
  const deDia = await motor.pedir("viajes", { ...consulta, momento: DE_DIA });
  return deDia.viajes.some((v) => v.vehiculos > 0) ? { respuesta: deDia, otraHora: DE_DIA } : { respuesta, otraHora: null };
}
