/** Que `web/publico/ciudad.json`, la ciudad que se publica, esté sana. No hacen falta los archivos crudos. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { abrirCiudad } from "../../motor/src/formato.ts";
import { REGLAS } from "./reglas.ts";

const ciudad = abrirCiudad(JSON.parse(readFileSync(new URL("../../web/publico/ciudad.json", import.meta.url), "utf8")));

for (const [nombre, regla] of Object.entries(REGLAS)) test(nombre, () => regla(ciudad));

test("está lo que cualquiera buscaría primero", () => {
  const lineas = Map.groupBy(ciudad.recorridos, (r) => r.linea);
  const cables = [...lineas].filter(([linea]) => linea.startsWith("teleferico-"));
  assert.deepEqual([cables.length, cables.every(([, r]) => r.length === 2)], [10, true]);
  assert.ok(lineas.size >= 70, `${lineas.size} líneas`);
  const conocidos = new Set(ciudad.lugares.filter((l) => l.tipo === "Lugar conocido").map((l) => l.nombre));
  for (const lugar of ["Ceja", "Pérez Velasco", "Plaza del Estudiante", "San Miguel", "Aeropuerto"]) {
    assert.ok(conocidos.has(lugar), lugar);
  }
});

test("de la Ceja a la Pérez se baja, se cambia de zona y se paga el pasaje entre ciudades", () => {
  const r = ciudad.recorridos.find((x) => x.linea === "minibus-54" && x.desde === "Ceja")!;
  const { calles, tarifas } = ciudad;
  const [sube, baja] = [r.paradas[0], r.paradas.at(-1)!];
  assert.ok(calles.altura[sube] - calles.altura[baja] > 300, `${calles.altura[sube]} y ${calles.altura[baja]}`);
  assert.deepEqual([r.zona[0], r.zona.at(-1)], [0, 1]);
  const [enElAlto, haciaElCentro] = tarifas.get("minibus")!.zonas![0];
  assert.ok(haciaElCentro > enElAlto);
});
