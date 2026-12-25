/**
 * La documentación de la API en formato OpenAPI 3.1, sacada de los mismos esquemas que revisan los
 * pedidos. Los esquemas de TypeBox ya son JSON Schema, así que solo hay que acomodarlos.
 */
import type { RouteOptions } from "fastify";

interface Esquema {
  description?: string;
  properties?: Record<string, Esquema>;
  required?: string[];
}

interface EsquemaDeRuta {
  summary?: string;
  querystring?: Esquema;
  params?: Esquema;
  headers?: Esquema;
  body?: Esquema;
  /** Con `content` la respuesta no es JSON. */
  response?: Record<string, Esquema & { content?: Record<string, unknown> }>;
}

type Operacion = Record<string, unknown>;

export function crearDocumento() {
  const paths: Record<string, Record<string, Operacion>> = {};

  return {
    /** Se llama con cada ruta que se agrega al servidor. */
    anotar({ url, method, schema }: RouteOptions): void {
      if (!url.startsWith("/api/") || !schema) return;
      // Fastify escribe `:id`; OpenAPI, `{id}`.
      const camino = url.replace(/:(\w+)/g, "{$1}");
      paths[camino] ??= {};
      paths[camino][String(method).toLowerCase()] = describir(schema as EsquemaDeRuta);
    },
    documento: {
      openapi: "3.1.0",
      info: {
        title: "¿Qué tomo?",
        version: "1",
        description: "Cómo llegar en transporte público en La Paz y El Alto, con los bloqueos que avisa la gente.",
      },
      paths,
    },
  };
}

function describir(esquema: EsquemaDeRuta): Operacion {
  const { summary, querystring, params, headers, body, response = {} } = esquema;
  return {
    summary,
    parameters: [...parametros("query", querystring), ...parametros("path", params), ...parametros("header", headers)],
    ...(body && { requestBody: { required: true, content: { "application/json": { schema: body } } } }),
    responses: Object.fromEntries(
      Object.entries(response).map(([estado, salida]) => [
        estado.toUpperCase(),
        { description: salida.description ?? "", content: salida.content ?? { "application/json": { schema: salida } } },
      ]),
    ),
  };
}

function parametros(lugar: "query" | "path" | "header", esquema: Esquema = {}) {
  return Object.entries(esquema.properties ?? {}).map(([name, schema]) => ({
    name,
    in: lugar,
    required: esquema.required?.includes(name) ?? false,
    description: schema.description,
    schema,
  }));
}
