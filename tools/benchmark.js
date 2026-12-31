import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Board, solve, setBook, resetTranspositionTables } from '../engines/cf-solver.js'
import { deserializeBook } from '../engines/cf-book.js'

const data = name => readFileSync(new URL('../data/' + name, import.meta.url))
const load = () => deserializeBook(data('book-8.bin'))
const sets = ['L3_R1', 'L2_R1', 'L1_R1', 'L2_R2', 'L1_R2', 'L1_R3']

if (!isMainThread) {
  setBook(load())
  let previous
  parentPort.on('message', ({ set, input, expected, line }) => {
    if (previous !== set) resetTranspositionTables()
    previous = set
    const board = new Board(input)
    const start = performance.now()
    const { solved, score, nodes } = solve(board, { maxThinkingTime: workerData })
    const ms = performance.now() - start
    const status = !solved ? 'Timeout' : score === expected ? 'OK' : 'Fehler'
    parentPort.postMessage({ set, line, input, expected, score: score ?? '', status, ms, nodes })
  })
} else {
  const limit = Number(process.argv[2] ?? 120000)
  const count = Number(process.argv[3] ?? Math.min(8, availableParallelism()))
  if (![limit, count].every(n => Number.isSafeInteger(n) && n > 0) || count > 64)
    throw Error('Aufruf: npm run benchmark -- [Millisekunden] [Threads 1-64]')
  const book = load()
  console.log('Buch:', book.count, 'Stellungen, Tiefe', book.ply, '|', count, 'Threads |', limit, 'ms/Stellung')
  const jobs = sets.flatMap(id => {
    const set = 'Test_' + id
    const rows = data(set).toString().trimEnd().split(/\r?\n/)
    if (rows.length !== 1000) throw Error(set + ': 1000 Zeilen erwartet')
    return rows.map((row, i) => {
      const match = /^([1-7]+)\s+(-?\d+)\s*$/.exec(row)
      if (!match) throw Error(set + ' Zeile ' + (i + 1))
      return { set, line: i + 1, input: match[1], expected: Number(match[2]) }
    })
  })
  const results = []
  const start = performance.now()
  let next = 0
  await Promise.all(Array.from({ length: count }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: limit })
    const send = () => {
      if (next < jobs.length) worker.postMessage(jobs[next++])
      else worker.terminate().then(resolve, reject)
    }
    worker.on('error', reject)
    worker.on('message', row => {
      results.push(row)
      if (results.length % 250 === 0) console.log(results.length, '/', jobs.length, row.set)
      send()
    })
    send()
  })))
  const elapsed = (performance.now() - start) / 1000
  results.sort((a,b) => a.set.localeCompare(b.set) || a.line - b.line)
  const summary = [...sets.map(id => 'Test_' + id), 'Gesamt'].map(set => {
    const rows = results.filter(r => set === 'Gesamt' || r.set === set)
    const sum = key => rows.reduce((s,r) => s + r[key], 0)
    const total = status => rows.filter(r => r.status === status).length
    return { set, OK: total('OK'), Fehler: total('Fehler'), Timeout: total('Timeout'),
      'ms/Stellung': +(sum('ms') / rows.length).toFixed(3), Knoten: sum('nodes') }
  })
  console.table(summary)
  mkdirSync('test-results', { recursive: true })
  const csv = [Object.keys(results[0]), ...results.map(Object.values)].map(row => row.join(',')).join('\n')
  writeFileSync('test-results/benchmark.csv', csv + '\n')
  console.log(elapsed.toFixed(2), 's | test-results/benchmark.csv')
  if (summary.at(-1).OK !== jobs.length) process.exitCode = 1
}
