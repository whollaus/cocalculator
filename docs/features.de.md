# Funktionen von CoCalculator 1.0

[English](../FEATURES.md) · **Deutsch**

## Rechnen

![Angebot für eine Website mit einstellbarem Stundensatz, Kostenaufstellung und Zahlungsplan](../screenshots/estimate.jpg)

| Aufgabe | So geht es |
| --- | --- |
| Zeilenweise rechnen | Gib Dezimalzahlen, Klammern, Potenzen, Funktionen und Prozentwerte in eine Rechenzeile ein. Hinter `//` kannst du die Rechnung kommentieren. |
| Ergebnisse wiederverwenden | Definiere mit `betrag = 8 + 5` eine Variable. In späteren Zeilen kannst du mit `betrag` weiterrechnen, auf eine bestimmte Zeile verweisen oder einen Wert aus einem anderen Bereich verwenden. Mit F2 benennst du eine Variable samt ihren Verwendungen um. |
| Feldwert verwenden | Nenne ein numerisches Eingabefeld zum Beispiel `preis`. Beim Feldwert 8 ergibt `preis * 2` den Wert 16. In einer Tabellenzelle verwendest du `=preis`, in einem anderen Bereich etwa `c1.preis`. Wähle pro Bereich einen eindeutigen Namen. Beschriftungen mit Leerzeichen und reservierte Namen wie Einheiten dienen nur zur Anzeige. Eine ausdrückliche Zuweisung hat Vorrang. |
| Werte nachschlagen | Öffne **Variablen & Ergebnisse** im Blattmenü. Dort kannst du nach Variablenname, Bereichstitel, Wert oder Formel suchen und zur Definition springen. Bei Blättern mit mehreren Bereichen zeigt die zweite Spalte in beiden Reitern den Bereich. Ein Klick auf eine Variablenzeile kopiert den Namen für eine Rechnung. Die Einträge folgen der Bereichs- und Zeilenreihenfolge des Blatts. Bei mehreren Bereichen siehst du die vollständigen Variablennamen, etwa `c1.preis` und `c2.preis`. Unter **Ergebnisse** kopiert ein Klick auf die Zeile den angezeigten Wert. **Zur Zeile** springt zur Rechnung. |
| Summen bilden | Markiere mehrere Zeilen für eine Auswahlsumme. Füge Zwischen- und Gesamtsummen ins Blatt ein oder ermittle Summe und Durchschnitt für Zeilen mit demselben Schlagwort. |
| Umrechnen und runden | Rechne etwa Währungen, Längen, Flächen, Temperaturen, Datenmengen oder Energie um. Runde auf Dezimalstellen oder auf feste Schritte wie fünf Cent oder 15 Minuten. |
| Mit Terminen rechnen | Addiere Kalendermonate oder Arbeitstage, zähle die Tage zwischen zwei Terminen oder ermittle Wochentag, Kalenderwoche und Arbeitsstunden. Als Arbeitstage zählen Montag bis Freitag. |
| Bedingungen auswerten | Vergleiche Zahlen, Größen oder Texte. Mit `wenn … dann … sonst` oder `if … then … else` gibst du abhängig vom Ergebnis einen Wert oder eine Meldung aus. |

Die englischsprachigen Anleitungen enthalten Beispiele für [Prozentrechnung](percentages.md), [Rundung](rounding.md), [Einheiten und Kalender](units-calendar.md), [Arbeitstage](workdays.md), [Währungen](currency-conversion.md) und [Bedingungen](conditionals.md).

## Notizen und Aufbau

