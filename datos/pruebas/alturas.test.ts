/** Leer alturas de una hoja de mentira de 3 × 3 muestras, con el mismo formato que las de verdad. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { Alturas } from "../src/alturas.ts";

/** El grado de 17 a 16 sur y de 69 a 68 oeste. La primera fila es la del norte. */
const MUESTRAS = [
  4000, 4100, 4200,
  3800, 3900, 4000,
  3000, 3100, -200,
];
const HOJA = new Alturas(3, -17, -69, Int16Array.from(MUESTRAS));

test("en una muestra se lee lo que dice, y las esquinas de la hoja no se confunden", () => {
  assert.equal(HOJA.en(-16, -69), 4000); // noroeste
  assert.equal(HOJA.en(-16, -68), 4200); // noreste
  assert.equal(HOJA.en(-17, -69), 3000); // suroeste
  assert.equal(HOJA.en(-17, -68), -200); // sureste
  assert.equal(HOJA.en(-16.5, -68.5), 3900);
});

test("entre muestras se mezclan las cuatro de alrededor, según lo cerca que estén", () => {
  assert.equal(HOJA.en(-16, -68.75), 4050);
  assert.equal(HOJA.en(-16.25, -69), 3900);
  assert.equal(HOJA.en(-16.25, -68.75), 3950);
  assert.equal(HOJA.en(-16.125, -68.75), 4000);
});

test("el archivo son enteros de 16 bits con el byte grande primero, comprimidos", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "alturas-"));
  try {
    const bytes = Buffer.alloc(2 * MUESTRAS.length);
    MUESTRAS.forEach((m, i) => bytes.writeInt16BE(m, 2 * i));
    const ruta = join(carpeta, "S17W069.hgt.gz");
    writeFileSync(ruta, gzipSync(bytes));
    assert.deepEqual(Alturas.leer(ruta, -17, -69), HOJA);
  } finally {
    rmSync(carpeta, { recursive: true });
  }
});
