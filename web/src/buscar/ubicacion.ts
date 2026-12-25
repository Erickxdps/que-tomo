/** Dónde está la persona, si el navegador lo deja ver. La posición no sale de la página. */
import { aMetros } from "../../../motor/src/marco.ts";
import type { Marco, Punto } from "../../../motor/src/tipos.ts";
import { distancia } from "../textos.ts";

/** Con más metros de error que estos, mostrar una esquina exacta sería mentir. */
const ERROR_ACEPTABLE = 300;

/** Metida dentro de otra página, el navegador no da la ubicación: ahí ni se ofrece. */
export const sePuedeUbicar = (): boolean =>
  "geolocation" in navigator && window.isSecureContext && window.self === window.top;

export function ubicar(marco: Marco, navegador: Pick<Geolocation, "getCurrentPosition"> = navigator.geolocation): Promise<Punto> {
  return new Promise((cumplir, fallar) => {
    navegador.getCurrentPosition(
      ({ coords }) => {
        const aqui = aMetros(marco, coords.latitude, coords.longitude);
        const dentro = aqui.x >= 0 && aqui.y >= 0 && aqui.x <= marco.ancho && aqui.y <= marco.alto;
        if (!dentro) fallar(new Error("Estás fuera del mapa, que solo llega a La Paz y El Alto."));
        else if (coords.accuracy > ERROR_ACEPTABLE) {
          fallar(new Error(`Tu ubicación llega con ${distancia(coords.accuracy)} de error. Escribe el lugar o márcalo en el mapa.`));
        } else cumplir(aqui);
      },
      ({ code, PERMISSION_DENIED }) =>
        fallar(
          new Error(
            code === PERMISSION_DENIED
              ? "El navegador no tiene permiso para ver dónde estás. Escribe el lugar o márcalo en el mapa."
              : "No se pudo saber dónde estás. Escribe el lugar o márcalo en el mapa.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
