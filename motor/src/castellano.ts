/** «Arce y Goitia», «Colón e Indaburo»: antes de lo que suena con «i» se dice «e». «Hierro» suena con «y». */
export function conY(una: string, otra: string): string {
  return `${una} ${/^h?[ií](?![aeo])/i.test(otra) ? "e" : "y"} ${otra}`;
}
