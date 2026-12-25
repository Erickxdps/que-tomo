/**
 * Los números que deciden hasta dónde se busca. Están juntos para poder discutirlos y cambiarlos en
 * un solo lugar; los que deciden qué viajes se muestran están en `elegir.ts`.
 */

/** Segundos a pie, como mucho, hasta el primer vehículo y desde el último. */
export const A_PIE_EN_PUNTAS = 25 * 60;
/** Segundos a pie, como mucho, entre un vehículo y el siguiente. */
export const A_PIE_ENTRE_VEHICULOS = 8 * 60;
/** Caminando más que esto entre dos vehículos se paga el pasaje entero, aunque sean del mismo sistema. */
export const A_PIE_CON_TRANSBORDO = 5 * 60;
/** Segundos de un viaje hecho del todo a pie, como mucho. */
export const A_PIE_TODO = 45 * 60;
export const MAXIMO_VEHICULOS = 4;

/** Segundos de más a pie que se perdonan al descartar un viaje porque hay otro casi igual. */
export const HOLGURA = 90;

/** Si un recorrido abre hasta tantos segundos después de salir, se puede esperar a que abra. */
export const ESPERA_A_QUE_ABRA = 60 * 60;
