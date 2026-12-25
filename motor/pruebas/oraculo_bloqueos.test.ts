import { test } from "node:test";
import { compararExacto } from "./comparar.ts";

test("con bloqueos, el frente es el mismo que el del oráculo", () => {
  compararExacto([200_000, 200_300], { conHorario: false, conBloqueos: true, conModos: false });
});

test("con horario, bloqueos y solo algunos modos, también", () => {
  compararExacto([300_000, 300_400], { conHorario: true, conBloqueos: true, conModos: true });
});
