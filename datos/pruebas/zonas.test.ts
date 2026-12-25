/** En qué zona del pasaje cae cada punto. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { aGrados } from "../../motor/src/marco.ts";
import type { Punto } from "../../motor/src/tipos.ts";
import { cerrarAnillos, dentro, leerZonas, ZONA } from "../src/zonas.ts";
import { MARCO } from "./mapa_chico.ts";

const puntos = (...pares: [x: number, y: number][]): Punto[] => pares.map(([x, y]) => ({ x, y }));

/** Una «C» abierta hacia el este: el medio queda afuera aunque esté rodeado por tres lados. */
const LETRA_C = puntos([0, 0], [300, 0], [300, 100], [100, 100], [100, 200], [300, 200], [300, 300], [0, 300], [0, 0]);

test("adentro es adentro, también en un límite con entradas", () => {
  for (const [x, y] of [[50, 150], [200, 50], [200, 250], [1, 1]]) assert.ok(dentro({ x, y }, LETRA_C), `${x}, ${y}`);
  for (const [x, y] of [[200, 150], [-1, 150], [301, 50], [150, 301], [150, -1]]) {
    assert.ok(!dentro({ x, y }, LETRA_C), `${x}, ${y}`);
  }
});

test("a la altura de una esquina del límite no se cuenta dos veces", () => {
  const rombo = puntos([0, 100], [100, 0], [200, 100], [100, 200], [0, 100]);
  assert.ok(dentro({ x: 50, y: 100 }, rombo));
  assert.ok(!dentro({ x: -50, y: 100 }, rombo));
  assert.ok(!dentro({ x: 0, y: 200 }, rombo));
});

test("un límite cortado en pedazos se cierra, vengan en el orden y el sentido que vengan", () => {
  const pedazos = [LETRA_C.slice(0, 3), LETRA_C.slice(4, 9), LETRA_C.slice(2, 5).toReversed()];
  const otro = puntos([900, 0], [950, 0], [950, 50], [900, 0]);
  const anillos = cerrarAnillos([pedazos[1], otro, pedazos[0], pedazos[2]]);
  assert.deepEqual(anillos.map((a) => a.length), [9, 4]);
  assert.ok(anillos.every((a) => a[0].x === a.at(-1)!.x && a[0].y === a.at(-1)!.y));
  assert.ok(dentro({ x: 50, y: 150 }, anillos[0]) && !dentro({ x: 200, y: 150 }, anillos[0]));
  assert.throws(() => cerrarAnillos([pedazos[0], pedazos[1]]), /no cierra/);
});

/** Un límite como lo da Overpass, con cada borde cortado en dos vías. */
function limite(id: number, bordes: { papel: string; anillo: Punto[] }[]) {
  const members = bordes.flatMap(({ papel, anillo }) =>
    [anillo.slice(0, 3), anillo.slice(2)].map((tramo) => ({
      type: "way", role: papel, geometry: tramo.map((p) => aGrados(MARCO, p)),
    })));
  return { type: "relation", id, members: [{ type: "node", role: "admin_centre" }, ...members] };
}

const cuadro = (x: number, y: number, lado: number) =>
  puntos([x, y], [x + lado, y], [x + lado, y + lado], [x, y + lado], [x, y]);

test("El Alto, el sur y el resto; el hueco de un límite queda afuera", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "zonas-"));
  try {
    const ruta = join(carpeta, "limites.json");
    const elAlto = limite(4499832, [
      { papel: "outer", anillo: cuadro(0, 0, 3000) },
      { papel: "inner", anillo: cuadro(1000, 1000, 1000) },
      { papel: "outer", anillo: cuadro(0, 5000, 1000) },
    ]);
    const sur = limite(10012642, [{ papel: "outer", anillo: cuadro(5000, 0, 1000) }]);
    const mallasa = limite(10012641, [{ papel: "outer", anillo: cuadro(7000, 0, 1000) }]);
    writeFileSync(ruta, JSON.stringify({ elements: [sur, elAlto, mallasa] }));
    const zonaDe = leerZonas(ruta, MARCO);
    const zonas = (...pares: [number, number][]) => puntos(...pares).map(zonaDe);
    assert.deepEqual(zonas([500, 500], [2500, 1500], [500, 5500]), [ZONA.elAlto, ZONA.elAlto, ZONA.elAlto]);
    assert.deepEqual(zonas([5500, 500], [7500, 500]), [ZONA.sur, ZONA.sur]);
    assert.deepEqual(zonas([1500, 1500], [4000, 500], [6500, 500]), [ZONA.centro, ZONA.centro, ZONA.centro]);

    writeFileSync(ruta, JSON.stringify({ elements: [elAlto, sur] }));
    assert.throws(() => leerZonas(ruta, MARCO), /Falta el límite 10012641/);
  } finally {
    rmSync(carpeta, { recursive: true });
  }
});