- Ordne Rechenbereiche neben- oder untereinander an oder wechsle über Tabs zwischen ihnen. Jeder Bereich kann eine eigene Beschriftung, eine Bereichsnotiz und eine Gesamtsumme haben.
- Gliedere längere Blätter mit Überschriften und einem anklickbaren Inhaltsverzeichnis. Ergänze Listen, Checklisten, Zitate, einklappbare Infoboxen, Fußnoten und Codeblöcke mit Syntaxhervorhebung.
- Formatiere Text, färbe Zeilen ein und füge Anmerkungen zu einer Zahl, einer Textstelle oder einer ganzen Zeile hinzu. Auch Webseiten und Dateien aus Nextcloud lassen sich verlinken.
- In Leerzeilen bietet das Einfügemenü neue Elemente und Vorlagen an. Bei befüllten Zeilen zeigt es Zeilenaktionen und passende Befehle für die Cursorposition. In Tabellen lassen sich Blattvariablen in die gewählte Datenzelle einfügen. **Summen & Zeilenbezüge** steht vor **Mathematische Funktionen**. Dort öffnet jede der sechs Themengruppen eine eigene Liste mit Beispielrechnungen. Über die Suche findest du eine Rechnung auch direkt. Unter **Variablen & Werte** kannst du direkt eine neue Variable anlegen. Sobald das Blatt Variablen enthält, zeigt **Variablen** die Namen aus dem aktuellen und anderen Bereichen. **Aktuelle Werte** und **Dynamische Platzhalter** öffnen jeweils eine eigene Liste. Die Suche im Hauptmenü findet sie direkt. Ganze Zeilen kannst du zwischen Bereichen verschieben, ausschneiden oder kopieren und solche Änderungen rückgängig machen. Ein Bereich oder ein ganzes Blatt lässt sich mitsamt den Ergebnissen als Text kopieren.
- Speichere wiederkehrende Berechnungen als persönliche Vorlagen mit beschrifteten Zahlenfeldern. Dieselbe Vorlage lässt sich mehrmals mit unterschiedlichen Werten in ein Blatt einfügen.

## Interaktive Elemente

![Reisebudget für Lissabon mit Ringdiagramm der Ausgaben, monatlichen Sparbeträgen und einem Fortschrittsbalken](../screenshots/charts.jpg)

| Element | Verwendung |
| --- | --- |
| Variablenblock | Wähle in einer Leerzeile **Variablen & Werte** → **Variablenblock** oder tippe `/frontmatter`. Klicke auf die Beschriftung oder das Variablensymbol, um die Aktionen für den ganzen Block einzublenden. Mit **+** neben der Beschriftung fügst du einen weiteren Block ein, mit **↵** einen Absatz darunter. Der Papierkorb in der Kopfzeile löscht den ganzen Block. Mit **+** unter der Liste fügst du eine einzelne Variable hinzu. Gib einen Namen und eine Zahl wie `85`, eine Formel wie `preis * 2` oder Text in doppelten Anführungszeichen wie `"Hallo"` ein. Du kannst beide Felder jederzeit bearbeiten. Änderungen werden automatisch gespeichert. Eine leere Eingabezeile schließt sich, wenn du außerhalb klickst oder Escape drückst. Das Formelergebnis siehst du, wenn du mit der Maus über die Zeile fährst, ein Feld per Tastatur auswählst oder es antippst. Mit F2 benennst du die Variable auch in den zugehörigen Formeln um. Jeder Block belegt eine Blattzeile und merkt sich Titel und Klappzustand. Seine Variablen kannst du im ganzen Bereich verwenden, auch wenn der Block zugeklappt ist. |
| Tabelle | Bearbeite Überschriften und Zellen, füge Zeilen und Spalten aus der Zwischenablage ein und summiere Zahlen in der Fußzeile. Spaltenbreiten, Rahmen und Zellfarben sind einstellbar. Heißt dein Tracker `test`, zeigt eine Zelle mit `test` das Wort an. Mit `=test` erscheint sein aktueller Wert. |
| Tracker | Erfasse Häkchen oder Mengen in einem Kalender oder einer festen Liste. Setze bei Bedarf ein Ziel, werte Summen und Serien aus und verwende sie in Formeln und Diagrammen. Eigene Einheiten können eine Einzahl und eine Mehrzahl haben, etwa „1 Runde“ und „2 Runden“. |
| Zähler | Lege Zählerstand und Schrittweite fest. Bei jedem Klick ändert sich der Wert um diesen Schritt. Auch Dezimalzahlen und negative Schritte sind möglich. |
| Timer | Starte und stoppe die Zeitmessung. Ein laufender Timer zählt nach dem Neuladen weiter. Die gemessene Zeit kannst du in einer Rechnung oder einem Diagramm verwenden. |
| Fortschrittsbalken | Zeige den Fortschritt anhand einer Variablen an oder stelle den Wert mit einem Schieberegler ein. |
| Diagramm | Vergleiche Werte, zeige Anteile, stelle den Fortschritt bis zu einem Ziel dar oder verfolge den Verlauf eines Trackers. Als Quellen eignen sich auch Timer, Variablen und Tabellensummen. Lade das Diagramm als PNG oder SVG und seine Daten als CSV herunter. Für eine Tabellenkalkulation kannst du die Werte mit Tabulatoren getrennt kopieren. |

