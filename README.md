# Hügelwerk

Ein Aufbauspiel im Browser mit HTML, JavaScript und Canvas, gebaut Abend für Abend.

Zum Spielen `index.html` im Browser öffnen. Es wird nichts installiert.

## Dateien
- `index.html`: die Seite
- `css/style.css`: Aussehen von Leiste, Menü und Anzeigen
- `bilder/`: gemalte Gebäudebilder (PNG mit durchsichtigem Hintergrund)
- `fonts/`: Schrift „Alegreya Sans“ (SIL Open Font License, von Google Fonts)
- `icons/`, `manifest.webmanifest`, `sw.js`: App-Symbol und Offline-Betrieb
- `js/`: der Spielcode, die Übersicht steht oben in `js/daten.js`

## Stand
- Abend 1: Karte mit Dreiecksraster, Höhen, Geländearten, Kamera
- Abend 2: Gebäude bauen und abreißen
- Abend 3: Wegenetz
- Abend 4: Träger (einer pro Weg von Flagge zu Flagge)
- Abend 5: Holzfäller, Förster, Sägewerk, Lager
- Zwischendurch: Baumenü einklappbar, Arbeitsbereiche beim Antippen, Lageranzeige unter der Leiste
- Abend 6: Baustellen mit Material, Bauarbeiter, Hauptlager mit Startvorrat, Fortschrittsbalken
- Abend 7, Teil 1: Felsen auf der Karte und Steinbruch
- Abend 7, Teil 2: Rohstoffe im Berg, Geologe, Bergwerke für Kohle, Eisenerz, Gold und Granit (brauchen Nahrung; Startvorrat im Hauptlager)
- Abend 8, Teil 1: Bauernhof mit Getreidefeldern, Brunnen, Mühle, Bäckerei; Baumenü-Reiter Nahrung
- Abend 8, Teil 2: Fischer, Jäger mit frei laufenden Tieren, Schweinezucht, Metzger, Brauerei; Bergwerke nehmen jede Nahrung (Brot, Fisch, Fleisch); Lageranzeige „Nahrung gesamt“
- Abend 9, Teil 1: Eisenschmelze, Münzprägerei, Schmiede (11 Werkzeugarten, macht das seltenste zuerst), Schlosserei (Waffen); Baumenü-Reiter Metall; Rauch aus dem Schornstein; Abnehmer werden abwechselnd beliefert
- Nachtrag: ein gemeinsamer Warenbestand für alle Lager (abgeholt wird beim nächsten Lager); Waren planen an jeder Flagge die ganze Strecke und weichen Stau über längere Wege aus; Gebäude stoppen nur noch wegen eigener liegengebliebener Waren
- Abend 9, Teil 2: Arbeiter erscheinen nur mit passendem Werkzeug aus dem Lager (Startwerkzeug im Hauptlager); Sprechblase über Gebäuden ohne Arbeiter; Schmiede macht zuerst gesuchtes Werkzeug; beim Abriss kommt das Werkzeug zurück
- Aufgeräumt nach Abend 9: wirtschaft.js aufgeteilt in natur.js, wirtschaft.js und arbeiter.js; Zeichenfunktionen der Dinge auf der Karte in objekte-zeichnen.js; ungenutzte Hilfsfunktionen entfernt (Spiel unverändert)
- Lageranzeige einklappbar (Tipp auf „Lager“); auf dem Handy startet sie zugeklappt und zeigt dann nur Bretter, Steine und Nahrung
- Fischer stehen direkt an der Wasserkante und angeln mit Schnur und Schwimmer ins Wasser; Wild lebt überwiegend im Wald (rund 90 %), 90 statt 60 Tiere
- Jäger jagen mit Pfeil und Bogen: Sie schleichen sich an, bleiben ein Stück vor dem Tier stehen, zielen, schießen, laufen zum erlegten Tier und heben es auf
- Abend 10: Bevölkerung – Bürger wohnen im Lager (30 zu Beginn, alle 20 s ein Neuzugang je Lager, Platz für 50 + 25 je Lagerhaus); jeder Träger, Arbeiter, Bauarbeiter und Geologe ist ein Bürger und läuft selbst vom Lager über die Wege an seinen Platz (Arbeiter tragen ihr Werkzeug auf dem Kopf); beim Abriss gehen sie mit Werkzeug zurück; Lageranzeige mit Reiter „Leute“ (Einwohner, freie Bürger, Berufe, Wege ohne Träger)
- iPhone/Safari: Die ganze Seite zoomt nicht mehr mit (zwei Finger auf Leiste/Menü/Anzeige oder schnelles Doppeltippen auf + und −); gezoomt wird nur die Karte, die obere Leiste bleibt immer sichtbar
- Sicherheitsfrage vor „Neue Karte“ (Ja-Knopf erst nach einer halben Sekunde aktiv); Meldungen und Gebäude-Infos rücken unter die Lageranzeige statt von ihr verdeckt zu werden und bleiben bei langen Texten länger stehen
- Obere Leiste schlanker: nur noch Name und „Neue Karte“ (Geländelegende und Höhenanzeige entfernt) – mehr Platz für die Karte auf dem Handy
- iPhone-App vom Home-Bildschirm: Die Karte reicht jetzt bis ganz nach unten (kein dunkler Balken mehr), Knöpfe sitzen über dem Home-Strich
- Hauptlager steht immer an einer Stelle mit genug Bauplatz ringsum (bis 6 Schritte: mindestens 60 freie Plätze, davon 30 mittelgroße) und Bäumen in der Nähe; unter solchen Stellen die nächste zur Kartenmitte
- Als App auf dem Home-Bildschirm: eigenes Symbol, Vollbild, läuft auch ohne Internet (manifest.webmanifest, sw.js, Schrift im Ordner fonts/); der Spielstand wird automatisch gespeichert (alle 30 s und beim Verlassen) und beim nächsten Öffnen fortgesetzt (js/speichern.js)
- Gemalte Gebäudebilder (Ordner bilder/, Name = Gebäudetyp, Liste SPRITE_TYPES in gebaeude.js); erstes Bild: Hauptlager. Gebäude ohne Bild behalten das einfache Haus; Bauphase, Rauch, Sprechblasen und Antippen funktionieren auch mit Bild
- Gemalte Bilder für alle 29 Gebäude (Rüstkammer nachgereicht); Bilder auf 400 px und 256 Farben verkleinert (je ca. 80 KB), Brunnen und Militär nutzen das Bild statt der gezeichneten Form, Rauch steigt über dem gemalten Schornstein auf; Offline-Speicher auf Version 7
- Abend 11: Verteilung der Waren – Knopf „Verteilung“ oben öffnet ein Fenster (js/verteilung.js). Reiter „Verteilung“: je Ware mit mehreren Abnehmern (Getreide, Wasser, Kohle, Eisen, Nahrung für Bergwerke) ein Regler 0–10 pro Gebäudeart; 0 = bekommt nichts, höher = größerer Vorrat und öfter an der Reihe. Reiter „Transport“: Reihenfolge der Waren mit ▲/▼; liegen an einer Flagge mehrere Waren, tragen die Träger die obere zuerst (alle Werkzeuge als eine Gruppe). Einstellungen bleiben im Browser gespeichert, auch für neue Karten
- Abend 12: Esel und Verkehrsstau (js/esel.js) – jede Sekunde wird gezählt, wie viele Waren an den Flaggen auf jeden Wegabschnitt warten; ab etwa 1,5 im Schnitt steht ein gelbes Warnschild in der Wegmitte. Staut es sich 10 Sekunden lang stark (ab 2,5), wird der Weg zur gepflasterten Hauptstraße und bekommt einen Esel aus dem Lager, der neben dem Träger mitträgt (Waren als Packen auf dem Rücken). Neue Esel kommen aus der Eselzucht (Baumenü „Wege & Lager“, braucht Getreide und Wasser, ein Esel alle 20 s); 2 Esel zu Spielbeginn. Fällt eine Hauptstraße weg, geht ihr Esel zurück ins Lager. Reiter „Leute“ zeigt Esel, Hauptstraßen und Staus
- Abend 13: Militärgebäude und Landesgrenze (js/militaer.js) – eigenes Land (land[]) ist der Umkreis um das Hauptlager (9 Schritte) und um jedes fertige Militärgebäude; nur dort darf gebaut und ein Weg angelegt werden. Die Grenze ist eine blaue Linie mit weißen Strichen. Neuer Baumenü-Reiter „Militär“: Baracke (klein, Umkreis 6, 2 Soldatenplätze), Wachturm (klein, 7, 3), Wachstube (mittel, 8, 5), Festung (mittel, 10, 8), Burg (groß, 12, 12) – Steinbauten mit Zinnen, Türmen und blauer Fahne. Fertigstellen schiebt die Grenze vor, Abriss lässt sie zurückweichen; ein Tipp auf ein Militärgebäude oder das Hauptlager zeigt sein Land blau. Soldaten folgen an Abend 14
- Abend 14: Soldaten und Ränge (js/soldaten.js) – neue Rüstkammer (Reiter „Militär“) macht aus einem freien Bürger und einer Waffe aus der Schlosserei einen Rekruten, der ins Lager läuft (4 Rekruten und 2 Waffen zu Spielbeginn). Fünf Ränge: Rekrut, Gefreiter, Unteroffizier, Hauptmann, General (Farben grau, grün, blau, rot, gold). Militärgebäude füllen ihre Plätze selbst (das leerste zuerst, Ranghöchste zuerst), die Soldaten laufen mit Helm und Speer hin; über dem Gebäude zeigt je Platz ein Punkt in Rangfarbe. Training: Militärgebäude mit Soldaten unter General bekommen Bier, Fleisch und Brot geliefert; je 1 Bier + Fleisch + Brot hebt nach 12 s den rangniedrigsten Soldaten um eine Stufe. Neuer Reiter „Soldaten“ in der Lageranzeige zählt je Rang (im Lager, in Gebäuden, unterwegs), belegte Plätze und Waffen. Beim Abriss gehen die Soldaten ins Lager zurück
- Abend 15, Teil 1: Computergegner „Lilaland“ als selbstständige KI mit denselben Regeln wie du. js/reiche.js: zwei Reiche (1 = du, 2 = Lilaland) mit eigenem Lager, Wegenetz, Trägern, Waren, Arbeitern, Bürgern und Soldaten; withRealm(2, …) tauscht das Reich des Gegners in die gewohnten Variablen, sodass dieselbe Spiellogik (Träger, Baustellen, Bauarbeiter, Werkzeuge, Nahrung, Esel, Soldaten) für beide läuft. Gemeinsam sind Welt und Punkt-Felder (occupied, roadDeg, flagOwner, land). js/gegner.js ist nur der „Kopf“: Er setzt Gebäude nach einer Zielliste (Holz, Stein, Nahrung, Militär, Geologe, Bergbau, Metall, Soldaten), wählt Plätze nach Bäumen, Felsen, Ufer, Ackerland oder Landgewinn, baut den kürzesten Weg ans eigene Netz und setzt auf langen Wegen Flaggen. Er baut Lagerhäuser, wenn die Bürger knapp werden, Steinbrüche/Holzfäller bei Engpässen, Umgehungswege bei Stau, eine Eselzucht für Hauptstraßen, Rodungs-Holzfäller, wenn Wald den Weg versperrt, und reißt erschöpfte Bergwerke und leere Steinbrüche ab. Startplatz etwa 40 Schritte entfernt auf demselben Festland mit Platz zum Wachsen. Lila Grenze, Flaggen und Banner; land[] 0/1/2, wer zuerst fertig ist, behält das Land. Spielstand Version 2 speichert beide Reiche; alte Stände bekommen einen neuen Gegner. Angreifen und Erobern folgt in Teil 2
