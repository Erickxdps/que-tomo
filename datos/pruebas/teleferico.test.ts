/** El cable y sus estaciones, a partir de tramos sueltos. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { aGrados } from "../../motor/src/marco.ts";
import type { Miembro, Relacion, Sitio } from "../src/osm.ts";
import { armarTeleferico } from "../src/teleferico.ts";
import { MARCO } from "./mapa_chico.ts";

type Par = [x: number, y: number];
const grados = ([x, y]: Par) => aGrados(MARCO, { x, y });
const tramo = (...puntos: Par[]): Miembro => ({ tipo: "way", id: 1, papel: "", puntos: puntos.map(grados) });
const parada = (id: number, donde: Par): Miembro => ({ tipo: "node", id, papel: "stop", ...grados(donde) });
const estacion = (id: number, name: string): Sitio => ({ id: `n${id}`, etiquetas: { name }, lat: 0, lon: 0 });

/** Un cable en «L» de 1.500 metros, con sus tres tramos desordenados y uno al revés. */
const TRAMOS = [tramo([1000, 0], [1000, 200]), tramo([400, 0], [0, 0]), tramo([400, 0], [1000, 0]), tramo([1000, 200], [1000, 500])];
const SITIOS = [estacion(1, "Estación Irpavi / Irpawi"), estacion(2, "Estación Libertador / Chuqi Apu"), estacion(3, "Estación Obrajes")];
const PARADAS = [parada(2, [1000, 500]), parada(1, [0, 0]), parada(3, [1000, 5])];
const linea = (id: number, name: string, miembros: Miembro[]): Relacion =>
  ({ id, etiquetas: { route: "aerialway", name, colour: "#00A651" }, miembros });

test("los tramos se unen en una sola línea y las estaciones quedan en el orden en que se pasa", () => {
  const [verde, ...otras] = armarTeleferico([
    linea(10, "Línea Verde: Irpavi → Libertador", [...PARADAS, ...TRAMOS]),
    // La vuelta va por el mismo cable.
    linea(11, "Línea Verde: Libertador → Irpavi", [...PARADAS, ...TRAMOS]),
  ], SITIOS, MARCO);
  assert.deepEqual([otras.length, verde.etiqueta, verde.relacion, verde.color], [0, "Verde", 10, "#00A651"]);
  const deIda = verde.trazo[0] === 0;
  const esperado: Par[] = [[0, 0], [400, 0], [1000, 0], [1000, 200], [1000, 500]];
  assert.deepEqual(verde.trazo, (deIda ? esperado : esperado.toReversed()).flat());
  const estaciones = verde.estaciones.map((e) => `${e.nombre} ${e.avance}`);
  assert.deepEqual(estaciones, deIda ? ["Irpavi 0", "Obrajes 1005", "Libertador 1500"] : ["Libertador 0", "Obrajes 495", "Irpavi 1500"]);
});

test("una estación con dos andenes es una sola, y una línea sin datos no se arma", () => {
  const dosAndenes = [...PARADAS, parada(4, [1000, 40])];
  const [verde] = armarTeleferico(
    [linea(10, "Línea Verde: Irpavi → Libertador", [...dosAndenes, ...TRAMOS])], [...SITIOS, estacion(4, "Estación Obrajes")], MARCO,
  );
  assert.equal(verde.estaciones.length, 3);
  assert.deepEqual(armarTeleferico([
    linea(1, "Telesilla del parque", [...PARADAS, ...TRAMOS]),
    linea(2, "Línea Lila: en obras", PARADAS),
    linea(3, "Línea Rosada: en obras", [PARADAS[0], ...TRAMOS]),
  ], SITIOS, MARCO), []);
});
