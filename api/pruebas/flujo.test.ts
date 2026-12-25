import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { setTimeout } from "node:timers/promises";
import { after, afterEach, before, describe, test } from "node:test";
import { migrar } from "../src/base.ts";
import type { App, Opciones } from "../src/servidor.ts";
import { Oyente, avisar, crearBase, servidorDePrueba, votar } from "./apoyo.ts";

const base = await crearBase();
const saltar = typeof base === "string" && base;

describe("avisos al instante", { skip: saltar }, () => {
  if (typeof base === "string") return;
  const bd = base.abrir();
  const { abrir, borrar } = base;
  const abiertos: App[] = [];

  before(async () => {
    await migrar(bd);
  });
  afterEach(async () => {
    await Promise.all(abiertos.splice(0).map((app) => app.close()));
    await bd.query("delete from bloqueos");
  });
  after(borrar);

  /** Cada servidor con sus propias conexiones, como en dos máquinas. */
  async function levantar(opciones: Partial<Opciones> = {}): Promise<App> {
    const app = await servidorDePrueba(abrir(), { primeraEspera: 20, gracia: 200, ...opciones });
    await app.listen({ port: 0, host: "127.0.0.1" });
    abiertos.push(app);
    return app;
  }

  /** Corta, desde la base, las conexiones que están escuchando avisos. Solo las de esta base de prueba. */
  const cortarEscuchas = () =>
    bd.query(`
      select pg_terminate_backend(pid) from pg_stat_activity
      where datname = current_database() and pid <> pg_backend_pid()
        and (query ilike 'listen%' or query like '%bloqueos_vigentes order by id%')`);

  test("con dos servidores: lo que se avisa en uno llega por el otro", async () => {
    const [uno, dos] = [await levantar(), await levantar()];
    const { id } = (await avisar(uno, 1000, 1000)).json();

    const oyente = await Oyente.conectar(dos);
    assert.equal(oyente.estado, 200);
    assert.equal(oyente.cabeceras.get("content-type"), "text/event-stream; charset=utf-8");
    assert.match(oyente.cabeceras.get("cache-control")!, /no-store/);
    assert.equal(oyente.cabeceras.get("x-content-type-options"), "nosniff");
    const foto = await oyente.evento("foto");
    assert.deepEqual(foto.bloqueos.map((uno: { id: number }) => uno.id), [id]);
    assert.match(oyente.crudo, /^retry: \d{4}\n\n/);

    await votar(uno, id, true);
    const cambio = await oyente.evento("cambio");
    assert.equal(cambio.id, id);
    assert.equal(cambio.estado, "confirmado");
    assert.equal(cambio.radio, 80);

    for (let vez = 0; vez < 3; vez++) await votar(uno, id, false);
    assert.deepEqual(await oyente.evento("fuera"), { id });
  });

  test("cuando se levanta, olvida desde qué redes se votó", async () => {
    const app = await levantar({ limites: { votantesPorIp: 1 } });
    const oyente = await Oyente.conectar(app);
    const { id } = (await avisar(app, 1000, 1000, undefined, { ip: "10.0.0.1" })).json();
    const vecino = () => votar(app, id, true, undefined, "10.0.0.1");
    assert.equal((await vecino()).statusCode, 429);
    await bd.query("update votos set sigue = false");
    await oyente.evento("fuera");
    // Por la API uno levantado no revive: se lo revive desde la base para ver qué recuerda el servidor.
    await bd.query("update votos set sigue = true");
    assert.equal((await vecino()).statusCode, 200);
  });

  test("late más seguido de lo que se corta una conexión quieta", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const app = await levantar();
    const oyente = await Oyente.conectar(app);
    await oyente.evento("foto");
    t.mock.timers.tick(app.server.timeout / 2);
    await oyente.hasta(() => oyente.crudo.includes(": latido"), "latido");
  });

  test("avisa cuando un bloqueo vence, aunque nadie pida nada", async () => {
    const app = await levantar();
    const oyente = await Oyente.conectar(app);
    const { id } = (await avisar(app, 1000, 1000)).json();
    await oyente.evento("cambio");
    // Le quedan 1,2 segundos. Este cambio sí manda un aviso; el vencimiento, no.
    await bd.query("update votos set momento = now() - interval '3 hours' + interval '1200 milliseconds'");
    assert.deepEqual(await oyente.evento("fuera"), { id });
    const { rows } = await bd.query("select estado from bloqueos_con_estado where id = $1", [id]);
    assert.deepEqual(rows, [{ estado: "levantado" }]);
  });

  test("si se corta la conexión con la base, vuelve y manda la foto otra vez", async () => {
    const app = await levantar();
    const oyente = await Oyente.conectar(app);
    await oyente.evento("foto");
    const { id } = (await avisar(app, 1000, 1000)).json();
    await oyente.evento("cambio");

    const antes = oyente.eventos.length;
    await cortarEscuchas();
    const foto = await oyente.evento("foto", antes);
    assert.deepEqual(foto.bloqueos.map((uno: { id: number }) => uno.id), [id]);

    // Y sigue escuchando por la conexión nueva.
    await votar(app, id, true);
    assert.equal((await oyente.evento("cambio", antes)).estado, "confirmado");
  });

  test("quien se conecta mientras no hay base recibe la foto cuando vuelve", async () => {
    // Recién reintenta a los 300 ms: hay tiempo de conectarse en el medio.
    const app = await levantar({ primeraEspera: 300 });
    const { id } = (await avisar(app, 1000, 1000)).json();
    await cortarEscuchas();
    let salud = (await app.inject("/api/salud")).json();
    for (let vez = 0; vez < 100 && salud.avisos !== "reconectando"; vez++) salud = (await app.inject("/api/salud")).json();
    assert.equal(salud.avisos, "reconectando");

    const oyente = await Oyente.conectar(app);
    await oyente.hasta(() => oyente.crudo.includes("retry:"), "retry");
    assert.equal(oyente.eventos.length, 0, "no manda una foto vieja");
    assert.deepEqual((await oyente.evento("foto")).bloqueos.map((uno: { id: number }) => uno.id), [id]);
  });

  test("el latido llega y corrige un cambio que nadie avisó", async () => {
    const app = await levantar({ latido: 50 });
    const oyente = await Oyente.conectar(app);
    const { id } = (await avisar(app, 1000, 1000)).json();
    await oyente.evento("cambio");
    await oyente.hasta(() => oyente.crudo.includes(": latido\n\n"), "latido");
    await bd.query("alter table votos disable trigger votos_cambiaron");
    try {
      await bd.query("update votos set sigue = false");
      assert.deepEqual(await oyente.evento("fuera"), { id });
    } finally {
      await bd.query("alter table votos enable trigger votos_cambiaron");
    }
  });

  test("limita las conexiones por IP y en total, y devuelve el cupo al irse", async () => {
    const app = await levantar({ limites: { flujosPorIp: 1 } });
    const uno = await Oyente.conectar(app);
    assert.equal((await Oyente.conectar(app)).estado, 429);
    uno.cortar();
    // El servidor se entera del corte un instante después.
    let estado = 429;
    for (let vez = 0; vez < 200 && estado === 429; vez++) estado = (await Oyente.conectar(app)).estado;
    assert.equal(estado, 200);

    const llena = await levantar({ limites: { flujosEnTotal: 1 } });
    assert.equal((await Oyente.conectar(llena)).estado, 200);
    assert.equal((await Oyente.conectar(llena)).estado, 503);
  });

  test("al cerrar el servidor los flujos terminan bien y no se queda esperando", async () => {
    // Con tanta gracia, si termina rápido es porque se cerraron los flujos y no porque se cortó a la fuerza.
    const app = await levantar({ gracia: 10_000 });
    const oyente = await Oyente.conectar(app);
    await oyente.evento("foto");
    const antes = Date.now();
    await app.close();
    await oyente.hasta(() => oyente.terminado, "fin del flujo");
    assert.ok(Date.now() - antes < 2_000);
  });

  test("lo que no se entiende como HTTP también recibe un error con la forma de siempre", async () => {
    const app = await levantar();
    for (const [pedido, estado, codigo] of [
      ["hola\r\n\r\n", 400, "pedido-invalido"],
      [`GET / HTTP/1.1\r\nHost: x\r\nx: ${"a".repeat(20_000)}\r\n\r\n`, 431, "cabeceras-muy-grandes"],
    ] as const) {
      const conexion = connect((app.server.address() as AddressInfo).port, "127.0.0.1");
      let recibido = "";
      conexion.on("data", (pedazo) => (recibido += pedazo));
      conexion.write(pedido);
      await once(conexion, "close");
      assert.match(recibido, new RegExp(`^HTTP/1.1 ${estado} `));
      assert.equal(JSON.parse(recibido.split("\r\n\r\n")[1]!).error.codigo, codigo);
    }
  });

  test("una conexión abierta que nunca pidió nada no traba el cierre", async () => {
    const app = await levantar({ gracia: 100 });
    const muda = connect((app.server.address() as AddressInfo).port, "127.0.0.1");
    muda.on("error", () => {});
    await once(muda, "connect");
    const cerro = await Promise.race([app.close().then(() => true), setTimeout(3_000, false)]);
    // Antes de comprobar, para que si falla no quede nada abierto.
    muda.destroy();
    assert.ok(cerro);
  });

  test("desconecta a quien no lee, para no juntarle avisos sin fin", async () => {
    const app = await levantar({ latido: 5 });
    const { port } = app.server.address() as AddressInfo;
    // 300 bloqueos: cada foto pesa unos 60 KB.
    await bd.query(`
      with nuevos as (
        insert into bloqueos (tipo, lat, lon, celular)
        select 'obras', -16.5, -68.2, decode(repeat('00', 32), 'hex') from generate_series(1, 300) returning id
      )
      insert into votos (bloqueo, celular, sigue) select id, decode(repeat('00', 32), 'hex'), true from nuevos`);
    const lento = connect(port, "127.0.0.1");
    lento.pause();
    lento.on("error", () => {});
    lento.write("GET /api/bloqueos/flujo HTTP/1.1\r\nHost: x\r\n\r\n");
    const abiertas = () => new Promise<number>((listo) => app.server.getConnections((_e, cuantas) => listo(cuantas)));
    while ((await abiertas()) === 0) await setTimeout(5);
    // Cada vuelta cambia los 300 bloqueos: unos 60 KB que el otro lado no lee.
    for (let vez = 0; vez < 400 && (await abiertas()) > 0; vez++) {
      await bd.query("update votos set momento = momento + interval '1 second'");
    }
    assert.equal(await abiertas(), 0, "el servidor cortó la conexión");
    lento.destroy();
  });
});
