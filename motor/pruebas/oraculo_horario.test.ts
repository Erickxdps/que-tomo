import { test } from "node:test";
import { compararExacto } from "./comparar.ts";

test("con horario, el frente es el mismo que el del oráculo", () => {
  compararExacto([100_000, 100_400], { conHorario: true, conBloqueos: false, conModos: false });
});
