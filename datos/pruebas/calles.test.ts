/** De las vías del mapa a esquinas y cuadras para caminar. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLASE } from "../../motor/src/clases.ts";
import { armarRed, seCamina, type Red } from "../src/calles.ts";
import type { Etiquetas } from "../src/osm.ts";
import { armarVias, enFila, MARCO, type Calle, type Puntos } from "./mapa_chico.ts";

const redDe = (puntos: Puntos, calles: Calle[], publicas: number[] = [], fijos: number[] = []): Red =>
  armarRed(armarVias(puntos, calles).values(), MARCO, new Set(publicas), new Set(fijos));

/** Las cuadras como «1-3 Loayza 200 m», sin importar el orden ni para qué lado se dibujaron. */
const enTexto = (red: Red) =>
  red.cuadras.map((c) => `${Math.min(c.a, c.b)}-${Math.max(c.a, c.b)} ${c.nombre} ${c.metros} m`).sort();

test("por dónde se camina y por dónde no", () => {
  const casos: [Etiquetas, boolean][] = [
    [{ highway: "residential" }, true],
    [{ highway: "steps" }, true],
    [{ highway: "primary" }, true],
    [{ highway: "construction" }, false],
    [{}, false],
    // En la Autopista solo si el mapa lo dice.
    [{ highway: "motorway" }, false],
    [{ highway: "motorway", foot: "yes" }, true],
    [{ highway: "trunk", motorroad: "yes" }, false],
    // La vereda dibujada aparte repite la calle que tiene al lado.
    [{ highway: "footway", footway: "sidewalk" }, false],
    [{ highway: "footway", footway: "crossing", foot: "yes" }, false],
    [{ highway: "footway" }, true],
    // «No camines por la calzada» no es «no camines por la avenida».
    [{ highway: "secondary", foot: "no" }, false],
    [{ highway: "secondary", foot: "no", sidewalk: "both" }, true],
    [{ highway: "service", access: "private" }, false],
    [{ highway: "service", access: "private", foot: "yes" }, true],
    [{ highway: "service", access: "customers" }, true],
  ];
  for (const [etiquetas, esperado] of casos) assert.equal(seCamina(etiquetas), esperado, JSON.stringify(etiquetas));
});

/** La Loayza va hacia el este y viene cortada en dos vías; la Bueno la cruza en el nudo 3. */
const CRUCE: Puntos = { ...enFila(1, 5), 10: [1200, 800], 11: [1200, 1150] };
const LOAYZA: Calle[] = [
  { id: 1, nudos: [1, 2], etiquetas: { name: "Loayza" } }, { id: 2, nudos: [5, 4, 3, 2], etiquetas: { name: "Loayza" } },
];
const BUENO: Calle = { id: 3, nudos: [10, 3, 11], etiquetas: { name: "Bueno" } };

test("solo quedan las esquinas, y los pedazos de una misma calle se juntan", () => {
  const red = redDe(CRUCE, [...LOAYZA, BUENO]);
  assert.deepEqual(enTexto(red), ["1-3 Loayza 200 m", "3-10 Bueno 200 m", "3-11 Bueno 150 m", "3-5 Loayza 200 m"]);
  assert.deepEqual([...red.nudos.keys()].sort((a, b) => a - b), [1, 3, 5, 10, 11]);
  assert.deepEqual(red.nudos.get(3), { x: 1200, y: 1000 });
  // Cada trazo va de la esquina `a` a la `b`, y en una calle recta no hacen falta puntos intermedios.
  for (const c of red.cuadras) {
    const [a, b] = [red.nudos.get(c.a)!, red.nudos.get(c.b)!];
    assert.deepEqual(c.trazo, [a.x, a.y, b.x, b.y]);
  }
});

test("donde cambia el nombre o hay una parada también se corta", () => {
  const otra: Calle[] = [LOAYZA[0], { ...LOAYZA[1], etiquetas: { name: "Colón" } }, BUENO];
  assert.ok(enTexto(redDe(CRUCE, otra)).includes("1-2 Loayza 100 m"));
  assert.ok(enTexto(redDe(CRUCE, [...LOAYZA, BUENO], [], [4])).includes("4-5 Loayza 100 m"));
});

