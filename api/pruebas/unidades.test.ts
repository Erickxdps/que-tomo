/** Lo que se puede probar sin base ni servidor. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BloqueoAvisado } from "../src/bloqueos.ts";
import { leerConfiguracion } from "../src/configuracion.ts";
import { enLaPaz } from "../src/reloj.ts";
import { comparar } from "../src/vigia.ts";

test("la hora y el día son los de La Paz", () => {
  // Lunes 04:30 en UTC todavía es lunes 00:30 en La Paz; a las 03:30 es domingo.
  assert.deepEqual(enLaPaz(new Date("2026-12-21T04:30:00Z")), { minutos: 30, dia: 0 });
  assert.deepEqual(enLaPaz(new Date("2026-12-21T03:30:00Z")), { minutos: 23 * 60 + 30, dia: 2 });
  assert.deepEqual(enLaPaz(new Date("2026-12-19T16:00:00Z")), { minutos: 12 * 60, dia: 1 });
});

test("comparar dos lecturas da solo lo que cambió", () => {
  const bloqueo = (id: number, cambios: Partial<BloqueoAvisado> = {}): [number, BloqueoAvisado] => [
    id,
    { id, tipo: "marcha", lat: 0, lon: 0, radio: 80, estado: "sin-confirmar", aFavor: 1, enContra: 0, creado: "a", vence: "b", ...cambios },
  ];
  const antes = new Map([bloqueo(1), bloqueo(2), bloqueo(3), bloqueo(4), bloqueo(5)]);
  const ahora = new Map([
    bloqueo(2),
    bloqueo(3, { aFavor: 2, estado: "confirmado" }),
    bloqueo(4, { enContra: 1 }),
    bloqueo(5, { vence: "c" }),
    bloqueo(6),
  ]);
  assert.deepEqual(comparar(antes, ahora), [
    { tipo: "fuera", id: 1 },
    { tipo: "cambio", bloqueo: ahora.get(3) },
    { tipo: "cambio", bloqueo: ahora.get(4) },
    { tipo: "cambio", bloqueo: ahora.get(5) },
    { tipo: "cambio", bloqueo: ahora.get(6) },
  ]);
  assert.deepEqual(comparar(ahora, ahora), []);
});

test("la configuración exige una clave larga y usa la base del proyecto si no se dice otra", () => {
  const clave = "x".repeat(32);
  assert.throws(() => leerConfiguracion({}), /CLAVE_CELULARES/);
  assert.throws(() => leerConfiguracion({ CLAVE_CELULARES: "corta" }), /CLAVE_CELULARES/);
  assert.throws(() => leerConfiguracion({ CLAVE_CELULARES: clave, PUERTO: "abc" }), /PUERTO/);
  const simple = leerConfiguracion({ CLAVE_CELULARES: clave });
  assert.equal(simple.puerto, 3000);
  assert.equal(simple.direccion, "127.0.0.1");
  assert.match(simple.baseDeDatos, /que-tomo\/\.postgres&port=5434$/);
  assert.deepEqual(simple.proxys, []);
  const completa = leerConfiguracion({ CLAVE_CELULARES: clave, PUERTO: "8080", PROXYS: "10.0.0.1, 10.0.0.2" });
  assert.equal(completa.puerto, 8080);
  assert.deepEqual(completa.proxys, ["10.0.0.1", "10.0.0.2"]);
});
