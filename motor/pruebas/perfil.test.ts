import assert from "node:assert/strict";
import { test } from "node:test";
import { alturaEn, perfil } from "../src/perfil.ts";
import { planear } from "../src/planear.ts";
import { armar, type Linea } from "./ciudad_chica.ts";
import { consultasAlAzar } from "./comparar.ts";

const redondo = (puntos: Float32Array) => [...puntos].map((v) => Math.round(v * 10) / 10);

/** Una calle que sube 30 metros, un vehículo de 1.000 metros y otra calle en la punta. */
function ciudadCon(modo: Linea["modo"]) {
  return armar({
    nudos: [[0, 0, 3600], [300, 0, 3630], [1300, 0, 3700], [1600, 0, 3690]],
    cuadras: [{ a: 0, b: 1 }, { a: 2, b: 3 }],
    tarifas: [{ id: "x", nombre: "X", centavos: 200 }],
    lineas: [{ modo, tarifa: "x", paradas: [1, 2], tiempos: [100], cada: 60 }],
  });
}
const CONSULTA = { desde: { x: 0, y: 0 }, hasta: { x: 1600, y: 0 } };

test("a pie se interpola entre esquinas, se espera a la misma altura y el cable va en línea recta", () => {
  const ciudad = ciudadCon("teleferico");
  const [viaje] = planear(ciudad, CONSULTA);
  const [a, cable, b] = perfil(ciudad, viaje).tramos.map((t) => redondo(t.puntos));
  const sube = viaje.tramos[0].segundos;
  const llega = sube + 30 + 100;
  assert.deepEqual(a, [0, 3600, sube, 3630]);
  assert.deepEqual(cable, [sube, 3630, sube + 30, 3630, llega, 3700]);
  assert.deepEqual(b, [llega, 3700, viaje.segundos, 3690]);
  const { minimo, maximo } = perfil(ciudad, viaje);
  assert.deepEqual([minimo, maximo], [3600, 3700]);
});

test("con ruedas se sigue el relieve, una muestra cada 100 metros", () => {
  const ciudad = ciudadCon("micro");
  const [viaje] = planear(ciudad, CONSULTA);
  const puntos = redondo(perfil(ciudad, viaje).tramos[1].puntos);
  // El relieve de prueba sube 5 metros cada 100 hacia el este.
  const sale = viaje.tramos[0].segundos + 30;
  const esperado = Array.from({ length: 11 }, (_, i) => [sale + 10 * i, 3615 + 5 * i]).flat();
  assert.deepEqual(puntos, [sale - 30, 3615, ...esperado]);
});

test("la altura entre cuatro muestras es su promedio según la distancia, y fuera del borde la del borde", () => {
  const relieve = { paso: 10, columnas: 2, filas: 2, alturas: Int16Array.of(0, 100, 200, 400) };
  assert.equal(alturaEn(relieve, 5, 0), 50);
  assert.equal(alturaEn(relieve, 0, 5), 100);
  assert.equal(alturaEn(relieve, 5, 5), 175);
  assert.equal(alturaEn(relieve, 99, 99), 400);
  assert.equal(alturaEn(relieve, -5, -5), 0);
});

test("en cualquier viaje el tiempo avanza sin huecos y a pie se sube lo que dice el tramo", () => {
  for (const { ciudad, consulta, cual } of consultasAlAzar([800_000, 800_060], { conHorario: true, conBloqueos: false, conModos: false })) {
    for (const viaje of planear(ciudad, consulta)) {
      const { tramos, minimo, maximo } = perfil(ciudad, viaje);
      let ahora = 0;
      tramos.forEach(({ tramo, puntos }) => {
        assert.equal(puntos[0], ahora, cual);
        for (let i = 2; i < puntos.length; i += 2) assert.ok(puntos[i] >= puntos[i - 2], cual);
        for (let i = 1; i < puntos.length; i += 2) assert.ok(puntos[i] >= minimo && puntos[i] <= maximo, cual);
        ahora = puntos.at(-2)!;
        const suyo = viaje.tramos[tramo];
        if (suyo.tipo === "a-pie") {
          assert.ok(Math.abs(puntos.at(-1)! - puntos[1] - (suyo.sube - suyo.baja)) <= 1.5, cual);
        }
      });
      assert.equal(ahora, viaje.segundos, cual);
    }
  }
});
