/** La conexión con PostgreSQL y las migraciones. */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import type { Pool, PoolClient } from "pg";

const CARPETA_DE_MIGRACIONES = new URL("../migraciones/", import.meta.url);

/** Un número cualquiera, siempre el mismo: es el nombre del candado de las migraciones. */
const CANDADO_DE_MIGRACIONES = 7_301_001;

export function abrirBase(direccion: string, conexiones = 10): Pool {
  const bd = new pg.Pool({
    connectionString: direccion,
    max: conexiones,
    connectionTimeoutMillis: 3_000,
    keepAlive: true,
    // Ninguna consulta de aquí tarda más de unos milisegundos. Si una se cuelga, que se corte sola
    // y no se quede con la conexión ni con el candado de los bloqueos.
    statement_timeout: 5_000,
    idle_in_transaction_session_timeout: 5_000,
    application_name: "que-tomo",
  });
  // Una conexión que estaba sin uso se cayó: el grupo abre otra cuando haga falta. Sin este
  // oyente, Node cerraría el servidor entero.
  bd.on("error", () => {});
  return bd;
}

/**
 * Una consulta que se da por perdida si la respuesta no llega a tiempo, por ejemplo porque se cortó
 * la red sin avisar. `pg` lo permite por consulta, pero sus tipos solo lo conocen para la conexión.
 */
export function conEspera(text: string, milisegundos: number) {
  return { text, query_timeout: milisegundos };
}

/** Hace todo o nada: si `trabajo` falla, no queda ningún cambio. */
export async function enTransaccion<T>(
  bd: Pool,
  trabajo: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await bd.connect();
  // Si la conexión se cae a medio trabajo, el error ya llega por la consulta que estaba esperando.
  const ignorar = () => {};
  cliente.on("error", ignorar);
  let rota = false;
  try {
    await cliente.query("begin");
    const resultado = await trabajo(cliente);
    await cliente.query("commit");
    return resultado;
  } catch (error) {
    await cliente.query("rollback").catch(() => {
      rota = true;
    });
    throw error;
  } finally {
    cliente.off("error", ignorar);
    cliente.release(rota);
  }
}

/**
 * Aplica en orden los archivos de `migraciones/` que falten y devuelve sus nombres.
 *
 * El candado es de la sesión: si dos servidores arrancan juntos, el segundo espera y, cuando le
 * toca, ya no encuentra nada por hacer.
 */
export async function migrar(bd: Pool, carpeta: URL = CARPETA_DE_MIGRACIONES): Promise<string[]> {
  const archivos = (await readdir(carpeta)).filter((nombre) => /^\d{3}_.+\.sql$/.test(nombre)).sort();
  const cliente = await bd.connect();
  const ignorar = () => {};
  cliente.on("error", ignorar);
  try {
    // Esperar el turno o crear un índice grande puede tomar más que una consulta normal.
    await cliente.query("set statement_timeout = 0");
    await cliente.query("select pg_advisory_lock($1)", [CANDADO_DE_MIGRACIONES]);
    await cliente.query(`
      create table if not exists migraciones (
        nombre text primary key,
        huella text not null,
        aplicada timestamptz not null default now()
      )`);
    const { rows } = await cliente.query<{ nombre: string; huella: string }>(
      "select nombre, huella from migraciones",
    );
    const aplicadas = new Map(rows.map((fila) => [fila.nombre, fila.huella]));

    const nuevas: string[] = [];
    for (const nombre of archivos) {
      const sql = await readFile(new URL(nombre, carpeta), "utf8");
      const huella = createHash("sha256").update(sql).digest("hex");
      const anterior = aplicadas.get(nombre);
      if (anterior === huella) continue;
      if (anterior !== undefined) {
        throw new Error(`La migración ${nombre} cambió después de aplicarse. Escribe una nueva.`);
      }
      await aplicar(cliente, nombre, huella, sql);
      nuevas.push(nombre);
    }
    return nuevas;
  } finally {
    cliente.off("error", ignorar);
    // Se cierra la conexión: así se sueltan el candado y el límite de tiempo cambiado.
    cliente.release(true);
  }
}

async function aplicar(
  cliente: PoolClient,
  nombre: string,
  huella: string,
  sql: string,
): Promise<void> {
  await cliente.query("begin");
  try {
    await cliente.query(sql);
    await cliente.query("insert into migraciones (nombre, huella) values ($1, $2)", [nombre, huella]);
    await cliente.query("commit");
  } catch (error) {
    await cliente.query("rollback").catch(() => {});
    throw new Error(`Falló la migración ${nombre}`, { cause: error });
  }
}

const SIN_CONEXION = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ENOENT", // no existe el socket
  "ENOTFOUND",
  "ETIMEDOUT",
  "53300", // demasiadas conexiones
  "57P01", // la base se está apagando
  "57P02",
  "57P03", // la base está arrancando
  "57014", // se pasó del tiempo máximo
  "25P03",
]);

/** Si el error es que la base no responde (se arregla solo) y no una falla nuestra. */
export function esFallaDeConexion(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const codigo = (error as Error & { code?: unknown }).code;
  if (typeof codigo === "string") return SIN_CONEXION.has(codigo);
  // `pg` no pone código en estos casos.
  return /^Connection terminated|^timeout exceeded when trying to connect|^Query read timeout|not queryable$/.test(
    error.message,
  );
}
