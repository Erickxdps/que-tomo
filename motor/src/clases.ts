/** Tipos de calle, de la más grande a la más chica. El número es lo que se guarda en `Calles.clase`. */
export const CLASE = {
  autopista: 0,
  principal: 1,
  secundaria: 2,
  terciaria: 3,
  calle: 4,
  servicio: 5,
  peatonal: 6,
  gradas: 7,
} as const;

export type Clase = (typeof CLASE)[keyof typeof CLASE];
