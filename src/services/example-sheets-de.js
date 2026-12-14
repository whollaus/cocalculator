import { createDocument, validateDocument } from '../document.js'
import { presetLayout } from './area-layout.js'
import { barSource } from './bar-rows.js'
import { calloutSource } from './callout-rows.js'
import { chartSource } from './chart-rows.js'
import { codeSource } from './code-rows.js'
import { counterSource } from './counter-rows.js'
import { addDaysToIso, toISODate, writeHabitSource } from './habit-rows.js'
import { tableSource } from './table-rows.js'
import { timerSource } from './timer-rows.js'
import { writeTocSource } from './toc.js'
import { createAreaBuilder, createBaseDocument } from './example-sheets-builder.js'

export const WELCOME_EXAMPLE_TITLE_DE = '01 Beispiel – Willkommen & Grundlagen'

function buildWelcomeSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: WELCOME_EXAMPLE_TITLE_DE,
		icon: 'calculator',
		now,
		timezone,
		numberFormat: 'de-AT',
	})
	const c1 = doc.containers[0]
	c1.note = 'In Bereichsnotizen lassen sich Hintergrundinfos oder Annahmen zum gesamten Rechenbereich festhalten.'
	c1.showTotal = false

	const b = createAreaBuilder()
	b.add('# Willkommen in CoCalculator')
	b.add('')
	b.add(calloutSource({
		type: 'tip',
		color: 'green',
		title: 'Über CoCalculator',
		text: 'CoCalculator ist dein Rechen-Notizbuch in Nextcloud: Du kombinierst Rechnungen, Variablen, Einheiten und erklärende Notizen direkt in einem Blatt – alle Ergebnisse aktualisieren sich live. Zusätzlich stehen dir Tabellen, Eingabefelder, Tracker, Zähler, Timer, Fortschrittsbalken und Diagramme zur Verfügung.',
	}))
	b.add('')
	b.add(writeTocSource({ title: 'Inhalt dieses Blatts' }))
	b.add('')
	b.add('## 1. Zeilenweise rechnen & Variablen')
	b.add('Schreibe Rechnungen und Text einfach untereinander – Werte lassen sich als Variablen speichern, farblich markieren, kommentieren oder per @ als Live-Zeilenbezug verknüpfen.')
	b.add('stunden = 4 // Arbeitszeit in Stunden – ändere diesen Wert zum Testen')
	b.add('stundensatz = 65 EUR')
	b.add({
		key: 'honorar',
		text: 'Honorar: stunden * stundensatz // Einzelne Zeilen lassen sich farblich hinterlegen und mit einer Zeilenanmerkung versehen',
		color: 'blue',
		note: 'Diese Zeilenanmerkung gehört direkt zur Honorar-Zeile. Über das Zeilenmenü (links an der Zeilennummer) kannst du jede Zeile farblich hinterlegen und mit einer eigenen Anmerkung ergänzen.',
	})
	b.add({ key: 'spesen', text: 'Spesen: 48,50 EUR' })
	b.add('Zwischensumme: subtotal()')
	b.add({
		text: `Gesamt mit Zeilenbezug: ${b.ref('honorar')} + ${b.ref('spesen')}`,
		inlineNotes: [{
			match: 'Zeilenbezug',
			title: 'Live-Zeilenbezug',
			description: 'Tippe @ in einer Zeile oder wähle im Zeilenmenü „Zeilenbezug einfügen“, um das Ergebnis einer Zeile dynamisch zu verknüpfen.',
			color: 'blue',
		}],
	})
	b.add('---')
	b.add('## 2. Prozentrechnung & Runden')
	b.add('Rechne Rabatte, Aufschläge, Steuern und Anteile in natürlicher Sprache – und runde Beträge oder Zeiten auf feste Schritte wie 5 Cent oder 15 Minuten.')
	b.add('20% von 150 EUR')
	b.add('120 EUR mit 15% Rabatt')
	b.add('25 sind wie viel Prozent von 80?')
	b.add('von 80 auf 100 in Prozent')
	b.add('Kassenrundung: 19,93 EUR auf 0,05 EUR runden')
	b.add('Abrechnungszeit: 83 min auf 15 min aufrunden')
	b.add('')
	b.add('## 3. Bedingungen & Entscheidungen')
	b.add('Mit wenn … dann … sonst (oder if … then … else) reagierst du automatisch auf Schwellenwerte – etwa für Staffelpreise, Budgets, Boni oder Statusmeldungen.')
	b.add('menge = 12')
	b.add('einzelpreis = 25 EUR')
	b.add('rabatt = wenn menge >= 20 dann 15% sonstwenn menge >= 10 dann 10% sonst 0%')
	b.add('Status: wenn menge >= 10 dann "Mengenrabatt aktiv" sonst "Standardpreis"')
	b.add('Endpreis: menge * einzelpreis * (1 - rabatt)')
	b.add('')
	b.add('## 4. Weitere Funktionen im Überblick')
	b.add('Neben Formeln und interaktiven Elementen bietet CoCalculator viele Werkzeuge zum Gestalten, Schützen und Teilen deiner Blätter.')
	b.add({
		text: '* Farben: Gib ganzen Blättern, einzelnen Rechenbereichen, Zeilen, Tabellenzellen oder Infoboxen eine eigene Farbe zur besseren Übersicht.',
		formats: [{ match: 'Farben:', bold: true }],
	})
	b.add({
		text: '* Anmerkungen & Notizen: Hinterlege Bereichsnotizen für einen Rechenbereich (oben am Bereich), Zeilenanmerkungen pro Zeile (wie bei Honorar) oder Inline-Anmerkungen direkt an einem Wort oder einer Zahl (wie bei Zeilenbezug).',
		formats: [{ match: 'Anmerkungen & Notizen:', bold: true }],
	})
	b.add({
		text: '* Blatt sperren: Über das Schloss-Symbol im Titel aktivierst du den Formularmodus – Eingabefelder bleiben ausfüllbar, während Aufbau und Formeln geschützt sind.',
		formats: [{ match: 'Blatt sperren:', bold: true }],
	})
	b.add({
		text: '* Blatt verschlüsseln: Schütze vertrauliche Blätter über das Blattmenü mit einem Kennwort – gespeichert und lokal im Browser verschlüsselt.',
		formats: [{ match: 'Blatt verschlüsseln:', bold: true }],
	})
	b.add({
		text: '* Teilen & Organisieren: Jedes Blatt liegt als .cocalc-Datei in Nextcloud Dateien und lässt sich dort mit Lese- oder Bearbeitungsrechten teilen, in Ordnern sortieren, als Favorit markieren, verschlagworten oder mit einer Erinnerung verknüpfen.',
		formats: [{ match: 'Teilen & Organisieren:', bold: true }],
	})
	b.add({
		text: '* Layout, Dateien & Vorlagen: Ordne mehrere Rechenbereiche nebeneinander, untereinander oder als Tabs an, verknüpfe Nextcloud-Dateien oder Bilder, speichere eigene Vorlagen in den Einstellungen und kopiere Blätter samt Ergebnissen als Text.',
		formats: [{ match: 'Layout, Dateien & Vorlagen:', bold: true }],
	})
	b.add('')
	b.add('## 5. Erste Schritte zum Ausprobieren')
	b.add('Checklisten halten Aufgaben direkt neben deinen Berechnungen fest und können sogar Live-Ergebnisse aus anderen Zeilen einbinden.')
	b.add('- [ ] Ändere oben stunden = 4 auf 6 und beobachte, wie sich Honorar und Gesamtbetrag sofort aktualisieren')
	b.add('- [ ] Klicke auf eine leere Zeile und tippe /, um Befehle, Beispiele oder Vorlagen zu entdecken')
	b.add('- [ ] Öffne im Blattmenü „Variablen & Ergebnisse“ oder benenne eine Variable direkt mit F2 um')
	b.add(`- [x] Erste Orientierung erledigt (aktuelles Honorar: ${b.ref('honorar')})`)
	b.add('')
	b.add(calloutSource({
		type: 'info',
		color: 'blue',
		title: 'Gut zu wissen: Dateien, Teilen & Beispiele',
		text: 'Jedes Blatt ist eine normale .cocalc-Datei in deinem Speicherordner und lässt sich in Nextcloud teilen, markieren oder mit einem Kennwort verschlüsseln. Du kannst diese Beispielblätter beliebig ändern oder löschen – über die Einstellungen lassen sich fehlende Beispiele jederzeit wieder hinzufügen.',
		collapsed: true,
	}))
	b.add('Klicke auf die Infobox oben, um sie aufzuklappen. Infoboxen lassen sich jederzeit ein- und ausklappen und in verschiedenen Farben gestalten.')
	b.apply(c1)

	return validateDocument(doc)
}

function buildProjectCalculationSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: '02 Beispiel – Projektkalkulation & Formular',
		icon: 'briefcase',
		now,
		timezone,
		numberFormat: 'de-AT',
	})
	const todayIso = toISODate(now)
	const fetchedAt = now.toISOString()

	const c1 = doc.containers[0]
	c1.title = 'Eingaben & Zeitplanung'
	c1.showTotal = false

	const c2 = createDocument().containers[0]
	c2.alias = 'c2'
	c2.title = 'Kostenübersicht'
	c2.showTotal = true

	doc.containers.push(c2)
	doc.layout = presetLayout([c1.id, c2.id], 'row')

	const b1 = createAreaBuilder()
	b1.add('')
	b1.add(calloutSource({
		type: 'info',
		color: 'blue',
		title: 'Formular & mehrere Bereiche',
		text: 'Ändere die Werte in den Eingabefeldern – die Tabelle im rechten Bereich rechnet live mit. Über das Schloss-Symbol im Titel lässt sich das Blatt in einen geschützten Formularmodus sperren.',
	}))
	b1.add('')
	b1.add('## Eingabefelder')
	b1.add('Eingabefelder verwandeln ein Blatt in ein wiederverwendbares Formular – ideal für Angebote, Stundensätze, Kredite oder Mengenkalkulationen. Im gesperrten Formularmodus bleiben alle Formeln geschützt.')
	b1.add({
		text: 'stundensatz = {{rate}} EUR/h',
		inputs: [{ placeholder: 'rate', title: 'Stundensatz (€/h)', value: '90' }],
	})
	b1.add({
		text: 'design_stunden = {{design}} h',
		inputs: [{ placeholder: 'design', title: 'Design (Std.)', value: '12' }],
	})
	b1.add({
		text: 'dev_stunden = {{dev}} h',
		inputs: [{ placeholder: 'dev', title: 'Entwicklung (Std.)', value: '24' }],
	})
	b1.add({
		text: 'puffer = {{buffer}}%',
		inputs: [{ placeholder: 'buffer', title: 'Puffer (%)', value: '10' }],
	})
	b1.add('')
	b1.add('## Zeitplan & Arbeitstage')
	b1.add('Plane Meilensteine und Kapazitäten direkt mit Arbeitstagen (Montag bis Freitag) – praktisch für Lieferfristen, Sprints oder Projektpläne.')
	b1.add('Projektstart: Heute')
	b1.add('Geplante Fertigstellung: Heute in 10 Arbeitstagen')
	b1.add('Kapazität (7,5 h/Tag): workhours(10 Arbeitstage; 7,5 h)')
	b1.add('')
	b1.add('## Zeiterfassung (Timer)')
	b1.add('Stoppe Zeiten direkt im Blatt – zum Beispiel für Kundengespräche, Projektphasen, Lernzeiten oder Pausen. Laufende Timer zählen auch nach dem Neuladen weiter und lassen sich in Formeln oder Diagrammen auswerten.')
	b1.add({
		key: 'timerReview',
		text: timerSource('Abstimmung & Review'),
		timer: { elapsedMs: 5_400_000, startedAt: null },
	})
	b1.add({
		key: 'timerWorkshop',
		text: timerSource('Kunden-Workshop'),
		timer: { elapsedMs: 0, startedAt: null },
	})
	b1.add(`Erfasste Zeit gesamt: ${b1.ref('timerReview')} + ${b1.ref('timerWorkshop')}`)
	b1.add(`Bisherige Timer-Kosten: ((${b1.ref('timerReview')} + ${b1.ref('timerWorkshop')}) in h) * stundensatz`)
	b1.add('')
	b1.add('## Währungsumrechnung')
	b1.add('Rechne Beträge zwischen Währungen, Edelmetallen oder Kryptowährungen um – hilfreich für internationale Angebote, Reisebudgets oder Einkäufe. Ein Klick auf das Währungskürzel zeigt den Kurs und erlaubt eigene Werte.')
	b1.add('budget_eur = 4500 EUR')
	const usdRowId = b1.add('Budget in USD: budget_eur in USD // Klicke auf „USD“, um den Kurs anzusehen oder zu ändern')
	const chfRowId = b1.add('Budget in CHF: budget_eur in CHF')
	b1.apply(c1)

	doc.currencyRates = {
		[usdRowId]: {
			'EUR/USD': {
				base: 'EUR',
				quote: 'USD',
				rate: '1.085',
				date: todayIso,
				fetchedAt,
				source: 'manual',
				providers: [],
				stale: false,
			},
		},
		[chfRowId]: {
			'EUR/CHF': {
				base: 'EUR',
				quote: 'CHF',
				rate: '0.942',
				date: todayIso,
				fetchedAt,
				source: 'manual',
				providers: [],
				stale: false,
			},
		},
	}

	const b2 = createAreaBuilder()
	b2.add('')
	b2.add('## Kostentabelle mit Formeln')
	b2.add('Tabellen verbinden freien Text mit Formeln (mit „=“ am Anfang) und greifen über c1.variablenname auf andere Bereiche zu. Breite, Farben, Rahmen und Summenzeilen lassen sich pro Tabelle anpassen.')
	b2.add({ text: tableSource('header', ['Leistung', 'Aufwand', 'Betrag']), tableColor: 'header', tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Design & Konzept', '=c1.design_stunden', '=c1.design_stunden * c1.stundensatz']), tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Entwicklung', '=c1.dev_stunden', '=c1.dev_stunden * c1.stundensatz']), tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Risiko-Puffer', '—', '=(c1.design_stunden + c1.dev_stunden) * c1.stundensatz * c1.puffer']), tableWidth: 'full' })
	b2.add({ text: tableSource('footer', ['', '', '']), tableWidth: 'full' })
	b2.add('')
	b2.add('## Einzelpositionen nach Schlagworten')
	b2.add('Versehe Zeilen mit Schlagworten (mit # vor dem Wort), um beliebige Positionen unabhängig von ihrer Reihenfolge zu summieren oder zu mitteln – ideal für Budgets, Spesen oder Kostenstellen.')
	b2.add('Wireframes & Struktur: 450 EUR #Design')
	b2.add('UI-Feinschliff: 630 EUR #Design')
	b2.add('Frontend-Umsetzung: 1.440 EUR #Entwicklung')
	b2.add('Tests & Dokumentation: 720 EUR #Entwicklung')
	b2.add('Summe Design: tagsum("Design")')
	b2.add('Summe Entwicklung: tagsum("Entwicklung")')
	b2.add('Durchschnitt Entwicklung: tagaverage("Entwicklung")')
	b2.add('Tipp – die Gesamtsumme unten addiert alle Einzelpositionen dieses Bereichs. Wiederkehrende Rechenblöcke kannst du in den Einstellungen als eigene Vorlage speichern und über / einfügen.')
	b2.apply(c2)

	return validateDocument(doc)
}

function buildTrackersAndChartsSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: '03 Beispiel – Tracker, Zähler & Diagramme',
		icon: 'chart',
		now,
		timezone,
		numberFormat: 'de-AT',
	})
	const c1 = doc.containers[0]
	c1.showTotal = false

	const todayIso = toISODate(now)
	const runEntries = Object.fromEntries([
		[todayIso, 5.5],
		[addDaysToIso(todayIso, -2), 4.5],
		[addDaysToIso(todayIso, -4), 6],
		[addDaysToIso(todayIso, -6), 5],
		[addDaysToIso(todayIso, -8), 7],
		[addDaysToIso(todayIso, -10), 4.5],
		[addDaysToIso(todayIso, -12), 6],
	])
	const readEntries = Object.fromEntries([
		[todayIso, true],
		[addDaysToIso(todayIso, -1), true],
		[addDaysToIso(todayIso, -2), true],
		[addDaysToIso(todayIso, -4), true],
		[addDaysToIso(todayIso, -5), true],
		[addDaysToIso(todayIso, -7), true],
		[addDaysToIso(todayIso, -8), true],
		[addDaysToIso(todayIso, -10), true],
		[addDaysToIso(todayIso, -12), true],
		[addDaysToIso(todayIso, -13), true],
	])

	const b = createAreaBuilder()
	b.add('')
	b.add(calloutSource({
		type: 'tip',
		color: 'purple',
		title: 'Interaktive Elemente & Diagramme',
		text: 'Hake Tage im Tracker ab, klicke auf den Zähler oder fahre über die Diagramme. Über das Diagramm-Menü kannst du Daten als PNG, SVG oder CSV exportieren.',
	}))
	b.add('')
	b.add('## 1. Tracker (Kalender & Liste)')
	b.add('Erfasse Gewohnheiten, Trainingseinheiten oder tägliche Mengen im Kalender oder als feste Liste – etwa Sport, Lesen, Wasser, Lernzeit oder Routinen. Ziele, Serien und Summen stehen automatisch für Formeln bereit.')
	const runId = b.add({
		key: 'trackerLaufen',
		text: `laufen = ${writeHabitSource({
			title: 'Laufen',
			entries: runEntries,
			options: { valueType: 'number', target: 20, targetPeriod: 'week', unit: 'km', color: 'green' },
		})}`,
	})
	const readId = b.add({
		key: 'trackerLesen',
		text: `lesen = ${writeHabitSource({
			title: 'Lesen',
			entries: readEntries,
			options: { target: 5, targetPeriod: 'week', color: 'blue' },
		})}`,
	})
	b.add(`wasser = ${writeHabitSource({
		title: 'Wasser (Gläser)',
		entries: [1, 1, 1, 1, 1, 0, 0, 0],
		options: { mode: 'count', target: 8, unit: 'Gläser', unitSingular: 'Glas', color: 'purple' },
	})}`)
	b.add('')
	b.add('## 2. Auswertung & Fortschrittsbalken')
	b.add('Greife in Formeln direkt auf Tracker-Werte (.woche, .offen, .serie, .quote) zu und visualisiere den Fortschritt mit Balken – dynamisch berechnet oder manuell per Schieberegler für Projektstatus und Sparziele.')
	b.add('Laufstrecke diese Woche: laufen.woche')
	b.add('Offen bis Wochenziel: laufen.offen')
	b.add('Aktuelle Leseserie: lesen.serie')
	b.add(barSource({
		expression: 'min(laufen.quote; 100%)',
		label: 'Wochenziel Laufen ({laufen.woche} / {laufen.ziel})',
		color: 'green',
		value: 'laufen.quote',
	}))
	b.add(barSource({
		expression: '65%',
		label: 'Projektfortschritt (Schieberegler)',
		color: 'blue',
	}))
	b.add('')
	b.add('## 3. Zähler')
	b.add('Zähler erhöhen oder verringern einen Wert per Klick um eine beliebige Schrittweite (auch mit Dezimalzahlen oder negativ) – praktisch für Stückzahlen, Getränke, Resturlaub, Vorräte oder Punktestände.')
	b.add(counterSource({ title: 'Kaffee heute', value: '2', step: '1' }))
	b.add(counterSource({ title: 'Resturlaub (Tage)', value: '14', step: '-0.5' }))
	b.add('')
	b.add('## 4. Diagramme')
	b.add('Diagramme zeigen Verläufe, Anteile, Vergleiche und Zielerreichung aus Trackern, Timern, Zeilen oder Tabellensummen. Über das Diagramm-Menü lassen sich Grafiken als PNG oder SVG und Daten als CSV exportieren.')
	b.add(chartSource({
		title: 'Laufleistung (14 Tage)',
		mode: 'trend',
		appearance: 'area',
		selection: 'selected',
		metric: '14tage',
		reference: { statistic: 'average', label: 'Durchschnitt' },
		sources: [{ id: runId }],
	}))
	b.add('Beispielwerte für das Anteilsdiagramm – ändere einfach einen Betrag, um die Verteilung live anzupassen.')
	const housingId = b.add('Wohnen: 950 EUR')
	const foodId = b.add('Lebensmittel: 420 EUR')
	const mobilityId = b.add('Mobilität: 180 EUR')
	const leisureId = b.add('Freizeit: 210 EUR')
	b.add(chartSource({
		title: 'Monatsausgaben nach Kategorie',
		mode: 'share',
		appearance: 'donut',
		legendVisible: true,
		selection: 'selected',
		metric: 'gesamt',
		sources: [{ id: housingId }, { id: foodId }, { id: mobilityId }, { id: leisureId }],
	}))
	b.add(chartSource({
		title: 'Wochenziele im Überblick',
		mode: 'progress',
		appearance: 'rings',
		selection: 'selected',
		metric: 'woche',
		sources: [{ id: runId }, { id: readId }],
	}))
	b.apply(c1)

	return validateDocument(doc)
}

function buildUnitsCalendarAndTechSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: '04 Beispiel – Einheiten, Termine & Technik',
		icon: 'wrench',
		now,
		timezone,
		numberFormat: 'de-AT',
	})
	const c1 = doc.containers[0]
	c1.showTotal = false
	const year = now.getFullYear()

	const b = createAreaBuilder()
	b.add('')
	b.add(writeTocSource({ title: 'Übersicht' }))
	b.add(calloutSource({
		type: 'info',
		color: 'orange',
		title: 'Einklappbare Abschnitte & Einheiten',
		text: 'Jede Überschrift lässt sich über den kleinen Pfeil am Zeilenanfang einklappen. CoCalculator rechnet direkt mit Einheiten, Datenmengen, Energie, Terminen und Uhrzeiten.',
	}))
	b.add('')
	b.add('## 1. Längen, Gewichte & Temperaturen')
	b.add('Mische metrische und imperiale Einheiten frei in einer Rechnung – nützlich für Rezepte, Handwerk, Grundstücksflächen, Wetter oder Reisen.')
	b.add('2 kg + 500 g')
	b.add('(2 m + 35 cm) in cm')
	b.add('5 ft 10 inch in cm')
	b.add('1 ha in m2')
	b.add('22 °C in °F')
	b.add('90 km / 2 h in m/s')
	b.add('')
	b.add('## 2. Datenmengen, Netzwerk & Energie')
	b.add('Berechne Speichergrößen (dezimal und binär), Übertragungszeiten sowie Stromverbrauch und Energiekosten – passende Einheiten kürzen sich automatisch.')
	b.add('Binär vs. Dezimal: 1 GiB in MiB')
	b.add('Bandbreite: 100 Mbit/s in MB/s')
	b.add('Downloadzeit für 1 GB: 1 GB / (100 Mbit/s) in s')
	b.add('strompreis = 0,32 EUR/kWh')
	b.add('Verbrauch (2 kW für 3,5 h): 2 kW * 3,5 h')
	b.add('Stromkosten: (2 kW * 3,5 h) * strompreis')
	b.add('')
	b.add('## 3. Kalender, Uhrzeiten & Arbeitstage')
	b.add('Ermittle Fristen, Urlaubstage, Kalenderwochen oder Arbeitszeiten inklusive Nachtschichten über Mitternacht – immer auf Basis der eingestellten Blatt-Zeitzone.')
	b.add('Wochentag heute: Wochentag von Heute')
	b.add('Aktuelle Kalenderwoche: Kalenderwoche von Heute')
	b.add('Tage im aktuellen Monat: TageImMonat(Heute)')
	b.add('Frist: Heute in 1 Monat und 3 Tagen')
	b.add(`Tage bis Jahresende: Tage bis 31.12.${year}`)
	b.add(`Urlaubsdauer: von 01.07.${year} bis 14.07.${year} inklusive`)
	b.add(`Arbeitstage im Zeitraum: Arbeitstage von 01.07.${year} bis 14.07.${year} inklusive`)
	b.add('Nachtschicht: von 22:00 bis 06:30')
	b.add('Feierabend: 08:30 + 8 h 15 min')
	b.add('')
	b.add('## 4. Mathefunktionen & Notiz-Elemente')
	b.add('Neben Statistik- und Mathefunktionen (wie average, min, max oder sqrt) lassen sich Annahmen und Dokumentation mit Zitaten, Fußnoten und Codeblöcken direkt im Blatt festhalten.')
	b.add('Mittelwert: average(12,4; 13,1; 11,8; 12,7)')
	b.add('Spannweite: max(12,4; 13,1; 11,8; 12,7) - min(12,4; 13,1; 11,8; 12,7)')
	b.add('Hypotenuse: sqrt(3^2 + 4^2)')
	b.add(calloutSource({
		type: 'quote',
		color: 'gray',
		title: 'Zitat',
		text: 'Rechnungen und begleitende Notizen gehören in einem Blatt direkt zusammen – nachvollziehbar für alle, die später darauf schauen.',
	}))
	b.add('Dieser Absatz zeigt eine Textzeile mit einer erklärenden Fußnote[^1].')
	b.add(codeSource('json', '{\n  "waehrung": "EUR",\n  "mwst": 0.20,\n  "hinweis": "Codeblock mit Syntax-Highlighting"\n}'))
	b.add('[^1]: Fußnoten werden automatisch am Seitenende oder unterhalb des Abschnitts verknüpft.')
	b.apply(c1)

	return validateDocument(doc)
}

export function buildGermanExampleSheets({ now, timezone }) {
	return [
		buildWelcomeSheet({ now, timezone }),
		buildProjectCalculationSheet({ now, timezone }),
		buildTrackersAndChartsSheet({ now, timezone }),
		buildUnitsCalendarAndTechSheet({ now, timezone }),
	]
}
