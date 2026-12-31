import { describe, expect, test, vi } from 'vitest'
import { Board, COLS, ROWS, chooseMove, createMoveGenerator, solve, findBestMove as solverFindBestMove, setBook, resetTranspositionTables } from '../engines/cf-solver.js'

const range = (n) => [...Array(n).keys()]
const snapshot = (board) => ({
  curLo: board.curLo, curHi: board.curHi,
  maskLo: board.maskLo, maskHi: board.maskHi,
  cntMoves: board.cntMoves,
  currentPlayer: board.currentPlayer,
  cells: range(COLS).flatMap((c) => range(ROWS).map((r) => board.ownerAt(c, r)))
})

const seeded = (value) => () => (value = (1664525 * value + 1013904223) >>> 0) / 4294967296

describe('SOLVER-BOARD', () => {
  test.each([
    ['51525', 4, 1 << 31, 0], // letztes Bit im unteren Wort
    ['551525', 4, 0, 1], // erstes Bit im oberen Wort
    ['71727', 6, 0, 1 << 13]
  ])('einziger sicherer Zug nach %s liefert Spalte und Zugmaske', (moves, col, lo, hi) => {
    const generate = createMoveGenerator()
    const { n, cols, bitsLo, bitsHi } = generate(new Board(moves))
    expect([n, cols[0], bitsLo[0], bitsHi[0]]).toEqual([1, col, lo, hi])
  })

  test('gleiches Bit in beiden Woertern ergibt zwei sichere Zuege', () => {
    const generate = createMoveGenerator()
    const { n, cols } = generate(new Board('3444115737415373671634655677431155'))
    expect(n).toBe(2)
    expect([...cols.slice(0, n)].sort()).toEqual([1, 5])
  })

  test('erkennt jede der 69 Viererlinien einzeln und ihre Blockade', () => {
    let lines = 0
    for (const [dc, dr] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      for (const c of range(COLS)) for (const r of range(ROWS)) {
        if (c + 3 * dc >= COLS || r + 3 * dr < 0 || r + 3 * dr >= ROWS) continue
        // Synthetisches Bitboard: Nur die vier Testfelder bleiben frei.
        const board = new Board()
        board.maskLo = board.maskHi = -1
        for (const i of range(4)) {
          const bit = (c + i * dc) * (ROWS + 1) + r + i * dr
          if (bit < 32) board.maskLo &= ~(1 << bit)
          else board.maskHi &= ~(1 << (bit - 32))
        }
        expect(board.hasOpenLine()).toBe(true)
        const first = c * (ROWS + 1) + r
        if (first < 32) board.maskLo |= 1 << first
        else board.maskHi |= 1 << (first - 32)
        expect(board.hasOpenLine()).toBe(false)
        lines++
      }
    }
    expect(lines).toBe(69)
  })

  test('beidseitige Blockade ergibt Remis ohne Suche bei drei freien Feldern', () => {
    const board = new Board('246254655267722574364533641533611241173')
    expect(board.cntMoves).toBe(39)
    expect(solve(board)).toMatchObject({ solved: true, score: 0, nodes: 0 })
  })

  test.each([
    ['4744236462134233111155374771566655522', false, -1],
    ['7574351513437646536627543374245122671', true, 1]
  ])('einseitige Blockade laesst einen Sieg zu: %s', (moves, current, score) => {
    const board = new Board(moves)
    expect(board.hasOpenLine()).toBe(current)
    expect(board.hasOpenLine(false)).toBe(!current)
    expect(solve(board)).toMatchObject({ solved: true, score })
  })

  test('isWinningMove stimmt mit dem Abzaehlen der Steine ueberein', () => {
    // Unabhaengig vom Bitboard: gleiche Steine in beide Richtungen zaehlen.
    const count = (board, col, row, dc, dr, player) => {
      let n = 0
      while (n < 3) {
        const c = col + (n + 1) * dc
        const r = row + (n + 1) * dr
        if (c < 0 || c >= COLS || r < 0 || r >= ROWS || board.ownerAt(c, r) !== player) break
        n++
      }
      return n
    }
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]]
    const random = seeded(0xbeef)
    const seen = new Set() // je Richtung, Spalte und Zeile des Gewinnsteins
    const wrong = []
    range(600).forEach(() => {
      const board = new Board()
      for (;;) {
        const cols = range(COLS).filter((c) => board.canPlay(c))
        if (!cols.length) return
        const wins = cols.filter((col) => {
          const row = board.heightOf(col)
          const lines = directions.filter(([dc, dr]) => 1 + count(board, col, row, dc, dr, board.currentPlayer) + count(board, col, row, -dc, -dr, board.currentPlayer) >= 4)
          lines.forEach((d) => seen.add(`${d}|${col}|${row}`))
          if (board.isWinningMove(col) !== lines.length > 0) wrong.push(`${board}Spalte ${col + 1}`)
          return lines.length > 0
        })
        // Gewinnzuege auslassen, damit auch volle Bretter geprueft werden.
        const rest = cols.filter((c) => !wins.includes(c))
        if (!rest.length) return
        board.doMove(rest[Math.floor(random() * rest.length)])
      }
    })
    expect(wrong.slice(0, 3)).toEqual([]) // drei Beispiele genuegen zur Fehlersuche
    // Alle moeglichen Gewinnfelder kamen vor: vertikal Zeile 4 bis 6 (21), horizontal alle (42),
    // je Diagonalrichtung die 30 Felder auf Diagonalen mit mindestens vier Feldern.
    expect(seen.size).toBe(21 + 42 + 30 + 30)
  })

  test('stellt nach doMove/undoMove jedes Feld wieder her', () => {
    const board = new Board()
    const before = snapshot(board)
    const moves = [3, 2, 4, 1, 5, 0, 6, 3, 2, 4, 1, 5]

    moves.forEach((col) => board.doMove(col))
    moves.toReversed().forEach((col) => board.undoMove(col))

    expect(snapshot(board)).toEqual(before)
  })

  test('ordnet Steine dem richtigen Spieler zu, auch wenn Spieler 1 beginnt', () => {
    const board = new Board()
    board.init(1)
    expect(board.currentPlayer).toBe(1)
    board.doMove(3) // Spieler 1
    expect(board.currentPlayer).toBe(0)
    board.doMove(3) // Spieler 0
    expect(board.ownerAt(3, 0)).toBe(1)
    expect(board.ownerAt(3, 1)).toBe(0)
    expect(board.ownerAt(3, 2)).toBe(-1)
    expect(board.opponentPlayer()).toBe(0)
  })

  test('meldet volle und leere Spalten statt still zu verfaelschen', () => {
    const board = new Board()
    range(ROWS).forEach(() => board.doMove(0))
    expect(board.canPlay(0)).toBe(false)
    expect(board.getHeightOfCol(0)).toBe(ROWS)
    expect(() => board.doMove(0)).toThrow(/voll/)
    expect(() => board.undoMove(1)).toThrow(/leer/)
  })

  test.each([-1, COLS, 1.5, NaN, undefined])('lehnt die ungueltige Spalte %s ab, ohne das Brett zu veraendern', (col) => {
    const board = new Board('44')
    const before = snapshot(board)
    expect(() => board.doMove(col)).toThrow(/Ungueltige Spalte/)
    expect(snapshot(board)).toEqual(before)
  })

  test.each(['8', '0', '4x4', '48'])('lehnt die ungueltige Zugfolge %s ab', (moves) => {
    expect(() => new Board(moves)).toThrow(/Ungueltige Spalte/)
  })
})

