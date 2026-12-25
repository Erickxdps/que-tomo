import { conEspera } from "../base.ts";
import { ERRORES, Salud } from "../esquemas.ts";
import type { App, Piezas } from "../servidor.ts";
import type { Vigia } from "../vigia.ts";

export function rutaDeSalud(app: App, { bd, ciudad }: Piezas, vigia: Vigia): void {
  app.get(
    "/api/salud",
    {
      schema: {
        summary: "Si el servidor y la base están bien",
        // 503 con el mismo cuerpo: quien vigila el servidor mira el número; la persona, el detalle.
        response: { 200: Salud, 503: Salud, ...ERRORES },
      },
    },
    async (pedido, respuesta) => {
      let responde = true;
      try {
        await bd.query(conEspera("select 1", 2_000));
      } catch (error) {
        responde = false;
        pedido.log.warn({ err: error }, "la base no responde");
      }
      return respuesta.code(responde ? 200 : 503).send({
        estado: responde ? "bien" : "mal",
        base: responde ? "bien" : "sin-respuesta",
        avisos: vigia.foto() ? "conectado" : "reconectando",
        ciudad: ciudad.nombre,
        datosDel: ciudad.fecha,
      });
    },
  );
}
