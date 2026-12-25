import { useEffect, useMemo, useState } from "react";
import { Avisos, numeroDeCelular, type BloqueoAvisado, type TipoDeBloqueo } from "./avisos.ts";

/** Un bloqueo que avisó la gente. */
export interface BloqueoDeTodos extends BloqueoAvisado {
  /** Si esta persona dijo que sigue ahí o que ya pasó. Para ella vale más que lo que digan los demás. */
  tuVoto?: boolean | undefined;
}

export interface Compartir {
  avisar(tipo: TipoDeBloqueo, donde: { lat: number; lon: number }): Promise<void>;
  votar(id: number, sigue: boolean): Promise<void>;
}

/** Los bloqueos de los demás y cómo compartir los propios. Sin servidor, `compartir` es `null`. */
export function usarAvisos(): { avisados: BloqueoDeTodos[]; compartir: Compartir | null } {
  const avisos = useMemo(() => (__API__ ? new Avisos(__API__, numeroDeCelular()) : null), []);
  const [lista, setLista] = useState<BloqueoAvisado[]>([]);
  const [votos, setVotos] = useState<ReadonlyMap<number, boolean>>(new Map());
  useEffect(() => avisos?.oir(setLista), [avisos]);

  const avisados = useMemo(() => lista.map((b) => ({ ...b, tuVoto: votos.get(b.id) })), [lista, votos]);
  const compartir = useMemo((): Compartir | null => {
    if (!avisos) return null;
    const anotar = (id: number, sigue: boolean) => setVotos((antes) => new Map(antes).set(id, sigue));
    return {
      avisar: async (tipo, donde) => anotar((await avisos.avisar(tipo, donde)).id, true),
      votar: async (id, sigue) => {
        // Antes de mandarlo: aunque no haya señal, sus viajes ya hacen caso a lo que vio.
        anotar(id, sigue);
        await avisos.votar(id, sigue);
      },
    };
  }, [avisos]);
  return { avisados, compartir };
}
