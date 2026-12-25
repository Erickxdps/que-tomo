/** Qué hora y qué tipo de día es en La Paz, esté donde esté quien pregunta. */
import type { Momento } from "./tipos.ts";

/** Bolivia no cambia la hora en todo el año. */
const HORAS_DE_UTC = -4;
const UN_DIA = 86_400_000;

/** Mes y día de los feriados nacionales que no se mueven (decreto 2750) y del aniversario de La Paz. */
const FIJOS = ["1-1", "1-22", "5-1", "6-21", "7-16", "8-6", "11-2", "12-25"];
/** Días desde el domingo de Pascua: lunes y martes de Carnaval, Viernes Santo y Corpus Christi. */
const DESDE_PASCUA = [-48, -47, -2, 60];

export function momentoEnLaPaz(fecha: Date): Momento {
  const alla = new Date(fecha.getTime() + HORAS_DE_UTC * 3_600_000);
  const semana = alla.getUTCDay();
  const dia = esFeriado(alla) ? 3 : semana === 0 ? 2 : semana === 6 ? 1 : 0;
  return { minutos: alla.getUTCHours() * 60 + alla.getUTCMinutes(), dia };
}

/** No conoce los feriados que un decreto agrega o cambia por un solo año. */
function esFeriado(alla: Date): boolean {
  const hoy = Date.UTC(alla.getUTCFullYear(), alla.getUTCMonth(), alla.getUTCDate());
  if (esFijo(hoy)) return true;
  // El que cae en domingo se pasa al lunes (decreto 5483).
  if (alla.getUTCDay() === 1 && esFijo(hoy - UN_DIA)) return true;
  return DESDE_PASCUA.includes((hoy - pascua(alla.getUTCFullYear())) / UN_DIA);
}

function esFijo(dia: number): boolean {
  const fecha = new Date(dia);
  return FIJOS.includes(`${fecha.getUTCMonth() + 1}-${fecha.getUTCDate()}`);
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