// Voellig unabhaengige Referenz: reines Negamax ueber den ganzen Restbaum, ohne Alpha-Beta,
// ohne Transpositionstabelle, ohne Buch, ohne Drohungsregeln. Nur fuer Stellungen mit
// wenigen freien Feldern bezahlbar - genau dort aber ein scharfer Test der Score-Semantik.
const bruteForce = (board) => {
  if (board.isDraw()) return 0
  const cols = range(COLS).filter((c) => board.canPlay(c))
  if (cols.some((c) => board.isWinningMove(c))) return (COLS * ROWS + 1 - board.cntMoves) >> 1
  return cols.reduce((best, c) => {
    board.doMove(c)
    const score = -bruteForce(board)
    board.undoMove(c)
    return Math.max(best, score)
  }, -Infinity)
}

describe('SOLVER gegen Brute Force', () => {
  test.each([
    ['211376455663355325112113664364524722', 0], // nur vertikale Paare
    ['6763525635134453444361412671365712', -1], // vier Einzelfelder
    ['7172212567451542223676134464437761515', 0], // drei Einzelfelder
    ['5775265212657176476365522624313714333', 2] // ein Einzelfeld
  ])('Paarstrategie sichert mindestens Remis fuer den Verteidiger: %s', (moves, expected) => {
    const board = new Board(moves)
    expect(board.hasOpenLine()).toBe(true)
    expect(board.hasOpenLine(false)).toBe(true)
    expect(board.canDefendByPairing()).toBe(true)
    expect(bruteForce(board) + 0).toBe(expected)
    expect(solve(board)).toMatchObject({ solved: true, score: expected })
  })

  test('eine erreichbare Viererlinie verhindert den Paarbeweis', () => {
    expect(new Board().canDefendByPairing()).toBe(false)
    expect(new Board('112233').canDefendByPairing()).toBe(false)
  })

  test('trifft den exakten Score auf zufaelligen Endspielstellungen', () => {
    setBook(null) // die Referenz kennt kein Buch
    const random = seeded(0xc0ffee)
    let geprueft = 0

    range(25).forEach(() => {
      // 36 Steine lassen sechs freie Felder - fuer die Referenz gerade noch bezahlbar.
      // Sofort gewinnende Zuege werden beim Aufbau gemieden, sonst waere die Stellung
      // schon entschieden und der Vergleich trivial.
      const moves = []
      const board = new Board()
      while (board.cntMoves < 36) {
        const cols = range(COLS).filter((c) => board.canPlay(c) && !board.isWinningMove(c))
        if (!cols.length) return
        const col = cols[Math.floor(random() * cols.length)]
        board.doMove(col)
        moves.push(col)
      }

      const erwartet = bruteForce(board)
      const kopie = new Board()
      moves.forEach((col) => kopie.doMove(col))
      resetTranspositionTables()

      expect(solve(kopie, { maxThinkingTime: 20000 }).score).toBe(erwartet)
      geprueft++
    })

    expect(geprueft).toBeGreaterThan(15)
  }, 120000)
})

