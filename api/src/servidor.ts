/** Junta las piezas y arma el servidor. No abre la base ni lee archivos: eso lo hace `inicio.ts`. */
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import rateLimit from "@fastify/rate-limit";
import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import Fastify, { LogController } from "fastify";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { ErrorDeApi, muchosPedidos, responderError, responderErrorDeConexion } from "./errores.ts";
import { Flujo } from "./flujo.ts";
import { limpiarLoViejo } from "./limpieza.ts";
import type { Ciudad, Consulta, Viaje } from "./motor.ts";
import { crearDocumento } from "./openapi.ts";
import { opcionesDeRegistro, registrarPedidos } from "./registro.ts";
import type { OpcionesDeRegistro } from "./registro.ts";
import { rutasDeBloqueos } from "./rutas/bloqueos.ts";
import { rutasDelMapa } from "./rutas/mapa.ts";
import { rutasDePagina } from "./rutas/pagina.ts";
import { rutaDeSalud } from "./rutas/salud.ts";
import { rutasDeViajes } from "./rutas/viajes.ts";
import { CABECERAS_DE_SEGURIDAD } from "./seguridad.ts";
import { Vigia } from "./vigia.ts";
import { VotantesPorRed } from "./votantes.ts";

export type App = FastifyInstance<Server, IncomingMessage, ServerResponse, FastifyBaseLogger, TypeBoxTypeProvider>;

/**
 * En Bolivia muchos celulares salen a internet con la misma IP, así que casi todos los límites por IP son
 * holgados: frenan a un programa, no a un barrio. El de votos por bloqueo no: sin él, un solo programa decidiría.
 */
export const LIMITES = {
  // Por IP y por minuto, en la memoria de cada servidor.
  pedidosPorMinuto: 300,
  viajesPorMinuto: 60,
  busquedasPorMinuto: 60,
  votosPorMinuto: 30,
  ciudadPorMinuto: 30,
  // Por IP y por hora. Inventar otro número de celular es gratis; cambiar de red, no tanto.
  avisosPorHoraPorIp: 30,
  // Celulares de una misma IP que opinan sobre un mismo bloqueo. Menos de los tres que hacen falta para levantarlo.
  votantesPorIp: 2,
  // Conexiones abiertas a la vez en el flujo de avisos.
  flujosPorIp: 30,
  flujosEnTotal: 1_000,
  // Por celular, contados en la base.
  avisosPorHora: 5,
  votosPorHora: 30,
};

export interface Opciones {
  /** Con las migraciones ya aplicadas. Quien la abre la cierra. */
  bd: Pool;
  ciudad: Ciudad;
  planear: (ciudad: Ciudad, consulta: Consulta) => Viaje[];
  /** Secreto con el que se resumen los números de los celulares. */
  claveCelulares: string;
  /** El contenido de `ciudad.json`, para servirlo tal cual. */
  archivoCiudad?: Buffer | undefined;
  /** Carpeta con la página ya armada. */
  sitio?: string | undefined;
  /** IP de los proxys de confianza. Solo a ellos se les cree la cabecera `x-forwarded-for`. */
  proxys?: string[];
  registro?: OpcionesDeRegistro;
  limites?: Partial<typeof LIMITES>;
  ahora?: () => Date;
  /** Milisegundos entre latidos del flujo de avisos. */
  latido?: number;
  /** Milisegundos entre una limpieza de lo viejo y la siguiente. */
  cadaLimpieza?: number;
  /** Milisegundos hasta el primer intento de volver a escuchar a la base. */
  primeraEspera?: number;
  /** Milisegundos que se da a los pedidos en curso para terminar cuando el servidor se cierra. */
  gracia?: number;
}

export type Piezas = Omit<Opciones, "limites" | "ahora"> & { limites: typeof LIMITES; ahora: () => Date };

