import { leerVigentes } from "../bloqueos.ts";
import { ERRORES, ViajesEntrada, ViajesSalida } from "../esquemas.ts";
import type { App, Piezas } from "../servidor.ts";
import { armarConsulta, viajeEnGrados } from "../viajes.ts";

export function rutasDeViajes(app: App, { bd, ciudad, planear, ahora, limites }: Piezas): void {
  app.get(
    "/api/viajes",
    {
      // Armar un viaje ocupa el procesador; por eso tiene un límite más bajo.
      config: { rateLimit: { max: limites.viajesPorMinuto } },
      schema: {
        summary: "Cómo llegar de un punto a otro, esquivando los bloqueos confirmados",
        querystring: ViajesEntrada,
        response: { 200: ViajesSalida, ...ERRORES },
      },
    },
    async (pedido) => {
      const vigentes = pedido.query.bloqueos === "no" ? [] : await leerVigentes(bd);
      const bloqueos = vigentes.filter(({ estado }) => estado === "confirmado");
      const consulta = armarConsulta(ciudad, pedido.query, bloqueos, ahora());
      const viajes = planear(ciudad, consulta).map((viaje) => viajeEnGrados(ciudad, viaje));
      return { viajes, bloqueos };
    },
  );
}
