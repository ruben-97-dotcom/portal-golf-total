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

  // Appen: bonusen kjenner kontoen, og skal derfor aldri kjenne delingen eller hvor telefonen er.
  const app = [
    ...readdirSync('components/bonus').map((f) => 'components/bonus/' + f),
    'lib/domain/bonus.ts',
    'lib/services/real/syntriqBonus.ts',
    'lib/hooks/useSeenBonus.ts',
  ]
  it.each(app)('%s', (file) => {
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(code).not.toMatch(/roundKey|useSharing|safegolf|anonymousPosition|sg_app|sg_player|geolocation|latitude|usePosition|playedCourses/i)
  })
  it('skanneren sender aldri bildet, bare koden', () => {
    const code = readFileSync('components/bonus/CheckInScanner.tsx', 'utf8')
    expect(code).not.toMatch(/fetch\(|toDataURL|toBlob|MediaRecorder|localStorage/)
  })
})
