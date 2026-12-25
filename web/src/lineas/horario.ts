/** El horario de una línea en palabras. */
import type { Franja, Horario } from "../../../motor/src/tipos.ts";
import { enumerar, hora } from "../textos.ts";

const HASTA = ["viernes", "sábado", "domingo"];
const SUELTOS = ["", "sábados", "domingos", "feriados"];

/** «De lunes a viernes pasa de 6:45 a 22:00; los sábados, domingos y feriados, de 7:00 a 21:00.» */
export function cuandoPasa(horario: Horario): string {
  const porHoras = [...Map.groupBy([0, 1, 2, 3], (dia) => horasDe(horario[dia]))];
  if (porHoras.length === 1) return porHoras[0][0] === "" ? "No se sabe a qué hora pasa." : `Pasa todos los días ${porHoras[0][0]}.`;
  const partes = porHoras.map(([horas, dias], i) => {
    if (horas === "") return `${nombrar(dias)} no pasa`;
    return i === 0 ? `${nombrar(dias)} pasa ${horas}` : `${nombrar(dias)}, ${horas}`;
  });
  const frase = `${partes.join("; ")}.`;
  return frase[0].toUpperCase() + frase.slice(1);
}

/** Los días de 0 (hábil) a 3 (feriado): «de lunes a sábado», «los domingos y feriados». */
function nombrar(dias: number[]): string {
  let seguidos = 0;
  while (seguidos < HASTA.length && dias[seguidos] === seguidos) seguidos++;
  const sueltos = dias.slice(seguidos).map((dia) => SUELTOS[dia]);
  return enumerar([
    ...(seguidos > 0 ? [`de lunes a ${HASTA[seguidos - 1]}`] : []),
    ...(sueltos.length > 0 ? [`los ${enumerar(sueltos)}`] : []),
  ]);
}

const horasDe = (franja: Franja): string => (franja ? `de ${enCuartos(franja[0])} a ${enCuartos(franja[1])}` : "");

/** En el mapa hay horas como 22:02. Nadie corta el servicio a las 22:02. */
const enCuartos = (minutos: number): string => hora(15 * Math.round(minutos / 15));
