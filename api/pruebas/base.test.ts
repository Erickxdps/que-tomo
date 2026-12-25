import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { enTransaccion, esFallaDeConexion, migrar } from "../src/base.ts";
import { carpetaTemporal, crearBase } from "./apoyo.ts";

const base = await crearBase();
const saltar = typeof base === "string" && base;

describe("migraciones", { skip: saltar }, () => {
  if (typeof base === "string") return;
  const { abrir, borrar } = base;
  after(borrar);

  test("dos servidores que arrancan juntos no migran dos veces", async () => {
    const [uno, dos] = await Promise.all([migrar(abrir()), migrar(abrir())]);
    assert.deepEqual([...uno, ...dos].sort(), ["001_bloqueos.sql"]);
    assert.ok(uno.length === 0 || dos.length === 0, "uno hizo todo y el otro nada");
    assert.deepEqual(await migrar(abrir()), [], "la siguiente vez no hay nada que hacer");
  });

  test("una migración que falla no deja nada a medias, y se puede corregir", async () => {
    const carpeta = carpetaTemporal();
    const url = pathToFileURL(`${carpeta}/`);
    const bd = abrir();
    await writeFile(join(carpeta, "002_mala.sql"), "create table a_medias (x integer); select * from no_existe;");
    await assert.rejects(migrar(bd, url), /Falló la migración 002_mala.sql/);
    const { rows } = await bd.query("select to_regclass('a_medias') as tabla");
    assert.equal(rows[0]!["tabla"], null);

    await writeFile(join(carpeta, "002_mala.sql"), "create table a_medias (x integer);");
    assert.deepEqual(await migrar(bd, url), ["002_mala.sql"]);

    await writeFile(join(carpeta, "002_mala.sql"), "create table a_medias (x text);");
    await assert.rejects(migrar(bd, url), /cambió después de aplicarse/);
  });

  test("una transacción que falla no guarda nada y devuelve la conexión sana", async () => {
    const bd = abrir();
    await bd.query("create table prueba (x integer)");
    // Más veces que conexiones tiene el grupo: si se perdiera alguna, la última se quedaría esperando.
    for (let vez = 0; vez < 6; vez++) {
      await assert.rejects(
        enTransaccion(bd, async (cliente) => {
          await cliente.query("insert into prueba values (1)");
          throw new Error("a propósito");
        }),
        /a propósito/,
      );
    }
    const { rows } = await bd.query("select count(*)::integer as cuantos from prueba");
    assert.equal(rows[0]!["cuantos"], 0);
  });

  test("la base corta sola una consulta que se cuelga", async () => {
    const { rows } = await abrir().query("show statement_timeout");
    assert.equal(rows[0]!["statement_timeout"], "5s");
  });
});

test("distingue que la base no responde de un error nuestro", () => {
  const conCodigo = (code: string) => Object.assign(new Error("x"), { code });
  assert.ok(esFallaDeConexion(conCodigo("ECONNREFUSED")));
  assert.ok(esFallaDeConexion(conCodigo("57P01")));
  assert.ok(esFallaDeConexion(new Error("timeout exceeded when trying to connect")));
  assert.ok(!esFallaDeConexion(conCodigo("42703")), "una columna que no existe es error nuestro");
  assert.ok(!esFallaDeConexion(new TypeError("x is undefined")));
});
