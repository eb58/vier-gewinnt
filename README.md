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
- KI-Suche in einem Web Worker, damit die Oberfläche bei hohen Suchtiefen bedienbar bleibt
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

## Stellung analysieren

Eine Stellung lässt sich auch direkt in der Konsole untersuchen. Die Argumente
sind Zugfolge, maximale Suchtiefe und maximale Denkzeit in Millisekunden:

```bash
npm run analyze -- 14141 6 1000
```

Die Zugfolge verwendet die Spaltennummern `1` bis `7`.

## Steuerung

- Maus: auf eine Spalte im Brett klicken
- Tastatur: `1` bis `7` für die Spalten
- `N`: neue Runde
- `Tipp`: KI-Vorschlag anzeigen
- `Zurück`: letzten Zug zurücknehmen

## KI-Stufen

| Stufe | Maximale Suchtiefe |
| --- | ---: |
| Locker | 8 |
| Club | 13 |
| Profi | 18 |
| Meister | 23 |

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
├── data/           # Teststellungen
└── README.md
```

## Nächste Ideen

- Zeitkontrolle innerhalb der Suche verbessern
- Bewertungsfunktion für nicht-terminale Stellungen ergänzen
