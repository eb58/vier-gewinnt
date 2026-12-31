# Vier Gewinnt Pro

Eine browserbasierte Vier-Gewinnt-Variante mit polierter Oberfläche, starker KI und klassischer 7x6-Spielmechanik.

## Direkt spielen

Das Spiel läuft über GitHub Pages:

https://eb58.github.io/vier-gewinnt/

## Features

- Spiel gegen eine KI mit mehreren Schwierigkeitsstufen
- Direkter Klick auf eine Brettspalte zum Setzen eines Steins
- Tipp-Funktion für den nächsten Zug
- Zug zurücknehmen
- KI kann optional beginnen
- Punkteanzeige, Zugzähler und Engine-Statistiken
- KI-Suche in einem Web Worker, damit die Oberfläche auch bei langer Bedenkzeit bedienbar bleibt
- Responsive Oberfläche ohne Build-Schritt

## Starten

Das Spiel ist eine statische Web-App. Ein direkter Doppelklick auf `index.html`
funktioniert nicht, weil `app.js` als ES-Modul geladen wird – es braucht `http://`.
Ein beliebiger lokaler Static-Server reicht:

- **VS Code:** Rechtsklick auf `index.html` -> „Open with Live Server“
- **Node:** `npx serve -l 4173`

Danach im Browser öffnen (Port ggf. anpassen):

```text
http://127.0.0.1:4173
```

## Tests

Abhängigkeiten installieren und die Engine-Tests ausführen:

```bash
npm install
npm test
```

Für die Entwicklung können die Tests im Watch-Modus laufen:

```bash
npm run test:watch
```

Die Playwright-Regressionstests laufen headless in einer lokalen Chrome-Installation
und prüfen die Oberfläche in Desktop- und Mobilgröße:

```bash
npm run test:ui
```

Alle Unit- und UI-Tests gemeinsam:

```bash
npm run test:all
```

Zum visuellen Nachvollziehen kann Chrome sichtbar gestartet werden:

```bash
npm run test:ui:headed
```

`npm install` aktiviert außerdem den versionierten Pre-Commit-Hook. Vor jedem
Commit führt er `npm run test:all` aus und bricht den Commit ab, falls ein Unit-
oder UI-Test fehlschlägt.

### Vollständiger Solver-Benchmark

`npm run benchmark` prüft die exakten Scores aller 6.000 Stellungen aus den
sechs Testdateien mit `data/book-8.bin`. Der separate Lauf verwendet standardmäßig
120 Sekunden pro Stellung und bis zu acht parallele Worker. Für einen kurzen
Durchlauf mit einer Sekunde und acht Workern eignet sich `npm run benchmark -- 1000 8`.

Die Tabelle zeigt Treffer, Abweichungen, Zeitüberschreitungen, mittlere Rechenzeit
und gesamte Knotenzahl je Datei. Die CSV-Datei `test-results/benchmark.csv`
enthält jede Stellung mit Soll- und Istwert. Bei einem Timeout bleibt der Istwert
leer. Abweichungen und Timeouts führen zum Exitcode 1. Jeder Worker nutzt pro
Testdatei einen eigenen Cache, daher können Knotenzahlen zwischen Läufen variieren.

### Vergleich mit dem Solver von Pascal Pons

