import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { PALETTES, restorePalette, setPalette } from './palette'

const css = readFileSync('src/index.css', 'utf8')
const tokens = (block: string) =>
  Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name!, value!]))
const base = tokens(css.slice(css.indexOf('@theme {'), css.indexOf('@layer base')))
const colorsOf = (id: string) => {
  const start = css.indexOf(`:root[data-palette='${id}'] {`)
  return start < 0 ? base : { ...base, ...tokens(css.slice(start, css.indexOf('\n}', start))) }
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light! + 0.05) / (dark! + 0.05)
}

/** Text i fons que es fan servir junts. */
const TEXT = [
  ['ink', 'surface'], ['ink', 'page'], ['ink', 'unavailable'], ['ink-soft', 'surface'], ['ink-soft', 'page'], ['ink-soft', 'unavailable'],
  ['surface', 'brand-action'], ['surface', 'brand-strong'], ['surface', 'critical'], ['brand-action', 'surface'], ['brand-strong', 'brand-soft'],
  ['critical', 'critical-bg'], ['warning', 'warning-bg'], ['info', 'info-bg'], ['pending', 'pending-bg'],
  ['ink', 'brand-soft'], ['ink', 'info-bg'],
] as const

describe.each(PALETTES)('paleta $name', ({ id }) => {
  const colors = colorsOf(id)
  it.each(TEXT)('%s sobre %s es llegeix (4,5:1)', (text, background) => {
    expect(contrast(colors[text]!, colors[background]!)).toBeGreaterThanOrEqual(4.5)
  })
  it('els camps es veuen (3:1)', () => {
    expect(contrast(colors.field!, colors.surface!)).toBeGreaterThanOrEqual(3)
  })
})

describe('la paleta triada', () => {
  afterEach(() => setPalette('estandard'))

  it('es recorda en aquest aparell', () => {
    setPalette('blau-groc')
    delete document.documentElement.dataset.palette
    restorePalette()
    expect(document.documentElement.dataset.palette).toBe('blau-groc')
  })

  it('si el que hi ha desat no existeix, queda l’estàndard', () => {
    localStorage.setItem('paleta-colors', 'inventada')
    restorePalette()
    expect(document.documentElement.dataset.palette).toBeUndefined()
  })
})
