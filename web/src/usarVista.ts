import { useSyncExternalStore } from "react";

const oir = (avisar: () => void) => {
  addEventListener("hashchange", avisar);
  return () => removeEventListener("hashchange", avisar);
};

/** Qué parte de la página se ve, según lo que va después de `#`. Lo que no se conoce es el viaje, que es vacío. */
export const vistaDe = (hash: string): string => (/^#(lineas|datos|linea-.+)$/.test(hash) ? hash.slice(1) : "");

export const usarVista = (): string => useSyncExternalStore(oir, () => vistaDe(location.hash));

export function volverAlViaje(): void {
  if (vistaDe(location.hash) !== "") location.hash = "inicio";
}
