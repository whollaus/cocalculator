# CoCalculator

[English](../README.md) · **Deutsch**

**Der Notizblock, der mitrechnet.** Mit CoCalculator verbindest du Formeln, Tabellen, Diagramme und Notizen auf einem Blatt in Nextcloud 35. Speichere eine Kalkulation als Vorlage mit Eingabefeldern oder teile den fertigen Rechner mit deinem Team.

Wie das funktioniert, zeigt das Angebot für eine Website. Du legst den Stundensatz einmal fest. Änderst du ihn, siehst du sofort die neuen Kosten für Design, Entwicklung und Tests. Auch Anzahlung und Restbetrag passen sich an. Direkt daneben steht, was im Preis enthalten ist, etwa zwei Korrekturrunden.

![Projektangebot mit einstellbarem Stundensatz, Kostenübersicht und Checkliste](../screenshots/estimate.jpg)

[Reisebudget mit Diagrammen](../screenshots/charts.jpg) · [Blattübersicht](../screenshots/sheets.jpg) · [Mobilansicht](../screenshots/mobile.jpg)

## Was du mit einem Rechenblatt machen kannst

- **Mit Werten weiterrechnen.** Gib etwa deinem Stundensatz einen Namen und verwende ihn in mehreren Formeln. Berechne Prozentanteile, rechne Einheiten und Währungen um oder zähle die Arbeitstage zwischen zwei Terminen.
- **Notizen ordnen.** Teile dein Blatt in Bereiche ein. Mit Überschriften und einem Inhaltsverzeichnis findest du längere Abschnitte wieder. Eine Annahme kannst du direkt an der betreffenden Zahl erläutern.
- **Tabellen und Diagramme erstellen.** Erfasse Ausgaben in einer Tabelle und summiere die einzelnen Spalten. Ein Diagramm zeigt, welche Kategorie am meisten kostet oder wie groß ihr Anteil am Gesamtbetrag ist.
- **Zeit und Fortschritt erfassen.** Miss Arbeitszeiten mit einem Timer, zähle erledigte Aufgaben oder halte Mengen in einem Tracker fest. Die erfassten Werte kannst du in Formeln verwenden oder als Fortschrittsbalken anzeigen.
- **Eigene Vorlagen anlegen.** Speichere wiederkehrende Rechnungen als Vorlage mit beschrifteten Eingabefeldern. Beim nächsten Angebot fügst du die Vorlage ein und trägst die neuen Werte ein.

Weitere Beispiele und alle Blattelemente findest du in der [Funktionsübersicht](features.de.md).

## Ein Rechenblatt ausprobieren

Wähle **Einstellungen → Beispielblätter → Beispielblätter hinzufügen** und öffne **02 Beispiel – Projektkalkulation & Formular**. Ändere die Stundenzahl und sieh dir an, wie sich die Kostenübersicht anpasst.

Für ein eigenes Angebot über vier Arbeitsstunden genügen diese drei Zeilen in einem neuen Blatt.

```text
arbeitsstunden = 4
stundensatz = 60 EUR
arbeitsstunden * stundensatz
```

In der letzten Zeile erscheinen **240 Euro**. Änderst du in der ersten Zeile die `4` auf `5`, steigt der Betrag auf **300 Euro**. In der nächsten Zeile kannst du notieren, welche Arbeiten das Angebot umfasst. Mit `/` auf einer leeren Zeile öffnest du das Menü zum Einfügen weiterer Elemente.

## Speichern und freigeben

Sobald dein Blatt Inhalt hat, speichert CoCalculator es als `.cocalc`-Datei. Du findest sie in der Nextcloud-App **Dateien**, standardmäßig im Ordner `CoCalculator`. Den Speicherordner kannst du in den Einstellungen ändern. Das Blatt lässt sich aus beiden Apps öffnen. Über die Freigabe in der Dateien-Seitenleiste legst du fest, wer es lesen oder bearbeiten darf.

Die Datei enthält deine Formeln. Beim automatischen Speichern prüft CoCalculator, ob sich die Datei inzwischen geändert hat. Wenn zwei Personen dieselbe Zeile bearbeiten, kannst du deine Fassung als eigene Kopie behalten. Ein vertrauliches Blatt kannst du zusätzlich mit einem Passwort verschlüsseln. [Anleitung zur Verschlüsselung (Englisch)](encryption.md)

## Installation

CoCalculator 1.0 benötigt Nextcloud 35 und eine von deinem Server unterstützte PHP-Version ab 8.3. Entpacke `cocalculator.tar.gz` in ein für Nextcloud konfiguriertes, beschreibbares App-Verzeichnis, üblicherweise `custom_apps/`. Darin sollte anschließend die Datei `cocalculator/appinfo/info.xml` liegen. Aktiviere die App im Nextcloud-Installationsverzeichnis als Benutzer des Webservers.

```sh
php occ app:enable cocalculator
```

Für die Installation aus dem Quellcode legst du das Projekt unter dem Namen `cocalculator` im App-Verzeichnis ab. Führe dort mit Node.js 24, npm und PHP die folgenden Befehle aus und aktiviere die App anschließend wie oben beschrieben.

```sh
npm ci
npm test
npm run build
```

## Dokumentation

- [Tabellen und Tracker (Englisch)](tables-and-trackers.md) erklärt, wann eine Tabellenzelle Text, eine Zahl oder eine Formel enthält.
- Das [deutsch-englische Glossar](GLOSSARY.md) ordnet die Begriffe der Oberfläche ein und erklärt, wie sich ein Sprachwechsel auf Formeln auswirkt.
- Die [Versionshinweise (Englisch)](../CHANGELOG.md) beschreiben die Veröffentlichungen. Hinweise zum vertraulichen Melden von Sicherheitsproblemen stehen in der [Sicherheitsrichtlinie (Englisch)](../SECURITY.md).

CoCalculator steht unter der [GNU Affero General Public License, Version 3 oder höher](../LICENSE).