test("una calle con curvas conserva la forma y el largo", () => {
  const puntos: Puntos = { 1: [1000, 1000], 2: [1100, 1000], 3: [1100, 1050], 4: [1101, 1100], 5: [1200, 1100] };
  const [cuadra] = redDe(puntos, [{ id: 1, nudos: [1, 2, 3, 4, 5] }]).cuadras;
  // El nudo 3 se desvía medio metro de la recta entre el 2 y el 4: no se nota y se quita.
  assert.deepEqual(cuadra.trazo, [1000, 1000, 1100, 1000, 1101, 1100, 1200, 1100]);
  assert.equal(cuadra.metros, 299);
});

test("se tiran las entradas a garajes y las islas, y nada más", () => {
  const puntos: Puntos = {
    ...CRUCE, 20: [1000, 1020], 21: [1400, 1040], 22: [1200, 780], 30: [5000, 5000], 31: [5100, 5000],
  };
  const calles: Calle[] = [
    ...LOAYZA, BUENO,
    { id: 4, nudos: [1, 20], etiquetas: { highway: "service" } }, // 20 metros
    { id: 5, nudos: [5, 21], etiquetas: { highway: "service" } }, // 40 metros
    { id: 6, nudos: [10, 22], etiquetas: { highway: "service", name: "Pasaje Kuljis" } }, // corto, pero con nombre
    { id: 7, nudos: [30, 31], etiquetas: { name: "En otro cerro" } },
  ];
  const red = redDe(puntos, calles);
  assert.deepEqual(enTexto(red).filter((c) => !/Loayza|Bueno/.test(c)), ["10-22 Pasaje Kuljis 20 m", "5-21  40 m"]);
  assert.ok(!red.nudos.has(20) && !red.nudos.has(30));
  // Si ahí hay una parada, la entrada se queda.
  assert.ok(redDe(puntos, calles, [], [20]).nudos.has(20));
});

test("una calle privada se abre si pasa un recorrido; una autopista, no", () => {
  const con = (etiquetas: Etiquetas, publicas: number[]) =>
    redDe(CRUCE, [...LOAYZA, { ...BUENO, etiquetas }], publicas).nudos.has(10);
  const privada = { highway: "service", access: "private", name: "Terminal aérea" };
  assert.deepEqual([con(privada, []), con(privada, [3])], [false, true]);
  assert.equal(con({ highway: "motorway", access: "private" }, [3]), false);
});

test("una calle que vuelve a la misma esquina también se puede recorrer", () => {
  // Una rotonda de urbanización: sale del nudo 5 y vuelve al 5. La otra cuelga al final de una calle, como una «P».
  const puntos: Puntos = {
    ...CRUCE, 40: [1500, 900], 41: [1600, 1000], 42: [1500, 1100], 50: [900, 1000], 51: [800, 900], 52: [700, 1000],
  };
  const red = redDe(puntos, [
    ...LOAYZA, BUENO, { id: 4, nudos: [5, 40, 41, 42, 5] }, { id: 5, nudos: [1, 50, 51, 52, 50] },
  ]);
  for (const c of red.cuadras) assert.notEqual(c.a, c.b);
  const sinNombre = red.cuadras.filter((c) => c.nombre === "").reduce((s, c) => s + c.metros, 0);
  assert.ok(Math.abs(sinNombre - (4 * 141.4 + 100 + 2 * 141.4 + 200)) < 4, `${sinNombre}`);
});

test("cada cuadra guarda la clase de su calle", () => {
  const red = redDe(CRUCE, [...LOAYZA, { ...BUENO, etiquetas: { highway: "steps", name: "Bueno" } }]);
  const clases = new Map(red.cuadras.map((c) => [c.nombre, c.clase]));
  assert.deepEqual([clases.get("Loayza"), clases.get("Bueno")], [CLASE.calle, CLASE.gradas]);
});
