/** Los bloqueos en la base: avisar, votar y leer. Aquí está todo el SQL que los toca. */
import type { Pool, PoolClient } from "pg";
import { conEspera, enTransaccion } from "./base.ts";
import { ErrorDeApi } from "./errores.ts";
import type { Marco } from "./motor.ts";
import type { VotantesPorRed } from "./votantes.ts";

export const TIPOS_DE_BLOQUEO = ["bloqueo", "marcha", "obras", "accidente", "derrumbe", "feria"] as const;
export type TipoDeBloqueo = (typeof TIPOS_DE_BLOQUEO)[number];

export const ESTADOS_DE_BLOQUEO = ["sin-confirmar", "confirmado", "levantado"] as const;
export type EstadoDeBloqueo = (typeof ESTADOS_DE_BLOQUEO)[number];

/** Más cerca que esto, dos avisos hablan del mismo bloqueo. */
export const METROS_PARA_JUNTAR = 150;

/** Radio del círculo por donde no pasan los vehículos: más o menos una cuadra. */
export const RADIO_DE_BLOQUEO = 80;

/** Cualquier número, siempre el mismo: es el nombre del candado para escribir bloqueos. */
const CANDADO_DE_BLOQUEOS = 7_301_002;

export interface BloqueoAvisado {
  id: number;
  tipo: TipoDeBloqueo;
  lat: number;
  lon: number;
  radio: number;
  estado: EstadoDeBloqueo;
  aFavor: number;
  enContra: number;
  creado: string;
  /** Cuándo deja de valer si nadie más lo confirma. */
  vence: string;
}

/** Lo que se revisa antes de aceptar un aviso o un voto. */
export interface Cuidados {
  limites: { avisosPorHora: number; votosPorHora: number };
  votantes: VotantesPorRed;
}

interface Votante {
  celular: Buffer;
  ip: string;
}

interface Fila {
  id: number;
  tipo: TipoDeBloqueo;
  lat: number;
  lon: number;
  estado: EstadoDeBloqueo;
  a_favor: number;
  en_contra: number;
  creado: Date;
  /** `null` si ya no queda ningún voto a favor. */
  vence: Date | null;
}

const COLUMNAS = "id, tipo, lat, lon, estado, a_favor, en_contra, creado, vence";

function desdeFila(fila: Fila): BloqueoAvisado {
  return {
    id: fila.id,
    tipo: fila.tipo,
    lat: fila.lat,
    lon: fila.lon,
    radio: RADIO_DE_BLOQUEO,
    estado: fila.estado,
    aFavor: fila.a_favor,
    enContra: fila.en_contra,
    creado: fila.creado.toISOString(),
    vence: (fila.vence ?? fila.creado).toISOString(),
  };
}

/** Vigentes: confirmados y sin confirmar, no los levantados. */
export async function leerVigentes(bd: Pool | PoolClient): Promise<BloqueoAvisado[]> {
  const { rows } = await bd.query<Fila>(
    conEspera(`select ${COLUMNAS} from bloqueos_vigentes order by id`, 5_000),
  );
  return rows.map(desdeFila);
}

/**
 * Las escrituras de bloqueos pasan de a una, en todos los servidores.
 *
 * Avisar es «busca uno cerca y, si no hay, créalo»: si dos lo hicieran a la vez, ninguno vería al
 * otro y quedarían dos. Un solo candado para toda la ciudad es más simple que uno por zona (no hay
 * bordes entre zonas que cuidar) y cada escritura lo tiene apenas unos milisegundos.
 * El candado se suelta solo al terminar la transacción.
 */
function deAUno<T>(bd: Pool, trabajo: (cliente: PoolClient) => Promise<T>): Promise<T> {
  return enTransaccion(bd, async (cliente) => {
    await cliente.query("select pg_advisory_xact_lock($1)", [CANDADO_DE_BLOQUEOS]);
    return trabajo(cliente);
  });
}

export interface Aviso extends Votante {
  tipo: TipoDeBloqueo;
  lat: number;
  lon: number;
}

