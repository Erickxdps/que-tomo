/** Qué hora es en La Paz, esté donde esté quien mira la página. */

export interface Momento {
  minutos: number;
  /** Día hábil, sábado, domingo o feriado: así cambian los horarios. */
  dia: 0 | 1 | 2;
}

/** Bolivia no cambia la hora en todo el año. */
const HORAS_DE_UTC = -4;
const UN_DIA = 86_400_000;

/** Mes y día de los feriados que no se mueven, con el aniversario de La Paz. */
const FIJOS = ["1-1", "1-22", "5-1", "6-21", "7-16", "8-6", "11-2", "12-25"];
/** Días desde el domingo de Pascua: lunes y martes de Carnaval, Viernes Santo y Corpus Christi. */
const POR_PASCUA = [-48, -47, -2, 60];

export function momentoEnLaPaz(fecha: Date): Momento {
  const alla = new Date(fecha.getTime() + HORAS_DE_UTC * 3_600_000);
  const semana = alla.getUTCDay();
  const dia = semana === 0 || esFeriado(alla) ? 2 : semana === 6 ? 1 : 0;
  return { minutos: alla.getUTCHours() * 60 + alla.getUTCMinutes(), dia };
}

function esFeriado(alla: Date): boolean {
  if (FIJOS.includes(`${alla.getUTCMonth() + 1}-${alla.getUTCDate()}`)) return true;
  const hoy = Date.UTC(alla.getUTCFullYear(), alla.getUTCMonth(), alla.getUTCDate());
  return POR_PASCUA.includes((hoy - pascua(alla.getUTCFullYear())) / UN_DIA);
}

/** Domingo de Pascua en el calendario gregoriano (Meeus, Jones y Butcher). */
export function pascua(ano: number): number {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const h = (19 * a + b - d - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const resto = h + l - 7 * m + 114;
  return Date.UTC(ano, Math.floor(resto / 31) - 1, (resto % 31) + 1);
}
