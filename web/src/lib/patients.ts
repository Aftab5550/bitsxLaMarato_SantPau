/** Noms ficticis dels pacients de la demo, per mostrar-los al costat del codi. */
export const PATIENT_NAMES: Record<string, string> = {
  P001: 'Maria Puig',
  P002: 'Josep Ferrer',
  P003: 'Montserrat Vidal',
  P004: 'Joan Soler',
  P005: 'Rosa Font',
  P006: 'Antoni Serra',
  P007: 'Carme Roca',
  P008: 'Francesc Mas',
  P009: 'Núria Pujol',
  P010: 'Jordi Vila',
  P011: 'Teresa Camps',
  P012: 'Ramon Oliva',
  P013: 'Dolors Riera',
  P014: 'Enric Sala',
  P015: 'Pilar Navarro',
  P016: 'Lluís Torrent',
}

export const patientName = (id: string): string | undefined => PATIENT_NAMES[id]

/** "P001 · Maria Puig" (o només el codi si no té nom). */
export const patientLabel = (id: string): string => {
  const name = PATIENT_NAMES[id]
  return name ? `${id} · ${name}` : id
}

/** Substitueix els codis P001… d'un text pel codi i el nom. */
export const withPatientNames = (text: string): string =>
  text.replace(/\bP0\d\d\b(?! ·)/g, (id) => patientLabel(id))