/** Avisa un bloqueo. Si ya hay uno vigente cerca, cuenta como un voto a favor de ese. */
export function avisarBloqueo(
  bd: Pool,
  marco: Marco,
  cuidados: Cuidados,
  { tipo, lat, lon, celular, ip }: Aviso,
): Promise<{ nuevo: boolean; bloqueo: BloqueoAvisado }> {
  return deAUno(bd, async (cliente) => {
    const cercano = await cliente.query<{ id: number }>(
      `select id
       from (
         select id, sqrt(((lat - $1) * $3) ^ 2 + ((lon - $2) * $4) ^ 2) as metros
         from bloqueos_vigentes
       ) v
       where metros < $5
       order by metros, id
       limit 1`,
      [lat, lon, marco.metrosPorLat, marco.metrosPorLon, METROS_PARA_JUNTAR],
    );
    let id = cercano.rows[0]?.id;
    const nuevo = id === undefined;
    if (id === undefined) {
      await revisarAvisos(cliente, celular, cuidados.limites.avisosPorHora);
      const creado = await cliente.query<{ id: number }>(
        "insert into bloqueos (tipo, lat, lon, celular) values ($1, $2, $3, $4) returning id",
        [tipo, lat, lon, celular],
      );
      id = creado.rows[0]!.id;
    }
    return { nuevo, bloqueo: await guardarVoto(cliente, cuidados, { id, sigue: true, celular, ip }) };
  });
}

/** `sigue` es «sigue ahí»; lo contrario, «ya pasó». */
export interface Voto extends Votante {
  id: number;
  sigue: boolean;
}

/** Vota por un bloqueo vigente. */
export function votarBloqueo(bd: Pool, cuidados: Cuidados, voto: Voto): Promise<BloqueoAvisado> {
  return deAUno(bd, async (cliente) => {
    const { rows } = await cliente.query<{ estado: EstadoDeBloqueo }>(
      "select estado from bloqueos_con_estado where id = $1",
      [voto.id],
    );
    if (!rows[0]) throw new ErrorDeApi(404, "no-existe", "Ese bloqueo no existe.");
    // Un bloqueo levantado no revive: mientras tanto alguien pudo avisar otro en el mismo lugar.
    if (rows[0].estado === "levantado") {
      throw new ErrorDeApi(409, "ya-levantado", "Ese bloqueo ya se levantó. Si sigue ahí, avísalo de nuevo.");
    }
    return guardarVoto(cliente, cuidados, voto);
  });
}

async function guardarVoto(
  cliente: PoolClient,
  { limites, votantes }: Cuidados,
  { id, sigue, celular, ip }: Voto,
): Promise<BloqueoAvisado> {
  await revisarVotos(cliente, celular, id, limites.votosPorHora);
  votantes.anotar(id, ip, celular);
  await cliente.query(
    `insert into votos (bloqueo, celular, sigue) values ($1, $2, $3)
     on conflict (bloqueo, celular) do update set sigue = excluded.sigue, momento = excluded.momento`,
    [id, celular, sigue],
  );
  const { rows } = await cliente.query<Fila>(`select ${COLUMNAS} from bloqueos_con_estado where id = $1`, [id]);
  return desdeFila(rows[0]!);
}

async function revisarAvisos(cliente: PoolClient, celular: Buffer, maximo: number): Promise<void> {
  const { rows } = await cliente.query<{ cuantos: number }>(
    `select count(*)::integer as cuantos from bloqueos
     where celular = $1 and creado > now() - interval '1 hour'`,
    [celular],
  );
  if (rows[0]!.cuantos >= maximo) {
    throw new ErrorDeApi(429, "muchos-avisos", "Ya avisaste varios bloqueos en la última hora. Espera un rato.");
  }
}

/** Cambiar de opinión sobre el mismo bloqueo no gasta otro voto. */
async function revisarVotos(cliente: PoolClient, celular: Buffer, id: number, maximo: number): Promise<void> {
  const { rows } = await cliente.query<{ cuantos: number }>(
    `select count(*)::integer as cuantos from votos
     where celular = $1 and bloqueo <> $2 and momento > now() - interval '1 hour'`,
    [celular, id],
  );
  if (rows[0]!.cuantos >= maximo) {
    throw new ErrorDeApi(429, "muchos-votos", "Ya votaste muchas veces en la última hora. Espera un rato.");
  }
}
