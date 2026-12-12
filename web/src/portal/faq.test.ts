import { expect, it } from 'vitest'
import { createMockApi } from '@/mocks/state'
import { searchFaq } from './faq'

const entries = createMockApi({ portalId: 'P001' }).portal.faq()
const found = (query: string) => {
  const result = searchFaq(entries, query)
  return result.kind === 'answers' ? result.entries.map((entry) => entry.id) : result.kind
}

it.each([
  'Em fa mal el cap', 'Puc prendre la pastilla abans?', 'Tinc MAREIG', 'Estic marejada', 'He caigut a casa',
  'Tinc una al·lèrgia', 'Em trobo malament, puc venir?', 'On puc aparcar si tinc febre?', 'És un efecte normal?',
  'Puc esmorzar abans de venir?', 'He de venir en dejú?', 'Puc prendre un cafè abans?',
  'Em trobo pitjor, he de venir?', 'No he dormit, puc venir?', 'Puc conduir després de la visita?',
  'Porto un marcapassos, puc venir?', 'Em costa respirar', 'Quan em donaran els resultats?', 'Quin diagnòstic tinc?',
])('«%s» és clínica', (query) => {
  expect(found(query)).toBe('clinical')
})

it.each([
  ['On és l’edifici B?', 'FAQ-EDIFICIS'],
  ["on es l'edifici b", 'FAQ-EDIFICIS'],
  ['Pot venir la meva filla?', 'FAQ-ACOMPANYANT'],
  ['Vull canviar la data', 'FAQ-CANVI'],
  ['autobús', 'FAQ-TRANSPORT'],
  ['Hi ha cafeteria?', 'FAQ-ESPERA'],
])('«%s» troba la resposta', (query, id) => {
  expect(found(query)).toEqual([id])
})

// «Venir» i «visita» surten a gairebé qualsevol pregunta: soles no volen dir que el catàleg la respongui.
it.each(['Quin temps farà?', 'a la de', '?', '', 'Tinc tos, puc venir a la visita?', 'Estic nerviós per la visita'])('«%s» no en té cap', (query) => {
  expect(found(query)).toBe('none')
})

it('cada pregunta del catàleg es troba a si mateixa', () => {
  for (const entry of entries) expect(found(entry.question)).toContain(entry.id)
})