// Portiert aus cf-engine-1.test.js, weil es diese Faelle sonst nirgends mehr gaebe.
describe('SOLVER: Abbruch und Tabelle', () => {
  test('bricht bei abgelaufener Zeit ab, ohne das Brett zu veraendern', () => {
    setBook(null)
    resetTranspositionTables()
    const board = new Board('4444') // ohne Buch nicht in Millisekunden loesbar
    const before = snapshot(board)
    const r = solve(board, { maxThinkingTime: 5 })

    expect(r.solved).toBe(false)
    expect(r.score).toBeUndefined()
    expect(r.min).toBeLessThanOrEqual(r.max)
    expect(snapshot(board)).toEqual(before)
  })

  test('liefert mit warmer Tabelle dasselbe Ergebnis, aber billiger', () => {
    setBook(null)
    resetTranspositionTables()
    const opts = { maxThinkingTime: 30000 }
    const kalt = solve(new Board('444444'), opts)
    const warm = solve(new Board('444444'), opts)

    expect(warm.score).toBe(kalt.score)
    expect(warm.nodes).toBeLessThan(kalt.nodes)
  }, 60000)

  test('Spiegelbilder haben denselben Score, auch wenn sie sich die Tabelle teilen', () => {
    // Bis 17 Steine teilen sich Stellung und Spiegelbild einen Eintrag, danach nicht mehr.
    setBook(null)
    resetTranspositionTables()
    const random = seeded(0xfade)
    let geprueft = 0
    for (const stones of [16, 17, 18, 19, 22]) for (const _ of range(6)) {
      const board = new Board()
      const mirror = new Board()
      while (board.cntMoves < stones) {
        const cols = range(COLS).filter((c) => board.canPlay(c) && !board.isWinningMove(c))
        if (!cols.length) break
        const col = cols[Math.floor(random() * cols.length)]
        board.doMove(col)
        mirror.doMove(COLS - 1 - col)
      }
      if (board.cntMoves < stones) continue
      const a = solverFindBestMove(board, { maxThinkingTime: 20000 })
      const b = solverFindBestMove(mirror, { maxThinkingTime: 20000 })
      expect(a.solved && b.solved).toBe(true)
      expect(b.score).toBe(a.score)
      geprueft++
    }
    expect(geprueft).toBeGreaterThan(20)
  }, 60000)

  test('erzwingt den Block gegen eine einzelne Drohung', () => {
    setBook(null)
    resetTranspositionTables()
    // Spieler 1 droht mit Spalte 3; jeder andere Zug verliert sofort.
    const board = new Board('3731713')
    expect(board.isWinningMove(2)).toBe(false) // nicht der eigene Gewinn
    const opts = { maxThinkingTime: 10000 }
    expect(solverFindBestMove(board, opts).bestMove).toBe(2)
  })

  test('zieht bei Zeitablauf einen offenen Zug dem bewiesenen Verlust vor', () => {
    setBook(null)
    resetTranspositionTables()
    // Spalte 4 kommt in der Zugordnung zuerst und verliert (-5), Spalte 3 gewinnt (+4).
    const board = new Board('656111255627271542471671672526')
    const before = snapshot(board)
    expect(solverFindBestMove(board)).toMatchObject({ bestMove: 2, score: 4, solved: true })

    // Kuenstliche Uhr: Die Zeit laeuft genau dann ab, wenn der erste Zug aufgeloest ist.
    resetTranspositionTables()
    let now = 0
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
    try {
      const onBound = ({ min, max }) => { if (min === max) now = 1000 }
      const r = solverFindBestMove(board, { maxThinkingTime: 1000, onBound })
      expect(r).toMatchObject({ bestMove: 2, solved: false })
      expect(r.score).toBeUndefined()
    } finally {
      clock.mockRestore()
    }
    expect(snapshot(board)).toEqual(before)
  })
})

