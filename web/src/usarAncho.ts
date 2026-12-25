import { useEffect, useRef, useState, type RefObject } from "react";

/** El ancho de un elemento, al día cuando cambia. Cero hasta que se mide. */
export function usarAncho<T extends Element>(): [RefObject<T | null>, number] {
  const elemento = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const medida = new ResizeObserver(([{ contentRect }]) => setAncho(contentRect.width));
    medida.observe(elemento.current!);
    return () => medida.disconnect();
  }, []);
  return [elemento, ancho];
}
