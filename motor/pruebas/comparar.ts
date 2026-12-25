/** Preguntar lo mismo al motor y al oráculo, muchas veces. Lo usan las tres pruebas del oráculo. */
import assert from "node:assert/strict";
import { buscar, preparar, type Opciones } from "../src/planear.ts";
import type { Ciudad, Consulta } from "../src/tipos.ts";
import { Azar, ciudadAlAzar, consultaAlAzar, type Variante } from "./ciudad_chica.ts";
import { preguntarAlOraculo, type Respuesta } from "./oraculo.ts";

const CONSULTAS_POR_CIUDAD = 5;

/**
 * Calcula todos los pasos de antemano. Hay que probar de las dos maneras: con los pasos completos las cotas
 * son ajustadas y se poda mucho; sin ellos valen cero y se explora casi todo.
 */
export function calentar(ciudad: Ciudad): void {
  const { red, pasos } = preparar(ciudad);
  for (let p = 0; p < red.paradas; p++) pasos.preparar(p, 0.8);
}

/** Recorre consultas al azar, siempre las mismas para cada semilla. */
export function* consultasAlAzar(
  semillas: [desde: number, hasta: number], variante: Variante,
): Generator<{ ciudad: Ciudad; consulta: Consulta; cual: string }> {
  for (let semilla = semillas[0]; semilla < semillas[1]; semilla++) {
    const ciudad = ciudadAlAzar(semilla);
    const azar = new Azar(semilla + 1_000_000);
    if (semilla % 4 !== 0) calentar(ciudad);
    for (let i = 0; i < CONSULTAS_POR_CIUDAD; i++) {
      const consulta = consultaAlAzar(azar, ciudad, variante);
      yield { ciudad, consulta, cual: `ciudad ${semilla}, consulta ${i}: ${JSON.stringify(consulta)}` };
    }
  }
}

export function preguntarAlMotor(ciudad: Ciudad, consulta: Consulta, opciones: Opciones): Respuesta[] {
  return buscar(ciudad, consulta, opciones)!.planes.map(({ segundos, centavos, aPie, vehiculos }) => (
    { segundos, centavos, aPie, vehiculos: vehiculos.length }
  ));
}

export function enOrden(respuestas: Respuesta[]): string[] {
  return respuestas.map((r) => `${r.segundos} s, ${r.centavos} c, ${r.aPie} s a pie, ${r.vehiculos} vehículos`).sort();
}

/** Con holgura cero no se perdona nada: los dos frentes tienen que ser el mismo. */
export function compararExacto(semillas: [number, number], variante: Variante): void {
  let viajes = 0;
  for (const { ciudad, consulta, cual } of consultasAlAzar(semillas, variante)) {
    const oraculo = preguntarAlOraculo(ciudad, consulta);
    const motor = preguntarAlMotor(ciudad, consulta, { holgura: 0, conTope: false });
    assert.deepEqual(enOrden(motor), enOrden(oraculo), cual);
    viajes += oraculo.length;
  }
  // Si casi todos los frentes estuvieran vacíos, la prueba no probaría nada.
  const consultas = (semillas[1] - semillas[0]) * CONSULTAS_POR_CIUDAD;
  assert.ok(viajes > 1.2 * consultas, `${viajes} viajes en ${consultas} consultas son muy pocos`);
}
