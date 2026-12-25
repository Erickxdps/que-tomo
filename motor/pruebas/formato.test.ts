import assert from "node:assert/strict";
import { test } from "node:test";
import { abrirCiudad, empaquetar } from "../src/formato.ts";
import { planear } from "../src/planear.ts";
import { armar } from "./ciudad_chica.ts";

test("la ciudad que se abre del archivo es la misma que se guardó", () => {
  const ciudad = armar({
    nudos: [[0, 0, 3600], [300, 0, 3630], [5000, 0, 3700], [5300, 20, 3690]],
    cuadras: [{ a: 0, b: 1, nombre: "Sucre", medio: [{ x: 150, y: 40 }] }, { a: 2, b: 3 }],
    tarifas: [{ id: "x", nombre: "X", centavos: 200, zonas: [[200, 300], [350, 240]] }],
    lineas: [
      { modo: "minibus", tarifa: "x", paradas: [1, 2, 3], tiempos: [900, 30], cada: 60, zonas: [0, 1, 0], por: ["Ceja", "Pérez Velasco"] },
      { modo: "trufi", tarifa: "x", paradas: [3, 1], tiempos: [900], cada: 60, zonas: [1, 1] },
    ],
  });
  const abierta = abrirCiudad(JSON.parse(JSON.stringify(empaquetar(ciudad))));
  assert.deepEqual(abierta, ciudad);
  const consulta = { desde: { x: 0, y: 0 }, hasta: { x: 5000, y: 0 } };
  assert.deepEqual(planear(abierta, consulta), planear(ciudad, consulta));
});
