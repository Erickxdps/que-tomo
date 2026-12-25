# De dónde salen los números

Buscado el 24 y el 25 de diciembre de 2026. Los mismos datos, listos para un programa, están en `datos/servicio.json`.

Cada número dice cuánto confiar en él:

- **Alta**: fuente oficial, o varias que coinciden.
- **Media**: una sola fuente buena, o una vieja.
- **Baja**: fuente débil, dato discutido o supuesto.

«Solo resumen» quiere decir que la página no se abrió y el dato se vio en el resumen del buscador.

## Lo que hay que saber primero

1. **El tramo largo no se mide en metros.** En La Paz se cobra largo cuando el minibús pasa la curva de Holguín, entre el Norte y el Sur.
2. **La alcaldía tiene las rutas de minibús en un servidor abierto**: 979 recorridos con su trazo. No tienen licencia, así que no se pueden publicar sin permiso.
3. **En el teleférico se paga cada línea**: Bs 3 la primera y Bs 2 cada una de las siguientes.
4. **De El Alto a La Paz no hay una tarifa de 2026 publicada.** Se usa Bs 3,50, que es un supuesto.
5. **En El Alto la tarifa está en pelea**: el Concejo dice Bs 1,50 y los choferes cobran Bs 2.
6. **Muchos minibuses no terminan su ruta.** Solo 158 de 572 rutas la cumplen.

## Teleférico

### Tarifa

| | Normal | Preferencial |
|---|---|---|
| Primera línea | Bs 3 | Bs 1,50 |
| Cada línea más | Bs 2 | Bs 1 |

