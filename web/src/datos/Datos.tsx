import type { Ciudad, Modo } from "../../../motor/src/tipos.ts";
import { porLinea } from "../lineas/pinta.ts";
import { bolivianos, conPuntos, enumerar } from "../textos.ts";
import comparaciones from "./comparaciones.json" with { type: "json" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** Las rutas de la alcaldía de La Paz, contadas en su mapa de 2025. No se usan: no tienen licencia para publicarlas. */
const RUTAS_DE_LA_ALCALDIA = 619;

const FUENTES: [que: string, quien: string, donde: string][] = [
  ["Calles, líneas y lugares", "OpenStreetMap contributors, con licencia ODbL", "https://www.openstreetmap.org/copyright"],
  ["Alturas", "SRTM, cortesía del U.S. Geological Survey, desde Terrain Tiles", "https://registry.opendata.aws/terrain-tiles/"],
  ["Pasajes de La Paz", "Erbol, 24 de diciembre de 2025", "https://erbol.com.bo/gente/alcald%C3%ADa-de-la-paz-choferes-y-juntas-vecinales-fijan-que-el-pasaje-en-minibuses-ser%C3%A1-entre-bs"],
  ["Pasajes de El Alto", "Erbol, 24 de diciembre de 2025", "https://erbol.com.bo/econom%C3%ADa/alcald%C3%ADa-de-el-alto-y-los-choferes-acuerdan-escala-tarifaria-transitoria"],
  ["Pasajes del PumaKatari", "Visión 360, 30 de enero de 2026", "https://www.vision360.bo/noticias/2026/01/30/39229-estas-son-las-nuevas-tarifas-del-pumakatari-y-el-chikititi-desde-este-lunes"],
  ["Pasajes del teleférico", "Red Uno, 18 de diciembre de 2025", "https://www.reduno.com.bo/noticias/las-10-lineas-de-mi-teleferico-funcionan-sin-interrupciones-20251218153315"],
  ["Tiempos del teleférico", "Mi Teleférico", "https://www.miteleferico.bo/"],
  ["Horario del teleférico", "ABI, 14 de septiembre de 2026", "https://abi.bo/mi-teleferico-ampliara-su-horario-dominical-de-06-30-a-22-30-desde-el-20-de-septiembre/"],
  ["Cuánto se espera un minibús", "Estudio de la alcaldía de 2025, en Brújula Digital", "https://brujuladigital.net/docs/news/es/43175_estudio-tecnico-de-la-alcaldia-de-la-paz-establece-tarifa-maxima-para-minibuses-de-bs-318-y-de-bs-340-para-trufis-1.pdf"],
  ["Letra", "Archivo, de Omnibus-Type, con licencia OFL", "https://github.com/Omnibus-Type/Archivo"],
];

export function Datos({ ciudad }: { ciudad: Ciudad }) {
  const lineas = [...porLinea(ciudad.recorridos).values()];
  const de = (...modos: Modo[]) => lineas.filter(([r]) => modos.includes(r.modo)).length;
  const conUnSentido = lineas.filter((rs) => rs.length === 1).length;
  const [ano, mes, dia] = ciudad.fecha.split("-").map(Number);
  const precio = (id: string) => ciudad.tarifas.get(id)!;
  const minibus = precio("minibus").zonas!;
  return (
    <article className="datos">
      <h2>Los datos</h2>

      <section>
        <h3>Qué líneas conoce</h3>
        <p>
          {lineas.length} líneas: {enumerar([`${de("teleferico")} del teleférico`, `${de("pumakatari")} del PumaKatari`, `${de("minibus", "micro", "trufi")} de minibús, micro y trufi`])}.
          Son las que había en OpenStreetMap el {dia} de {MESES[mes - 1]} de {ano}.
        </p>
        <p>
          En la calle hay muchas más: el mapa de la alcaldía tiene {conPuntos(RUTAS_DE_LA_ALCALDIA)} rutas, solo en La Paz. Si tu
          línea no aparece, o ya no pasa por ahí, cualquiera puede{" "}
          <a href="https://learnosm.org/es/" target="_blank" rel="noreferrer">
            arreglarla en OpenStreetMap
          </a>
          .
        </p>
        <p>
          De {conUnSentido} líneas está dibujada la ida o la vuelta, pero no las dos. Lo que falta no se inventa, así que puede no
          salir un viaje que sí existe.
        </p>
      </section>

      <section>
        <h3>Cómo calcula el tiempo</h3>
        <p>
          Los minibuses no salen a una hora fija y paran donde se lo pidas. Las paradas que ves son esquinas elegidas cada pocas
          cuadras. El tiempo sale del tipo de calle, las cuestas y la espera, que en promedio es de 10 minutos. Así queda al lado
          de viajes que alguien midió:
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Viaje</th>
              <th scope="col">Aquí</th>
              <th scope="col">Publicado</th>
            </tr>
          </thead>
          <tbody>
            {comparaciones.map((c) => (
              <tr key={`${c.sube} ${c.baja}`}>
                <td>
                  De {c.sube} a {c.baja}
                  <small>{c.fuente}</small>
                </td>
                <td>{c.calculado} min</td>
                <td>{c.publicado} min</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>No sabe de trancaderas, así que en hora pico puede tardar bastante más.</p>
      </section>

      <section>
        <h3>Cuánto cuesta</h3>
        <p>Es el pasaje de un adulto, de día y en efectivo.</p>
        <ul className="lista">
          <li>
            Teleférico: {bolivianos(precio("teleferico").centavos)} la primera línea y {bolivianos(precio("teleferico").transbordo!)} cada línea más.
          </li>
          <li>
            PumaKatari: {bolivianos(precio("pumakatari").centavos)}, y {bolivianos(precio("pumakatari").transbordo!)} al cambiar de bus.
          </li>
          <li>
            Minibús: {bolivianos(minibus[1][1])}; entre el centro y la zona Sur, {bolivianos(minibus[1][2])}; dentro de El Alto, {bolivianos(minibus[0][0])}. De noche, 30
            centavos más.
          </li>
          <li>Micro y trufi: {bolivianos(precio("micro").zonas![1][1])} y {bolivianos(precio("trufi").zonas![1][1])} dentro de La Paz.</li>
        </ul>
        <p>
          Entre El Alto y La Paz nadie publicó la tarifa de 2026. Aquí se usa {bolivianos(minibus[0][1])}; en la calle cobran entre Bs 3 y Bs 4,50.
        </p>
      </section>

      <section>
        <h3>Qué pasa con lo que escribes</h3>
        <p>
          El viaje se calcula en tu propio aparato: lo que buscas y dónde estás no se mandan a ningún lado. Lo último que buscaste
          queda guardado solo en este navegador.
        </p>
        {__API__ !== "" && (
          <p>
            Al avisar un bloqueo se mandan el lugar, qué es y un número al azar que inventó este navegador, para que cada aparato
            cuente una sola vez. No se guarda quién eres, y todo se borra 30 días después de que el bloqueo termina.
          </p>
        )}
      </section>

      <section>
        <h3>De dónde sale cada cosa</h3>
        <ul className="lista">
          {FUENTES.map(([que, quien, donde]) => (
            <li key={que}>
              {que}:{" "}
              <a href={donde} target="_blank" rel="noreferrer">
                {quien}
              </a>
            </li>
          ))}
        </ul>
        <p>
          El archivo con toda la red es {__API__ ? <a href="ciudad.json">ciudad.json</a> : "ciudad.json"} y se puede volver a usar con la
          misma licencia de OpenStreetMap.
        </p>
      </section>
    </article>
  );
}
