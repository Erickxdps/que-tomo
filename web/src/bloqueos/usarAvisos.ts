import { useEffect, useMemo, useState } from "react";
import { Avisos, numeroDeCelular, type BloqueoAvisado, type TipoDeBloqueo } from "./avisos.ts";

/** Un bloqueo que avisó la gente. */
export interface BloqueoDeTodos extends BloqueoAvisado {
  /** Esta persona lo avisó o lo confirmó: para ella es seguro, aunque todavía no lo haya visto nadie más. */
  mio: boolean;
}

export interface Compartir {
  avisar(tipo: TipoDeBloqueo, donde: { lat: number; lon: number }): Promise<void>;
  votar(id: number, sigue: boolean): Promise<void>;
}

/** Los bloqueos de los demás y cómo compartir los propios. Sin servidor, `compartir` es `null`. */
export function usarAvisos(): { avisados: BloqueoDeTodos[]; compartir: Compartir | null } {
  const avisos = useMemo(() => (__API__ ? new Avisos(__API__, numeroDeCelular()) : null), []);
  const [lista, setLista] = useState<BloqueoAvisado[]>([]);
  const [mios, setMios] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => avisos?.oir(setLista), [avisos]);

  const avisados = useMemo(() => lista.map((b) => ({ ...b, mio: mios.has(b.id) })), [lista, mios]);
  const compartir = useMemo((): Compartir | null => {
    if (!avisos) return null;
    const anotar = (id: number, sigue: boolean) =>
      setMios((antes) => new Set(sigue ? [...antes, id] : [...antes].filter((otro) => otro !== id)));
    return {
      avisar: async (tipo, donde) => anotar((await avisos.avisar(tipo, donde)).id, true),
      votar: async (id, sigue) => anotar((await avisos.votar(id, sigue)).id, sigue),
    };
  }, [avisos]);
  return { avisados, compartir };
}
