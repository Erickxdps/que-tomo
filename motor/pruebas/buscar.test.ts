import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { crearBuscador, nombrarPunto, simplificar } from "../src/buscar.ts";
import { abrirCiudad } from "../src/formato.ts";
import type { Ciudad, Lugar } from "../src/tipos.ts";
import { armar, type Descripcion } from "./ciudad_chica.ts";

/** Calles sueltas: cada una con su nombre y las esquinas por donde pasa. */
function ciudadCon(calles: [nombre: string, ...esquinas: [number, number][]][], lugares: Lugar[] = []): Ciudad {
  const nudos: Descripcion["nudos"] = [];
  const nudoEn = ([x, y]: [number, number]) => {
    const ya = nudos.findIndex((n) => n[0] === x && n[1] === y);
    return ya >= 0 ? ya : nudos.push([x, y, 3600]) - 1;
  };
  const cuadras = calles.flatMap(([nombre, ...esquinas]) =>
    esquinas.slice(1).map((hasta, i) => ({ a: nudoEn(esquinas[i]), b: nudoEn(hasta), nombre })));
  return { ...armar({ nudos, cuadras, tarifas: [], lineas: [] }), lugares };
}

const lugar = (nombre: string, x: number, y: number, tipo = "Lugar conocido", peso = 100): Lugar => ({ nombre, tipo, x, y, peso });

const CIUDAD = ciudadCon(
  [
    ["Av. Aniceto Arce", [0, 1000], [400, 1000], [800, 1000]],
    ["Goitia", [400, 1000], [400, 1400]],
    // La Costanera tiene dos calzadas: Loayza llega a la de más allá, a 30 metros de este nudo; Sucre queda a 60.
    ["Av. Costanera", [0, 2000], [400, 2000], [800, 2000]],
    ["Loayza", [400, 2030], [400, 2400]],
    ["Sucre", [800, 2060], [800, 2400]],
    // Dos barrios lejos uno del otro, con las mismas calles.
    ["Calle 2", [5000, 0], [5100, 0], [5200, 0]],
    ["Calle 21", [5000, 300], [5100, 300]],
    ["Calle 2", [9000, 0], [9100, 0]],
    ["Calle 3", [5100, 0], [5100, 300]],
    ["Calle 3", [9100, 0], [9100, 300]],
    ["C", [9000, 600], [9100, 600]],
    ["Camacho", [9000, 900], [9100, 900]],
    ["E", [9100, 600], [9100, 300]],
    ["Illimani", [0, 1000], [0, 1300]],
    ["", [12000, 0], [12000, 100]],
    // Un callejón sin nombre pegado a una calle, y dos esquinas de la misma cuadra corta.
    ["Murillo", [15000, 0], [15060, 0], [15100, 0]],
    ["Junín", [15000, 0], [15000, 200]],
    ["Colón", [15060, 0], [15060, 200]],
    ["Ayacucho", [15100, 30], [15300, 30]],
    ["Bolívar", [15100, 30], [15100, 200]],
    ["", [15000, -20], [15100, -20]],
  ],
  [
    lugar("Ceja", 5000, 100), lugar("Pérez Velasco", 500, 1100), lugar("Alto Obrajes", 9000, 100),
    lugar("Terminal El Alto", 5000, 200, "Terminal", 20), lugar("Hospital de la Mujer", 5000, 50, "Hospital", 20),
  ],
);
const buscar = crearBuscador(CIUDAD);
const nombres = (texto: string, maximo?: number) => buscar(texto, maximo).map((h) => h.nombre);
const lugares = (texto: string) => buscar(texto).map((h) => [h.nombre, h.x, h.y]);

test("simplificar quita tildes, mayúsculas y signos", () => {
  assert.equal(simplificar("  Plaza Pérez-Velasco, «Ñuñoa» "), "plaza perez velasco nunoa");
  assert.equal(simplificar("¿...?"), "");
  assert.equal(simplificar("1º de Mayo"), "1 de mayo");
});

test("una esquina se encuentra escribiendo las dos calles de cualquier manera", () => {
  const esquina = [["Av. Aniceto Arce y Goitia", 400, 1000]];
  for (const texto of [
    "arce y goitia", "Arce con Goitia", "Arce esq. Goitia", "arce esq.goitia", "ARCE ESQUINA GOITIA",
    "arce esquina con goitia", "Av. Arce y calle Goitia", "arce/goitia", "la Arce, Goitia",
  ]) {
    assert.deepEqual(lugares(texto), esquina, texto);
  }
  assert.deepEqual(lugares("goitia y arce"), [["Goitia y Av. Aniceto Arce", 400, 1000]]);
  assert.equal(buscar("arce y goitia")[0].detalle, "Esquina cerca de Pérez Velasco");
});

