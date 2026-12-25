/** Nombres cortos, como se dicen en la calle. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { calleCorta, nombreDeEsquina, nombreDeEstacion, nombreDeParada } from "../src/nombres.ts";

function revisar(corto: (largo: string) => string, casos: Record<string, string>): void {
  for (const [largo, esperado] of Object.entries(casos)) assert.equal(corto(largo), esperado, `«${largo}»`);
}

test("las calles se abrevian y a las que tienen nombre no se les dice «calle»", () => {
  revisar(calleCorta, {
    "Avenida Camacho": "Av. Camacho",
    "  avenida   16 de Julio ": "Av. 16 de Julio",
    "Av 6 de Agosto": "Av. 6 de Agosto",
    "Av. Arce": "Av. Arce",
    "Calle Loayza": "Loayza",
    "Calle 21": "Calle 21",
    "Pasaje Medinaceli": "Pje. Medinaceli",
    "Callejón Tapia": "Cjón. Tapia",
    "plaza Murillo": "Plaza Murillo",
    "Autopista Héroes de la Guerra del Chaco": "Autopista",
    // Empiezan parecido a una abreviatura, pero no lo son.
    "Avaroa": "Avaroa",
    "Callejas": "Callejas",
    "": "",
  });
});

test("a una calle con número se le dice el número, no el nombre que casi nadie usa", () => {
  revisar(calleCorta, {
    "Calle 11 - Mia Duberty Linndeman": "Calle 11",
    "Calle 14-Sebastian Mendoza": "Calle 14",
    "Calle 3 - M. Suarez": "Calle 3",
    "Calle 11. Carlos Salinas Aramayo": "Calle 11",
    "Calle 22, Las Azaleias": "Calle 22",
    "Calle 22 A - Catalina Mendoza": "Calle 22 A",
    "Pasaje 1 - Isla de los Uros": "Pje. 1",
    // La letra es parte del número.
    "Calle 1-A": "Calle 1-A",
    "Calle 22-A Panamá": "Calle 22-A Panamá",
    // Se llaman así.
    "Calle 4 Vientos": "Calle 4 Vientos",
    "Calle 16 de Julio": "Calle 16 de Julio",
    "Calle Jaimes Freyre - Norte": "Jaimes Freyre - Norte",
  });
});

test("una esquina lleva primero la calle por donde se va y no repite", () => {
  assert.equal(nombreDeEsquina("Avenida Camacho", ["Calle Loayza", "Calle Bueno"]), "Av. Camacho y Loayza");
  assert.equal(nombreDeEsquina("Avenida Camacho", ["Av. Camacho", "", "Calle Bueno"]), "Av. Camacho y Bueno");
  assert.equal(nombreDeEsquina("Avenida Camacho", ["", "Avenida Camacho"]), "Av. Camacho");
  assert.equal(nombreDeEsquina("", ["Calle Loayza"]), "Loayza");
  assert.equal(nombreDeEsquina("", []), "");
});

test("antes de una calle que suena con «i» va «e»", () => {
  const con = (otra: string) => nombreDeEsquina("Colón", [otra]);
  assert.equal(con("Calle Indaburo"), "Colón e Indaburo");
  assert.equal(con("Hipólito Yrigoyen"), "Colón e Hipólito Yrigoyen");
  // Acá la «i» no es lo que se oye primero.
  assert.equal(con("Avenida Illimani"), "Colón y Av. Illimani");
  assert.equal(con("Hierbabuena"), "Colón y Hierbabuena");
  assert.equal(con("Yungas"), "Colón y Yungas");
});

test("de una estación queda el nombre en castellano, y de una parada, solo el lugar", () => {
  revisar(nombreDeEstacion, {
    "Estación Buenos Aires / Quta Uma": "Buenos Aires",
    "Estacion Irpavi - Irpawi": "Irpavi",
    "Estación Ex-tranca Río Seco / Waña Jawira": "Ex-tranca Río Seco",
    "Ciudad Satélite": "Ciudad Satélite",
  });
  revisar(nombreDeParada, {
    "PumaKatari - Calle 18 Irpavi (R-Chasquipampa-IDA)": "Calle 18 Irpavi",
    "Parada Puma Katari Las Acacias": "Las Acacias",
    "PumaKatari- Pasarela Anapol-Vuelta": "Pasarela Anapol",
    "Parada Pumakatari Calle 31 - Ida": "Calle 31",
    "La Paz Bus: Parada de Miraflores": "Miraflores",
    "Parada PumaKatari": "",
    // El héroe no es el bus.
    "Parada Túpac Katari - Pumakatari": "Túpac Katari",
    "PumaKatari - Plaza Bolivia (frente al colegio)": "Plaza Bolivia (frente al colegio)",
    // Errores de dedo que están en el mapa.
    "PumaKatati-Centro Piloto (Ida)": "Centro Piloto",
    "PumaKatari-Calacoto Calle 16 (Irpavi II Sur-IDA": "Calacoto Calle 16",
  });
});
