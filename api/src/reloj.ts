/** Qué hora y qué tipo de día es en La Paz, sin importar dónde esté el servidor. */

/** Bolivia va cuatro horas detrás de UTC todo el año: no cambia la hora en verano. */
const MINUTOS_DETRAS_DE_UTC = 240;

export function enLaPaz(ahora: Date): { minutos: number; dia: 0 | 1 | 2 } {
  const local = new Date(ahora.getTime() - MINUTOS_DETRAS_DE_UTC * 60_000);
  const semana = local.getUTCDay();
  return {
    minutos: local.getUTCHours() * 60 + local.getUTCMinutes(),
    dia: semana === 0 ? 2 : semana === 6 ? 1 : 0,
  };
}