Die sechs Testdateien stammen aus dem Tutorial von Pascal Pons, dessen C++-Solver
das Vorbild für diese Engine ist. Die Tabelle stellt seine
[veröffentlichten Werte](http://blog.gamesolver.org/solving-connect-four/12-lower-bound-transposition-table/)
(Teil 12, „strong solver“) den eigenen gegenüber: jeweils ohne Eröffnungsbuch,
mit exaktem Score und im Mittel je Stellung.

| Testdatei | Zeit Pons (C++) | Zeit hier (JavaScript) | Knoten Pons | Knoten hier |
| --- | ---: | ---: | ---: | ---: |
| `Test_L3_R1` (Endspiel, leicht) | 0,005 ms | 0,044 ms | 51 | 40 |
| `Test_L2_R1` (Mittelspiel, leicht) | 0,037 ms | 0,124 ms | 450 | 404 |
| `Test_L1_R1` (Eröffnung, leicht) | 0,25 ms | 0,47 ms | 3.298 | 2.644 |
| `Test_L2_R2` (Mittelspiel, mittel) | 3,2 ms | 5,3 ms | 39.900 | 33.845 |
| `Test_L1_R2` (Eröffnung, mittel) | 97 ms | 144 ms¹ | 1,20 Mio. | 1,00 Mio.¹ |
| `Test_L1_R3` (Eröffnung, schwer) | 5,5 s | 6,3 s² | 65,9 Mio. | 36,1 Mio.² |

¹ Stichprobe von 125 Stellungen. ² Stichprobe von 40 Stellungen; die Zeiten streuen
hier stark, der Wert ist nur ein grober Anhaltspunkt.

Die Zeiten sind nicht direkt vergleichbar, weil sie von verschiedenen Rechnern
stammen: Die eigenen wurden im Dezember 2026 mit Node.js 24 auf einem AMD Ryzen 7
9700X gemessen, der Rechner von Pons ist nicht bekannt. Auf gleicher Hardware dürfte
der Abstand größer sein. Unabhängig vom Rechner ist die Knotenzahl. Sie ist hier
kleiner, weil die Suche zusätzlich Spiegelbilder, blockierte Viererlinien und eine
Paarstrategie nutzt. Pro Sekunde schafft der C++-Solver mit 12 bis 13 Mio. Knoten
etwa doppelt so viele: Er rechnet direkt mit 64 Bit, JavaScript mit zwei
32-Bit-Hälften.

## Stellung analysieren

Eine Stellung lässt sich auch direkt in der Konsole untersuchen. Die Argumente
sind Zugfolge, maximale Bedenkzeit in Millisekunden (Standard: 10000) und
optional die Buchdatei (Standard: `data/book-8.bin`):

```bash
npm run analyze -- 14141 1000
```

Die Zugfolge verwendet die Spaltennummern `1` bis `7`, andere Zeichen und volle
Spalten führen zu einer Fehlermeldung. In der Ausgabe zählt `bestMove` die Spalten
ab `0`. `score` gilt aus Sicht des Spielers am Zug: positiv heißt Gewinn, `0` Remis,
negativ Verlust.

## Steuerung

- Maus: auf eine Spalte im Brett klicken
- Tastatur: `1` bis `7` für die Spalten
- `N`: neue Runde
- `Tipp`: KI-Vorschlag anzeigen
- `Zurück`: letzten Zug zurücknehmen

## KI-Stufen

| Stufe | Maximale Bedenkzeit | Fehlerrate |
| --- | ---: | ---: |
| Locker | 0,7 s | 50 % |
| Club | 1,6 s | 25 % |
| Profi | 3,2 s | 5 % |
| Meister | 9 s | 0 % |

Die Fehlerrate gibt an, wie oft die KI absichtlich einen anderen als den besten
bekannten Zug spielt. Einen sofortigen Gewinn nimmt sie immer mit, und sie wählt
dabei nur Züge, nach denen der Gegner nicht sofort gewinnen kann. Reicht die
Bedenkzeit nicht für alle Züge, zieht sie einen noch offenen Zug einem bewiesenen
Verlust vor. Die Tipp-Funktion macht keine absichtlichen Fehler und rechnet
höchstens 2,6 s.

Die produktive Engine unter `engines/cf-solver.js` ist ein vollständiger Solver nach dem Vorbild von Pascal Pons: 49-Bit-Bitboard, exakter Score `(43 − Steine) / 2`, Zugordnung nach erzeugten Drohungen, Spiegelsymmetrie und Null-Fenster-Suche über den Score. Mit dem Eröffnungsbuch in `data/book-8.bin` (77.179 Stellungen mit acht Steinen) ist Vier Gewinnt vollständig gelöst: das leere Brett ergibt Score 1, der Anziehende gewinnt mit dem 41. Stein.

## Projektstruktur

```text
.
├── index.html      # App-Struktur
├── styles.css      # Oberfläche und Layout
├── app.js          # UI-Logik und Engine-Anbindung
├── engine-worker-client.js # Abbruch und Lebenszyklus der Worker-Suchen
├── engine-worker.js # Web Worker für KI-Suche
├── engines/
│   ├── cf-solver.js # Solver mit Bitboard, Symmetrie und Buchanbindung
│   └── cf-book.js   # Eröffnungsbuch: Ablage, Nachschlagen, Serialisierung
├── favicon.svg     # App-Icon
├── run.js          # CLI zur Analyse einer Stellung
├── playwright.config.js # Headless-UI-Testkonfiguration
├── tests/          # Engine-, Worker- und UI-Tests
├── tools/          # Buchgenerator, Benchmark und Hilfsskripte
├── data/           # Teststellungen und Eröffnungsbuch
└── README.md
```

## Nächste Ideen

- Zeitkontrolle innerhalb der Suche verbessern
- Bewertungsfunktion für nicht-terminale Stellungen ergänzen