test("una avenida de dos calzadas se cruza aunque no comparta el nudo, si está al lado", () => {
  assert.deepEqual(lugares("costanera y loayza"), [["Av. Costanera y Loayza", 400, 2000]]);
  assert.deepEqual(lugares("costanera y sucre"), [], "a 60 metros ya no es la misma esquina");
  assert.deepEqual(lugares("arce y costanera"), []);
});

test("el casi cruce se encuentra para cualquier lado, y va después de los cruces de verdad", () => {
  for (const base of [1000, 1015, 1030]) {
    for (const [dx, dy] of [[30, 0], [-30, 0], [0, 30], [0, -30], [30, 30], [30, -30], [-30, 30], [-30, -30]]) {
      const [x, y] = [base + dx, base + dy];
      const casi = ciudadCon([["Potosi", [base, base], [base + dx * -5, base + dy * -5]], ["Oruro", [x, y], [x + dx * 5, y + dy * 5]]]);
      assert.deepEqual(crearBuscador(casi)("potosi y oruro").map((h) => [h.x, h.y]), [[base, base]], `${base}: ${dx}, ${dy}`);
    }
  }
  const ambos = ciudadCon([
    ["Potosi", [0, 0], [100, 0]], ["Oruro", [130, 0], [300, 0]],
    ["Avenida Nueva Potosi", [5000, 0], [5100, 0]], ["Oruro", [5100, 0], [5100, 100]],
  ]);
  assert.deepEqual(crearBuscador(ambos)("potosi y oruro").map((h) => h.nombre), ["Avenida Nueva Potosi y Oruro", "Potosi y Oruro"]);
});

test("la «e» une solo antes de «i»: en otro lado es una calle", () => {
  assert.deepEqual(lugares("Arce e Illimani"), [["Av. Aniceto Arce y Illimani", 0, 1000]]);
  assert.deepEqual(lugares("Calle E y 3"), [["E y Calle 3", 9100, 300]]);
});

test("una calle repetida sale una vez por barrio, y sus esquinas también", () => {
  assert.deepEqual(lugares("calle 2"), [["Calle 2", 5100, 0], ["Calle 2", 9100, 0]]);
  assert.deepEqual(lugares("2 y 3").sort(), [["Calle 2 y Calle 3", 5100, 0], ["Calle 2 y Calle 3", 9100, 0]]);
  assert.deepEqual(buscar("calle 2").map((h) => h.detalle), ["Calle cerca de Ceja", "Calle cerca de Alto Obrajes"]);
});

test("un número tiene que ser igual, y una letra también", () => {
  assert.ok(!nombres("calle 2").includes("Calle 21"));
  assert.deepEqual(nombres("calle 21"), ["Calle 21"]);
  assert.deepEqual(nombres("calle c"), ["C"], "no Camacho");
});

test("se encuentra con o sin tildes, con el tipo de calle y con las palabras a medias", () => {
  for (const texto of ["perez", "Pérez Velasco", "VELASCO", "perez vel"]) assert.equal(nombres(texto)[0], "Pérez Velasco", texto);
  for (const texto of ["arce", "av arce", "Avenida Arce", "aniceto"]) assert.equal(nombres(texto)[0], "Av. Aniceto Arce", texto);
  assert.deepEqual(nombres("velasco arce"), [], "tienen que estar todas las palabras");
});

test("el artículo con que se dice un lugar no estorba, pero cuenta si es parte del nombre", () => {
  for (const texto of ["ceja", "la ceja", "por la Ceja", "en la ceja"]) assert.equal(nombres(texto)[0], "Ceja", texto);
  assert.deepEqual(nombres("el alto"), ["Terminal El Alto", "Alto Obrajes"]);
  assert.equal(nombres("alto")[0], "Alto Obrajes");
});

test("sin nada que buscar no hay nada, y nunca salen más de los pedidos", () => {
  for (const texto of ["", "   ", "¿?", "y", "arce y", "no existe"]) assert.ok(!nombres(texto).some((n) => n === ""), texto);
  for (const texto of ["", "   ", "¿?", "no existe"]) assert.deepEqual(nombres(texto), [], texto);
  assert.equal(buscar("c", 2).length, 2);
});

