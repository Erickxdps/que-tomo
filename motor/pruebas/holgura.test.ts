import assert from "node:assert/strict";
import { test } from "node:test";
import { tope } from "../src/elegir.ts";
import { HOLGURA } from "../src/limites.ts";
import { consultasAlAzar, enOrden, preguntarAlMotor } from "./comparar.ts";
import { preguntarAlOraculo } from "./oraculo.ts";

const VARIANTE = { conHorario: false, conBloqueos: true, conModos: false };

/**
 * La garantía: por cada viaje que existe hay uno en el frente que no es peor en tiempo, pasaje ni
 * vehículos, y que camina a lo más `HOLGURA` segundos más. En total, no por vehículo.
 */
test("con holgura se pierden como mucho 90 segundos a pie en todo el viaje", () => {
  let descartados = 0;
  for (const { ciudad, consulta, cual } of consultasAlAzar([400_000, 400_200], VARIANTE)) {
    const oraculo = preguntarAlOraculo(ciudad, consulta);
    const motor = preguntarAlMotor(ciudad, consulta, { conTope: false });
    for (const o of oraculo) {
      const cubierto = motor.some(
        (m) =>
          m.segundos <= o.segundos && m.centavos <= o.centavos && m.vehiculos <= o.vehiculos &&
          m.aPie <= o.aPie + HOLGURA,
      );
      assert.ok(cubierto, `${cual}\nNada cubre ${enOrden([o])}`);
    }
    descartados += oraculo.length - motor.length;
  }
  assert.ok(descartados > 20, `La holgura solo descartó ${descartados}: así no se prueba nada`);
});

test("el tope quita los viajes demasiado lentos y nada más", () => {
  let quitados = 0;
  for (const { ciudad, consulta, cual } of consultasAlAzar([500_000, 500_200], VARIANTE)) {
    const oraculo = preguntarAlOraculo(ciudad, consulta);
    const limite = tope(Math.min(...oraculo.map((o) => o.segundos)));
    const dentro = oraculo.filter((o) => o.segundos <= limite);
    assert.deepEqual(enOrden(preguntarAlMotor(ciudad, consulta, { holgura: 0 })), enOrden(dentro), cual);
    quitados += oraculo.length - dentro.length;
  }
  assert.ok(quitados > 10, `El tope solo quitó ${quitados}: así no se prueba nada`);
});
