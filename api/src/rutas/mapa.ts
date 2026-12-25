/** Lo que sale del mapa y no cambia mientras el servidor está prendido: lugares y líneas. */
import { ErrorDeApi } from "../errores.ts";
import { ERRORES, IdDeLinea, LineaSalida, LineasSalida, LugaresEntrada, LugaresSalida } from "../esquemas.ts";
import { describirLinea, juntarLineas, listarLineas } from "../lineas.ts";
import { crearBuscador } from "../motor.ts";
import { enGrados } from "../posiciones.ts";
import type { App, Piezas } from "../servidor.ts";

export function rutasDelMapa(app: App, { ciudad, limites }: Piezas): void {
  const buscar = crearBuscador(ciudad);
  const lineas = juntarLineas(ciudad);
  const lista = listarLineas(lineas);

  app.get(
    "/api/lugares",
    {
      config: { rateLimit: { max: limites.busquedasPorMinuto } },
      schema: {
        summary: "Buscar un lugar, una calle o una esquina («Arce y Goitia»), sin importar tildes ni mayúsculas",
        querystring: LugaresEntrada,
        response: { 200: LugaresSalida, ...ERRORES },
      },
    },
    async (pedido) => ({
      lugares: buscar(pedido.query.q).map(({ nombre, detalle, x, y }) => ({
        nombre, detalle, ...enGrados(ciudad.marco, { x, y }),
      })),
    }),
  );

  app.get(
    "/api/lineas",
    { schema: { summary: "Todas las líneas", response: { 200: LineasSalida, ...ERRORES } } },
    async () => lista,
  );

  app.get(
    "/api/lineas/:id",
    {
      schema: {
        summary: "Una línea, con sus recorridos, paradas y dibujo",
        params: IdDeLinea,
        response: { 200: LineaSalida, ...ERRORES },
      },
    },
    async (pedido) => {
      const { id } = pedido.params;
      const recorridos = lineas.get(id);
      if (!recorridos) throw new ErrorDeApi(404, "no-existe", "No conocemos esa línea.");
      return describirLinea(ciudad, id, recorridos);
    },
  );
}
