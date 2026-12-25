import assert from "node:assert/strict";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { gunzipSync } from "node:zlib";
import type { InjectOptions } from "fastify";
import { abrirBase, migrar } from "../src/base.ts";
import type { App, Opciones } from "../src/servidor.ts";
import { VIAJE, avisar, carpetaTemporal, celularNuevo, crearBase, en, planearAnotando, servidorDePrueba, texto, votar } from "./apoyo.ts";

const base = await crearBase();
const saltar = typeof base === "string" && base;

describe("la API", { skip: saltar }, () => {
  if (typeof base === "string") return;
  const { abrir, borrar } = base;
  const bd = abrir();
  const { planear, consultas } = planearAnotando();
  /** Todo lo que el servidor escribe en sus registros. */
  let registros = "";
  let app: App;
  const abiertas: App[] = [];

  async function levantar(opciones: Partial<Opciones> = {}): Promise<App> {
    // Con sus propias conexiones: cada servidor deja una ocupada escuchando avisos.
    const nueva = await servidorDePrueba(abrir(), opciones);
    abiertas.push(nueva);
    return nueva;
  }

  before(async () => {
    await migrar(bd);
    app = await levantar({
      planear,
      // Miércoles 23 de diciembre de 2026, 08:15 en La Paz.
      ahora: () => new Date("2026-12-23T12:15:00Z"),
      registro: { nivel: "info", destino: { write: (linea) => (registros += linea) } },
      limites: { pedidosPorMinuto: 10_000, viajesPorMinuto: 10_000, busquedasPorMinuto: 10_000 },
    });
  });
  after(async () => {
    for (const una of abiertas) await una.close();
    await borrar();
  });

  const viajes = (extra = "") => app.inject(`/api/viajes?desde=${texto(1000, 1000)}&hasta=${texto(3000, 1000)}${extra}`);

  describe("viajes", () => {
    test("pasa los puntos a metros y devuelve posiciones en grados", async () => {
      const respuesta = await viajes();
      assert.equal(respuesta.statusCode, 200);
      const consulta = consultas.at(-1)!;
      assert.deepEqual(consulta.desde, { x: 1000, y: 1000 });
      assert.deepEqual(consulta.hasta, { x: 3000, y: 1000 });
      assert.equal(consulta.momento, undefined, "sin hora ni día no se mira el horario");
      assert.equal(consulta.modos, undefined);

      const [viaje] = respuesta.json().viajes;
      assert.equal(viaje.segundos, VIAJE.segundos);
      assert.deepEqual(viaje.razones, ["mas-rapido"]);
      const [aPie, enVehiculo] = viaje.tramos;
      const punto = (x: number, y: number) => [en(x, y).lat, en(x, y).lon].map((g) => Math.round(g * 1e6) / 1e6);
      assert.deepEqual(aPie.trazo, [punto(900, 1000), punto(1000, 1000)]);
      assert.deepEqual(aPie.calles, ["Calle Murillo"]);
      assert.equal(enVehiculo.recorrido.linea, "minibus-204");
      assert.deepEqual(enVehiculo.recorrido.por, ["El Prado"]);
      assert.equal(enVehiculo.subeEn.nombre, "El Prado");
      assert.deepEqual([enVehiculo.subeEn.lat, enVehiculo.subeEn.lon], punto(2000, 1000));
      assert.equal(enVehiculo.bajaEn.nombre, "Parada sin nombre");
      assert.deepEqual(enVehiculo.trazo, [punto(2000, 1000), punto(2500, 1100), punto(3000, 1000)], "solo la parte a bordo");
      assert.deepEqual(enVehiculo.tambien.map((otro: { id: string }) => otro.id), ["r3"]);
    });

    test("solo los bloqueos confirmados cambian el viaje, y se pueden ignorar", async () => {
      const { id } = (await avisar(app, 2500, 1000)).json();
      await viajes();
      assert.deepEqual(consultas.at(-1)!.bloqueos, [], "uno sin confirmar no cuenta");
      await votar(app, id, true);
      const respuesta = await viajes();
      assert.deepEqual(consultas.at(-1)!.bloqueos, [{ x: 2500, y: 1000, radio: 80 }]);
      assert.deepEqual(respuesta.json().bloqueos.map((uno: { id: number }) => uno.id), [id]);
      assert.deepEqual((await viajes("&bloqueos=no")).json().bloqueos, []);
      assert.deepEqual(consultas.at(-1)!.bloqueos, []);
    });

    test("hora, día y modos", async () => {
      await viajes("&hora=22:05&dia=domingo");
      assert.deepEqual(consultas.at(-1)!.momento, { minutos: 22 * 60 + 5, dia: 2 });
      await viajes("&hora=00:00");
      assert.deepEqual(consultas.at(-1)!.momento, { minutos: 0, dia: 0 }, "sin día, hoy");
      await viajes("&dia=sabado");
      assert.deepEqual(consultas.at(-1)!.momento, { minutos: 8 * 60 + 15, dia: 1 }, "sin hora, ahora");
      await viajes("&hora=10:00&dia=feriado");
      assert.deepEqual(consultas.at(-1)!.momento, { minutos: 600, dia: 3 });
      await viajes("&modos=teleferico,minibus");
      assert.deepEqual(consultas.at(-1)!.modos, ["teleferico", "minibus"]);
    });

    test("rechaza lo que está mal, con un mensaje que se entienda", async () => {
      const casos: [string, RegExp][] = [
        ["", /Falta «desde»/],
        [`?desde=${texto(1, 1)}`, /Falta «hasta»/],
        [`?desde=hola&hasta=${texto(1, 1)}`, /«desde» no sirve.*latitud y longitud/],
        [`?desde=${texto(1, 1)}&hasta=1e3,2`, /«hasta» no sirve/],
        [`?desde=${texto(-5, 100)}&hasta=${texto(1, 1)}`, /fuera del mapa/],
        [`?desde=${texto(1, 1)}&hasta=${texto(20_010, 1)}`, /fuera del mapa/],
        [`?desde=${texto(1, 1)}&hasta=${texto(1, 15_010)}`, /fuera del mapa/],
        [`?desde=${texto(1, 1)}&hasta=${texto(2, 2)}&hora=24:00`, /«hora» no sirve/],
        [`?desde=${texto(1, 1)}&hasta=${texto(2, 2)}&dia=lunes`, /«dia» no sirve.*habil, sabado, domingo, feriado/],
        [`?desde=${texto(1, 1)}&hasta=${texto(2, 2)}&modos=avion`, /«modos» no sirve/],
        [`?desde=${texto(1, 1)}&hasta=${texto(2, 2)}&bloqueo=no`, /No conocemos el dato «bloqueo»/],
        [`?desde=${texto(1, 1)}&desde=${texto(1, 1)}&hasta=${texto(2, 2)}`, /«desde» no sirve/],
      ];
      for (const [consulta, mensaje] of casos) {
        const respuesta = await app.inject(`/api/viajes${consulta}`);
        assert.equal(respuesta.statusCode, 400, consulta);
        assert.match(respuesta.json().error.mensaje, mensaje);
      }
    });
  });

  describe("lugares y líneas", () => {
    test("busca lugares", async () => {
      const [lugar] = (await app.inject("/api/lugares?q=%C3%B1usta")).json().lugares;
      assert.deepEqual(Object.keys(lugar).sort(), ["detalle", "lat", "lon", "nombre"]);
      assert.equal(lugar.nombre, "Museo Ñusta Áurea");
      assert.match(lugar.detalle, /^Museo/);
      assert.ok(Math.abs(lugar.lat - en(5400, 5000).lat) < 1e-6);
      assert.equal((await app.inject("/api/lugares?q=")).statusCode, 400);
      assert.equal((await app.inject(`/api/lugares?q=${"a".repeat(81)}`)).statusCode, 400);
    });

    test("busca esquinas", async () => {
      const [esquina] = (await app.inject("/api/lugares?q=arce%20y%20goitia")).json().lugares;
      assert.equal(esquina.nombre, "Avenida Arce y Calle Goitia");
      assert.ok(Math.abs(esquina.lon - en(2000, 1000).lon) < 1e-6);
    });

    test("lista las líneas y describe una", async () => {
      const { lineas } = (await app.inject("/api/lineas")).json();
      assert.deepEqual(lineas.map((una: { id: string; recorridos: number }) => [una.id, una.recorridos]), [
        ["minibus-204", 2],
        ["teleferico-roja", 1],
      ]);
      const linea = (await app.inject("/api/lineas/minibus-204")).json();
      assert.deepEqual(linea.recorridos.map((uno: { hasta: string }) => uno.hasta), ["Villa Fátima", "San Pedro"]);
      const [ida] = linea.recorridos;
      assert.deepEqual(ida.horario, { habil: [330, 1380], sabado: [360, 1320], domingo: null, feriado: [420, 1260] });
      assert.deepEqual(ida.tarifa, { nombre: "Minibús", centavos: 240, varia: false });
      const [roja] = (await app.inject("/api/lineas/teleferico-roja")).json().recorridos;
      // Dentro de la primera zona costaría 200, pero ahí solo tiene una parada: nadie paga eso.
      assert.deepEqual(roja.tarifa, { nombre: "Por zonas", centavos: 300, varia: true });
      assert.deepEqual(ida.por, ["El Prado"]);
      assert.equal(ida.paradas.length, 3);
      assert.equal(ida.trazo.length, 5);
      assert.equal((await app.inject("/api/lineas/no-hay")).statusCode, 404);
    });
  });

  describe("errores y salud", () => {
    test("un error nuestro da 500 sin contar detalles, y queda en los registros", async () => {
      const rota = await levantar({
        planear: () => {
          throw new Error("secreto interno");
        },
        registro: { nivel: "info", destino: { write: (linea) => (registros += linea) } },
      });
      const respuesta = await rota.inject(`/api/viajes?desde=${texto(1, 1)}&hasta=${texto(2, 2)}`);
      assert.equal(respuesta.statusCode, 500);
      assert.equal(respuesta.json().error.codigo, "error-interno");
      assert.ok(!respuesta.body.includes("secreto"));
      assert.match(registros, /secreto interno/);
    });

    test("todos los errores tienen la misma forma y las mismas cabeceras", async () => {
      const json = { "content-type": "application/json", "x-celular": celularNuevo() };
      const casos: [number, InjectOptions][] = [
        [404, { url: "/no-hay" }],
        [404, { url: "/api/no-hay" }],
        [404, { method: "DELETE", url: "/api/bloqueos" }],
        [400, { url: "/api/%zz" }],
        [400, { method: "POST", url: "/api/bloqueos", headers: json, payload: "{mal" }],
        [400, { method: "POST", url: "/api/bloqueos", headers: json, payload: '{"__proto__": {"a": 1}}' }],
        [413, { method: "POST", url: "/api/bloqueos", headers: json, payload: JSON.stringify("a".repeat(5000)) }],
        [415, { method: "POST", url: "/api/bloqueos", headers: { ...json, "content-type": "text/plain" }, payload: "{}" }],
      ];
      for (const [estado, pedido] of casos) {
        const respuesta = await app.inject(pedido);
        const cual = JSON.stringify(pedido).slice(0, 80);
        assert.equal(respuesta.statusCode, estado, cual);
        const { error } = respuesta.json();
        assert.deepEqual(Object.keys(error), ["codigo", "mensaje"], cual);
        assert.ok(!/FST_|Unexpected|token/i.test(respuesta.body), cual);
        assert.equal(respuesta.headers["x-content-type-options"], "nosniff", cual);
      }
    });

    test("un HEAD al flujo no deja una conexión abierta", { timeout: 5_000 }, async () => {
      assert.equal((await app.inject({ method: "HEAD", url: "/api/bloqueos/flujo" })).statusCode, 404);
    });

    test("la salud pregunta de verdad a la base", async () => {
      const bien = await app.inject("/api/salud");
      assert.equal(bien.statusCode, 200);
      assert.deepEqual(bien.json(), {
        estado: "bien",
        base: "bien",
        avisos: "conectado",
        ciudad: "Ciudad de mentira",
        datosDel: "2026-12-01",
      });

      const nadie = abrirBase("postgresql://nadie@/nada?host=/no/existe&port=1", 1);
      const sola = await servidorDePrueba(nadie);
      const mal = await sola.inject("/api/salud");
      assert.equal(mal.statusCode, 503);
      assert.equal(mal.json().base, "sin-respuesta");
      assert.equal(mal.json().avisos, "reconectando");
      const sinBase = await sola.inject("/api/bloqueos");
      assert.equal(sinBase.statusCode, 503);
      assert.equal(sinBase.json().error.codigo, "sin-base");
      // Lo que no necesita la base sigue andando.
      assert.equal((await sola.inject("/api/lugares?q=murillo")).statusCode, 200);
      assert.equal((await sola.inject(`/api/viajes?desde=${texto(1, 1)}&hasta=${texto(2, 2)}&bloqueos=no`)).statusCode, 200);
      await sola.close();
      await nadie.end();
    });
  });

  describe("límites por IP", () => {
    test("corta al que pide de más y le dice cuánto esperar", async () => {
      const corta = await levantar({ limites: { viajesPorMinuto: 2 } });
      const pedir = (ip: string) =>
        corta.inject({ url: `/api/viajes?desde=${texto(1, 1)}&hasta=${texto(2, 2)}`, remoteAddress: ip });
      assert.equal((await pedir("10.0.0.1")).statusCode, 200);
      assert.equal((await pedir("10.0.0.1")).statusCode, 200);
      const tercero = await pedir("10.0.0.1");
      assert.equal(tercero.statusCode, 429);
      assert.equal(tercero.json().error.codigo, "muchos-pedidos");
      assert.match(tercero.json().error.mensaje, /Espera \d+ segundos/);
      assert.ok(Number(tercero.headers["retry-after"]) > 0);
      assert.equal((await pedir("10.0.0.2")).statusCode, 200, "a otro no le afecta");
    });

    test("también cuentan los votos y las direcciones que no existen", async () => {
      const corta = await levantar({ limites: { votosPorMinuto: 1, pedidosPorMinuto: 2 } });
      const { id } = (await avisar(corta, 18_000, 3_000)).json();
      const celular = celularNuevo();
      assert.equal((await votar(corta, id, true, celular)).statusCode, 200);
      assert.equal((await votar(corta, id, true, celular)).statusCode, 429);
      const estados = [];
      for (let vez = 0; vez < 3; vez++) estados.push((await corta.inject("/no-hay")).statusCode);
      assert.deepEqual(estados, [404, 404, 429]);
    });

    test("los avisos se cuentan por hora, y uno mal hecho no gasta los de los demás", async () => {
      const corta = await levantar({ limites: { avisosPorHoraPorIp: 1, pedidosPorMinuto: 5 } });
      const ip = "10.0.0.1";
      const alLago = () => avisar(corta, -50, 3_000, celularNuevo(), { ip });
      const alQueSea = () => avisar(corta, 16_000, 3_000, celularNuevo(), { tipo: "fiesta", ip });
      assert.deepEqual([(await alLago()).statusCode, (await alQueSea()).statusCode], [400, 400]);
      assert.equal((await avisar(corta, 16_000, 3_000, celularNuevo(), { ip })).statusCode, 201);
      const segundo = await avisar(corta, 14_000, 3_000, celularNuevo(), { ip });
      assert.equal(segundo.statusCode, 429);
      assert.match(segundo.json().error.mensaje, /Espera 60 minutos/);
      assert.ok(Number(segundo.headers["retry-after"]) > 3_500);
      assert.deepEqual([(await alLago()).statusCode, (await alLago()).statusCode], [400, 429], "el límite general también cuenta");
    });

    test("x-forwarded-for solo vale si viene de un proxy de confianza", async () => {
      const pedir = (una: App, vista: string) =>
        una.inject({ url: "/api/lineas", remoteAddress: "10.0.0.9", headers: { "x-forwarded-for": vista } });
      const directa = await levantar({ limites: { pedidosPorMinuto: 1 } });
      assert.equal((await pedir(directa, "1.1.1.1")).statusCode, 200);
      assert.equal((await pedir(directa, "2.2.2.2")).statusCode, 429, "inventar la cabecera no sirve");
      const detras = await levantar({ limites: { pedidosPorMinuto: 1 }, proxys: ["10.0.0.9"] });
      assert.equal((await pedir(detras, "1.1.1.1")).statusCode, 200);
      assert.equal((await pedir(detras, "2.2.2.2")).statusCode, 200);
    });
  });

  describe("la página", () => {
    test("se sirve con cabeceras estrictas, y el mapa con ETag", async () => {
      const sitio = carpetaTemporal();
      await writeFile(join(sitio, "index.html"), "<h1>¿Qué tomo?</h1>");
      await writeFile(join(sitio, ".secreto"), "no");
      const archivoCiudad = Buffer.from(JSON.stringify({ nombre: "La Paz", relleno: "a".repeat(5000) }));
      const conPagina = await levantar({ sitio, archivoCiudad });

      const pagina = await conPagina.inject("/");
      assert.equal(pagina.statusCode, 200);
      assert.match(pagina.body, /Qué tomo/);
      assert.match(String(pagina.headers["content-security-policy"]), /^default-src 'self';.*frame-ancestors 'none'$/);
      assert.equal(pagina.headers["referrer-policy"], "no-referrer");
      assert.equal(pagina.headers["access-control-allow-origin"], undefined);
      assert.equal((await conPagina.inject("/.secreto")).statusCode, 404);
      assert.equal((await conPagina.inject("/..%2f..%2fetc/passwd")).statusCode, 404);
      assert.equal((await conPagina.inject("/no-hay.js")).json().error.codigo, "no-existe");
      assert.equal((await conPagina.inject("/api/lineas")).headers["cache-control"], "no-store");

      const pedir = (headers: Record<string, string>) => conPagina.inject({ url: "/ciudad.json", headers });
      const entero = await pedir({});
      assert.deepEqual(entero.rawPayload, archivoCiudad);
      assert.equal(entero.headers["content-encoding"], undefined);
      assert.equal(entero.headers["cache-control"], "no-cache");
      const comprimido = await pedir({ "accept-encoding": "gzip, br" });
      assert.equal(comprimido.headers["content-encoding"], "gzip");
      assert.deepEqual(gunzipSync(comprimido.rawPayload), archivoCiudad);
      assert.notEqual(comprimido.headers["etag"], entero.headers["etag"]);
      assert.equal((await pedir({ "accept-encoding": "gzip;q=0" })).headers["content-encoding"], undefined);

      const etag = String(comprimido.headers["etag"]);
      for (const conocida of [etag, `W/${etag}`, `"otra", ${etag}`]) {
        const igual = await pedir({ "accept-encoding": "gzip", "if-none-match": conocida });
        assert.equal(igual.statusCode, 304);
        assert.equal(igual.body, "");
        assert.equal(igual.headers["etag"], etag);
      }
      assert.equal((await pedir({ "accept-encoding": "gzip", "if-none-match": '"vieja"' })).statusCode, 200);
    });

    test("sin página armada, la API anda igual", async () => {
      assert.equal((await app.inject("/")).statusCode, 404);
      assert.equal((await app.inject("/ciudad.json")).statusCode, 404);
    });
  });

  test("la documentación sale de los esquemas", async () => {
    const documento = (await app.inject("/api/openapi.json")).json();
    assert.equal(documento.openapi, "3.1.0");
    assert.deepEqual(Object.keys(documento.paths).sort(), [
      "/api/bloqueos",
      "/api/bloqueos/flujo",
      "/api/bloqueos/{id}/votos",
      "/api/lineas",
      "/api/lineas/{id}",
      "/api/lugares",
      "/api/salud",
      "/api/viajes",
    ]);
    const { get } = documento.paths["/api/viajes"];
    assert.deepEqual(get.parameters.map((uno: { name: string; required: boolean }) => [uno.name, uno.required]), [
      ["desde", true], ["hasta", true], ["hora", false], ["dia", false], ["modos", false], ["bloqueos", false],
    ]);
    const { post } = documento.paths["/api/bloqueos/{id}/votos"];
    assert.deepEqual(post.parameters.map((uno: { name: string; in: string }) => [uno.name, uno.in]), [["id", "path"], ["x-celular", "header"]]);
    assert.ok(post.requestBody.content["application/json"].schema.properties.sigue);
    assert.deepEqual(Object.keys(post.responses), ["200", "4XX", "5XX"]);
    const flujo = documento.paths["/api/bloqueos/flujo"].get;
    assert.deepEqual(Object.keys(flujo.responses["200"].content), ["text/event-stream"]);
  });

  test("un celular que se queda sin señal a mitad de un aviso no es una falla del servidor", async () => {
    let anotado = "";
    const una = await levantar({ registro: { nivel: "info", destino: { write: (linea) => (anotado += linea) } } });
    await una.listen({ port: 0, host: "127.0.0.1" });
    const celular = connect((una.server.address() as AddressInfo).port, "127.0.0.1");
    celular.write(
      `POST /api/bloqueos HTTP/1.1\r\nhost: prueba\r\nx-celular: ${celularNuevo()}\r\n` +
        'content-type: application/json\r\ncontent-length: 80\r\n\r\n{"tipo":',
    );
    const [pedido] = await once(una.server, "request");
    celular.destroy();
    // `once` no sirve: antes del cierre viene el error que se quiere ver llegar.
    await new Promise((listo) => pedido.on("close", listo));
    await setTimeout(50);
    assert.doesNotMatch(anotado, /el pedido falló/);
  });

  test("los registros no dicen de dónde a dónde va nadie, ni quién es", async () => {
    registros = "";
    const celular = celularNuevo();
    await app.inject({ url: `/api/viajes?desde=${texto(1234, 1000)}&hasta=${texto(3000, 1000)}`, remoteAddress: "10.9.8.7" });
    await app.inject({ url: `/api/viajes?desde=${texto(1234, 1000)}`, remoteAddress: "10.9.8.7" });
    await app.inject(`/api/no-hay?desde=${texto(1234, 1000)}`);
    await app.inject(`/api/%zz?desde=${texto(1234, 1000)}`);
    await app.inject("/api/lugares?q=murillo");
    await avisar(app, 1234, 13_000, celular);
    const lineas = registros.trim().split("\n").map((linea) => JSON.parse(linea));
    assert.deepEqual(lineas.filter((una) => una.msg === "pedido").map((una) => [una.metodo, una.ruta, una.estado]).slice(0, 3), [
      ["GET", "/api/viajes", 200],
      ["GET", "/api/viajes", 400],
      ["GET", "(ninguna)", 404],
    ]);
    const { lat, lon } = en(1234, 1000);
    for (const prohibido of [String(lat).slice(0, 7), String(lon).slice(0, 7), "10.9.8.7", "127.0.0.1", "murillo", celular, "desde="]) {
      assert.ok(!registros.includes(prohibido), `${prohibido} aparece en ${registros}`);
    }
  });
});
