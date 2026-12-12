import { expect, it } from 'vitest'
import { formatList, lowerFirst, normalize } from './text'

it('enumera amb comes i una i final', () => {
  expect(formatList([])).toBe('')
  expect(formatList(['P001'])).toBe('P001')
  expect(formatList(['P001', 'P003', 'P004'])).toBe('P001, P003 i P004')
})

it('cerca sense accents i respecta les sigles', () => {
  expect(normalize(' Ressonància ')).toBe('ressonancia')
  expect(lowerFirst('Ressonància')).toBe('ressonància')
  expect(lowerFirst('PET tau')).toBe('PET tau')
})
