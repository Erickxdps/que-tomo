/** Las partes de la página escritas como HTML, sin navegador. Vite traduce los `.tsx`. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import { porLinea } from "../src/lineas/pinta.ts";
import { escalaDe } from "../src/viaje/dibujo.ts";
import { ciudadReal, viajes } from "./apoyo.ts";

const ciudad = ciudadReal();
let vite: ViteDevServer;

before(async () => {
  vite = await createServer({
    root: new URL("..", import.meta.url).pathname,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
});
after(() => vite.close());

async function escribir(archivo: string, componente: string, datos: Record<string, unknown>): Promise<string> {
  const modulo = await vite.ssrLoadModule(`/src/${archivo}`);
  const html = renderToStaticMarkup(createElement(modulo[componente] as ComponentType<Record<string, unknown>>, datos));
  const roto = /undefined|NaN|null|Infinity|\[object/.exec(html);
  assert.equal(roto, null, `${componente} dice «${html.slice((roto?.index ?? 0) - 80, (roto?.index ?? 0) + 40)}»`);
  return html;
}

const textoDe = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("las líneas", () => {
  it("están todas, cada una con su enlace", async () => {
    const html = await escribir("lineas/Lineas.tsx", "Lineas", { ciudad, elegida: null });
    const enlaces = [...html.matchAll(/href="#linea-([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(enlaces.toSorted(), [...porLinea(ciudad.recorridos).keys()].toSorted());
  });

  it("cada una tiene su página, con precio", async () => {
    for (const [linea, rs] of porLinea(ciudad.recorridos)) {
      const texto = textoDe(await escribir("lineas/Lineas.tsx", "Lineas", { ciudad, elegida: linea }));
      assert.ok(texto.includes(rs[0].nombre));
      assert.match(texto, /Cuesta (entre )?Bs \d/);
      assert.equal(texto.includes("todavía nadie la dibujó"), rs.length === 1, linea);
    }
    assert.match(await escribir("lineas/Lineas.tsx", "Lineas", { ciudad, elegida: "no-existe" }), /No conozco esa línea/);
  });
});

describe("las maneras de llegar", () => {
  it("se escriben enteras para viajes de punta a punta de la ciudad", async () => {
    for (const [desde, hasta] of [["Ciudad Satélite", "Cota Cota"], ["Senkata", "Obrajes"], ["Villa Fátima", "Mallasa"], ["Ceja", "Pérez Velasco"]]) {
      const { viajes: lista, perfiles } = viajes(desde, hasta);
      for (const elegido of lista.keys()) {
        const html = await escribir("viaje/Opciones.tsx", "Opciones", {
          ciudad, respuesta: { viajes: lista, perfiles }, escala: escalaDe(lista, perfiles), elegido, destino: hasta, alElegir: () => {},
        });
        const texto = textoDe(html);
        assert.ok(texto.includes(`Llegas a ${hasta}`));
        assert.equal(html.match(/aria-expanded="true"/g)?.length, 1);
        assert.equal(html.match(/class="en-vehiculo"/g)?.length ?? 0, lista[elegido].vehiculos);
      }
    }
  });
});

describe("los bloqueos", () => {
  const propio = { x: 11500, y: 16100, radio: 90, nombre: "Av. Naciones Unidas" };
  const avisado = { id: 4, tipo: "marcha", lat: -16.5, lon: -68.13, radio: 80, estado: "sin-confirmar", aFavor: 1, enContra: 0 };
  const con = (datos: object) =>
    escribir("bloqueos/Bloqueos.tsx", "Bloqueos", { ciudad, propios: [], avisados: [], compartir: null, cortadas: 0, alQuitar: () => {}, ...datos });

  it("no ocupan lugar si no hay ninguno", async () => assert.equal(await con({}), ""));

  it("sin servidor se pueden quitar, pero no avisar", async () => {
    const html = await con({ propios: [propio], cortadas: 3 });
    assert.match(html, /3 líneas no pueden pasar/);
    assert.match(html, /Quitar/);
    assert.doesNotMatch(html, /Avisar/);
  });

  it("con servidor se avisan, y los de los demás se confirman", async () => {
    const texto = textoDe(await con({ propios: [propio], avisados: [avisado], compartir: {} }));
    assert.match(texto, /Avisar a los demás/);
    assert.match(texto, /Marcha en \S/);
    assert.match(texto, /Falta que alguien más lo confirme.*Sigue ahí.*Ya pasó/);
  });

  it("dicen si ya cambian los viajes o si falta que alguien confirme", async () => {
    const dice = async (cambios: object, cortadas = 0) => textoDe(await con({ avisados: [{ ...avisado, ...cambios }], compartir: {}, cortadas }));
    assert.match(await dice({}), /los viajes no cambian.*Falta que alguien más lo confirme/);
    const mio = await dice({ tuVoto: true }, 2);
    assert.match(mio, /2 líneas no pueden pasar.*Lo avisaste tú.*Ya pasó/);
    assert.doesNotMatch(mio, /Sigue ahí/, "ya lo dijo");
    const confirmado = { estado: "confirmado", aFavor: 3 };
    assert.match(await dice(confirmado), /Ninguna de las líneas.*Lo confirman 3 personas\.\s*Sigue ahí/);
    assert.match(await dice({ ...confirmado, enContra: 1 }), /3 personas\. 1 persona dice que ya pasó/);
    // A quien pasó por ahí y vio que ya no está no se le esquiva, aunque los demás todavía no lo digan.
    const yaNo = await dice({ ...confirmado, tuVoto: false });
    assert.match(yaNo, /los viajes no cambian.*Dijiste que ya pasó.*Sigue ahí/);
    assert.doesNotMatch(yaNo, /Sigue ahí.*Ya pasó/, "ya lo dijo");
  });
});

describe("los datos", () => {
  it("dicen lo mismo que el archivo", async () => {
    const lineas = porLinea(ciudad.recorridos);
    const texto = textoDe(await escribir("datos/Datos.tsx", "Datos", { ciudad }));
    assert.ok(texto.includes(`${lineas.size} líneas`));
    assert.ok(texto.includes(`De ${[...lineas.values()].filter((rs) => rs.length === 1).length} líneas está dibujada`));
  });
});
