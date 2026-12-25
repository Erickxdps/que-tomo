/** El servidor como se usa de verdad: un proceso aparte, con el motor real y un archivo de ciudad. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { empaquetar } from "@que-tomo/motor";
import { CIUDAD, CLAVE, Oyente, carpetaTemporal, celularNuevo, crearBase, en, texto } from "./apoyo.ts";

const base = await crearBase();
const saltar = typeof base === "string" && base;

const INICIO = fileURLToPath(new URL("../src/inicio.ts", import.meta.url));

async function puertoLibre(): Promise<number> {
  const servidor = createServer().listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const { port } = servidor.address() as AddressInfo;
  servidor.close();
  return port;
}

async function arrancar(t: TestContext, entorno: NodeJS.ProcessEnv) {
  const puerto = await puertoLibre();
  const proceso = spawn(process.execPath, [INICIO], { env: { ...entorno, PUERTO: String(puerto) } });
  t.after(() => proceso.kill("SIGKILL"));
  let salida = "";
  proceso.stderr.on("data", (pedazo) => (salida += pedazo));
  await new Promise<void>((listo, fallo) => {
    proceso.stdout.on("data", (pedazo) => {
      salida += pedazo;
      if (salida.includes("Server listening")) listo();
    });
    proceso.once("exit", () => fallo(new Error(`No arrancó: ${salida}`)));
  });
  const direccion = `http://127.0.0.1:${puerto}`;
  return {
    proceso,
    puerto,
    salida: () => salida,
    pedir: async (ruta: string): Promise<any> => (await fetch(direccion + ruta)).json(),
    /** Otro celular avisa un bloqueo a `x` metros del borde. */
    avisar: async (x: number): Promise<any> => {
      const respuesta = await fetch(`${direccion}/api/bloqueos`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-celular": celularNuevo() },
        body: JSON.stringify({ tipo: "marcha", ...en(x, 5000) }),
      });
      return respuesta.json();
    },
  };
}

describe("arranque y cierre", { skip: saltar }, () => {
  if (typeof base === "string") return;
  const { direccion, borrar } = base;
  after(borrar);

  test("dos procesos arrancan juntos, comparten los bloqueos y cierran con SIGTERM", { timeout: 30_000 }, async (t) => {
    const archivo = join(carpetaTemporal(), "ciudad.json");
    await writeFile(archivo, JSON.stringify(empaquetar(CIUDAD)));
    const entorno = { ...process.env, CLAVE_CELULARES: CLAVE, BASE_DE_DATOS: direccion, CIUDAD: archivo };
    // La base está vacía: los dos intentan migrarla a la vez.
    const [uno, dos] = await Promise.all([arrancar(t, entorno), arrancar(t, entorno)]);

    const { estado } = await uno.pedir("/api/salud");
    assert.equal(estado, "bien");
    // Dos kilómetros: caminando o en minibús, con el motor de verdad.
    const { viajes } = await uno.pedir(`/api/viajes?desde=${texto(1000, 1000)}&hasta=${texto(3000, 1000)}`);
    assert.ok(viajes.some((viaje: { vehiculos: number }) => viaje.vehiculos === 1));

    const oyentes = await Promise.all([Oyente.conectarA(uno.puerto), Oyente.conectarA(dos.puerto)]);
    for (let x = 1000; x < 11_000; x += 1000) {
      const [a, b] = await Promise.all([uno.avisar(x), dos.avisar(x)]);
      assert.equal(a.id, b.id, "un solo bloqueo");
      assert.deepEqual([a.aFavor, b.aFavor].sort(), [1, 2]);
    }
    for (const oyente of oyentes) {
      const confirmados = () =>
        new Set(oyente.eventos.filter(({ datos }) => datos.estado === "confirmado").map(({ datos }) => datos.id));
      await oyente.hasta(() => confirmados().size === 10, "los diez confirmados");
    }

    for (const servidor of [uno, dos]) {
      servidor.proceso.kill("SIGTERM");
      const [codigo] = await once(servidor.proceso, "exit");
      assert.equal(codigo, 0, servidor.salida());
      assert.match(servidor.salida(), /"senal":"SIGTERM"/);
    }
    for (const oyente of oyentes) await oyente.hasta(() => oyente.terminado, "fin del flujo");
  });

  test("sin la clave no arranca y dice qué falta", async () => {
    const proceso = spawn(process.execPath, [INICIO], { env: { PATH: process.env["PATH"] } });
    let errores = "";
    proceso.stderr.on("data", (texto) => (errores += texto));
    const [codigo] = await once(proceso, "close");
    assert.equal(codigo, 1);
    assert.match(errores, /Falta CLAVE_CELULARES/);
  });
});