test("ninguna búsqueda compara calle con calle, aunque calcen todas", () => {
  // 400 calles que empiezan con «a» y no se tocan. Comparar los nudos de cada pareja serían más de 700.000 lecturas.
  const muchas = ciudadCon(Array.from({ length: 400 }, (_, i) => {
    const [x, y] = [(i % 20) * 1000, Math.floor(i / 20) * 1000];
    return [`Abeto ${i}`, [x, y], [x + 100, y], [x + 200, y]];
  }));
  // Se cuenta trabajo y no tiempo, para que no dependa de la máquina: cada vez que se lee dónde queda un nudo.
  let lecturas = 0;
  const contada = (valores: Int32Array) =>
    new Proxy(valores, {
      get: (arreglo, cual) => {
        lecturas++;
        const valor = Reflect.get(arreglo, cual, arreglo);
        return typeof valor === "function" ? valor.bind(arreglo) : valor;
      },
    });
  const calles = { ...muchas.calles, x: contada(muchas.calles.x), y: contada(muchas.calles.y) };
  const buscarContando = crearBuscador({ ...muchas, calles });
  assert.ok(lecturas < 40 * calles.nudos, `${lecturas} lecturas al crearlo`);
  for (const texto of ["a", "a y a", "calle a y av a", "abeto y abeto"]) {
    lecturas = 0;
    assert.equal(buscarContando(texto).length, texto.includes(" ") ? 0 : 8, texto);
    assert.ok(lecturas < calles.nudos, `«${texto}»: ${lecturas} lecturas`);
  }
});

test("una letra sola encuentra igual la calle que mejor calza entre muchas", () => {
  // La que se busca es la última del mapa y la única que se llama justo así.
  const calles = Array.from({ length: 60 }, (_, i): [string, ...[number, number][]] => [`Bolivar ${i}`, [i * 1000, 0], [i * 1000 + 100, 0]]);
  const conB = crearBuscador(ciudadCon([...calles, ["Calle B", [0, 9000], [100, 9000]]]));
  assert.equal(conB("b", 3)[0].nombre, "Calle B");
});

test("un punto se nombra por su esquina, su calle o el lugar más cercano", () => {
  const en = (x: number, y: number) => nombrarPunto(CIUDAD, { x, y });
  assert.equal(en(400, 1000), "Av. Aniceto Arce y Goitia");
  assert.equal(en(330, 1010), "Av. Aniceto Arce y Goitia", "a 70 metros de la esquina");
  assert.equal(en(405, 1090), "Goitia y Av. Aniceto Arce", "primero la calle en la que se está");
  assert.equal(en(600, 1010), "Av. Aniceto Arce", "a media cuadra larga, lejos de las dos esquinas");
  assert.equal(en(420, 1980), "Av. Costanera", "la esquina de al lado es de una sola calle con nombre");
  assert.equal(en(15010, 5), "Murillo y Junín", "la esquina más cercana de las dos");
  assert.equal(en(15050, 5), "Murillo y Colón");
  assert.equal(en(15095, -2), "Murillo y Colón", "la de Ayacucho y Bolívar está más cerca, pero no es de esta calle");
  assert.equal(en(15010, -18), "Murillo y Junín", "lo más cercano es un callejón sin nombre");
  assert.equal(en(5000, 1000), "Cerca de Terminal El Alto");
  assert.equal(en(12000, 50), "Cerca de Alto Obrajes", "la calle sin nombre no cuenta");
  assert.equal(nombrarPunto({ ...CIUDAD, lugares: [] }, { x: 5000, y: 5000 }), "Punto en el mapa");
});

const ARCHIVO = new URL("../../web/publico/ciudad.json", import.meta.url);
test("en la ciudad de verdad", { skip: !existsSync(ARCHIVO) && "falta ciudad.json" }, () => {
  const ciudad = abrirCiudad(JSON.parse(readFileSync(ARCHIVO, "utf8")));
  const enLaCiudad = crearBuscador(ciudad);
  const primero = (texto: string) => enLaCiudad(texto)[0];
  assert.equal(primero("ceja").nombre, "Ceja");
  assert.equal(primero("la ceja").nombre, "Ceja");
  assert.equal(primero("el prado").nombre, "El Prado");
  assert.match(primero("arce y goitia").nombre, /Arce y Goitia$/);
  assert.match(nombrarPunto(ciudad, primero("arce y goitia")), /Arce/);
  assert.equal(primero("perez velasco").nombre, "Pérez Velasco");
  for (const texto of ["goitia y arce", "6 de agosto y rosendo gutierrez", "calle 21 y ballivian"]) {
    const [una, otra] = simplificar(primero(texto).nombre).split(" y ");
    const [estaUna, estaOtra] = texto.split(" y ");
    assert.ok(una.includes(estaUna) && otra.includes(estaOtra), `${texto}: ${primero(texto).nombre}`);
  }
  assert.ok(enLaCiudad("calle 2").filter((h) => h.nombre === "Calle 2").length > 1, "hay en varios barrios");
});
