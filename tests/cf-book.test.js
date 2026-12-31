import { afterEach, describe, expect, test, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import { Board, canonicalKeyOf, findBestMove, solve, setBook, resetTranspositionTables } from '../engines/cf-solver.js'
import { deserializeBook, lookupBook } from '../engines/cf-book.js'

const bookPath = path.join(process.cwd(), 'data', 'book-8.bin')
const hasBook = fs.existsSync(bookPath)

test('kanonischer Schluessel stimmt auch an der 32-Bit-Grenze mit dem gespiegelten Brett ueberein', () => {
  const left = new Board()
  const right = new Board()
  // Der Summand bottom ist symmetrisch. Fuer die Wahl der kleineren
  // Orientierung genuegt daher current + mask, als exakte 49-Bit-Zahl.
  const value = b => (b.curHi + b.maskHi) * 2 ** 32 + (b.curLo >>> 0) + (b.maskLo >>> 0)
  for (const move of '246254655267722574364533641533611241173') {
    left.doMove(Number(move) - 1)
    right.doMove(7 - Number(move))
    const a = canonicalKeyOf(left)
    const b = canonicalKeyOf(right)
    expect([a.lo, a.hi]).toEqual([b.lo, b.hi])
    expect(a.mirrored).toBe(value(left) > value(right))
    expect(b.mirrored).toBe(value(right) > value(left))
  }
})

// Ohne gebautes Buch wird uebersprungen, damit die Suite auch vor dem ersten Lauf gruen ist.
describe.skipIf(!hasBook)('EROEFFNUNGSBUCH', () => {
  const book = hasBook ? deserializeBook(fs.readFileSync(bookPath)) : null

  test('hat die erwartete Form', () => {
    expect(book.ply).toBe(8)
    expect(book.count).toBeGreaterThan(0)
    // Fuellgrad hoechstens 50 Prozent, sonst entartet die lineare Sondierung
    expect(book.count * 2).toBeLessThanOrEqual(book.mask + 1)
  })

  test('Stellung und Spiegelbild treffen denselben Eintrag im Acht-Stein-Buch', () => {
    const links = new Board('13234664')
    const rechts = new Board('75654224')
    const a = canonicalKeyOf(links)
    const b = canonicalKeyOf(rechts)
    expect(a.lo).toBe(b.lo)
    expect(a.hi).toBe(b.hi)
    expect(lookupBook(book, a.lo, a.hi)).toBe(-3)
    expect(lookupBook(book, b.lo, b.hi)).toBe(-3)
  })

  // Der eigentliche Test: das Buch darf das Ergebnis nicht veraendern, nur beschleunigen.
  // Nur Stellungen mit weniger als acht Steinen profitieren - tiefere erreichen ply 8 nie.
  test('liefert mit Buch denselben Score wie ohne', () => {
    const fen = '444444'

    setBook(null)
    resetTranspositionTables()
    const ohne = solve(new Board(fen), { maxThinkingTime: 120000 })

    setBook(book)
    resetTranspositionTables()
    const mit = solve(new Board(fen), { maxThinkingTime: 120000 })
    setBook(null)

    expect(ohne.solved).toBe(true)
    expect(mit.solved).toBe(true)
    expect(mit.score).toBe(ohne.score)
    expect(mit.nodes).toBeLessThan(ohne.nodes)
    console.log(`  ${fen}: ohne Buch ${ohne.nodes.toLocaleString('de-DE')} Knoten / ${ohne.elapsedTime}s, mit Buch ${mit.nodes.toLocaleString('de-DE')} / ${mit.elapsedTime}s`)
  }, 300000)
  describe('Zugwahl bei genau acht Steinen', () => {
    afterEach(() => setBook(null))

    // Spalte (ab 0) und Score stammen aus dem exakten Loesen jedes einzelnen Zugs.
    test.each([
      ['21355536', 4, 13], // zweiter Zug der Suchordnung
      ['33543136', 3, 7], // erster Zug, ein zweiter ist gleich gut
      ['55542516', 1, 0], // Remis, drei Zuege scheiden vorher aus
      ['54131311', 2, -2], // jeder Zug verliert, gesucht ist der laengste Widerstand
      ['51141174', 4, -6]
    ])('%s: findet den Zug, der den Buchwert erreicht', (fen, bestMove, score) => {
      setBook(book)
      resetTranspositionTables()
      expect(findBestMove(new Board(fen))).toMatchObject({ bestMove, score, solved: true })
    })

    test.each([['62231566', 3, 0], ['35216565', 4, -3]])('%s: ein einziger sicherer Zug braucht keine Suche', (fen, bestMove, score) => {
      setBook(book)
      expect(findBestMove(new Board(fen))).toMatchObject({ bestMove, score, solved: true, candidates: 1, nodes: 0 })
    })

    test('spielt bei Zeitablauf keinen Zug, der den Buchwert schon verfehlt hat', () => {
      setBook(book)
      resetTranspositionTables()
      // Spalte 4 kommt zuerst und scheidet aus (-5 statt -2). Genau dann laeuft die Zeit ab.
      let now = 0
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
      try {
        const r = findBestMove(new Board('54131311'), { maxThinkingTime: 1000, onBound: () => { now = 1000 } })
        expect(r).toMatchObject({ bestMove: 2, solved: false })
        expect(r.score).toBeUndefined()
      } finally {
        clock.mockRestore()
      }
    })

    test('ohne Buch kommt derselbe Score heraus, aber mit mehr Knoten', () => {
      const run = (b) => {
        setBook(b)
        resetTranspositionTables()
        return findBestMove(new Board('33543136'))
      }
      const mit = run(book)
      const ohne = run(null)
      expect(ohne).toMatchObject({ bestMove: mit.bestMove, score: mit.score, solved: true })
      expect(mit.nodes).toBeLessThan(ohne.nodes)
    })
  })
})
