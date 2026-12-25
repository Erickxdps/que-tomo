import type { OutgoingHttpHeaders } from "node:http";
import { normalizeIP } from "@fastify/rate-limit";
import { avisarBloqueo, leerVigentes, votarBloqueo } from "../bloqueos.ts";
import { CabeceraDeCelular, resumirCelular } from "../celular.ts";
import {
  AvisoEntrada,
  Bloqueo,
  ERRORES,
  IdDeBloqueo,
  ListaDeBloqueos,
  VotoEntrada,
} from "../esquemas.ts";
import type { Flujo } from "../flujo.ts";
import { dentroDelMapa } from "../posiciones.ts";
import type { App, Piezas } from "../servidor.ts";
import type { Vigia } from "../vigia.ts";

export function rutasDeBloqueos(app: App, piezas: Piezas, vigia: Vigia, flujo: Flujo): void {
  const { bd, ciudad, claveCelulares, limites } = piezas;
  app.get(
    "/api/bloqueos",
    { schema: { summary: "Bloqueos vigentes", response: { 200: ListaDeBloqueos, ...ERRORES } } },
    async () => ({ bloqueos: await leerVigentes(bd) }),
  );

  app.post(
    "/api/bloqueos",
    {
      config: { rateLimit: { max: limites.avisosPorHoraPorIp, timeWindow: 3_600_000 } },
      schema: {
        summary: "Avisar un bloqueo. Si ya hay uno a menos de 150 metros, lo confirma",
        headers: CabeceraDeCelular,
        body: AvisoEntrada,
        response: { 200: Bloqueo, 201: Bloqueo, ...ERRORES },
      },
    },
    async (pedido, respuesta) => {
      const { tipo, lat, lon } = pedido.body;
      dentroDelMapa(ciudad.marco, lat, lon);
      const celular = resumirCelular(claveCelulares, pedido.headers["x-celular"]);
      const { nuevo, bloqueo } = await avisarBloqueo(bd, ciudad.marco, limites, { tipo, lat, lon, celular });
      return respuesta.code(nuevo ? 201 : 200).send(bloqueo);
    },
  );

  app.post(
    "/api/bloqueos/:id/votos",
    {
      config: { rateLimit: { max: limites.escriturasPorMinuto } },
      schema: {
        summary: "Decir si un bloqueo sigue ahí o ya pasó",
        headers: CabeceraDeCelular,
        params: IdDeBloqueo,
        body: VotoEntrada,
        response: { 200: Bloqueo, ...ERRORES },
      },
    },
    async (pedido) =>
      votarBloqueo(bd, limites, {
        id: Number(pedido.params.id),
        sigue: pedido.body.sigue,
        celular: resumirCelular(claveCelulares, pedido.headers["x-celular"]),
      }),
  );

  app.get(
    "/api/bloqueos/flujo",
    {
      schema: {
        summary: "Avisos al instante (Server-Sent Events): `foto` al conectar, después `cambio` y `fuera`",
        response: ERRORES,
      },
    },
    (pedido, respuesta) => {
      // Las IPv6 se cuentan por red /64: una sola casa tiene millones de direcciones.
      const ip = normalizeIP(pedido.ip);
      flujo.revisarCupo(ip);
      // Desde aquí la respuesta la maneja `Flujo`, no Fastify.
      respuesta.hijack();
      flujo.abrir(ip, respuesta.raw, respuesta.getHeaders() as OutgoingHttpHeaders, vigia.foto());
    },
  );
}