export async function crearServidor(opciones: Opciones): Promise<App> {
  const { bd, proxys = [], latido = 25_000, primeraEspera = 1_000, gracia = 5_000 } = opciones;
  const { cadaLimpieza = 24 * 3_600_000 } = opciones;
  const limites = { ...LIMITES, ...opciones.limites };
  const piezas: Piezas = { ...opciones, limites, ahora: opciones.ahora ?? (() => new Date()) };

  const app: App = Fastify({
    logger: opcionesDeRegistro(opciones.registro),
    // Las líneas de Fastify llevan la dirección completa y la IP. Las reemplaza `registrarPedidos`.
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: proxys.length > 0 ? proxys : false,
    bodyLimit: 4 * 1024,
    requestTimeout: 15_000,
    // Corta a quien pide algo y no lo lee. El flujo de avisos no se corta porque late más seguido.
    connectionTimeout: 60_000,
    exposeHeadRoutes: false,
    // Direcciones que ni siquiera llegan a las rutas, como /api/%zz.
    frameworkErrors: (error, pedido, respuesta) => {
      respuesta.headers(CABECERAS_DE_SEGURIDAD);
      responderError(error, pedido, respuesta);
    },
    clientErrorHandler: responderErrorDeConexion,
    ajv: {
      customOptions: {
        // Nada de adivinar: `"true"` no es `true`, y `null` no es `false`.
        coerceTypes: false,
        // Un dato de más es un error, no algo que se borra en silencio.
        removeAdditional: false,
        // Para tener a mano la descripción del dato al explicar el error.
        verbose: true,
      },
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Solo JSON. Fastify también acepta texto simple si no se lo quita.
  app.removeContentTypeParser("text/plain");

  const { anotar, documento } = crearDocumento();
  app.addHook("onRoute", anotar);
  app.addHook("onRequest", async (_pedido, respuesta) => {
    respuesta.headers(CABECERAS_DE_SEGURIDAD);
  });
  registrarPedidos(app);
  app.setErrorHandler(responderError);

  await app.register(rateLimit, {
    max: limites.pedidosPorMinuto,
    timeWindow: 60_000,
    errorResponseBuilder: (_pedido, { ttl }) => muchosPedidos(ttl),
  });
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, () => {
    throw new ErrorDeApi(404, "no-existe", "Esa dirección no existe.");
  });

  const flujo = new Flujo({ porIp: limites.flujosPorIp, total: limites.flujosEnTotal });
  const votantes = new VotantesPorRed(limites.votantesPorIp);
  const vigia = new Vigia({
    bd,
    registro: app.log,
    primeraEspera,
    alCambiar: (cambio) => {
      if (cambio.tipo === "fuera") votantes.olvidar(cambio.id);
      flujo.mandar(cambio);
    },
  });

  rutaDeSalud(app, piezas, vigia);
  rutasDeViajes(app, piezas);
  rutasDelMapa(app, piezas);
  rutasDeBloqueos(app, piezas, vigia, flujo, votantes);
  app.get("/api/openapi.json", async () => documento);
  await rutasDePagina(app, piezas);

  /** Si falla no pasa nada: se intenta otra vez en la siguiente vuelta. */
  async function limpiar(): Promise<void> {
    try {
      const bloqueos = await limpiarLoViejo(bd);
      if (bloqueos > 0) app.log.info({ bloqueos }, "limpieza de lo viejo");
    } catch (error) {
      app.log.warn({ err: error }, "no se pudo limpiar lo viejo");
    }
  }

  let reloj: NodeJS.Timeout | undefined;
  let escoba: NodeJS.Timeout | undefined;
  let corte: NodeJS.Timeout | undefined;
  app.addHook("onReady", async () => {
    await Promise.all([vigia.conectar(), limpiar()]);
    escoba = setInterval(() => void limpiar(), cadaLimpieza);
    reloj = setInterval(() => {
      flujo.latido();
      void vigia.revisar();
    }, latido);
  });
  // Antes de cerrar: Fastify espera a que terminen las respuestas, y las del flujo no terminan solas.
  app.addHook("preClose", async () => {
    clearInterval(reloj);
    clearInterval(escoba);
    vigia.cerrar();
    flujo.cerrar();
    // Los navegadores abren conexiones de más «por si acaso». Node no las cuenta como libres porque
    // nunca pidieron nada, y sin esto el cierre las esperaría.
    corte = setTimeout(() => app.server.closeAllConnections(), gracia);
  });
  app.addHook("onClose", async () => clearTimeout(corte));
  return app;
}
