import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { momentoEnLaPaz, pascua } from "../src/momento.ts";

const dia = (fecha: string) => momentoEnLaPaz(new Date(`${fecha}T12:00:00-04:00`)).dia;

describe("la hora de La Paz", () => {
  it("es la misma para quien mira desde otro país", () => {
    // Las 2 de la mañana del sábado en Londres todavía son las 10 de la noche del viernes en La Paz.
    assert.deepEqual(momentoEnLaPaz(new Date("2026-07-11T02:15:00Z")), { minutos: 22 * 60 + 15, dia: 0 });
    assert.deepEqual(momentoEnLaPaz(new Date("2026-07-11T04:00:00Z")), { minutos: 0, dia: 1 });
  });

  it("distingue día hábil, sábado y domingo", () => {
    assert.equal(dia("2026-07-10"), 0);
    assert.equal(dia("2026-07-11"), 1);
    assert.equal(dia("2026-07-12"), 2);
  });

  it("trata los feriados como domingo, también los que se mueven", () => {
    for (const feriado of ["2026-01-22", "2026-07-16", "2026-08-06", "2026-12-25"]) assert.equal(dia(feriado), 2, feriado);
    // Carnaval, Viernes Santo y Corpus Christi de 2026 y 2027.
    for (const feriado of ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04", "2027-02-08", "2027-02-09", "2027-03-26"]) {
      assert.equal(dia(feriado), 2, feriado);
    }
    assert.equal(dia("2026-02-18"), 0, "el Miércoles de Ceniza se trabaja");
  });

  it("encuentra el domingo de Pascua", () => {
    const fechas = { 2024: "2024-03-31", 2025: "2025-04-20", 2026: "2026-04-05", 2027: "2027-03-28", 2038: "2038-04-25" };
    for (const [ano, fecha] of Object.entries(fechas)) {
      assert.equal(new Date(pascua(Number(ano))).toISOString().slice(0, 10), fecha);
    }
  });
});
