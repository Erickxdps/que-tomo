import type { OutgoingHttpHeaders } from "node:http";
import { normalizeIP } from "@fastify/rate-limit";
import { avisarBloqueo, leerVigentes, votarBloqueo } from "../bloqueos.ts";
import { CabeceraDeCelular, resumirCelular } from "../celular.ts";
import { muchosPedidos } from "../errores.ts";
import {
  AvisoEntrada,
  Bloqueo,
  ERRORES,
  FlujoDeBloqueos,
  IdDeBloqueo,
  ListaDeBloqueos,
  VotoEntrada,
} from "../esquemas.ts";
import type { Flujo } from "../flujo.ts";
import { dentroDelMapa } from "../posiciones.ts";
import type { App, Piezas } from "../servidor.ts";
import type { Vigia } from "../vigia.ts";
import type { VotantesPorRed } from "../votantes.ts";

export function rutasDeBloqueos(app: App, piezas: Piezas, vigia: Vigia, flujo: Flujo, votantes: VotantesPorRed): void {
  const { bd, ciudad, claveCelulares, limites } = piezas;
  const cuidados = { limites, votantes };
  /** Las IPv6 se cuentan por red /64: una sola casa tiene millones de direcciones. */
  const votante = ({ ip, headers }: { ip: string; headers: { "x-celular": string } }) => ({
    celular: resumirCelular(claveCelulares, headers["x-celular"]),
    ip: normalizeIP(ip),
  });
  const cupoDeAvisos = app.createRateLimit({ max: limites.avisosPorHoraPorIp, timeWindow: 3_600_000 });

  app.get(
    "/api/bloqueos",
    { schema: { summary: "Bloqueos vigentes", response: { 200: ListaDeBloqueos, ...ERRORES } } },
    async () => ({ bloqueos: await leerVigentes(bd) }),
  );

  app.post(
    "/api/bloqueos",
    {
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
      // Se cuenta recién aquí: si los mal escritos gastaran, dejarían sin avisar a los demás de la misma IP.
      const cupo = await cupoDeAvisos(pedido);
      if (!cupo.isAllowed && cupo.isExceeded) {
        respuesta.header("retry-after", cupo.ttlInSeconds);
        throw muchosPedidos(cupo.ttl);
      }
      const { nuevo, bloqueo } = await avisarBloqueo(bd, ciudad.marco, cuidados, { tipo, lat, lon, ...votante(pedido) });
      return respuesta.code(nuevo ? 201 : 200).send(bloqueo);
    },
  );

  app.post(
    "/api/bloqueos/:id/votos",
    {
      config: { rateLimit: { max: limites.votosPorMinuto } },
      schema: {
        summary: "Decir si un bloqueo sigue ahí o ya pasó",
        headers: CabeceraDeCelular,
        params: IdDeBloqueo,
        body: VotoEntrada,
        response: { 200: Bloqueo, ...ERRORES },
      },
    },
    async (pedido) =>
      votarBloqueo(bd, cuidados, { id: Number(pedido.params.id), sigue: pedido.body.sigue, ...votante(pedido) }),
  );

  app.get(
    "/api/bloqueos/flujo",
    {
      schema: {
        summary: "Avisos al instante (Server-Sent Events): `foto` al conectar, después `cambio` y `fuera`",
        response: { 200: FlujoDeBloqueos, ...ERRORES },
      },
    },
    (pedido, respuesta) => {
      const ip = normalizeIP(pedido.ip);
      flujo.revisarCupo(ip);
      // Desde aquí la respuesta la maneja `Flujo`, no Fastify.
      respuesta.hijack();
      flujo.abrir(ip, respuesta.raw, respuesta.getHeaders() as OutgoingHttpHeaders, vigia.foto());
    },
  );
}
