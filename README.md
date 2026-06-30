# Teamresonanz-Simulation

Dieses kleine Web-/Python-Projekt modelliert ein Team mit 10 Personen als dynamisches Resonanzsystem. Jede Person besitzt einen zeitabhaengigen Zustand `x_i(t)`, der als motivationale Ergebniswirkung interpretiert wird. Positive Werte stehen fuer Aktivierung, negative Werte fuer Demotivation oder Gegenresonanz.

## Dateien

- `Daten.ipynb`: erzeugt einen plausiblen Beispieldatensatz fuer 10 Personen und speichert ihn als `team_data.json`.
- `Simulation.ipynb`: laedt `team_data.json`, validiert die Daten, simuliert das Modell mit `scipy.integrate.solve_ivp` und speichert `simulation_results.json`.
- `team_data.json`: Beispieldatensatz mit Personenparametern, gerichteter Kopplungsmatrix `K` und Impulsereignissen.
- `simulation_results.json`: vorberechnete Beispielsimulation inklusive Zeitachsen, Zustaenden und Kennzahlen.
- `index.html`, `app.js`, `style.css`: interaktives Frontend mit Plotly und D3 inklusive Browser-Simulation per Runge-Kutta 4.

## Modell

Fuer jede Person `i` gilt:

`m_i * x_i'' + d_i * x_i' + omega_i^2 * x_i = sum_j k_ij * I_j(t)`

Umgeschrieben als System erster Ordnung:

- `x_i' = v_i`
- `v_i' = ( -d_i * v_i - omega_i^2 * x_i + sum_j k_ij * I_j(t) ) / m_i`

Die Kopplungsmatrix ist gerichtet. In Python gilt:

`social_force = K @ I`

Damit ist `K[i,j]` die Wirkung von Sender `j` auf Empfaenger `i`. Die Diagonale muss `0` sein.

## Parameterintervalle

- `m_i in [0.5, 3.0]`: soziale Traegheit. Hohe Werte bedeuten traegere Zustandsaenderung.
- `d_i in [0.0, 2.0]`: Daempfung. Hohe Werte federn Impulse staerker ab.
- `omega_i in [0.2, 2.5]`: Rueckstellneigung oder Eigenfrequenz.
- `x_i(0) in [-1.0, 1.0]`: Anfangszustand der motivationalen Ergebniswirkung.
- `x_i'(0) = 0`: keine Anfangsdynamik.
- `k_ij in [-1.0, 1.0]`: gerichtete Resonanzkopplung, positiv, negativ oder null.
- `I_j(t) in [-1.0, 1.0]`, bei starken Ereignissen bis `[-2.0, 2.0]`.

## Installation

```bash
pip install numpy pandas scipy matplotlib plotly jupyter
```

## Ausfuehrung

1. `Daten.ipynb` ausfuehren.
2. `Simulation.ipynb` ausfuehren.
3. Lokalen Server im Projektordner starten:

```bash
python -m http.server
```

4. `index.html` im Browser oeffnen, zum Beispiel ueber `http://localhost:8000/teamresonanz/`.

## Frontend: Impuls setzen

Im Bereich `Impuls setzen` kann direkt im Browser ein neuer Impuls definiert werden:

- `Sender-Person`: welche Person den Impuls aussendet.
- `Impulsstaerke A`: positiv fuer aktivierende Resonanz, negativ fuer Gegenresonanz oder Blockade.
- `Impulszeitpunkt t_0`: Zeitpunkt des Impulses im Intervall `0..60`.
- `Impulsbreite sigma`: Breite des Gauß- oder Rechteckimpulses.
- `Impulsform`: `gaussian` oder `rectangular`.
- `Label`: freie Beschreibung fuer den Impuls.

Danach:

1. `Impuls hinzufuegen` fuegt den Impuls zur Liste hinzu.
2. `Simulation starten` berechnet das System direkt in JavaScript neu.
3. `Impulse zuruecksetzen` entfernt alle aktiven Impulse.
4. `Beispielimpulse laden` stellt die Beispielereignisse aus `team_data.json` wieder her.

Mehrere Impulse derselben Person werden addiert.

## Dynamik im Frontend

Die Ausbreitung der Impulse laeuft im Browser ueber:

`social_force(t) = K @ I(t)`

Dabei ist `I(t)` der Vektor aller aktuell gesendeten Impulse, und `K[i,j]` beschreibt die statische Wirkung von Sender `j` auf Empfaenger `i`.

Positive Resonanz bedeutet:

- ein positiver Impuls wirkt ueber positive Kopplungen konstruktiv weiter
- ein negativer Impuls kann ueber negative Kopplungen ebenfalls positive Reaktionen erzeugen

Gegenresonanz bedeutet:

- negative Kopplungen kehren die Wirkungsrichtung eines Impulses um
- so kann ein positiver Impuls bei einzelnen Personen demotivierende oder blockierende Resultate ausloesen

## Statische und dynamische Netzwerkebene

