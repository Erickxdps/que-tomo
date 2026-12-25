import { useCallback, useSyncExternalStore } from "react";

/** Qué parte de la página se ve, según lo que va después de `#`. Vacío es el viaje. */
export function usarVista(): [string, (vista: string) => void] {
  const vista = useSyncExternalStore(
    (avisar) => {
      addEventListener("hashchange", avisar);
      return () => removeEventListener("hashchange", avisar);
    },
    () => {
      const nombre = location.hash.slice(1);
      return nombre === "inicio" ? "" : nombre;
    },
  );
  const irA = useCallback((nueva: string) => {
    const nombre = location.hash.slice(1);
    if (nombre && nombre !== "inicio" && nueva === "") location.hash = "inicio";
    else if (nueva !== "") location.hash = nueva;
  }, []);
  return [vista, irA];
}
