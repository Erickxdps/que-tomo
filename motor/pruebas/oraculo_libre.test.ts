import { test } from "node:test";
import { compararExacto } from "./comparar.ts";

test("sin condiciones, el frente es el mismo que el del oráculo", () => {
  compararExacto([0, 200], { conHorario: false, conBloqueos: false, conModos: false });
});