## Dateien, Freigaben und Wiederherstellung

![Blattübersicht mit zuletzt bearbeiteten Dateien, farbigen Zeilen, Favoriten und Suchfiltern](../screenshots/sheets.jpg)

- Du kannst Blätter anlegen, umbenennen, duplizieren, verschieben, herunterladen und löschen. Ordner, Favoriten und Nextcloud-Schlagworte helfen beim Wiederfinden. Die Suche findet auch ältere Blätter, die in der Seitenleiste noch nicht geladen sind.
- Öffne Blätter direkt aus der Nextcloud-App **Dateien** und vergib über die Seitenleiste Lese- oder Bearbeitungsrechte. Ist die App **Files Reminders** aktiviert, kannst du für ein Blatt eine Erinnerung setzen.
- Sperre ein Blatt, wenn beim Ausfüllen eines Formulars dessen Aufbau erhalten bleiben soll. Mit der Passwortverschlüsselung schützt du den gespeicherten Blattinhalt und den lokalen Wiederherstellungsentwurf. [Anleitung zur Verschlüsselung (Englisch)](encryption.md)
- Beim Speichern können Änderungen an verschiedenen Zeilen automatisch zusammengeführt werden. Überschneiden sich Änderungen, kannst du deine Fassung als eigene Kopie behalten, sie herunterladen oder die Serverfassung öffnen.

## Startansicht und Darstellung

- Wähle unter **Einstellungen** → **Beim Öffnen** die Übersicht **Alle Blätter**, das zuletzt geöffnete Blatt, ein neues Blatt oder ein bestimmtes Startblatt. Direkte Links öffnen weiterhin das verlinkte Blatt.
- In **Alle Blätter** öffnest du die zuletzt geänderten Dateien direkt über der Tabelle. Je nach Platz siehst du bis zu vier Dateien mit demselben Symbol und derselben Hintergrundfarbe wie in der Tabelle. Verschlüsselte Blätter behalten das Standardsymbol und einen neutralen Hintergrund. Die neueste Datei steht immer zuerst, unabhängig von der Tabellensortierung. Beim Suchen und Filtern wird die Zeile ausgeblendet.
- In der Übersicht öffnest du mit **Neu** → **Neues Blatt** ein leeres Blatt. Mit **Neu** → **Neuer Ordner** kannst du den Ordnernamen und den übergeordneten Ordner festlegen. Mit **Alle Blätter** → **Inhalt erneut laden** aktualisierst du die Liste und setzt die Suche und alle Filter der Übersicht zurück. Die Sortierung und die Suche in der Seitenleiste bleiben erhalten.
- Die Lupe neben **Alle Blätter** öffnet und schließt die Suche in der Seitenleiste. Der Browser merkt sich pro Konto, ob die Suche geöffnet ist. Den Suchtext speichert er nicht.
- Nutze die deutsche oder englische Oberfläche am Desktop oder auf dem Handy. Du kannst die Zeilennummern ein- und ausblenden und die Anzeige des Nextcloud-Headers für Desktop und Mobil getrennt einstellen. Zahlenformat und Zeitzone werden im jeweiligen Blatt gespeichert.

![Mobilansicht eines Kaffee-Workshops mit Ticketeinnahmen, Kosten und einer Checkliste für die Vorbereitung](../screenshots/mobile.jpg)