- Confianza alta. [Red Uno, 18-12-2025](https://www.reduno.com.bo/noticias/las-10-lineas-de-mi-teleferico-funcionan-sin-interrupciones-20251218153315).
- Sigue igual. El gerente dijo que no hay propuesta de subirla, pero hay un estudio de costos en curso. [Red Uno, 9-12-2026](https://www.reduno.com.bo/noticias/subira-la-tarifa-del-pasaje-de-mi-teleferico-esto-dijo-su-gerente-20261209171929).
- El cambio cuesta lo mismo con boleto, tarjeta o celular. Lo dice el [GTFS comunitario](https://github.com/datosbolivia/gtfs).
- El cambio vale dentro de la estación. Si se sale a la calle, se paga Bs 3 otra vez. [Turismo La Paz](https://www.turismolapaz.com/en/la-paz-cable-car-mi-teleferico/), guía no oficial.
- **Tiempo máximo para cambiar:** el GTFS comunitario pone 2 horas. No hay fuente oficial. Confianza baja.
- **Cuántos cambios se permiten:** nadie lo publica.
- **Edad de estudiante:** [Radio Splendid](https://radiosplendid.bo/2026/01/29/retorno-a-clases-cual-sera-la-tarifa-para-estudiantes-en-las-lineas-mi-teleferico/) dice de 13 a 24 años; el GTFS dice de 3 a 24.

### Horario

| Día | Horario |
|---|---|
| Lunes a sábado | 06:30 a 22:30 |
| Domingo, desde el 20-9-2026 | 06:30 a 22:30 |
| Feriado | 07:00 a 21:00 |

Confianza alta. [ABI, 14-9-2026](https://abi.bo/mi-teleferico-ampliara-su-horario-dominical-de-06-30-a-22-30-desde-el-20-de-septiembre/). El de feriado se confirmó para la Navidad de 2026 y el Año Nuevo de 2027 ([ABI, 25-12-2026](https://abi.bo/mi-teleferico-garantiza-sus-operaciones-durante-las-fiestas-de-navidad-y-ano-nuevo/)).

El sitio oficial todavía muestra 06:00 a 23:00 y domingos hasta las 21:00. Está viejo. El GTFS también tiene el domingo viejo. En días de paro abrió antes: a las 05:00 el 5 de mayo de 2026.

### Feriados

El calendario está en `motor/src/calendario.ts`:

- **Nacionales:** 1 y 22 de enero, lunes y martes de Carnaval, Viernes Santo, 1 de mayo, Corpus Christi, 21 de junio, 6 de agosto, 2 de noviembre y 25 de diciembre ([decreto 2750, de 2016](https://www.lexivox.org/norms/BO-DS-N2750.html)).
- **De La Paz:** 16 de julio.
- **Si cae en domingo, pasa al lunes,** menos Carnaval, Viernes Santo y Corpus Christi ([decreto 5483, de 2025](https://www.lexivox.org/norms/BO-DS-N5483.html)).

No conoce los que un decreto cambia por un solo año. En 2026 el del 22 de enero pasó al viernes 23 ([decreto 5521](https://intranet.mineria.gob.bo/wp-content/uploads/2026/01/DS-5521.pdf), solo resumen).

### Líneas

Los segundos entre estaciones y el color salen de la página de cada línea en miteleferico.bo, por ejemplo la [Roja](https://www.miteleferico.bo/lineas/linea-roja). No tienen fecha. Los minutos son de Red Uno, 18-12-2025. Los kilómetros son de [Wikipedia](https://en.wikipedia.org/wiki/Mi_Telef%C3%A9rico).

| Línea | Estaciones (segundos hasta la siguiente) | Suma | Publicado | km | Color |
|---|---|---|---|---|---|
| Roja | Central 309, Cementerio 338, 16 de Julio | 647 s | 11 min | 2,4 | `#FF0F00` |
| Amarilla | Mirador 240, Buenos Aires 375, Sopocachi 397, Libertador | 1012 s | 17 min | 3,9 | `#FFCC00` |
| Verde | Libertador 205, Alto Obrajes 309, Obrajes 467, Irpavi | 981 s | 16 min | 3,7 | `#26a52f` |
| Azul | Río Seco 426, UPEA 283, Plaza La Paz 258, Plaza Libertad 268, 16 de Julio | 1235 s | 20 min | 4,7 | `#0053a2` |
| Naranja | Central 239, Armentia 227, Periférica 274, Plaza Villarroel | 740 s | 11 min | 2,6 | `#ec8300` |
| Blanca | Plaza Villarroel 237, Monumento Busch 288, Plaza Triangular 196, Av. Poeta | 721 s | 11 min | 2,9 | `#FFFFFF` |
| Celeste | Prado 220, Teatro al Aire Libre 210, Av. Poeta 190, Libertador | 620 s | 10 min | 2,6 | `#009cde` |
| Morada | 6 de Marzo 487, Faro Murillo 480, San José | 967 s | 16 min | 4,3 | `#6d428c` |
| Café | Monumento Busch 227, Las Villas | 227 s | 4 min | 0,7 | `#8B5A2B` |
| Plateada | 16 de Julio 478, Faro Murillo 220, Mirador | 698 s | 12 min | 2,6 | `#9c9aa0` |

- **Plateada:** el sitio dice «7 min 96 s» y «3 min 66 s», que no existen. Los leímos como 7,96 y 3,66 minutos. La suma cuadra con los 12 minutos publicados. Es interpretación nuestra.
- **Colores:** no encontramos un manual de marca. Wikipedia y el GTFS usan otros tonos.
- **Altura por estación:** no hay lista oficial. Turismo La Paz estima, con satélite y a 50 m, que 16 de Julio está a unos 4.100 m e Irpavi a unos 3.300 m.

**Estaciones en el mismo edificio:** Central (Roja, Naranja), 16 de Julio (Roja, Azul, Plateada), Mirador (Amarilla, Plateada), Libertador (Amarilla, Verde, Celeste), Plaza Villarroel (Naranja, Blanca), Monumento Busch (Blanca, Café), Av. Poeta (Blanca, Celeste) y Faro Murillo (Morada, Plateada).

### Espera

- Sale una cabina cada 12 segundos. Confianza media.
- Lo que se espera es la fila. Una guía no oficial calcula de 10 a 20 minutos entre 07:00 y 09:00 y entre 17:00 y 20:00. En otras horas, de 1 a 10. [lapazteleferico.com](https://lapazteleferico.com/en/opening-hours/). Confianza baja.
- En 2014 bajaba la velocidad con poca gente. Un diario midió de 15 a 21 minutos en la Amarilla. [ANF, 7-12-2014](https://www.noticiasfides.com/nacional/sociedad/viaje-en-el-teleferico-se-incrementa-de-3-a-5-minutos-en-horarios-de-poca-afluencia-de-gente--348397-348381).

## PumaKatari y ChikiTiti

Tarifa plana desde el 2 de febrero de 2026. Confianza alta. [Visión 360](https://www.vision360.bo/noticias/2026/01/30/39229-estas-son-las-nuevas-tarifas-del-pumakatari-y-el-chikititi-desde-este-lunes) y [Unitel](https://unitel.bo/noticias/sociedad/conozca-las-nuevas-tarifas-del-pasaje-del-pumakatari-que-rigen-desde-el-2-de-febrero-PL19126191).

| | Efectivo | Tarjeta |
|---|---|---|
| Normal | Bs 3,50 | Bs 3 |
| Preferencial | Bs 2,50 | Bs 2 |
| Noche | Bs 4,50 | Bs 4 |

- Universitarios, Bs 2,60. Transbordo, Bs 0,80.
- Seguía igual el 23 de diciembre. [Alcaldía de La Paz](https://lapaz.bo/alcaldia-estudia-incrementar-frecuencias-incorporar-publicidad-y-otras-alternativas-para-evitar-subir-la-tarifa-del-pumakatari-y-chikititi/).
- Solo para en sus paradas marcadas.
- Con el teleférico no hay pasaje compartido. Desde agosto de 2026 hay dos rutas que llevan a la estación Irpavi, y cada sistema se cobra aparte. [eju.tv](https://eju.tv/2026/08/la-paz-arranca-el-sistema-integrado-de-transporte-con-dos-nuevas-rutas-del-pumakatari/).
- **Rutas:** una nota habla de [10 líneas](https://prensamercosur.org/2026/12/01/bolivia-pumakatari-y-chikititi-operan-con-normalidad-y-preparan-incremento-de-frecuencias-si-persiste-el-paro-del-transporte/) y otra nombra [11](https://brujuladigital.net/cultura-y-farandula/2026/07/11/conozca-el-itinerario-de-la-paz-bus-en-esta-noche-de-museos--63455). La diferencia puede ser Inca Llojeta Norte y Sur contadas juntas o separadas.
- **Cada cuánto pasa:** no hay cifra oficial actual. En 2019 un diario puso [cada 7 minutos](https://eju.tv/?p=1448630), y cada hora de 23:00 a 05:00. En mayo de 2026, sin diésel, subió a 50 minutos los fines de semana (El Diario, solo resumen).
- **No encontramos:** el horario actual de cada ruta, desde qué hora se cobra la tarifa de noche ni cuánto dura el transbordo.

## Minibús, micro y trufi en La Paz

Tarifa transitoria desde el 24 de diciembre de 2025, «hasta que realicemos un nuevo estudio». La acordaron la alcaldía, los choferes y las juntas vecinales. No encontramos el número de la resolución.

| | Día | Noche, desde las 21:00 | Escolares y mayores |
|---|---|---|---|
| Minibús corto | Bs 3 | Bs 3,30 | Bs 2,50 |
| Minibús largo | Bs 3,50 | Bs 3,80 | Bs 3 |
| Micro | Bs 2,50 | Bs 2,80 | Bs 1,80 |

| Trufi | Pasaje |
|---|---|
| Zonal corto, solo en tres líneas | Bs 2,50 |
| Zonal | Bs 3 |
| Largo | Bs 4 |
| Extralargo | Bs 4,50 |

- Fuentes: [Erbol](https://erbol.com.bo/gente/alcald%C3%ADa-de-la-paz-choferes-y-juntas-vecinales-fijan-que-el-pasaje-en-minibuses-ser%C3%A1-entre-bs), [Urgente](https://www.urgente.bo/noticia/la-alcaldia-de-la-paz-define-en-bs-3-00-la-tarifa-de-minibuses-para-tramos-cortos-y-bs-3-50) y [Unitel](https://unitel.bo/noticias/economia/fijan-tarifas-transitorias-para-el-transporte-publico-en-la-paz-y-el-alto-conozca-los-montos-LM18723019).
- El 5 de octubre de 2026 la alcaldía descartó cambiarla. [El Día](https://www.eldia.com.bo/2026-10-05/pais/la-paz-descarta-ajuste-de-pasajes-mientras-otras-ciudades-elevan-tarifas-y-aplican-medidas-transitorias.html). No vimos cambios en diciembre.
- La diferenciada de Bs 3 en tramo largo está discutida. Los choferes dicen que solo existe la [escolar de Bs 2,50](https://www.noticiasfides.com/economia/choferes-acuerdan-el-pasaje-escolar-en-bs-2-50-para-la-ciudad-de-la-paz-y-bs-1-50-en-el-alto).
- La noche termina a las 06:00 según un reglamento anterior. El acuerdo de 2025 no lo dice.

### Qué es corto y qué es largo

- **Corto:** el viaje empieza y termina en el Norte, o empieza y termina en el Sur.
- **Largo:** el viaje pasa la **curva de Holguín**. Está junto a la estación Libertador del teleférico.
- Lo dice [Erbol, 25-2-2025](https://erbol.com.bo/gente/horas-del-paro-de-48-horas-la-alcald%C3%ADa-de-la-paz-define-nuevas-tarifas-para-el-transporte), sobre la tarifa anterior. El acuerdo de diciembre no repite la definición.
- [El Deber](https://eldeber.com.bo/pais/suben-pasajes-todo-pais-tarifas-dispares-acuerdos-transitorios_1766505748) lo resume como «del centro a la zona Sur».
- No encontramos por dónde pasa el límite en avenidas que no cruzan la curva, como las que bajan por Miraflores o Cotahuma.

**Extralargo, solo trufis.** Se cobra al pasar por dos de estos siete puntos: iglesia de San Miguel, puente de Koani, puente de Irpavi, Estado Mayor, Lucas Jaimes y Villalobos, plaza Isabel La Católica y coliseo de la UMSA. Lo explica el [estudio municipal de 2025](https://brujuladigital.net/docs/news/es/43175_estudio-tecnico-de-la-alcaldia-de-la-paz-establece-tarifa-maxima-para-minibuses-de-bs-318-y-de-bs-340-para-trufis-1.pdf). El mismo estudio admite que la gente se confunde.

### Trameaje

El chofer corta la ruta en pedazos y cobra otra vez. En 2025 había [46 puntos](https://eju.tv/2025/03/en-la-paz-hay-al-menos-46-puntos-de-trameaje-en-ocho-sectores/) donde pasaba. Seguía en [junio de 2026](https://www.urgente.bo/noticia/en-medio-de-los-conflictos-choferes-elevan-pasajes-y-se-incrementa-el-trameaje-en-la-paz) y en diciembre (El Diario, solo resumen). Un viaje que en el mapa es un pasaje puede costar dos.

## El Alto y el viaje entre las dos ciudades

**Dentro de El Alto**

- Acuerdo del 24-12-2025: minibús corto Bs 2, largo Bs 2,50, micro Bs 2, trufi Bs 2,50. Sin recargo de noche. [Erbol](https://erbol.com.bo/econom%C3%ADa/alcald%C3%ADa-de-el-alto-y-los-choferes-acuerdan-escala-tarifaria-transitoria).
- El 30-1-2026 el Concejo lo anuló y puso Bs 1,50. [Unitel](https://unitel.bo/noticias/sociedad/el-alto-concejo-municipal-abroga-incremento-y-pasaje-urbano-vuelve-a-bs-150-CL19124556).
- Los choferes siguieron cobrando Bs 2. [Éxito Noticias](https://exitonoticias.com.bo/pese-a-determinacion-del-concejo-de-el-alto-choferes-anuncian-que-continuan-cobrando-la-tarifa-de-bs-2/381809/) (solo resumen).
- En septiembre de 2026 el alcalde descartó subir el pasaje. La nota no da montos. [RAN](https://ranbolivia.com/2026/09/29/roca-rechaza-alza-de-pasajes-en-el-alto-el-transporte-funciona-con-gnv/).
- No encontramos cómo terminó la pelea ni qué es «largo» en El Alto.

**Entre La Paz y El Alto**

No encontramos una cifra oficial ni de prensa de 2026 para el viaje de la Ceja al centro. Esto es lo que hay:

| Fecha | Pasaje | Qué es |
|---|---|---|
| 2016 | Bs 2, y Bs 2,50 más lejos | Tarifa legal. La Gobernación la repitió en [febrero de 2025](https://eju.tv/2025/02/la-paz-el-alto-los-choferes-interciudad-aprovecharon-para-aumentar-los-precios-de-los-pasajes/). |
| 20-9-2022 | Bs 2 a 2,50 | Ceja a Pérez Velasco. [Urgente](https://www.urgente.bo/noticia/el-50-de-minibuses-de-el-alto-tiene-sus-rutas-que-incluye-la-ciudad-de-la-paz) |
| Febrero de 2025 | Bs 3 a 3,50 | Ceja a Pérez Velasco, lo que se cobraba. [Visión 360, en eju.tv](https://eju.tv/2025/02/la-paz-el-alto-los-choferes-interciudad-aprovecharon-para-aumentar-los-precios-de-los-pasajes/) |
| 23-12-2025 | Bs 4 a 4,50 | Lo que se cobraba. [El Deber](https://eldeber.com.bo/pais/suben-pasajes-todo-pais-tarifas-dispares-acuerdos-transitorios_1766505748) |
| 13-8-2026 | Bs 3 | Minibús 212 del aeropuerto. [Blog de viajes](https://www.viajablog.com/como-ir-del-aeropuerto-de-la-paz-al-centro-taxi-minibus-y-teleferico/) |
| 22-12-2026 | Bs 3 a 4 | Minibús 212. [Guía de viaje](https://www.turismolapaz.com/en/el-alto-airport-la-paz/); su versión en español admite que es tarifa de 2024 y 2025. |

- **Rango:** Bs 3 a 4,50.
- **Lo más reciente:** Bs 3 a 4, pero es del minibús del aeropuerto y de fuentes débiles.
- **Para calcular:** Bs 3,50. Es un supuesto. Es lo más alto que se cobraba en febrero de 2025 y es igual al tramo largo de La Paz.
- **Por qué no Bs 4:** la nota de El Deber es de un día antes de los acuerdos. Para La Paz daba de 4 a 4,50 en el tramo largo, que al día siguiente quedó en 3,50.
- El 3 de febrero de 2026 la Gobernación [seguía negociando](https://elaltodigital.com/avanza-en-consenso-la-definicion-de-tarifas-del-transporte-interprovincial-e-interciudad-de-la-paz-y-el-alto/) esta tarifa. No encontramos cómo terminó.
- **De El Alto a la zona Sur:** sin dato. Si son dos vehículos, se suman los dos pasajes.

### Pasaje por zona

De día, tarifa normal, un solo vehículo. Vale igual en los dos sentidos.

| | Minibús | Micro | Trufi |
|---|---|---|---|
| El Alto – El Alto | Bs 2 (largo, 2,50) [1] | Bs 2 [1] | Bs 2,50 [1] |
| El Alto – La Paz centro | Bs 3,50, supuesto [2] | sin dato | sin dato |
| El Alto – La Paz sur | sin dato | sin dato | sin dato |
| Centro – centro | Bs 3 [3] | Bs 2,50 [3] | Bs 3 [4] |
| Centro – sur | Bs 3,50 [3] [5] | Bs 2,50 [3] | Bs 4 (extralargo, 4,50) [4] |
| Sur – sur | Bs 3 [3] [6] | Bs 2,50 [3] | Bs 3 [4] |

1. [Erbol, 24-12-2025](https://erbol.com.bo/econom%C3%ADa/alcald%C3%ADa-de-el-alto-y-los-choferes-acuerdan-escala-tarifaria-transitoria). El Concejo dice Bs 1,50.
2. La tabla de arriba.
3. [Erbol, 24-12-2025](https://erbol.com.bo/gente/alcald%C3%ADa-de-la-paz-choferes-y-juntas-vecinales-fijan-que-el-pasaje-en-minibuses-ser%C3%A1-entre-bs).
4. [Urgente, 24-12-2025](https://www.urgente.bo/noticia/la-alcaldia-de-la-paz-define-en-bs-3-00-la-tarifa-de-minibuses-para-tramos-cortos-y-bs-3-50) da los montos. Qué nivel toca a cada par de zonas es lectura nuestra.
5. [Urgente, 1-12-2026](https://www.urgente.bo/noticia/choferes-aprovechan-el-paro-del-transporte-para-realizar-cobros-excesivos-en-la-paz-y-el) repite que lo habitual es Bs 3,50.
6. [Erbol, 25-2-2025](https://erbol.com.bo/gente/horas-del-paro-de-48-horas-la-alcald%C3%ADa-de-la-paz-define-nuevas-tarifas-para-el-transporte): un viaje que empieza y termina en el Sur es corto.

## Tiempos reales

Casi todo sale del [estudio municipal de 2025](https://brujuladigital.net/docs/news/es/43175_estudio-tecnico-de-la-alcaldia-de-la-paz-establece-tarifa-maxima-para-minibuses-de-bs-318-y-de-bs-340-para-trufis-1.pdf), que encuestó a pasajeros y choferes.

- **Espera media:** 10,3 minutos de ida y 11,1 de vuelta. En Mallasa, 15,7.
- **Viaje medio:** 30 minutos. Mallasa 45, Sur 40, Centro 25.
- **Cada cuánto pasa, según la norma:** 3 minutos en hora pico y 5 fuera de ella.
- **Cada cuánto pasa de verdad:** de 1 a 20 minutos en hora pico; de 15 minutos a 1 hora fuera de ella.
- **Horario según la norma:** 06:40 a 22:00. Solo el 11 % de las rutas lo cumple.

**Por zona, en minutos.** Es la misma encuesta: ida y vuelta.

| Macrodistrito | Espera | Viaje |
|---|---|---|
| Centro | 7,8 y 9,0 | 25 y 20 |
| Cotahuma | 9,7 y 10,6 | 25 y 25 |
| Max Paredes | 10,1 y 10,7 | 30 y 30 |
| Periférica | 9,7 y 11,5 | 30 y 25 |
| San Antonio | 11,6 y 12,3 | 30 y 30 |
| Sur | 10,7 y 11,4 | 40 y 40 |
| Mallasa | 15,7 y 13,4 | 45 y 45 |

**Vuelta completa del vehículo**, en horas y minutos:

| | Minibús | Micro | Bus | Trufi |
|---|---|---|---|---|
| Lunes a viernes | 2:39 | 2:48 | 2:02 | 1:38 |
| Sábado | 2:38 | 2:45 | 1:33 | 1:37 |
| Domingo | 2:17 | 2:22 | 1:50 | 1:27 |

**El estudio de 2025 no trae velocidades por zona ni por hora**, ni el tiempo de punta a punta de cada ruta. No las encontramos en otra fuente.

**Velocidad media.** La calculamos nosotros: largo medio de la vuelta completa entre su tiempo medio. Puede incluir el descanso en la terminal.

| Minibús | Micro | Bus | Trufi |
|---|---|---|---|
| 9,7 km/h | 7,5 km/h | 10,1 km/h | 10,8 km/h |

La alcaldía usa 20 km/h en sus planes de 2019. Es el doble de lo medido. En el centro, en hora pico, se habla de 3 a 7 km/h (solo resumen).

### De puerta a puerta, encuesta de 2014

La alcaldía preguntó en septiembre y octubre de 2014 cuánto tarda la gente en llegar al municipio de La Paz. Suma todos los vehículos del viaje. [Libro municipal, 2015](http://sitservicios.lapaz.bo/cartillas/otraspublicaciones/Movilidad%20intra-urbana_12_1.pdf), gráfico 4.8. Confianza media, por la edad: el teleférico recién abría.

| Vive en | Viaje | Espera | Llegar a la parada | Total |
|---|---|---|---|---|
| Centro | 24,6 | 7,6 | 4,0 | 36,3 |
| Periférica | 27,5 | 11,8 | 5,0 | 44,3 |
| Cotahuma | 29,9 | 9,1 | 5,6 | 44,6 |
| Max Paredes | 34,6 | 12,8 | 5,6 | 53,0 |
| San Antonio | 34,6 | 16,6 | 6,2 | 57,4 |
| Mallasa | 35,1 | 20,8 | 4,6 | 60,6 |
| Sur | 39,1 | 16,6 | 6,4 | 62,1 |
| El Alto, Distrito 5 | 50,4 | 16,0 | 5,9 | 72,3 |
| El Alto, Distrito 1 | 59,2 | 18,9 | 7,5 | 85,6 |
| El Alto, Distrito 4 | 60,6 | 20,8 | 5,7 | 87,1 |
| El Alto, Distrito 2 | 61,0 | 24,3 | 7,1 | 92,3 |
| El Alto, Distrito 3 | 67,0 | 20,8 | 6,1 | 93,9 |
| El Alto, Distrito 6 | 87,1 | 30,3 | 7,2 | 124,6 |

El total cambia con la hora: 67,7 minutos a las 08:00, 60,3 a las 12:00, 83,8 a las 17:00 y 91,8 a las 21:00 (gráfico 4.5). No es una velocidad: a cada hora viaja gente de lugares distintos.

### Viajes publicados, para comparar

| De | A | En | Minutos | Fuente |
|---|---|---|---|---|
| Plaza Camacho | Calle 63, Chasquipampa | PumaKatari | 66 y 67 | [La Razón, 2014](https://eju.tv/?p=407665) |
| San Pedro | Kellumani | PumaKatari | 60 a 90 | [Página Siete, 2019](https://eju.tv/?p=1448630) |
| San Pedro | Calle 21, San Miguel | PumaKatari | 55 | La misma |
| Cancha Zapata | Laguna de Cota Cota | PumaKatari | 40 a 50 | [Blog, 2014](http://geobiker.blogspot.com/2014/05/) |
| Ceja | Pérez Velasco | Minibús | 20 | ANF, 2014 |
| Ceja | Pérez Velasco | Minibús | 10 a 15; 45 con obras | La Razón, 2016 (solo resumen) |
| Av. 6 de Agosto | Cota Cota | Minibús | 30 a 40 | Blog, 2014 |
| Av. 6 de Agosto | Final de San Jorge | Trancadera | 20 a 45 | [Visión 360, 2025](https://www.vision360.bo/noticias/2025/10/13/33105-cierres-viales-colas-y-conflictos-el-trafico-asfixia-a-la-ciudad-de-la-paz) |
| Av. 20 de Octubre | Plaza San Pedro | Trancadera | Más de 30 | La misma |
| Ventilla | Ceja | Dos minibuses | 45 | [Página Siete, 2021](https://eju.tv/2021/09/choferes-imponen-su-ley-en-el-alto-fijan-rutas-y-precios-y-multiplican-trameajes/) |
| Aeropuerto | Centro | Minibús 212 | 45 a 60 | Viajablog, 2026 |
| Aeropuerto | Centro | Minibús 212 | 40 a 60 | [Turismo La Paz, 2026](https://www.turismolapaz.com/en/el-alto-airport-la-paz/) |
| San Roque | Ceja | Minibús | 35 o más | [Urgente, 2023](https://www.urgente.bo/noticia/el-alza-de-pasajes-en-el-alto-golpea-los-mas-pobres-y-quienes-viven-mas-lejos) |
| Aeropuerto | Centro | Taxi | 20 a 40 | Viajablog, 2026 |

A esto se suman las diez líneas del teleférico. Varios ejemplos tienen más de diez años: sirven para ver si el cálculo es razonable, no para ajustarlo.

## Cómo se sube y se baja

- Los minibuses paran donde se los pida. El estudio dice que «no están sujetos a paradas establecidas».
- El [Código de Tránsito](https://web.mingobierno.gob.bo/wp-content/uploads/2025/09/LEY-3988-CODIGO-NAL-DE-TRANSITO-Y-SU-REGLAMENTO.pdf) prohíbe recoger o dejar gente fuera de los lugares autorizados. No se cumple.
- **Autopista:** paran en las pasarelas. Tránsito dijo que en la primera [suelen recoger gente](https://correodelsur.com/seguridad/20221004_la-paz-el-alto-cuatro-heridos-tras-colision-multiple.html), y en diciembre de 2026 había [pasajeros esperando en ellas](https://exitonoticias.com.bo/minibuses-retoman-parcialmente-el-servicio-en-la-paz-durante-el-cuarto-dia-de-paro-del-transporte/411178/).
- No confirmamos en qué pasarelas paran todas las líneas ni si se puede bajar en otro punto.
- **Centro:** no encontramos una lista vigente de paradas obligatorias.

## Bloqueos

Conteo de la Defensoría del Pueblo en 2026:

| | Conflictos en el departamento de La Paz | Conflictos con bloqueo en el país |
|---|---|---|
| [Enero a marzo](https://www.defensoria.gob.bo/uploads/files/reporte-de-conflictividad-en-bolivia-primer-trimestre-2026.pdf) | 47 | 60 |
| [Abril a junio](https://www.defensoria.gob.bo/uploads/files/reporte-de-conflictividad-en-bolivia-segundo-reporte-trimestral-gestion-2026.pdf) | 91 | 89 |
| [Julio a septiembre](https://www.defensoria.gob.bo/uploads/files/tercer-reporte-trimestral-1-de-julio-al-30-de-septiembre-de-2026-.pdf) | 30 | 21 |

- No hay un conteo solo de las ciudades de La Paz y El Alto. Tampoco encontramos uno de UNIR.
- En el tercer trimestre regía un estado de excepción que prohibía bloquear. [Terminó el 17 de diciembre](https://www.latintimes.com/bolivias-180-day-state-exception-ends-government-eyes-january-talks-new-decree-602942), y con él la prohibición. El gobierno evalúa pedir otro en enero.
- El 5 de mayo de 2026 hubo [88 puntos en un día](https://www.reduno.com.bo/noticias/mas-de-80-puntos-de-bloqueo-se-registran-en-la-paz-y-el-alto-2026558265). Era un paro de choferes: además de los bloqueos, casi no había minibuses.
- La gente camina, hace trasbordo o va al teleférico, que se llena.
- Los puntos cambian en el día. En junio la Autopista estuvo libre de 06:00 a 09:00 y [luego se cerró](https://www.reduno.com.bo/noticias/reinstalan-bloqueos-en-la-autopista-la-paz-el-alto-miles-de-usuarios-afectados-202669141341).
- En los paros suben los precios: Bs 5 a la zona Sur en vez de Bs 3,50. [Urgente, 1-12-2026](https://www.urgente.bo/noticia/choferes-aprovechan-el-paro-del-transporte-para-realizar-cobros-excesivos-en-la-paz-y-el).
- **Mapa de bloqueos:** existe el de la [ABC](https://transitabilidad.abc.gob.bo), solo de carreteras. No encontramos uno de calles.

## Qué existe ya

| Nombre | Qué hace |
|---|---|
| [Callejero Transporte La Paz](https://play.google.com/store/search?q=Callejero%20Transporte%20La%20Paz&c=apps) | App con minibuses, trufis, micros, PumaKatari y teleférico. Busca rutas. Tiene anuncios y varias reseñas dicen que falla. Actualizada el 31-10-2026. |
| [QUIVO Rutas](https://rutas.myquivo.com/) | Arma viajes con 25 líneas de minibús, micro y trufi, más PumaKatari y teleférico. |
| [Rutikal](https://rutikalbolivia.com/) | Mapa, líneas, tarifas y avisos. No confirmamos que calcule viajes. |
| [TeMiPu](https://webtemipu.pages.dev/) | App privada con rutas de La Paz. |
| Suben | App municipal de [abril de 2026](https://www.bolivianueva.com.bo/app-suben-la-paz-control-rutas-transporte-trameaje/). Sigue minibuses en vivo; empezó con 30 rutas. No sabemos si sigue. |
| Moviéndonos por La Paz | App municipal de [2021](https://laoctavabo.com/2021/08/19/alcaldia-pacena-lanza-una-app-para-conocer-las-rutas-del-transporte-publico/). No sabemos si sigue. |
| Google Maps | Calcula con el teleférico. Sin minibuses, según un [inventario de julio de 2026](https://github.com/public-transport/transitous/issues/2318). |
| Moovit | Tiene PumaKatari y parte de los minibuses, según el mismo inventario. |
| Trufi App | Funciona en Cochabamba. En La Paz todavía no tiene datos. |

De ninguna confirmamos que funcione sin internet. De «Sigue tu ruta» no encontramos nada. «Guía Urbana» es de Santa Cruz.

## Datos abiertos que sirven

**Servidor de mapas de la alcaldía.** Está en `http://sitservicios.lapaz.bo/geoserver`. Es público: se consulta sin cuenta.

| Capa | Qué trae |
|---|---|
| `movilidad:rutas_recorridos_2025` | 979 recorridos de 619 rutas, con trazo, calles, número, vehículo y sindicato |
| `movilidad:rutas_recorridos` | 921 recorridos de 2019, con horario, intervalo y tiempo del plan |
| `sit:paradaspumakatari2021` | 635 paradas con nombre, ruta y sentido |
| `sit:rutaspumakatari2021` | 27 trazos, incluidas las dos rutas a la estación Irpavi |
| `sit:estacionesteleferico` | 36 estaciones, contadas por línea, con dirección |

- Las coordenadas vienen en EPSG:32719. Hay que pasarlas a latitud y longitud.
- `movilidad:paradas` no son paradas: es un punto por recorrido.
- Es la ruta en el papel. El estudio dice que muchas no se cumplen.

### Permiso para usarlos

**No hay licencia. No se deben volver a publicar sin permiso de la alcaldía.**

- La [ficha del servidor](http://sitservicios.lapaz.bo/geoserver/ows?service=WFS&version=1.0.0&request=GetCapabilities) dice `<Fees>NONE</Fees>` y `<AccessConstraints>NONE</AccessConstraints>`. El título y el resumen de esa ficha son los de fábrica del programa, así que «NONE» no prueba que alguien lo haya decidido.
- El [portal](http://sitservicios.lapaz.bo/) dice: «El objetivo del SIT es facilitar y transparentar el acceso a la Información Geográfica (IG) para profesionales, estudiantes y público en general.» Al pie: «© 2026 • GOBIERNO AUTÓNOMO MUNICIPAL DE LA PAZ». No enlaza términos de uso ni licencia.
- No tiene `robots.txt`.
- El portal de datos abiertos, `datosabiertos.lapaz.bo`, tiene el certificado vencido y no se abrió. Según el buscador, en transporte solo tiene un registro de taxis, y existe una página de condiciones de uso que no pudimos leer.
- El [libro de 2015](http://sitservicios.lapaz.bo/cartillas/otraspublicaciones/Movilidad%20intra-urbana_12_1.pdf) sí da un permiso, pero solo para su texto: «autoriza la impresión parcial o total de la información contenida en la presente publicación, para fines de investigación y estudio, previa citación de las fuentes correspondientes».
- [Ciudatos Lab](https://ciudatoslab.org/datos/transporte-publico-la-paz/) ofrece las rutas de 2019 y [Sociest](https://github.com/sociest/lapaz) dice que su copia de datos municipales es CC0. Son terceros: no pueden dar un permiso que la alcaldía no dio.
- **A quién preguntar:** la capa de 2025 nombra como fuente a la Secretaría Municipal de Movilidad y Seguridad Ciudadana.

### Otros datos

**GTFS del teleférico.** [Archivo](https://datosbolivia.github.io/gtfs/mi-teleferico.zip) hecho por la comunidad. Trae 26 estaciones, andenes y tarifas. Vence el 31-12-2026 y no declara licencia.

[Sociest](https://www.sociest.org/2026/08/mapeo-transporte.html) anunció en agosto de 2026 que quiere hacer lo mismo con los minibuses. Todavía no lo publicó.

**`source=sirbo` en OpenStreetMap.** Lo llevan 46 rutas; 41 son del sindicato mixto Simón Bolívar. Puede ser una abreviatura de ese nombre. No lo confirmamos.

## Licencias

Esto es lectura nuestra de los textos, no consejo legal.

**Mapa hecho con OpenStreetMap.** Según la [guía de atribución](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines):

- Texto: `© OpenStreetMap contributors`, con enlace a `https://www.openstreetmap.org/copyright`.
- Va en una esquina del mapa y se ve sin tocar nada. Se puede plegar después de 5 segundos o al mover el mapa.
- Un buscador de rutas que usa esos datos también tiene que dar el crédito.

**Archivo derivado, como `ciudad.json`.** Según la [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), puntos 4.2 a 4.6:

- Se publica bajo ODbL, con la licencia o su dirección adentro.
- Se ofrece a quien use el sitio en un formato que una máquina pueda leer, gratis si es por internet.
- No se le pueden mezclar datos con una licencia que no lo permita. Por eso las rutas de la alcaldía y el GTFS tendrían que ir en archivos aparte hasta aclarar su permiso.
- Texto de ejemplo de la licencia: `Contains information from OpenStreetMap, which is made available here under the Open Database License (ODbL).`

**Overpass.** Hasta unos [10.000 pedidos y 1 GB por día](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html). Pide no usar el servidor público como motor de una app. Bajar los datos una vez para armar el archivo está bien.

**Alturas.** Los mosaicos de AWS piden esta [atribución](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) para SRTM:

`United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.`

[El registro de AWS](https://registry.opendata.aws/terrain-tiles/) pide citar además: `Terrain Tiles was accessed on DATE from https://registry.opendata.aws/terrain-tiles.`

## Letreros de los minibuses

Hay dos tipos.

- **Letrerito del parabrisas:** tiras de cartulina negra con letras recortadas en colores fosforescentes. [Bolivian Express, 2015](https://bolivianexpress.org/magazine-sub-item/585) nombra rosado, verde y naranja. En las fotos son mayúsculas gruesas y angostas, un lugar por línea, cada uno de un color.
- **Disco:** placa larga de una pieza. En la foto de 2018 el fondo es amarillo con letras negras: origen a la izquierda, número grande al centro y destino a la derecha. Dice, por ejemplo, «ACHACHICALA TANGANI 819 IRPAVI 2». También hay uno de letras blancas sobre fondo oscuro.

En 2016 la alcaldía [prohibió los letreritos negros](https://urgente.bo/noticia/proh%C3%ADben-que-minibuses-y-carrys-lleven-letreros-en-parabrisas) y fijó el disco en 90 por 12 centímetros. No sabemos si eso se controla hoy. No encontramos colores oficiales. Una [guía de 2018](https://andeantrekker.wordpress.com/la-paz/consejos-utiles/transporte-publico/) habla de amarillo para el sur y rojo para la ladera este, y aclara que puede variar.

### Qué lugares nombran y en qué orden

Nombran barrios, plazas, avenidas y puntos conocidos. No nombran la calle donde empieza la ruta. Usan formas cortas: «A.» por Alto, «V.» por Villa, «Est.» por Estación.

| Línea | Letrero | Dice | Foto |
|---|---|---|---|
| 819 | Disco | Achachicala Tangani, 819, Irpavi 2 | Señalética de minibuses |
| 263 | Disco | Ciudadela Ex Parada 17, 263, Achumani Complejo | La misma |
| 517 | Disco | Est. Central, 517, Ciudadela Ex Parada 17 | La misma |
| Micro 134 | Lista | A. Chijini, Garita, Rodríguez, Sagárnaga | Bus, La Paz, Bolivia |
| Micro J | Lista | A./V. Yungas, (no se lee), Cruce, (no se lee); aparte, Stadium | La Paz 13 |
| 730, El Alto | Disco del techo | 730, Ceja, Cam. Laja | El Alto, Bolivia |

- **Disco:** origen, número y destino.
- **Lista:** un lugar por línea. En el 134 siguen el orden del recorrido. Es deducción nuestra con un solo ejemplo claro; ninguna fuente dice la regla.
- El destino puede ir más grande o aparte, como «Ceja» en el 730 y «Stadium» en el J.
- El minibús 212 lleva «Minas» y «Terminal» en el aeropuerto. [Relatos Nómadas, 2024](https://relatosnomadas.com/aeropuerto-de-la-paz-al-centro/).
- Los micros llevan dos letreros: uno con el número o la letra y otro con la ruta. [Bolivia Travel Site, 2026](https://boliviatravelsite.com/travel-articles/information/bolivia-transportation).

Fotos libres en Wikimedia Commons:

| Foto | Autor | Licencia | Qué se ve |
|---|---|---|---|
| [Señalética de minibuses](https://commons.wikimedia.org/wiki/File:Se%C3%B1al%C3%A9tica_de_minibuses.jpg) | Olga Lidia Paredes Alcoreza | CC BY-SA 4.0 | Puesto que vende discos y letreros. La mejor. |
| [Bolivian Taxi](https://commons.wikimedia.org/wiki/File:Bolivian_Taxi_(9404196955).jpg) | Angelo DeSantis | CC BY 2.0 | Letreros negros con letras de color, desde adentro |
| [Bus, La Paz, Bolivia](https://commons.wikimedia.org/wiki/File:Bus,_La_Paz,_Bolivia.jpg) | nwhitford | CC BY 2.0 | Micro 134 con sus destinos en el parabrisas |
| [El Alto, Bolivia](https://commons.wikimedia.org/wiki/File:El_Alto,_Bolivia_(4122596831).jpg) | Pedro Szekely | CC BY 2.0 | Minibuses 730 con el número en el techo, 2007 |
| [La Paz 13](https://commons.wikimedia.org/wiki/File:La_Paz_13.jpg) | Lukáš Musil | CC BY-SA 4.0 | Micro azul con letreros, 2016 |
| [Trufis La Paz](https://commons.wikimedia.org/wiki/File:Trufis_La_Paz.jpg) | Caleidoscopic | CC BY-SA 4.0 | Trufis con «TRUFI 1» en el vidrio, 2013 |

## Lo que quedó sin confirmar

- El límite de tiempo y de cambios en el teleférico.
- El horario, la frecuencia y la hora de la tarifa nocturna de cada ruta del PumaKatari.
- El límite exacto entre corto y largo en las avenidas que no pasan por la curva de Holguín.
- La tarifa legal vigente en El Alto.
- Lo que se cobra hoy de la Ceja al centro. **Conviene preguntarlo en la parada.**
- El pasaje de El Alto a la zona Sur, y el de micro y trufi entre las dos ciudades.
- Las velocidades por zona y por hora.
- El orden de los lugares en los letreros.
- Las paradas de la Autopista.
- El permiso para los datos municipales y la licencia del GTFS.
- La altura oficial de cada estación.
- Qué es «sirbo».

Varios sitios no dejaron entrar al programa de lectura: La Razón, Opinión, El Diario y el BID. No insistimos y usamos otras fuentes.