describe('SOLVER: Zugwahl aus bewiesenen Schranken', () => {
  const zug = (col, min, max) => ({ col, min, max })
  const offen = (col) => zug(col, -Infinity, Infinity)

  test.each([
    ['alles aufgeloest: bester Score', [zug(3, -2, -2), zug(2, 5, 5), zug(4, 0, 0)], 2],
    ['Gleichstand: Reihenfolge der Suche', [zug(3, 1, 1), zug(2, 1, 1)], 3],
    ['nur Verluste: laengster Widerstand', [zug(3, -5, -5), zug(2, -1, -1)], 2],
    ['sicheres Remis vor offenem Zug', [offen(3), zug(2, 0, 0)], 2],
    ['bewiesener Gewinn ohne genauen Score vor Remis', [zug(3, 0, 0), zug(2, 1, 7)], 2],
    ['offener Zug vor bewiesenem Verlust', [zug(3, -2, -2), offen(2), offen(4)], 2],
    ['Gewinnchance vor hoechstens Remis', [zug(3, -9, 0), zug(2, -9, 4)], 2],
    ['moegliches Remis vor bewiesenem Verlust', [zug(3, -1, -1), zug(2, -9, 0)], 2],
    ['nichts untersucht: erster Zug', [offen(3), offen(2)], 3]
  ])('%s', (_, candidates, expected) => {
    expect(chooseMove(candidates).col).toBe(expected)
  })
})
