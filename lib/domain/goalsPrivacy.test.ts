import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Mål og premier er knyttet til en konto. Posisjonene i SafeGolf er anonyme. De to skal aldri møtes.
describe('mål og premier bruker aldri posisjoner', () => {
  const dir = 'supabase/syntriq/'
  const files = readdirSync(dir).filter((f) => f.startsWith('clubkey-maal') && !f.endsWith('.test.sql'))

  it.each(files)('%s', (file) => {
    const sql = readFileSync(dir + file, 'utf8').replace(/--.*$/gm, '')
    expect(sql).not.toMatch(/sg_|safegolf|posisjon|latitude|longitude|\blat\b|\blon\b|geolocation/i)
  })

  it('finner filene', () => expect(files.length).toBeGreaterThan(0))
})
