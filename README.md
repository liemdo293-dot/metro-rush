# METRO RUSH 🚇

Farbenfroher 3D-Endless-Runner als installierbare Progressive Web App.
Eigene Charaktere, eigene Welt, eigene Sounds – alles prozedural erzeugt, keine fremden Assets.

## Starten

```bash
npm install
npm run dev       # Entwicklungsserver (http://localhost:5173)
npm test          # Fairness-Bot + Mechanik-Tests
npm run build     # Produktions-Build nach dist/ (inkl. Service Worker)
npm run preview   # Build lokal ansehen (PWA/Offline testbar)
```

`dist/` ist komplett statisch und läuft unter jedem Pfad (z. B. GitHub Pages).

## Steuerung

| Aktion | Tastatur | Touch |
|---|---|---|
| Spur wechseln | ← → / A D | links/rechts wischen |
| Springen | ↑ / W / Leertaste | nach oben wischen |
| Rollen (in der Luft: schnell landen) | ↓ / S | nach unten wischen |
| Hoverboard | E / Shift | Doppeltipp oder 🛹-Button |
| Pause | Esc / P | ❚❚-Button |

## Features

- 3 Spuren, Springen, Rollen, Rampen und begehbare Zugdächer
- Hindernisse: Hürden, Schilder zum Unterrollen, Baustellen, stehende, langsame und schnelle Züge
- **Faire Generierung:** Es gibt immer einen lösbaren Pfad. Ein Test-Bot läuft dafür 8 × 25 km bei Maximaltempo.
- Power-ups: Magnet, Jetpack, 2x-Punkte, Super-Sneaker, Schutzschild (inklusive Upgrades)
- Hoverboard (30 s Crashschutz), Mega-Start
- 7 Charaktere, 4 Hoverboards, 4 Laufspuren, Shop mit 5 Kategorien
- Missions-Sets mit dauerhaftem Multiplikator, Tages-Challenge, 7-Tage-Login-Belohnungen
- Abschnitte: Stadt, Bahnhof, Tunnel und Brücke
- Sound und Musik werden zur Laufzeit synthetisiert, das Spiel bleibt absturzsicher auch ohne Audio
- PWA: installierbar, offlinefähig, Hoch- und Querformat
- Auto-Grafikqualität (Hoch/Mittel/Niedrig), Object Pooling, gemergte Geometrien, Instancing
- Versionierter Spielstand mit Migration, Validierung und automatischem Backup

## Architektur

```
src/
  config/          Spielwerte, Inhalte (Charaktere, Shop, Missionen)
  engine/
    logic/         reine Spiellogik ohne Three.js (Generator, Physik, Kollision) → headless testbar
    render/        Three.js-Darstellung (Welt, Figuren, Hindernisse, Partikel)
    input/         Tastatur + Gesten
    GameEngine.ts  verbindet Logik, Rendering, Kamera, Qualität
  services/        Audio (Howler), Speicherung, Engine-Bridge, PWA-Installation
  store/           Zustand: Profil (persistiert) + UI-Zustand
  components/      React-UI: Menüs, HUD, Shop …
tests/             Vitest: Fairness-Bot und Mechaniken
```

React wird nur alle 100 ms über HUD-Daten informiert, nie im Frame-Takt.

## Online spielen (GitHub Pages)

Jeder Push auf `main` testet, baut und veröffentlicht das Spiel automatisch (`.github/workflows/deploy.yml`).
Einmalig nötig: im Repository unter **Settings → Pages → Source** „GitHub Actions“ wählen.
Danach läuft das Spiel unter `https://liemdo293-dot.github.io/metro-rush/` und lässt sich über das Installieren-Symbol in der Adressleiste als App installieren.