Das Netzwerk im Frontend unterscheidet zwei Ebenen:

- `Statische Kopplung`: die Grundstruktur der Beziehung durch `K[i,j]`.
- `Dynamische Kantenaktivierung`: die aktuelle Ausbreitung zum Zeitpunkt `t` durch `K[i,j] * I_j(t)`.

Dadurch bleibt sichtbar:

- welche Beziehungen grundsaetzlich stark sind
- welche Kanten im aktuellen Moment tatsaechlich aktiv Impulse transportieren
- welche Personen aktuell positiv, negativ oder neutral aktiviert sind

## JSON-Datenformat

`team_data.json` erwartet:

```json
{
  "persons": ["P1", "P2"],
  "parameters": [
    {"name": "P1", "m": 1.1, "d": 0.35, "omega": 0.55, "x0": 0.25, "v0": 0.0}
  ],
  "K": [[0.0, 0.18], [0.22, 0.0]],
  "events": [
    {
      "sender": "P1",
      "time": 10.0,
      "amplitude": 1.45,
      "width": 2.2,
      "type": "gaussian",
      "label": "P1 motiviert das Team"
    }
  ]
}
```

`simulation_results.json` enthaelt:

- `persons`
- `parameters`
- `K`
- `events`
- `time`
- `x`
- `v`
- `outgoing_abs`
- `incoming_abs`
- `outgoing_net`
- `incoming_net`

## Frontend-Hinweis

Der Uploadbereich im Frontend kann lokale Dateien im Format von `team_data.json` laden. Danach koennen direkt im Browser neue Impulse gesetzt und simuliert werden. Die Python-Notebooks bleiben weiterhin nuetzlich fuer Datengenerierung, Dokumentation und weitergehende Analyse.

## Sozialpaedagogische Gruppenoptimierung

Die Gruppenoptimierung im Frontend beruecksichtigt nicht nur individuelle Ergebniswerte, sondern direkt die Kopplungsmatrix `K`. Damit fliesst ein, wie Personen innerhalb einer Gruppe aufeinander wirken.

Verfuegbare Modi:

- `Gemittelte Balance`: mittelt die Gewichtungen aus Produktivitaet, paedagogischer Balance und Binnenresonanz. Dieser Modus ist als alltagstauglicher Kompromiss gedacht, wenn die Gruppen zugleich passend, produktiv und angenehm sein sollen.
- `Produktivitaet`: gewichtet die durchschnittliche Ergebniswirkung staerker und bestraft Gegenresonanz moderat.
- `Paedagogische Balance`: priorisiert Schutz einzelner Personen, geringe Gegenresonanz und ausgeglichenere Gruppen.
- `Binnenresonanz`: priorisiert starke positive Resonanz innerhalb der Gruppe und bestraft negative Binnenkopplungen besonders deutlich.

Verwendete Kennzahlen:

- durchschnittliche Ergebniswirkung aus den individuellen Integralen `∫x_i(t)dt`
- positive Binnenresonanz `B_+(G)` aus positiven `K[i,j]` innerhalb der Gruppe
- Gegenresonanz `B_-(G)` aus negativen `K[i,j]` innerhalb der Gruppe
- negative Einzelwirkungen als Schutzindikator
- Ungleichheit innerhalb der Gruppe als Varianz der individuellen Ergebniswirkungen
- Gruppengroessen-Balance ueber eine Partitionstrafe

Warum `K` direkt wichtig ist:

- `K[i,j]` beschreibt die Wirkung von Sender `j` auf Empfaenger `i`
- dadurch kann eine Gruppe produktiv wirken, obwohl einzelne Personenwerte allein das nicht zeigen wuerden
- gleichzeitig lassen sich Gruppen mit hoher Gegenresonanz oder mit starker Abhaengigkeit von einer einzelnen Person frueh erkennen

Warum Gegenresonanz und negative Einzelwirkungen bestraft werden:

- hohe negative Binnenkopplungen deuten auf konflikt- oder blockadetraechtige Konstellationen hin
- negative individuelle Ergebniswirkungen zeigen, dass einzelne Personen in einer Gruppe modellhaft zurueckgelassen werden koennten
- hohe Ungleichheit weist darauf hin, dass wenige Personen die Gruppenwirkung tragen, waehrend andere wenig profitieren

Zusaetzlich wird pro Gruppe ein bester interner Impulsgeber bestimmt. Das ist die Person, deren Impuls innerhalb der Gruppe laut `K` am staerksten positiv wirken kann, bei moeglichst geringer negativer Reichweite.

Die Ausgabe ist eine Reflexionshilfe und keine objektive Wahrheit. Die Optimierung ist heuristisch, datenbasiert und sozialpaedagogisch interpretierbar, ersetzt aber keine fachliche Entscheidung vor Ort.

## Einordnung

Das Modell ist heuristisch und explorativ. Es ist kein validiertes psychometrisches Instrument und sollte nicht als diagnostisches Verfahren verstanden werden.
