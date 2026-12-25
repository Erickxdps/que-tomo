/** Qué hora y qué tipo de día es en La Paz. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { momentoEnLaPaz, pascua } from "../src/calendario.ts";

const [HABIL, SABADO, DOMINGO, FERIADO] = [0, 1, 2, 3];
const dia = (fecha: string) => momentoEnLaPaz(new Date(`${fecha}T12:00:00-04:00`)).dia;

test("la hora es la de La Paz, aunque se pregunte desde otro país", () => {
  // Las 2 de la mañana del sábado en Londres todavía son las 10 de la noche del viernes en La Paz.
  assert.deepEqual(momentoEnLaPaz(new Date("2026-07-11T02:15:00Z")), { minutos: 22 * 60 + 15, dia: HABIL });
  assert.deepEqual(momentoEnLaPaz(new Date("2026-07-11T04:00:00Z")), { minutos: 0, dia: SABADO });
});

test("distingue día hábil, sábado y domingo", () => {
  assert.deepEqual(["2026-07-10", "2026-07-11", "2026-07-12", "2026-07-13"].map(dia), [HABIL, SABADO, DOMINGO, HABIL]);
});

test("conoce los feriados de fecha fija y los que se mueven con la Pascua", () => {
  const fijos = ["2027-01-01", "2026-01-22", "2026-05-01", "2027-06-21", "2026-07-16", "2026-08-06", "2026-11-02", "2026-12-25"];
  // Lunes y martes de Carnaval, Viernes Santo y Corpus Christi.
  const conPascua = ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04", "2027-02-08", "2027-02-09", "2027-03-26", "2027-05-27"];
  for (const fecha of [...fijos, ...conPascua]) assert.equal(dia(fecha), FERIADO, fecha);
  for (const fecha of ["2026-02-18", "2026-04-02", "2026-12-24", "2026-12-31"]) assert.equal(dia(fecha), HABIL, fecha);
});

test("el feriado que cae en domingo se pasa al lunes", () => {
  assert.deepEqual(["2026-06-21", "2026-06-22", "2026-06-23"].map(dia), [FERIADO, FERIADO, HABIL]);
  // El que cae en sábado no se pasa.
  assert.deepEqual(["2027-05-01", "2027-05-02", "2027-05-03"].map(dia), [FERIADO, DOMINGO, HABIL]);
});

test("encuentra el domingo de Pascua", () => {
  const fechas = { 2024: "2024-03-31", 2025: "2025-04-20", 2026: "2026-04-05", 2027: "2027-03-28", 2038: "2038-04-25" };
  for (const [ano, fecha] of Object.entries(fechas)) {
    assert.equal(new Date(pascua(Number(ano))).toISOString().slice(0, 10), fecha);
  }
});
