import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { migrar } from "../src/base.ts";
import { limpiarLoViejo } from "../src/limpieza.ts";
import type { App } from "../src/servidor.ts";
import { CLAVE, avisar, celularNuevo, crearBase, en, servidorDePrueba, votar } from "./apoyo.ts";

const base = await crearBase();
const saltar = typeof base === "string" && base;

describe("bloqueos", { skip: saltar }, () => {
  if (typeof base === "string") return;
  const bd = base.abrir();
  /** Dos servidores sobre la misma base, cada uno con sus propias conexiones. */
  let app: App;
  let otra: App;

  before(async () => {
    await migrar(bd);
    app = await servidorDePrueba(bd);
    otra = await servidorDePrueba(base.abrir());
  });
  after(async () => {
    // Si lo de arriba falló, puede faltar alguno; la base se borra igual.
    await Promise.all([app, otra].map((una?: App) => una?.close()));
    await base.borrar();
  });

  /** Mueve los votos de un bloqueo al pasado. */
  const envejecer = (id: number, cuanto: string) =>
    bd.query("update votos set momento = momento - $2::interval where bloqueo = $1", [id, cuanto]);
  const vigentes = async () => (await app.inject("/api/bloqueos")).json().bloqueos as { id: number }[];
  const estaVigente = async (id: number) => (await vigentes()).some((uno) => uno.id === id);

  test("avisar crea un bloqueo sin confirmar; otro celular lo confirma", async () => {
    const primero = await avisar(app, 1000, 1000, undefined, { tipo: "marcha" });
    assert.equal(primero.statusCode, 201);
    const bloqueo = primero.json();
    assert.equal(bloqueo.tipo, "marcha");
    assert.equal(bloqueo.estado, "sin-confirmar");
    assert.equal(bloqueo.aFavor, 1);
    assert.equal(bloqueo.enContra, 0);
    assert.ok(Math.abs(bloqueo.lat - en(1000, 1000).lat) < 1e-9);
    assert.equal(Date.parse(bloqueo.vence) - Date.parse(bloqueo.creado), 3 * 3_600_000);

    const segundo = await avisar(app, 1100, 1000);
    assert.equal(segundo.statusCode, 200);
    assert.equal(segundo.json().id, bloqueo.id);
    assert.equal(segundo.json().tipo, "marcha", "queda el tipo del primer aviso");
    assert.equal(segundo.json().estado, "confirmado");
    assert.ok(await estaVigente(bloqueo.id));
  });

  test("el mismo celular avisando otra vez no lo confirma", async () => {
    const celular = celularNuevo();
    await avisar(app, 1000, 3000, celular);
    const otraVez = await avisar(app, 1000, 3000, celular);
    assert.equal(otraVez.json().aFavor, 1);
    assert.equal(otraVez.json().estado, "sin-confirmar");
  });

  test("a menos de 150 metros es el mismo; a 150 o más, otro", async () => {
    const { id } = (await avisar(app, 5000, 5000)).json();
    assert.equal((await avisar(app, 5149, 5000)).json().id, id);
    assert.equal((await avisar(app, 5000, 4851)).json().id, id);
    // En diagonal, 110 y 110 metros son 155.
    assert.notEqual((await avisar(app, 5110, 5110)).json().id, id);
    assert.notEqual((await avisar(app, 4849, 5000)).json().id, id);
  });

  test("entre dos bloqueos cercanos se junta con el que está más cerca", async () => {
    const lejos = (await avisar(app, 7000, 5000)).json();
    const cerca = (await avisar(app, 7200, 5000)).json();
    assert.notEqual(lejos.id, cerca.id);
    assert.equal((await avisar(app, 7120, 5000)).json().id, cerca.id);
  });

  test("lo levantan tres votos en contra o más, si no son menos que los de a favor", async () => {
    // A favor, en contra y cómo queda.
    const casos: [number, number, string][] = [
      [1, 2, "sin-confirmar"], [1, 3, "levantado"],
      [2, 2, "confirmado"], [2, 3, "levantado"],
      [4, 3, "confirmado"], [4, 4, "levantado"],
    ];
    for (const [i, [aFavor, enContra, estado]] of casos.entries()) {
      const { id } = (await avisar(app, 1000 + 500 * i, 4000)).json();
      for (let n = 1; n < aFavor; n++) await votar(app, id, true);
      for (let n = 1; n < enContra; n++) await votar(app, id, false);
      const ultimo = (await votar(app, id, false)).json();
      assert.deepEqual([ultimo.aFavor, ultimo.enContra, ultimo.estado], [aFavor, enContra, estado]);
      assert.equal(await estaVigente(id), estado !== "levantado");
    }
  });

  test("un bloqueo levantado no se vota ni se junta con avisos nuevos", async () => {
    const autor = celularNuevo();
    const { id } = (await avisar(app, 3000, 6000, autor)).json();
    await votar(app, id, false, autor);
    const tarde = await votar(app, id, true);
    assert.equal(tarde.statusCode, 409);
    assert.equal(tarde.json().error.codigo, "ya-levantado");
    const nuevo = await avisar(app, 3000, 6000);
    assert.equal(nuevo.statusCode, 201);
    assert.notEqual(nuevo.json().id, id);
  });

  test("un celular, un voto: vale el último", async () => {
    const autor = celularNuevo();
    const { id } = (await avisar(app, 1000, 8000, autor)).json();
    await votar(app, id, true);
    const cambio = (await votar(app, id, false, autor)).json();
    assert.deepEqual([cambio.aFavor, cambio.enContra, cambio.estado], [1, 1, "sin-confirmar"]);
  });

  test("si su único autor dice que ya pasó, se levanta", async () => {
    const autor = celularNuevo();
    const { id } = (await avisar(app, 3000, 8000, autor)).json();
    const respuesta = await votar(app, id, false, autor);
    assert.equal(respuesta.statusCode, 200);
    assert.equal(respuesta.json().estado, "levantado");
  });

  test("vence a las 3 horas del último voto a favor", async () => {
    const { id } = (await avisar(app, 5000, 8000)).json();
    await envejecer(id, "2 hours 59 minutes");
    assert.ok(await estaVigente(id));
    // Un voto en contra no lo mantiene vivo; uno a favor, sí.
    await votar(app, id, true);
    await envejecer(id, "2 minutes");
    assert.ok(await estaVigente(id), "lo confirmaron hace 2 minutos");
    await votar(app, id, false);
    await envejecer(id, "2 hours 59 minutes");
    await votar(app, id, false, celularNuevo());
    assert.ok(!(await estaVigente(id)));
    assert.equal((await votar(app, id, true)).statusCode, 409);
  });

  test("volver a decir que sigue ahí también lo renueva", async () => {
    const autor = celularNuevo();
    const { id } = (await avisar(app, 13_000, 8000, autor)).json();
    await envejecer(id, "2 hours 59 minutes");
    const renovado = (await votar(app, id, true, autor)).json();
    assert.equal(renovado.aFavor, 1);
    await envejecer(id, "2 minutes");
    assert.ok(await estaVigente(id));
  });

  test("vencido, el mismo lugar admite un aviso nuevo", async () => {
    const { id } = (await avisar(app, 7000, 8000)).json();
    await envejecer(id, "3 hours 1 second");
    assert.equal((await avisar(app, 7000, 8000)).statusCode, 201);
  });

  test("un voto en contra reciente no revive uno que nadie confirma", async () => {
    const { id } = (await avisar(app, 9000, 8000)).json();
    await votar(app, id, true);
    await votar(app, id, true);
    await bd.query("update votos set momento = now() - interval '4 hours' where bloqueo = $1", [id]);
    // Directo en la base: por la API ya no se puede votar.
    await bd.query("insert into votos (bloqueo, celular, sigue) values ($1, $2, false)", [id, Buffer.alloc(32)]);
    assert.ok(!(await estaVigente(id)));
  });

  // --- Todos a la vez ---

  test("dos celulares avisan lo mismo al mismo tiempo: un bloqueo, dos votos", async () => {
    // Muchas parejas a la vez, repartidas entre dos servidores. Los puntos caen a los dos lados de
    // múltiplos de 150 metros, donde fallaría un candado por zonas mal hecho.
    const parejas = Array.from({ length: 20 }, (_, i) => ({ x: 600 * (i + 1), y: 12_000 }));
    const respuestas = await Promise.all(
      parejas.flatMap(({ x, y }) => [avisar(app, x - 70, y - 25), avisar(otra, x + 70, y + 25)]),
    );
    for (let i = 0; i < respuestas.length; i += 2) {
      const [uno, dos] = [respuestas[i]!, respuestas[i + 1]!];
      assert.deepEqual([uno.statusCode, dos.statusCode].sort(), [200, 201]);
      assert.equal(uno.json().id, dos.json().id);
      const { rows } = await bd.query("select a_favor, estado from bloqueos_con_estado where id = $1", [uno.json().id]);
      assert.deepEqual(rows, [{ a_favor: 2, estado: "confirmado" }]);
    }
  });

  test("diez celulares avisan lo mismo a la vez: un bloqueo, diez votos", async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 10 }, (_, i) => avisar(i % 2 ? app : otra, 15_000 + i * 10, 5_000)),
    );
    assert.equal(new Set(respuestas.map((una) => una.json().id)).size, 1);
    assert.equal(Math.max(...respuestas.map((una) => una.json().aFavor)), 10);
  });

  test("el mismo celular votando muchas veces a la vez cuenta una", async () => {
    const { id } = (await avisar(app, 11_000, 8000)).json();
    const celular = celularNuevo();
    const respuestas = await Promise.all(
      Array.from({ length: 10 }, (_, i) => votar(i % 2 ? app : otra, id, true, celular)),
    );
    assert.deepEqual(new Set(respuestas.map((una) => una.statusCode)), new Set([200]));
    const { rows } = await bd.query("select a_favor from bloqueos_con_estado where id = $1", [id]);
    assert.deepEqual(rows, [{ a_favor: 2 }]);
  });

  test("votar y avisar a la vez nunca deja dos vigentes en el mismo lugar", async () => {
    for (let vez = 0; vez < 10; vez++) {
      const x = 1000 + vez * 400;
      const autor = celularNuevo();
      const { id } = (await avisar(app, x, 10_000, autor)).json();
      await Promise.all([
        // Si llega primero, lo levanta, y los de abajo avisan uno nuevo.
        votar(app, id, false, autor),
        votar(otra, id, true),
        avisar(app, x, 10_000),
        avisar(otra, x, 10_000),
      ]);
      const { rows } = await bd.query(
        "select count(*)::integer as cuantos from bloqueos_vigentes where abs((lat - $1) * 111195) < 1 and abs((lon - $2) * 106560) < 1",
        [en(x, 10_000).lat, en(x, 10_000).lon],
      );
      assert.ok((rows[0]!["cuantos"] as number) <= 1);
    }
  });

  // --- Una sola red ---

  test("de una misma red cuentan dos celulares por bloqueo: una sola no levanta lo que avisan los vecinos", async () => {
    // Una casa tiene millones de direcciones IPv6, todas con el mismo comienzo.
    let direcciones = 0;
    const desdeLaMisma = (id: number, sigue: boolean, celular = celularNuevo()) =>
      votar(app, id, sigue, celular, `2001:db8::${++direcciones}`);
    const { id } = (await avisar(app, 1000, 9000)).json();
    const segundo = celularNuevo();
    assert.equal((await desdeLaMisma(id, false)).statusCode, 200);
    assert.equal((await desdeLaMisma(id, false, segundo)).statusCode, 200);
    const tercero = await desdeLaMisma(id, false);
    assert.equal(tercero.statusCode, 429);
    assert.equal(tercero.json().error.codigo, "muchos-de-tu-red");
    assert.equal((await votar(app, id, true)).json().estado, "confirmado", "otro vecino lo confirma igual");
    assert.equal((await desdeLaMisma(id, true, segundo)).json().aFavor, 3, "quien ya votó puede cambiar de opinión");
    const otro = (await avisar(app, 3000, 9000)).json();
    assert.equal((await desdeLaMisma(otro.id, true)).statusCode, 200, "en otro bloqueo se cuenta aparte");
  });

  test("avisar en el mismo lugar es votar: una sola red no sostiene uno falso contra los vecinos", async () => {
    const falso = () => avisar(app, 5000, 9000, celularNuevo(), { ip: "10.0.0.1" });
    const { id } = (await falso()).json();
    assert.equal((await falso()).json().estado, "confirmado");
    assert.equal((await falso()).statusCode, 429);
    for (let vecino = 0; vecino < 3; vecino++) await votar(app, id, false);
    assert.ok(!(await estaVigente(id)));
  });

  // --- Limpieza ---

  test("borra los vencidos hace más de 30 días con sus votos, y ningún otro", async () => {
    const limpia = base.abrir();
    await limpiarLoViejo(limpia);
    const crear = async (x: number, edad: string, sigue = true) => {
      const { id } = (await avisar(app, x, 500)).json();
      if (!sigue) await bd.query("update votos set sigue = false where bloqueo = $1", [id]);
      await bd.query("update bloqueos set creado = creado - $2::interval where id = $1", [id, edad]);
      await envejecer(id, edad);
      return id as number;
    };
    const viejos = [
      await crear(1000, "30 days 3 hours 1 minute"),
      await crear(2000, "90 days"),
      await crear(3000, "31 days", false),
    ];
    const recientes = [
      await crear(4000, "30 days 2 hours 59 minutes"),
      await crear(5000, "0 days"),
      await crear(6000, "29 days", false),
    ];
    // Creado hace mucho, pero alguien lo confirmó hoy.
    await bd.query("update bloqueos set creado = now() - interval '60 days' where id = $1", [recientes[1]]);

    // Dos servidores limpian mientras otro celular avisa.
    const [uno, dos, aviso] = await Promise.all([
      limpiarLoViejo(bd),
      limpiarLoViejo(limpia),
      avisar(app, 8000, 500),
    ]);
    assert.equal(uno + dos, 3, "ninguno se borra ni se cuenta dos veces");
    assert.equal(aviso.statusCode, 201);
    const cuales = async (tabla: string, columna: string) =>
      (await bd.query<{ id: number }>(
        `select ${columna} as id from ${tabla} where ${columna} = any($1) order by 1`,
        [[...viejos, ...recientes]],
      )).rows.map((fila) => fila.id);
    assert.deepEqual(await cuales("bloqueos", "id"), recientes);
    assert.deepEqual(await cuales("votos", "bloqueo"), recientes);
  });

  test("el servidor limpia al arrancar y después cada tanto", async (t) => {
    const envejecido = async (x: number) => {
      const { id } = (await avisar(app, x, 1200)).json();
      await envejecer(id, "40 days");
      return id;
    };
    const existe = async (id: number) => (await bd.query("select 1 from bloqueos where id = $1", [id])).rowCount === 1;
    const primero = await envejecido(1000);
    const limpiador = await servidorDePrueba(base.abrir(), { cadaLimpieza: 30 });
    t.after(() => limpiador.close());
    await limpiador.ready();
    assert.ok(!(await existe(primero)), "al arrancar");
    const segundo = await envejecido(2000);
    const limite = Date.now() + 5_000;
    while ((await existe(segundo)) && Date.now() < limite) await setTimeout(10);
    assert.ok(!(await existe(segundo)), "en la siguiente vuelta");
  });

  // --- Límites y privacidad ---

  test("un celular avisa cinco bloqueos por hora, aunque los mande juntos", async () => {
    const celular = celularNuevo();
    const respuestas = await Promise.all(
      Array.from({ length: 8 }, (_, i) => avisar(i % 2 ? app : otra, 500 + i * 300, 14_000, celular)),
    );
    const estados = respuestas.map((una) => una.statusCode).sort();
    assert.deepEqual(estados, [201, 201, 201, 201, 201, 429, 429, 429]);
    const rechazada = respuestas.find((una) => una.statusCode === 429)!;
    assert.equal(rechazada.json().error.codigo, "muchos-avisos");
    // Confirmar uno que ya existe no gasta avisos.
    const { id } = (await avisar(app, 9000, 14_000)).json();
    assert.equal((await avisar(app, 9000, 14_000, celular)).json().id, id);
    // Pasada la hora, puede de nuevo.
    await bd.query("update bloqueos set creado = creado - interval '61 minutes'");
    assert.equal((await avisar(app, 12_000, 14_000, celular)).statusCode, 201);
  });

  test("también hay un máximo de votos por hora, y cambiar de opinión no gasta", async (t) => {
    const poca = await servidorDePrueba(bd, { limites: { votosPorHora: 2 } });
    t.after(() => poca.close());
    const celular = celularNuevo();
    const ids: number[] = [];
    for (const x of [14_000, 14_500, 15_000]) ids.push((await avisar(app, x, 14_000)).json().id);
    assert.equal((await votar(poca, ids[0]!, true, celular)).statusCode, 200);
    assert.equal((await votar(poca, ids[1]!, true, celular)).statusCode, 200);
    const tercero = await votar(poca, ids[2]!, true, celular);
    assert.equal(tercero.statusCode, 429);
    assert.equal(tercero.json().error.codigo, "muchos-votos");
    assert.equal((await votar(poca, ids[0]!, true, celular)).statusCode, 200);
    await bd.query("update votos set momento = momento - interval '61 minutes' where bloqueo = any($1)", [ids]);
    assert.equal((await votar(poca, ids[2]!, true, celular)).statusCode, 200);
  });

  test("del celular se guarda solo el HMAC, y nada de la IP", async () => {
    const celular = celularNuevo();
    const { id } = (await avisar(app, 17_000, 14_000, celular)).json();
    const esperado = createHmac("sha256", CLAVE).update(celular).digest();
    const { rows } = await bd.query("select celular from votos where bloqueo = $1", [id]);
    assert.deepEqual(rows, [{ celular: esperado }]);
    const columnas = await bd.query<{ nombre: string }>(
      `select table_name || '.' || column_name as nombre from information_schema.columns
       where table_schema = 'public' and table_name <> 'migraciones' and table_name not like 'bloqueos\\_%' order by 1`,
    );
    assert.deepEqual(columnas.rows.map((fila) => fila.nombre), [
      "bloqueos.celular", "bloqueos.creado", "bloqueos.id", "bloqueos.lat", "bloqueos.lon", "bloqueos.tipo",
      "votos.bloqueo", "votos.celular", "votos.momento", "votos.sigue",
    ]);
    // Tampoco sale en las respuestas.
    assert.ok(!(await app.inject("/api/bloqueos")).body.includes("celular"));
  });

  test("rechaza lo que no entiende, sin adivinar", async () => {
    const { id } = (await avisar(app, 13_000, 2_000)).json();
    const headers = { "x-celular": celularNuevo() };
    const mandar = (url: string, payload: unknown, cabeceras: Record<string, string> = headers) =>
      app.inject({ method: "POST", url, headers: { "content-type": "application/json", ...cabeceras }, payload: JSON.stringify(payload) });
    const lugar = en(13_000, 2_000);

    const casos: [string, unknown, Record<string, string>?][] = [
      ["/api/bloqueos", { tipo: "fiesta", ...lugar }],
      ["/api/bloqueos", { tipo: "bloqueo", lat: String(lugar.lat), lon: lugar.lon }],
      ["/api/bloqueos", { tipo: "bloqueo", lat: null, lon: lugar.lon }],
      ["/api/bloqueos", { tipo: "bloqueo", lat: lugar.lat }],
      ["/api/bloqueos", { tipo: "bloqueo", ...lugar, comentario: "hola" }],
      ["/api/bloqueos", { tipo: "bloqueo", ...en(-10, 500) }],
      ["/api/bloqueos", { tipo: "bloqueo", ...en(500, 15_010) }],
      ["/api/bloqueos", { tipo: "bloqueo", ...lugar }, {}],
      ["/api/bloqueos", { tipo: "bloqueo", ...lugar }, { "x-celular": "corto" }],
      ["/api/bloqueos", null],
      [`/api/bloqueos/${id}/votos`, { sigue: "false" }],
      [`/api/bloqueos/${id}/votos`, { sigue: null }],
      [`/api/bloqueos/${id}/votos`, {}],
      ["/api/bloqueos/0/votos", { sigue: true }],
      ["/api/bloqueos/99999999999/votos", { sigue: true }],
      ["/api/bloqueos/1;drop/votos", { sigue: true }],
    ];
    for (const [url, cuerpo, cabeceras] of casos) {
      const respuesta = await mandar(url, cuerpo, cabeceras);
      assert.equal(respuesta.statusCode, 400, `${url} ${JSON.stringify(cuerpo)} ${respuesta.body}`);
      assert.deepEqual(Object.keys(respuesta.json().error), ["codigo", "mensaje"]);
    }
    const inexistente = await mandar("/api/bloqueos/999999999/votos", { sigue: true });
    assert.equal(inexistente.statusCode, 404);
  });
});
