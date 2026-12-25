/**
 * Lo que se borra solo, 30 días después de que un bloqueo termina. Los resúmenes de celulares no se guardan para
 * siempre: juntos dirían por dónde anda cada uno, aunque no digan quién es.
 *
 * No lleva candado aunque varios servidores limpien a la vez: si dos llegan a la misma fila, PostgreSQL
 * hace esperar a la segunda y ella la salta porque ya está hecho. Y nadie puede estar votando lo que se
 * borra, porque un bloqueo vencido no admite votos.
 */
import type { Pool } from "pg";

/** Borra los bloqueos viejos con sus votos y dice cuántos eran. */
export async function limpiarLoViejo(bd: Pool): Promise<number> {
  // Sin ningún voto a favor no hay `vence`: se cuenta desde que se creó.
  const { rowCount } = await bd.query(
    `delete from bloqueos where id in (
       select id from bloqueos_con_estado
       where coalesce(vence, creado) < now() - interval '30 days'
     )`,
  );
  return rowCount ?? 0;
}
