/** Los lugares del buscador y los nombres que se dicen en la calle. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { aGrados } from "../../motor/src/marco.ts";
import { sumarHitos, ubicarHitos, type FilaDeHito } from "../src/hitos.ts";
import { armarLugares } from "../src/lugares.ts";
import type { Etiquetas, Sitio } from "../src/osm.ts";
import { MARCO } from "./mapa_chico.ts";

let cuantos = 0;
const sitio = (x: number, y: number, etiquetas: Etiquetas): Sitio =>
  ({ id: `n${++cuantos}`, etiquetas, ...aGrados(MARCO, { x, y }) });
const lugares = (...sitios: Sitio[]) => armarLugares(sitios, MARCO);

test("un lugar se clasifica por lo que más ayuda a encontrarlo", () => {
  // Una universidad con museo y oficina se busca como universidad.
  const [umsa] = lugares(sitio(10, 10, { name: "Monoblock", office: "educational", tourism: "museum", amenity: "university" }));
  assert.deepEqual(umsa, { nombre: "Monoblock", tipo: "Universidad", x: 10, y: 10, peso: 80 });
  // Lo que está en Wikipedia se busca más.
  const [conocida] = lugares(sitio(10, 10, { name: "Plaza Murillo", place: "square", wikidata: "Q1" }));
  assert.deepEqual([conocida.tipo, conocida.peso], ["Plaza", 70]);
});

test("un hospital dibujado como punto y como edificio sale una sola vez", () => {
  const punto = sitio(1000, 1000, { name: "Hospital Obrero", amenity: "clinic" });
  const edificio = sitio(1100, 1000, { name: "Hospital  obreró", amenity: "hospital" });
  const enOtroBarrio = sitio(5000, 1000, { name: "Hospital Obrero", amenity: "clinic" });
  assert.deepEqual(lugares(punto, edificio, enOtroBarrio).map((l) => [l.tipo, l.x]), [["Hospital", 1100], ["Clínica", 5000]]);
});

test("no entra lo que está fuera del mapa, lo que no tiene nombre ni lo que no se sabe qué es", () => {
  assert.deepEqual(lugares(
    sitio(-10, 100, { name: "Al oeste", place: "square" }), sitio(100, MARCO.alto + 10, { name: "Al norte", place: "square" }),
    sitio(100, 100, { place: "square" }), sitio(100, 100, { name: "B2", place: "square" }),
    sitio(100, 100, { name: "Un nombre tan largo que no es un nombre sino la descripción completa de un negocio", shop: "mall" }),
    sitio(100, 100, { name: "Árbol viejo", natural: "tree" }),
  ), []);
});

const FILAS: FilaDeHito[] = [["Ceja El Alto - Reloj", "", "Ceja", 3], ["Sucre", "Plaza", "San Pedro", 2]];

test("un lugar conocido toma la posición del mapa y el nombre de la calle", () => {
  const delMapa = lugares(
    sitio(10, 20, { name: "Ceja El Alto - Reloj", historic: "memorial" }),
    sitio(500, 500, { name: "Sucre", amenity: "bank" }), sitio(700, 700, { name: "Sucre", place: "square" }),
  );
  assert.deepEqual(ubicarHitos(delMapa, FILAS), [
    { nombre: "Ceja", fama: 3, x: 10, y: 20 }, { nombre: "San Pedro", fama: 2, x: 700, y: 700 },
  ]);
  const sinLaCeja = delMapa.filter((l) => l.nombre === "Sucre");
  assert.throws(() => ubicarHitos(sinLaCeja, FILAS), /no están en el mapa: Ceja El Alto - Reloj$/);
});

test("los lugares conocidos salen primero y sin su repetido al lado", () => {
  const delMapa = lugares(
    sitio(100, 100, { name: "CEJA", place: "neighbourhood" }), sitio(5000, 100, { name: "Ceja", amenity: "cafe" }),
    sitio(9000, 100, { name: "Aeropuerto Internacional", aeroway: "aerodrome" }),
  );
  const todos = sumarHitos(delMapa, [{ nombre: "Ceja", fama: 3, x: 0, y: 0 }]);
  // El café queda lejos de la Ceja. El punto del aeropuerto está en medio de la pista: hay otro para la terminal.
  assert.deepEqual(todos.map((l) => [l.nombre, l.tipo, l.peso]), [["Ceja", "Lugar conocido", 130], ["Ceja", "Café", 10]]);
});
