import { translate as t } from '@nextcloud/l10n'
// Unified catalog for blocks, calculation functions and data snippets in CoCalculator

import { PLACEHOLDER_DEFINITIONS, resolvePlaceholder } from './placeholders.js'
import { CODE_LANGUAGES } from './code-rows.js'
import { MENU_COLORS } from './palette-labels.js'

export const BLOCK_CATEGORIES = [
	{
		id: 'structure',
		title: t('cocalculator', 'Text & structure', {}, { sanitize: false }),
		icon: 'AlertCircleOutline',
		items: [
			{
				id: 'heading1',
				label: t('cocalculator', 'Heading 1 (H1)'),
				description: t('cocalculator', 'Main heading (# )'),
				snippet: '# ',
				block: true,
				icon: 'FormatHeader1',
				aliases: ['h1', 'überschrift', 'ueberschrift', 'titel'],
				keywords: 'h1 überschrift ueberschrift titel hauptüberschrift struktur #',
			},
			{
				id: 'heading2',
				label: t('cocalculator', 'Heading 2 (H2)'),
				description: t('cocalculator', 'Section heading (## )'),
				snippet: '## ',
				block: true,
				icon: 'FormatHeader2',
				aliases: ['h2', 'überschrift-2', 'unterüberschrift'],
				keywords: 'h2 überschrift ueberschrift unterüberschrift abschnitt struktur ##',
			},
			{
				id: 'heading3',
				label: t('cocalculator', 'Heading 3 (H3)'),
				description: t('cocalculator', 'Subheading (### )'),
				snippet: '### ',
				block: true,
				icon: 'FormatHeader3',
				aliases: ['h3', 'überschrift-3'],
				keywords: 'h3 überschrift ueberschrift klein struktur ###',
			},
			{
				id: 'callout',
				label: t('cocalculator', 'Callout'),
				description: t('cocalculator', 'Callout (> [!NOTE])', {}, { sanitize: false }),
				snippet: '> [!NOTE]\n> Hinweis hier eingeben',
				block: true,
				icon: 'AlertCircleOutline',
				customAction: 'callout',
				aliases: ['infobox', 'callout', 'hinweis', 'kasten', 'box'],
				keywords: 'infobox callout hinweis warnung tipp kasten notiz alert note info',
			},
			{
				id: 'quote',
				label: t('cocalculator', 'Quote'),
				description: t('cocalculator', 'Block quote (> )', {}, { sanitize: false }),
				snippet: '> ',
				block: true,
				icon: 'FormatQuoteClose',
				aliases: ['zitat', 'quote'],
				keywords: 'zitat quote spruch einschub text >',
			},
			{
				id: 'code',
				label: t('cocalculator', 'Code block'),
				description: t('cocalculator', 'Multiline code block (```)'),
				snippet: '```\n// Quelltext hier\n```',
				block: true,
				icon: 'CodeTags',
				customAction: 'code',
				aliases: ['code', 'quelltext', 'codeblock'],
				keywords: 'code quelltext snippet programmierung skript befehl block',
			},
			{
				id: 'file',
				label: t('cocalculator', 'Insert file'),
				description: t('cocalculator', 'Link a file from Nextcloud'),
				block: true,
				customAction: 'file',
				icon: 'Paperclip',
				aliases: ['datei', 'file', 'anhang'],
				keywords: 'datei file anhang dokument nextcloud link verknüpfen',
			},
			{
				id: 'image',
				label: t('cocalculator', 'Insert image'),
				description: t('cocalculator', 'Embed an image from Nextcloud'),
				block: true,
				customAction: 'image',
				icon: 'ImageOutline',
				aliases: ['bild', 'image', 'foto', 'grafik'],
				keywords: 'bild image foto grafik vorschau nextcloud einbetten',
			},
			{
				id: 'divider',
				label: t('cocalculator', 'Divider'),
				description: t('cocalculator', 'Horizontal rule (---)'),
				snippet: '---',
				block: true,
				icon: 'Minus',
				aliases: ['trennlinie', 'abschnitt', 'linie', 'hr'],
				keywords: 'trennlinie abschnitt trennen linie hr struktur ---',
			},
			{
				id: 'toc',
				label: t('cocalculator', 'Table of contents'),
				description: t('cocalculator', 'Automatic table of contents ([toc])'),
				snippet: '[toc]',
				block: true,
				icon: 'TableOfContents',
				aliases: ['toc', 'inhaltsverzeichnis', 'gliederung'],
				keywords: 'inhaltsverzeichnis toc übersicht gliederung navigation kapitel index',
			},
			{
				id: 'footnote',
				label: t('cocalculator', 'Footnote'),
				description: t('cocalculator', 'Footnote ([^1]) with a definition row'),
				footnote: true,
				icon: 'FormatListNumbered',
				aliases: ['fußnote', 'fussnote', 'footnote'],
				keywords: 'fußnote fussnote footnote referenz quelle verweis anmerkung',
			},
		],
	},
	{
		id: 'lists',
		title: t('cocalculator', 'Lists & tasks', {}, { sanitize: false }),
		icon: 'CheckboxMarkedOutline',
		items: [
			{
				id: 'checklist',
				label: t('cocalculator', 'Checklist'),
				description: t('cocalculator', 'Checkable task (- [ ])'),
				snippet: '- [ ] ',
				block: true,
				icon: 'CheckboxMarkedOutline',
				aliases: ['checkliste', 'todo', 'aufgabe', 'task', 'checkbox'],
				keywords: 'checkliste todo aufgaben abhaken checkbox tasks check off to do liste',
			},
			{
				id: 'bullet_list',
				label: t('cocalculator', 'Bullet points'),
				description: t('cocalculator', 'Bulleted list (* )'),
				snippet: '* ',
				block: true,
				icon: 'FormatListBulleted',
				aliases: ['aufzählung', 'aufzaehlung', 'liste', 'stichpunkte', 'bullet'],
				keywords: 'aufzählung aufzaehlung liste stichpunkte punkte bullet',
			},
			{
				id: 'numbered_list',
				label: t('cocalculator', 'Numbered list'),
				description: t('cocalculator', 'Numbered list (1. )'),
				snippet: '1. ',
				block: true,
				icon: 'FormatListNumbered',
				aliases: ['nummerierte-liste', 'nummeriert', 'schritte'],
				keywords: 'nummerierte liste zahlen schritte reihenfolge 1.',
			},
		],
	},
	{
		id: 'table',
		title: t('cocalculator', 'Table'),
		icon: 'TableLarge',
		items: [
			{
				id: 'table',
				label: t('cocalculator', 'Full table'),
				description: t('cocalculator', 'Table with three columns and a total', {}, { sanitize: false }),
				block: true,
				icon: 'TableLarge',
				customAction: 'table-block',
				aliases: ['tabelle', 'table', 'ganze-tabelle'],
				keywords: 'tabelle table spalten zeilen kopf summe',
			},
			{
				id: 'table_header',
				label: t('cocalculator', 'Table header'),
				description: t('cocalculator', 'Header row with column labels'),
				block: true,
				icon: 'TableHeadersEye',
				customAction: 'table-header',
				aliases: ['tabellenkopf', 'header', 'kopfzeile'],
				keywords: 'tabellenkopf tabelle header kopfzeile spalten überschrift',
			},
			{
				id: 'table_row',
				label: t('cocalculator', 'Table row'),
				description: t('cocalculator', 'New row for entries and values'),
				block: true,
				icon: 'TableRowPlusAfter',
				customAction: 'table-row-insert',
				aliases: ['tabellenzeile', 'row'],
				keywords: 'tabellenzeile tabelle zeile row eintrag wert',
			},
			{
				id: 'table_footer',
				label: t('cocalculator', 'Table total'),
				description: t('cocalculator', 'Totals for table columns'),
				block: true,
				icon: 'Sigma',
				customAction: 'table-footer',
				aliases: ['tabellensumme', 'footer'],
				keywords: 'tabellensumme tabelle footer summe spaltensumme',
			},
		],
	},
	{
		id: 'visuals',
		title: t('cocalculator', 'Calculations & charts', {}, { sanitize: false }),
		icon: 'ChartBar',
		items: [
			{
				id: 'chart',
				label: t('cocalculator', 'Chart'),
				description: t('cocalculator', 'Bar, line or pie chart'),
				snippet: 'chart(vergleich; Zeile 1; Zeile 2)',
				block: true,
				icon: 'ChartBar',
				customAction: 'chart',
				aliases: ['diagramm', 'chart', 'grafik', 'plot'],
				keywords: 'diagramm chart grafik balkendiagramm liniendiagramm tortendiagramm kreisdiagramm auswertung visualisierung',
			},
			{
				id: 'bar',
				label: t('cocalculator', 'Progress bar'),
				description: t('cocalculator', 'Percentage progress bar'),
				snippet: 'bar(50%; "Fortschritt")',
				block: true,
				icon: 'ProgressCheck',
				customAction: 'bar',
				aliases: ['balken', 'fortschrittsbalken', 'fortschritt', 'bar'],
				keywords: 'fortschrittsbalken balken bar fortschritt prozent füllung ziel',
			},
			{
				id: 'tracker',
				label: t('cocalculator', 'Tracker'),
				description: t('cocalculator', 'Goals and habits by week or month', {}, { sanitize: false }),
				snippet: 'tracker(woche; "Ziel")',
				block: true,
				icon: 'Target',
				customAction: 'tracker',
				aliases: ['tracker', 'habit', 'gewohnheit'],
				keywords: 'tracker habits track gewohnheiten verfolgen ziel woche monat serie abhaken',
			},
			{
				id: 'counter',
				label: t('cocalculator', 'Counter'),
				description: t('cocalculator', 'Count using an adjustable step'),
				snippet: 'zaehler({"title":"","value":"0","step":"1"})',
				block: true,
				icon: 'Counter',
				customAction: 'counter',
				aliases: ['zähler', 'zaehler', 'counter', 'zählen'],
				keywords: 'zähler zaehler counter zählen schrittweite hochzählen herunterzählen',
			},
			{
				id: 'timer',
				label: t('cocalculator', 'Timer'),
				description: t('cocalculator', 'Start and stop time tracking'),
				snippet: 'timer("Aufgabe")',
				block: true,
				icon: 'TimerOutline',
				customAction: 'timer',
				aliases: ['timer', 'stoppuhr', 'zeiterfassung'],
				keywords: 'timer stoppuhr zeit stoppen messen dauer start stop time stopwatch minuten uhr zeiterfassung',
			},
			{
				id: 'field',
				label: t('cocalculator', 'Input field'),
				description: t('cocalculator', 'Interactive form input'),
				block: false,
				icon: 'TextBoxOutline',
				customAction: 'field',
				aliases: ['feld', 'eingabefeld', 'input', 'formular'],
				keywords: 'eingabefeld feld formular input zahl wert ausfüllen',
			},
		],
	},
]

export const BLOCK_ITEMS = BLOCK_CATEGORIES.flatMap(cat => cat.items)

const CODE_LANGUAGE_META = {
	php: {
		aliases: ['php'],
		detail: t('cocalculator', 'Code block with PHP syntax highlighting'),
		keywords: 'php <?php code quelltext skript web backend',
	},
	js: {
		aliases: ['js', 'javascript', 'node', 'nodejs'],
		detail: t('cocalculator', 'Code block with JavaScript syntax highlighting'),
		keywords: 'js javascript node nodejs frontend code quelltext skript',
	},
	ts: {
		aliases: ['ts', 'typescript'],
		detail: t('cocalculator', 'Code block with TypeScript syntax highlighting'),
		keywords: 'ts typescript code quelltext skript',
	},
	py: {
		aliases: ['py', 'python'],
		detail: t('cocalculator', 'Code block with Python syntax highlighting'),
		keywords: 'py python code quelltext skript daten',
	},
	sql: {
		aliases: ['sql', 'mysql', 'postgres', 'pgsql', 'sqlite'],
		detail: t('cocalculator', 'Code block for SQL queries'),
		keywords: 'sql mysql postgres pgsql sqlite datenbank query abfrage select code quelltext',
	},
	html: {
		aliases: ['html', 'htm'],
		detail: t('cocalculator', 'Code block for HTML markup'),
		keywords: 'html htm web markup seite code quelltext',
	},
	css: {
		aliases: ['css', 'scss', 'sass', 'less'],
		detail: t('cocalculator', 'Code block for CSS stylesheets'),
		keywords: 'css scss sass less style stylesheet design code quelltext',
	},
	shell: {
		aliases: ['shell', 'bash', 'sh', 'zsh', 'terminal', 'cli', 'git'],
		label: t('cocalculator', 'Code block: Shell / Bash'),
		detail: t('cocalculator', 'Terminal commands and shell scripts (Bash, Zsh, Sh)', {}, { sanitize: false }),
		keywords: 'shell bash sh zsh terminal cli git konsole befehl skript code quelltext',
	},
	json: {
		aliases: ['json'],
		detail: t('cocalculator', 'Code block for JSON data'),
		keywords: 'json daten objekt api konfiguration code quelltext',
	},
	yaml: {
		aliases: ['yaml', 'yml'],
		detail: t('cocalculator', 'Code block for YAML configuration'),
		keywords: 'yaml yml config konfiguration docker code quelltext',
	},
	xml: {
		aliases: ['xml', 'svg'],
		detail: t('cocalculator', 'Code block for XML or SVG markup'),
		keywords: 'xml svg markup daten code quelltext',
	},
	go: {
		aliases: ['go', 'golang'],
		detail: t('cocalculator', 'Code block with Go syntax highlighting'),
		keywords: 'go golang code quelltext',
	},
	java: {
		aliases: ['java'],
		detail: t('cocalculator', 'Code block with Java syntax highlighting'),
		keywords: 'java jvm code quelltext',
	},
	ruby: {
		aliases: ['ruby', 'rb'],
		detail: t('cocalculator', 'Code block with Ruby syntax highlighting'),
		keywords: 'ruby rb code quelltext skript',
	},
	plain: {
		aliases: ['plain', 'text', 'txt', 'standard', 'md', 'markdown'],
		label: t('cocalculator', 'Code block: plain text'),
		detail: t('cocalculator', 'Multiline text or code without syntax highlighting'),
		keywords: 'plain standard text txt markdown md code quelltext',
	},
}

export const CODE_LANGUAGE_SEARCH_ITEMS = CODE_LANGUAGES.map(lang => {
	const meta = CODE_LANGUAGE_META[lang.id] || { aliases: [lang.id], detail: t('cocalculator', 'Code block ({language})', { language: lang.label }, { escape: false, sanitize: false }), keywords: `code quelltext ${lang.id} ${lang.label}` }
	return {
		id: `code_lang_${lang.id}`,
		codeLanguage: lang.id,
		label: meta.label || t('cocalculator', 'Code block: {language}', { language: lang.label }, { escape: false, sanitize: false }),
		detail: meta.detail,
		badge: lang.id === 'plain' ? t('cocalculator', 'Plain text') : lang.label,
		icon: 'CodeTags',
		aliases: meta.aliases,
		keywords: meta.keywords,
	}
})

export const FUNCTION_CATEGORIES = [
	{
		id: 'math',
		title: t('cocalculator', 'Math & rounding', {}, { sanitize: false }),
		icon: 'Calculator',
		items: [
			{ id: 'sum', label: t('cocalculator', 'Sum · sum(a; b; c)'), snippet: 'sum(10; 20; 30)', detail: t('cocalculator', 'Add several values or ranges'), aliases: ['sum', 'summe'], keywords: 'sum summe addieren plus gesamt mathematik funktion' },
			{ id: 'average', label: t('cocalculator', 'Average · average(a; b; c)'), snippet: 'average(10; 20; 30)', detail: t('cocalculator', 'Arithmetic mean'), aliases: ['average', 'mittelwert', 'durchschnitt', 'avg'], keywords: 'average mittelwert durchschnitt avg arithmetisch funktion' },
			{ id: 'round', label: t('cocalculator', 'Round to two decimal places · round(x; 2)'), snippet: 'round(123.456; 2)', detail: t('cocalculator', 'Round to a fixed number of decimal places'), aliases: ['round', 'runden'], keywords: 'round runden nachkommastellen kaufmännisch dezimal' },
			{ id: 'round0', label: t('cocalculator', 'Round to an integer · round(x; 0)'), snippet: 'round(123.456; 0)', detail: t('cocalculator', 'Round to a whole number'), aliases: ['round0', 'ganzzahlig'], keywords: 'round runden ganze zahl ganzzahlig' },
			{ id: 'min', label: t('cocalculator', 'Minimum · min(a; b)'), snippet: 'min(10; 20; 5)', detail: t('cocalculator', 'Smallest value in the series'), aliases: ['min', 'minimum'], keywords: 'min minimum kleinster wert funktion' },
			{ id: 'max', label: t('cocalculator', 'Maximum · max(a; b)'), snippet: 'max(10; 20; 5)', detail: t('cocalculator', 'Largest value in the series'), aliases: ['max', 'maximum'], keywords: 'max maximum größter groesster wert funktion' },
			{ id: 'ceil', label: t('cocalculator', 'Round up · ceil(x)'), snippet: 'ceil(4.2)', detail: t('cocalculator', 'Next higher whole number'), aliases: ['ceil', 'aufrunden'], keywords: 'ceil aufrunden oben ganze zahl funktion' },
			{ id: 'floor', label: t('cocalculator', 'Round down · floor(x)'), snippet: 'floor(4.9)', detail: t('cocalculator', 'Next lower whole number'), aliases: ['floor', 'abrunden'], keywords: 'floor abrunden unten ganze zahl funktion' },
			{ id: 'abs', label: t('cocalculator', 'Absolute value · abs(x)'), snippet: 'abs(-15)', detail: t('cocalculator', 'Magnitude without the sign'), aliases: ['abs', 'betrag', 'absolutwert'], keywords: 'abs betrag absolutwert positiv vorzeichen funktion' },
			{ id: 'sqrt', label: t('cocalculator', 'Square root · sqrt(x)'), snippet: 'sqrt(144)', detail: t('cocalculator', 'Calculate the square root'), aliases: ['sqrt', 'wurzel', 'quadratwurzel'], keywords: 'sqrt wurzel quadratwurzel mathematik funktion' },
			{ id: 'roundto', label: t('cocalculator', 'Round to a fixed increment · 1,03 EUR auf 0,05 EUR runden'), snippet: '1,03 EUR auf 0,05 EUR runden', detail: t('cocalculator', 'Round to a fixed interval'), aliases: ['roundto', 'rundungsschritt'], keywords: 'roundto rundungsschritt intervall schritt runden cent rappen' },
			{ id: 'floorto', label: t('cocalculator', 'Round down to an increment · floorto(37; 10)'), snippet: 'floorto(37; 10)', detail: t('cocalculator', 'Round down in fixed steps'), aliases: ['floorto', 'schritt-abrunden'], keywords: 'floorto schritt intervall abrunden' },
			{ id: 'tagsum', label: t('cocalculator', 'Sum by tag · tagsum("Reise")'), snippet: 'tagsum("Reise")', detail: t('cocalculator', 'Matching calculation rows in the current area'), aliases: ['tagsum', 'tag-summe'], keywords: 'tagsum tag hashtag summe gruppieren kategorie auswertung' },
			{ id: 'tagaverage', label: t('cocalculator', 'Average by tag · tagaverage("Reise")'), snippet: 'tagaverage("Reise")', detail: t('cocalculator', 'Matching calculation rows in the current area'), aliases: ['tagaverage', 'tag-durchschnitt'], keywords: 'tagaverage tag hashtag durchschnitt mittelwert gruppieren auswertung' },
		],
	},
	{
		id: 'finance',
		title: t('cocalculator', 'Finance, percentages & VAT', {}, { sanitize: false }),
		icon: 'Percent',
		items: [
			{ id: 'add_percent', label: t('cocalculator', 'Markup (+20%) · 150 EUR + 20%'), snippet: '150 EUR + 20%', detail: t('cocalculator', 'Add a percentage'), aliases: ['aufschlag'], keywords: 'aufschlag prozent plus dazurechnen preis finanzen' },
			{ id: 'sub_percent', label: t('cocalculator', 'Discount (−20%) · 150 EUR - 20%'), snippet: '150 EUR - 20%', detail: t('cocalculator', 'Subtract a percentage'), aliases: ['abzug', 'rabatt abziehen', 'subtract a discount'], keywords: 'rabatt skonto prozent minus abziehen nachlass preis' },
			{ id: 'discount_natural', label: t('cocalculator', 'Apply a discount · 100 EUR mit 20% Rabatt'), snippet: '100 EUR mit 20% Rabatt', detail: t('cocalculator', 'Calculate the price after a discount'), aliases: ['rabatt', 'rabatt-berechnen'], keywords: 'rabatt prozent endpreis preis nachlass mit rabatt' },
			{ id: 'percent_of', label: t('cocalculator', 'Percentage of an amount · 15% von 250 EUR'), snippet: '15% von 250 EUR', detail: t('cocalculator', 'Calculate the portion'), aliases: ['prozent', 'prozentwert'], keywords: 'prozent prozentwert anteil von berechnen' },
			{ id: 'percent_share', label: t('cocalculator', 'Percentage rate · 50 EUR als % von 200 EUR'), snippet: '50 EUR als % von 200 EUR', detail: t('cocalculator', 'Ratio as a percentage'), aliases: ['prozentanteil', 'prozentsatz'], keywords: 'prozentsatz prozentanteil verhältnis anteil wie viel prozent' },
			{ id: 'percent_change', label: t('cocalculator', 'Percentage change · von 80 auf 100 in Prozent'), snippet: 'von 80 auf 100 in Prozent', detail: t('cocalculator', 'Increase or decrease from the original value'), aliases: ['prozentänderung', 'prozentaenderung'], keywords: 'prozentänderung prozentaenderung zunahme abnahme steigerung wachstum unterschied' },
			{ id: 'base_value', label: t('cocalculator', 'Find the original amount · 100 sind 20% von was?'), snippet: '100 sind 20% von was?', detail: t('cocalculator', 'Find the original amount from a portion and a percentage'), aliases: ['grundwert'], keywords: 'grundwert rückrechnung rueckrechnung ursprung sind prozent von was' },
			{ id: 'vat_amount', label: t('cocalculator', 'VAT amount · 100 EUR * 20%'), snippet: '100 EUR * 20%', detail: t('cocalculator', 'Calculate the tax on a net price at the example rate of 20%'), aliases: ['mehrwertsteuer berechnen', 'mwst berechnen', 'umsatzsteuer berechnen', 'calculate vat'], keywords: 'steuerbetrag nettobetrag steuersatz ust vat tax amount' },
			{ id: 'netto_brutto', label: t('cocalculator', 'Net to gross · 100 EUR netto in brutto'), snippet: '100 EUR netto in brutto', detail: t('cocalculator', 'Add VAT (default 20%)'), aliases: ['netto', 'brutto', 'mwst', 'ust'], keywords: 'netto brutto mwst mehrwertsteuer umsatzsteuer ust steuer finanzen' },
			{ id: 'brutto_netto', label: t('cocalculator', 'Gross to net · 120 EUR brutto in netto'), snippet: '120 EUR brutto in netto', detail: t('cocalculator', 'Remove VAT'), aliases: ['brutto-netto'], keywords: 'brutto netto mwst mehrwertsteuer umsatzsteuer ust steuer herausrechnen' },
			{ id: 'currency', label: t('cocalculator', 'Currency conversion · 100 EUR in USD'), snippet: '100 EUR in USD', detail: t('cocalculator', 'Use current exchange rates'), aliases: ['währung', 'waehrung', 'wechselkurs', 'kurs'], keywords: 'währung waehrung wechselkurs euro dollar usd chf gbp bitcoin btc eth krypto crypto gold silber xau xag edelmetall umrechnen geld devisen' },
			{ id: 'compound', label: t('cocalculator', 'Compound interest · 1000 EUR * (1 + 3%) ^ 5'), snippet: '1000 EUR * (1 + 3%) ^ 5', detail: t('cocalculator', 'Growth over several years'), aliases: ['zinseszins', 'zinsen'], keywords: 'zinseszins zinsen rendite kapital wachstum finanzen' },
		],
	},
	{
		id: 'date',
		title: t('cocalculator', 'Dates & calendars', {}, { sanitize: false }),
		icon: 'CalendarMonthOutline',
		items: [
			{ id: 'date_add', label: t('cocalculator', 'Add to a date · Heute + 14 Tage'), snippet: 'Heute + 14 Tage', detail: t('cocalculator', 'Calculate a future date'), aliases: ['datum-addieren'], keywords: 'datum kalender heute tage wochen addieren zukunft termin' },
			{ id: 'date_sub', label: t('cocalculator', 'Subtract from a date · Heute - 3 Wochen'), snippet: 'Heute - 3 Wochen', detail: t('cocalculator', 'Calculate a past date'), aliases: ['datum-subtrahieren'], keywords: 'datum kalender heute wochen tage abziehen vergangenheit' },
			{ id: 'workdays_shift', label: t('cocalculator', 'Offset by working days · Heute in 5 Arbeitstagen'), snippet: 'Heute in 5 Arbeitstagen', detail: t('cocalculator', 'Skip weekends'), aliases: ['arbeitstermin'], keywords: 'arbeitstage werktage verschieben termin wochenende business' },
			{ id: 'workdays_between', label: t('cocalculator', 'Count working days · Arbeitstage zwischen 01.11.2026 und 15.11.2026'), snippet: 'Arbeitstage zwischen 01.11.2026 und 15.11.2026', detail: t('cocalculator', 'Count Monday to Friday only'), aliases: ['arbeitstage', 'werktage'], keywords: 'arbeitstage werktage zählen zwischen zeitraum montag freitag' },
			{ id: 'days_between', label: t('cocalculator', 'Days between dates · Tage zwischen Heute und 31.12.2026'), snippet: 'Tage zwischen Heute und 31.12.2026', detail: t('cocalculator', 'Calculate calendar days'), aliases: ['datumsabstand', 'tage-zwischen'], keywords: 'tage zwischen daten datumsabstand differenz zeitraum kalender' },
			{ id: 'countdown', label: t('cocalculator', 'Countdown · Tage bis 31.12.2026'), snippet: 'Tage bis 31.12.2026', detail: t('cocalculator', 'Days remaining'), aliases: ['countdown', 'tage-bis'], keywords: 'countdown tage bis seit termin restzeit verbleibend' },
			{ id: 'kw', label: t('cocalculator', 'Calendar week · Kalenderwoche von Heute'), snippet: 'Kalenderwoche von Heute', detail: t('cocalculator', 'ISO week number'), aliases: ['kalenderwoche'], keywords: 'kalenderwoche kw woche heute iso datum' },
			{ id: 'weekday', label: t('cocalculator', 'Day of the week · Nächster Freitag'), snippet: 'Nächster Freitag', detail: t('cocalculator', 'Find the next occurrence of a weekday'), aliases: ['wochentag'], keywords: 'wochentag montag dienstag mittwoch donnerstag freitag samstag sonntag nächster' },
			{ id: 'monthend', label: t('cocalculator', 'End of month · Monatsende von Heute'), snippet: 'Monatsende von Heute', detail: t('cocalculator', 'Last day of the month'), aliases: ['monatsende'], keywords: 'monatsende letzter tag monat heute datum' },
			{ id: 'monthstart', label: t('cocalculator', 'Start of month · Monatsanfang von Heute'), snippet: 'Monatsanfang von Heute', detail: t('cocalculator', 'First day of the month'), aliases: ['monatsanfang'], keywords: 'monatsanfang erster tag monat heute datum' },
			{ id: 'month_add', label: t('cocalculator', 'Add months · Heute + 3 Monate'), snippet: 'Heute + 3 Monate', detail: t('cocalculator', 'Shift a date by calendar months'), aliases: ['monate'], keywords: 'monate addieren heute datum verschieben' },
			{ id: 'month_day_combo', label: t('cocalculator', 'Months and days · Heute in 1 Monat und 3 Tagen'), snippet: 'Heute in 1 Monat und 3 Tagen', detail: t('cocalculator', 'Shift by months first, then days'), aliases: ['kalenderzeitraum'], keywords: 'monate und tage kombinieren heute in monat tagen planung' },
			{ id: 'days_in_month', label: t('cocalculator', 'Days in month · TageImMonat(Heute)'), snippet: 'TageImMonat(Heute)', detail: t('cocalculator', 'Find the length of a month'), aliases: ['tage-im-monat', 'tageimmonat'], keywords: 'tage im monat tageimmonat tageimquartal monatslänge kalender' },
			{ id: 'inclusive_period', label: t('cocalculator', 'Inclusive period · von 01.10.2026 bis 10.10.2026 inklusive'), snippet: 'von 01.10.2026 bis 10.10.2026 inklusive', detail: t('cocalculator', 'Count the start and end dates'), aliases: ['inklusive-zeitraum', 'inklusive'], keywords: 'zeitraum inklusive von bis tage mitzählen urlaub kalender' },
			{ id: 'workhours', label: t('cocalculator', 'Working hours · workhours(01.10.2026; 10.10.2026; 8 h)'), snippet: 'workhours(01.10.2026; 10.10.2026; 8 h)', detail: t('cocalculator', 'Working hours in the period'), aliases: ['workhours', 'arbeitsstunden'], keywords: 'workhours arbeitsstunden arbeitstage stunden pensum zeitraum' },
		],
	},
	{
		id: 'time',
		title: t('cocalculator', 'Time & duration', {}, { sanitize: false }),
		icon: 'ClockOutline',
		items: [
			{ id: 'rel_time', label: t('cocalculator', 'Relative time · Jetzt vor 5 Stunden'), snippet: 'Jetzt vor 5 Stunden', detail: t('cocalculator', 'Offset the current time'), aliases: ['relative-uhrzeit'], keywords: 'relative zeit uhrzeit jetzt vor nach stunden minuten' },
			{ id: 'time_add', label: t('cocalculator', 'Add to a time · 08:30 + 4 Stunden 15 Minuten'), snippet: '08:30 + 4 Stunden 15 Minuten', detail: t('cocalculator', 'Find the end time'), aliases: ['uhrzeit'], keywords: 'uhrzeit addieren plus stunden minuten endzeit dauer' },
			{ id: 'time_diff', label: t('cocalculator', 'Duration · 17:00 - 08:30 in Stunden'), snippet: '17:00 - 08:30 in Stunden', detail: t('cocalculator', 'Time between two clock times'), aliases: ['zeitdifferenz'], keywords: 'zeitspanne dauer differenz uhrzeit stunden arbeitszeit' },
			{ id: 'time_span_midnight', label: t('cocalculator', 'Time range · von 22:00 bis 02:00'), snippet: 'von 22:00 bis 02:00', detail: t('cocalculator', 'Start to end, including overnight'), aliases: ['zeitspanne', 'mitternacht'], keywords: 'uhrzeitspanne zeitspanne von bis mitternacht nachtschicht dauer' },
			{ id: 'worktime', label: t('cocalculator', 'Working time with a break · (17:00 - 08:30) - 45 Minuten'), snippet: '(17:00 - 08:30) - 45 Minuten', detail: t('cocalculator', 'Net working time'), aliases: ['arbeitszeit', 'pause'], keywords: 'arbeitszeit pause netto stundenzettel' },
			{ id: 'min_to_hours', label: t('cocalculator', 'Minutes to hours · 45 Minuten in Stunden'), snippet: '45 Minuten in Stunden', detail: t('cocalculator', 'Decimal hours (e.g. 0.75 h)'), aliases: ['dauer', 'dezimalstunden'], keywords: 'minuten in stunden dezimalstunden dauer umrechnen' },
			{ id: 'hours_to_min', label: t('cocalculator', 'Hours to minutes · 2.5 Stunden in Minuten'), snippet: '2.5 Stunden in Minuten', detail: t('cocalculator', 'Duration in minutes (e.g. 150 min)'), aliases: ['stunden-in-minuten'], keywords: 'stunden in minuten dauer umrechnen' },
			{ id: 'days_to_hours', label: t('cocalculator', 'Days to hours · 3 Tage in Stunden'), snippet: '3 Tage in Stunden', detail: t('cocalculator', 'Duration in hours (72 h)'), aliases: ['tage-in-stunden'], keywords: 'tage in stunden dauer umrechnen' },
			{ id: 'time_round', label: t('cocalculator', 'Round a duration · 83 min auf 15 min aufrunden'), snippet: '83 min auf 15 min aufrunden', detail: t('cocalculator', 'Round up to a fixed interval, such as a quarter of an hour'), aliases: ['zeitrundung', 'ceilto', 'takt'], keywords: 'zeitrundung ceilto takt viertelstunde 15 min aufrunden abrechnung' },
		],
	},
	{
		id: 'units',
		title: t('cocalculator', 'Units & conversions', {}, { sanitize: false }),
		icon: 'ScaleBalance',
		items: [
			{ id: 'length', label: t('cocalculator', 'Length · 100 km in Meilen'), snippet: '100 km in Meilen', detail: t('cocalculator', 'Kilometers to miles (or meters, inches)'), aliases: ['einheiten', 'länge', 'laenge', 'imperial'], keywords: 'länge laenge einheiten kilometer meilen meter cm zoll inch foot feet imperial umrechnen' },
			{ id: 'weight', label: t('cocalculator', 'Mass & weight · 50 kg in lbs', {}, { sanitize: false }), snippet: '50 kg in lbs', detail: t('cocalculator', 'Kilograms to pounds'), aliases: ['gewicht', 'masse'], keywords: 'gewicht masse kilogramm kg gramm pfund lbs oz unzen umrechnen' },
			{ id: 'area', label: t('cocalculator', 'Area conversion · 100 m^2 in Quadratfuß'), snippet: '100 m^2 in Quadratfuß', detail: t('cocalculator', 'Convert square meters'), aliases: ['fläche', 'flaeche'], keywords: 'fläche flaeche quadratmeter m2 hektar quadratfuß umrechnen' },
			{ id: 'temp', label: t('cocalculator', 'Temperature · 25 °C in °F'), snippet: '25 °C in °F', detail: t('cocalculator', 'Celsius to Fahrenheit'), aliases: ['temperatur', 'celsius', 'fahrenheit'], keywords: 'temperatur grad celsius fahrenheit kelvin umrechnen' },
			{ id: 'data', label: t('cocalculator', 'Data storage · 1000 MB in GB'), snippet: '1000 MB in GB', detail: t('cocalculator', 'Megabytes to gigabytes'), aliases: ['datenmenge', 'speicher'], keywords: 'datenspeicher datenmenge mb gb tb mib gib byte bit binär umrechnen' },
			{ id: 'download_time', label: t('cocalculator', 'Transfer time · 1 GB / (100 Mbit/s) in s'), snippet: '1 GB / (100 Mbit/s) in s', detail: t('cocalculator', 'Calculate download or transfer time'), aliases: ['download', 'übertragungszeit', 'mbit'], keywords: 'übertragungszeit download upload netzwerk mbit gbit bandbreite geschwindigkeit' },
			{ id: 'speed', label: t('cocalculator', 'Speed · 100 km/h in m/s'), snippet: '100 km/h in m/s', detail: t('cocalculator', 'Speed units'), aliases: ['geschwindigkeit', 'kmh'], keywords: 'geschwindigkeit kmh ms mph knoten umrechnen' },
			{ id: 'power', label: t('cocalculator', 'Power · 50 kW in PS'), snippet: '50 kW in PS', detail: t('cocalculator', 'Kilowatts to horsepower'), aliases: ['leistung', 'ps'], keywords: 'leistung kw ps kilowatt pferdestärken watt umrechnen' },
			{ id: 'energy_consumption', label: t('cocalculator', 'Energy consumption · 2 kW * 3 h'), snippet: '2 kW * 3 h', detail: t('cocalculator', 'Power × time gives electricity consumption in kWh'), aliases: ['energie', 'stromverbrauch', 'kwh'], keywords: 'energie energieverbrauch strom stromverbrauch leistung kw kwh watt stunden' },
			{ id: 'rate_calc', label: t('cocalculator', 'Hourly rate · 50 EUR pro Stunde * 3 Stunden'), snippet: '50 EUR pro Stunde * 3 Stunden', detail: t('cocalculator', 'Amount per unit of time × duration'), aliases: ['rate', 'stundensatz', 'honorar'], keywords: 'stundensatz rate honorar pro stunde tagessatz abrechnung kosten' },
		],
	},
	{
		id: 'logic',
		title: t('cocalculator', 'Logic & conditions', {}, { sanitize: false }),
		icon: 'FunctionVariant',
		items: [
			{ id: 'if_else', label: t('cocalculator', 'Condition · wenn wert > 100 dann 10 sonst 0', {}, { sanitize: false }), snippet: 'wenn wert > 100 dann 10 sonst 0', detail: t('cocalculator', 'Choose between two cases'), aliases: ['wenn', 'if', 'bedingung'], keywords: 'bedingung wenn dann sonst if then else logik fallunterscheidung' },
			{ id: 'if_text', label: t('cocalculator', 'Conditional text · wenn 12 >= 10 dann "Rabatt" sonst "Normalpreis"', {}, { sanitize: false }), snippet: 'wenn 12 >= 10 dann "Rabatt" sonst "Normalpreis"', detail: t('cocalculator', 'Return text or a status based on a condition'), aliases: ['wenn-text', 'status'], keywords: 'wenn dann sonst text status hinweis ausgabe rabatt normalpreis' },
			{ id: 'elseif_chain', label: t('cocalculator', 'Multiple conditions · if 12 >= 20 then 20% elseif 12 >= 10 then 10% else 0%', {}, { sanitize: false }), snippet: 'if 12 >= 20 then 20% elseif 12 >= 10 then 10% else 0%', detail: t('cocalculator', 'Use the first matching condition'), aliases: ['elseif', 'sonstwenn', 'staffel'], keywords: 'elseif sonstwenn mehrere bedingungen staffel if then else' },
			{ id: 'compare', label: t('cocalculator', 'Comparison · umsatz >= ziel', {}, { sanitize: false }), snippet: 'umsatz >= ziel', detail: t('cocalculator', 'Returns true (1) or false (0)'), aliases: ['vergleich'], keywords: 'vergleich größer kleiner gleich >= <= > < wahr falsch ja nein' },
			{ id: 'equality', label: t('cocalculator', 'Equality · status == "fertig"'), snippet: 'status == "fertig"', detail: t('cocalculator', 'Compare text or values'), aliases: ['gleichheit'], keywords: 'gleichheit == != identisch textvergleich status' },
		],
	},
]

export const DATA_ITEMS = [
	{ id: 'date', label: t('cocalculator', 'Current date'), key: 'datum', format: '01.01.2026', icon: 'CalendarTodayOutline', aliases: ['datum', 'heute'], keywords: 'heutiges datum heute aktuell tag' },
	{ id: 'iso', label: t('cocalculator', 'ISO date'), key: 'iso', format: '2026-01-01', icon: 'CalendarTodayOutline', aliases: ['iso'], keywords: 'iso datum jahr monat tag' },
	{ id: 'time', label: t('cocalculator', 'Current time'), key: 'zeit', format: '12:00', icon: 'ClockOutline', aliases: ['zeit', 'uhrzeit'], keywords: 'aktuelle uhrzeit zeit stunde minute' },
	{ id: 'now', label: t('cocalculator', 'Date & time', {}, { sanitize: false }), key: 'jetzt', format: '01.01.2026 12:00', icon: 'CalendarClockOutline', aliases: ['jetzt', 'now'], keywords: 'datum und uhrzeit jetzt zeitstempel' },
	{ id: 'kw', label: t('cocalculator', 'Calendar week'), key: 'kw', format: 'KW 1', icon: 'CalendarMonthOutline', aliases: ['kw'], keywords: 'kalenderwoche kw aktuell' },
	{ id: 'user', label: t('cocalculator', 'Username'), key: 'benutzer', format: 'Benutzer', icon: 'AccountOutline', aliases: ['benutzer', 'user', 'autor'], keywords: 'benutzername benutzer autor name' },
]

export const PLACEHOLDER_ITEMS = PLACEHOLDER_DEFINITIONS.map(def => ({
	id: `ph_${def.id.replace(/[:-]/g, '_')}`,
	key: def.key,
	label: t('cocalculator', 'Placeholder {token}', { token: `{{${def.key}}}` }, { escape: false, sanitize: false }),
	snippet: `{{${def.key}}}`,
	detail: def.description,
	aliases: [`{{${def.key}}}`, def.key],
	keywords: `platzhalter dynamisch {{${def.key}}} ${def.key} ${(def.aliases || []).join(' ')} ${def.description}`,
}))

export const TOTAL_ITEMS = [
	{
		id: 'subtotal',
		label: t('cocalculator', 'Subtotal'),
		detail: t('cocalculator', 'Current section up to this row (subtotal)'),
		snippet: 'Zwischensumme: subtotal()',
		block: true,
		icon: 'Sigma',
		aliases: ['zwischensumme', 'subtotal'],
		keywords: 'zwischensumme subtotal abschnitt summe teilbetrag',
	},
	{
		id: 'total',
		label: t('cocalculator', 'Grand total'),
		detail: t('cocalculator', 'Add all calculation rows (total)'),
		snippet: 'Gesamtsumme: total()',
		block: true,
		icon: 'Sigma',
		aliases: ['gesamtsumme', 'bereichssumme', 'total'],
		keywords: 'gesamtsumme bereichssumme total endsumme alle summieren',
	},
	{
		id: 'named_subtotal',
		label: t('cocalculator', 'Named subtotal'),
		detail: t('cocalculator', 'Subtotal as a variable (subtotal)'),
		snippet: 'reise = subtotal()',
		block: true,
		selectName: true,
		icon: 'Variable',
		aliases: ['benannte-zwischensumme'],
		keywords: 'benannte zwischensumme variable subtotal referenz',
	},
	{
		id: 'named_total',
		label: t('cocalculator', 'Named grand total'),
		detail: t('cocalculator', 'Grand total as a variable (total)'),
		snippet: 'gesamt = total()',
		block: true,
		selectName: true,
		icon: 'Variable',
		aliases: ['benannte-gesamtsumme', 'benannte-bereichssumme'],
		keywords: 'benannte gesamtsumme bereichssumme variable total referenz',
	},
	{
		id: 'line_ref',
		label: t('cocalculator', 'Row reference (@)'),
		detail: t('cocalculator', 'Reference a result from another row'),
		snippet: '@',
		block: false,
		icon: 'Target',
		aliases: ['zeilenbezug', '@', 'bezug', 'referenz'],
		keywords: 'zeilenbezug @ bezug referenz ergebnis zeile verknüpfen',
	},
]

const TRANSFORM_SEARCH_ITEMS = [
	{
		id: 'tr_heading1',
		transformType: 'heading1',
		label: t('cocalculator', 'Heading 1 (H1)'),
		detail: t('cocalculator', 'Format the row as a main heading (# )'),
		icon: 'FormatHeader1',
		aliases: ['h1', 'überschrift', 'ueberschrift', 'titel'],
		keywords: 'umwandeln konvertieren h1 überschrift ueberschrift titel hauptüberschrift struktur #',
	},
	{
		id: 'tr_heading2',
		transformType: 'heading2',
		label: t('cocalculator', 'Heading 2 (H2)'),
		detail: t('cocalculator', 'Format the row as a section heading (## )'),
		icon: 'FormatHeader2',
		aliases: ['h2', 'überschrift-2', 'unterüberschrift'],
		keywords: 'umwandeln konvertieren h2 überschrift ueberschrift unterüberschrift abschnitt struktur ##',
	},
	{
		id: 'tr_heading3',
		transformType: 'heading3',
		label: t('cocalculator', 'Heading 3 (H3)'),
		detail: t('cocalculator', 'Format the row as a subheading (### )'),
		icon: 'FormatHeader3',
		aliases: ['h3', 'überschrift-3'],
		keywords: 'umwandeln konvertieren h3 überschrift ueberschrift klein struktur ###',
	},
	{
		id: 'tr_checklist',
		transformType: 'checklist',
		label: t('cocalculator', 'Checklist'),
		detail: t('cocalculator', 'Format the row as a checkable task (- [ ])'),
		icon: 'CheckboxMarkedOutline',
		aliases: ['checkliste', 'todo', 'aufgabe', 'task', 'checkbox'],
		keywords: 'umwandeln konvertieren checkliste todo aufgabe abhaken checkbox task haken liste',
	},
	{
		id: 'tr_bullet_list',
		transformType: 'bullet_list',
		label: t('cocalculator', 'Bullet points'),
		detail: t('cocalculator', 'Format the row as a bullet point (* )'),
		icon: 'FormatListBulleted',
		aliases: ['aufzählung', 'aufzaehlung', 'liste', 'stichpunkte', 'bullet'],
		keywords: 'umwandeln konvertieren aufzählung aufzaehlung liste stichpunkte punkte bullet',
	},
	{
		id: 'tr_numbered_list',
		transformType: 'numbered_list',
		label: t('cocalculator', 'Numbered list'),
		detail: t('cocalculator', 'Format the row as a numbered item (1. )'),
		icon: 'FormatListNumbered',
		aliases: ['nummerierte-liste', 'nummeriert', 'schritte'],
		keywords: 'umwandeln konvertieren nummerierte liste zahlen schritte reihenfolge 1.',
	},
	{
		id: 'tr_callout',
		transformType: 'callout',
		label: t('cocalculator', 'Callout / note'),
		detail: t('cocalculator', 'Convert the row to a callout'),
		icon: 'AlertCircleOutline',
		aliases: ['infobox', 'callout', 'hinweis', 'kasten', 'box'],
		keywords: 'umwandeln konvertieren infobox callout hinweis warnung tipp kasten notiz alert note info',
	},
	{
		id: 'tr_quote',
		transformType: 'quote',
		label: t('cocalculator', 'Quote'),
		detail: t('cocalculator', 'Format the row as a quote (> )', {}, { sanitize: false }),
		icon: 'FormatQuoteClose',
		aliases: ['zitat', 'quote'],
		keywords: 'umwandeln konvertieren zitat quote spruch einschub text >',
	},
	{
		id: 'tr_code',
		transformType: 'code',
		label: t('cocalculator', 'Code block'),
		detail: t('cocalculator', 'Convert the row to a code block'),
		icon: 'CodeTags',
		aliases: ['code', 'quelltext', 'codeblock'],
		keywords: 'umwandeln konvertieren code quelltext snippet programmierung skript befehl block',
	},
	{
		id: 'tr_plain',
		transformType: 'plain',
		label: t('cocalculator', 'Plain text'),
		detail: t('cocalculator', 'Remove row formatting'),
		icon: 'TextBoxOutline',
		aliases: ['reiner-text', 'normal'],
		keywords: 'umwandeln konvertieren reiner text formatierung entfernen normal',
	},
]

export const INLINE_FORMAT_ITEMS = [
	{
		id: 'fmt_bold',
		formatId: 'bold',
		label: t('cocalculator', 'Bold formatting'),
		detail: t('cocalculator', 'Make text bold (**text**) · Cmd+B'),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatBold',
		wrapOpen: '**',
		wrapClose: '**',
		placeholder: 'Text',
		aliases: ['fett', 'bold', 'b', 'stark'],
		keywords: 'fett bold stark dick markieren formatieren bearbeiten text **',
	},
	{
		id: 'fmt_italic',
		formatId: 'italic',
		label: t('cocalculator', 'Italic formatting'),
		detail: t('cocalculator', 'Italicize text (*text*) · Cmd+I'),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatItalic',
		wrapOpen: '*',
		wrapClose: '*',
		placeholder: 'Text',
		aliases: ['kursiv', 'italic', 'i', 'schräg'],
		keywords: 'kursiv italic schräg betont formatieren bearbeiten text *',
	},
	{
		id: 'fmt_underline',
		formatId: 'underline',
		label: t('cocalculator', 'Underline formatting'),
		detail: t('cocalculator', 'Underline text (<u>text</u>) · Cmd+U', {}, { sanitize: false }),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatUnderline',
		wrapOpen: '<u>',
		wrapClose: '</u>',
		placeholder: 'Text',
		aliases: ['unterstrichen', 'underline', 'u'],
		keywords: 'unterstrichen underline linie unten formatieren bearbeiten text',
	},
	{
		id: 'fmt_strike',
		formatId: 'strike',
		label: t('cocalculator', 'Strikethrough formatting'),
		detail: t('cocalculator', 'Strike through text (~~text~~)'),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatStrikethrough',
		wrapOpen: '~~',
		wrapClose: '~~',
		placeholder: 'Text',
		aliases: ['durchgestrichen', 'strike', 'strikethrough', 'streichen'],
		keywords: 'durchgestrichen strike strikethrough streichen erledigt formatieren bearbeiten ~~',
	},
	{
		id: 'fmt_highlight',
		formatId: 'highlight',
		label: t('cocalculator', 'Highlight text'),
		detail: t('cocalculator', 'Mark text with color (==text==)'),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatColorHighlight',
		wrapOpen: '==',
		wrapClose: '==',
		placeholder: 'Text',
		aliases: ['hervorheben', 'marker', 'textmarker', 'highlight', 'markieren'],
		keywords: 'hervorheben marker textmarker highlight markieren gelb hintergrund formatieren bearbeiten ==',
	},
	{
		id: 'fmt_inline_code',
		formatId: 'inline_code',
		label: t('cocalculator', 'Inline code'),
		detail: t('cocalculator', 'Short code fragment within text (`code`)'),
		badge: t('cocalculator', 'Formatting'),
		icon: 'CodeTags',
		wrapOpen: '`',
		wrapClose: '`',
		placeholder: 'Code',
		aliases: ['inline-code', 'code-inline', 'backtick', 'monospace'],
		keywords: 'inline code backtick monospace variabel befehl im text formatieren bearbeiten',
	},
	{
		id: 'fmt_superscript',
		formatId: 'superscript',
		label: t('cocalculator', 'Superscript'),
		detail: t('cocalculator', 'Superscript text (<sup>text</sup>)', {}, { sanitize: false }),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatSuperscript',
		wrapOpen: '<sup>',
		wrapClose: '</sup>',
		placeholder: 'Text',
		aliases: ['hochgestellt', 'superscript', 'sup', 'exponent'],
		keywords: 'hochgestellt superscript sup exponent potenz oben formatieren bearbeiten',
	},
	{
		id: 'fmt_subscript',
		formatId: 'subscript',
		label: t('cocalculator', 'Subscript'),
		detail: t('cocalculator', 'Subscript text (<sub>text</sub>)', {}, { sanitize: false }),
		badge: t('cocalculator', 'Formatting'),
		icon: 'FormatSubscript',
		wrapOpen: '<sub>',
		wrapClose: '</sub>',
		placeholder: 'Text',
		aliases: ['tiefgestellt', 'subscript', 'sub', 'index'],
		keywords: 'tiefgestellt subscript sub index unten chemie formel formatieren bearbeiten',
	},
	{
		id: 'fmt_link',
		formatId: 'link',
		label: t('cocalculator', 'Insert link'),
		detail: t('cocalculator', 'Link a web address or email ([link](https://)) · Cmd+K'),
		badge: t('cocalculator', 'Inline'),
		icon: 'LinkVariant',
		isLink: true,
		aliases: ['link', 'url', 'href', 'webseite', 'hyperlink'],
		keywords: 'link url href webseite hyperlink adresse einfügen verknüpfen https bearbeiten',
	},
	{
		id: 'fmt_tag',
		formatId: 'tag',
		label: t('cocalculator', 'Insert tag / category (#)'),
		detail: t('cocalculator', 'Mark a calculation row with #tag for tagsum() / tagaverage()'),
		badge: t('cocalculator', 'Inline'),
		icon: 'TagOutline',
		wrapOpen: '#',
		wrapClose: '',
		placeholder: 'Reise',
		aliases: ['tag', 'hashtag', 'kategorie', 'label'],
		keywords: 'tag hashtag kategorie label gruppieren # reise projekt inline',
	},
	{
		id: 'fmt_comment',
		formatId: 'inline_comment',
		label: t('cocalculator', 'Comment at end of row (//)'),
		detail: t('cocalculator', 'Explanation next to a calculation (// comment)'),
		badge: t('cocalculator', 'Inline'),
		icon: 'CommentOutline',
		wrapOpen: '// ',
		wrapClose: '',
		placeholder: 'Kommentar',
		aliases: ['kommentar', 'comment', 'hinweis-zeile'],
		keywords: 'kommentar comment // notiz erklärung neben rechnung inline',
	},
	{
		id: 'fmt_soft_break',
		formatId: 'soft_break',
		label: t('cocalculator', 'Soft line break'),
		detail: t('cocalculator', 'New line within the same row number (Shift+Enter)'),
		badge: t('cocalculator', 'Edit'),
		icon: 'KeyboardReturn',
		rawInsert: '\u2028',
		aliases: ['zeilenumbruch', 'umbruch', 'softbreak', 'br'],
		keywords: 'weicher zeilenumbruch umbruch shift enter neue zeile in zelle bearbeiten',
	},
]

function scoreCandidate(candidate, cleanQuery, tokens) {
	const labelLower = (candidate.label || '').toLocaleLowerCase('de')
	const detailLower = (candidate.detail || '').toLocaleLowerCase('de')
	const snippetLower = (candidate.snippet || '').toLocaleLowerCase('de')
	const keywordsLower = (candidate.keywords || '').toLocaleLowerCase('de')
	const aliases = (candidate.aliases || []).map(a => String(a).toLocaleLowerCase('de'))
	const haystack = `${labelLower} ${detailLower} ${snippetLower} ${keywordsLower} ${aliases.join(' ')}`

	if (!tokens.every(token => haystack.includes(token))) {
		return -1
	}

	let score = candidate.priority || 10

	if (aliases.includes(cleanQuery) || labelLower === cleanQuery) {
		score += 100
	} else if (aliases.some(a => a.startsWith(cleanQuery))) {
		score += 75
	} else if (labelLower.startsWith(cleanQuery)) {
		score += 70
	} else if (labelLower.split(/[\s·:()/-]+/).some(word => word.startsWith(cleanQuery))) {
		score += 55
	} else if (keywordsLower.split(/\s+/).some(word => word.startsWith(cleanQuery))) {
		score += 40
	} else if (labelLower.includes(cleanQuery)) {
		score += 30
	} else if (snippetLower.includes(cleanQuery)) {
		score += 25
	} else {
		score += 10
	}

	return score
}

// Build insertion results from the actual element menu. The general catalog
// also includes conversions and deliberately omits their insertion equivalents.
const formattingGroup = {
	id: 'formatting',
	title: t('cocalculator', 'Text and inline formatting', {}, { sanitize: false }),
	icon: 'FormatBold',
	items: INLINE_FORMAT_ITEMS.map(item => ({ ...item, kind: 'inline-format' })),
}
export const elementGroups = BLOCK_CATEGORIES.map(group => ({
	id: group.id,
	title: group.title,
	groups: group.id === 'structure' ? [formattingGroup] : [],
	items: group.items.map(raw => ({ ...raw, kind: 'block', raw, badge: group.title, detail: raw.description })),
}))

export const functionGroups = FUNCTION_CATEGORIES.map(category => ({
	id: category.id,
	title: category.title,
	icon: category.icon,
	items: category.items.map(item => {
		const [title, example] = item.label.split(' · ')
		return {
			id: `fn_${item.id}`,
			kind: 'function',
			label: title || item.label,
			example: example || item.snippet,
			detail: `${example || item.snippet} · ${item.detail}`,
			snippet: item.snippet,
			badge: category.title.split(',')[0],
			icon: category.icon,
			aliases: item.aliases || [item.id],
			keywords: `${category.title} ${item.label} ${item.keywords || ''}`,
			priority: 22,
		}
	}),
}))

const totalGroup = {
	id: 'totals',
	title: t('cocalculator', 'Totals & row references', {}, { sanitize: false }),
	items: TOTAL_ITEMS.map(item => ({
		...item,
		id: `tot_${item.id}`,
		kind: 'total',
		badge: t('cocalculator', 'Totals & references', {}, { sanitize: false }),
		priority: 22,
	})),
}
export const insertGroups = [...elementGroups, totalGroup]
const insertMenuItems = [...elementGroups, formattingGroup, totalGroup, ...functionGroups].flatMap(group => group.items)

export const variableActions = [{
	id: 'new_variable',
	kind: 'new-variable',
	label: t('cocalculator', 'Create variable'),
	detail: t('cocalculator', 'Name = value · Define a variable in this area'),
	badge: t('cocalculator', 'Variable'),
	icon: 'Variable',
	aliases: ['variable', 'neue-variable'],
	keywords: 'neue variable definieren anlegen preis = wert',
	priority: 21,
}, {
	id: 'variable-block',
	kind: 'block',
	block: true,
	raw: { customAction: 'variable-block' },
	label: t('cocalculator', 'Variable block'),
	detail: t('cocalculator', 'Group variables in a collapsible table'),
	icon: 'Variable',
	aliases: ['variablenblock', 'frontmatter', 'variables'],
	keywords: 'variablen variablenblock gruppe tabelle frontmatter variable block name wert formel',
	priority: 21,
}]

export function variableAndValueGroups({ symbols = [], areaAlias = 'A', placeholderContext = {} }) {
	const otherAreas = []
	const values = []
	const placeholders = []
	const variables = []

	for (const sym of symbols) {
		const isLocal = sym.alias === areaAlias
		const insertName = isLocal ? sym.name : `${sym.alias}.${sym.name}`
		const areaVariables = isLocal ? variables : otherAreas
		areaVariables.push({
			id: `sym_${sym.alias}_${sym.name}_${sym.line}`,
			kind: 'variable',
			label: insertName,
			detail: isLocal ? t('cocalculator', 'Variable from row {row}', { row: sym.line }, { escape: false, sanitize: false }) : t('cocalculator', 'Variable from area {area} (row {row})', { area: sym.alias, row: sym.line }, { escape: false, sanitize: false }),
			snippet: insertName,
			value: sym.value,
			badge: sym.value || (isLocal ? t('cocalculator', 'Variable') : t('cocalculator', 'Area {area}', { area: sym.alias })),
			icon: 'Variable',
			aliases: [insertName, sym.name],
			keywords: `variable symbol wert ${sym.name} ${sym.alias}`,
			priority: isLocal ? 24 : 23,
		})
	}

	for (const item of DATA_ITEMS) {
		const resolved = resolvePlaceholder(item.key, placeholderContext) || item.format
		values.push({
			id: `data_${item.id}`,
			kind: 'data',
			label: item.label,
			detail: t('cocalculator', 'Insert current value ({value})', { value: resolved }, { escape: false, sanitize: false }),
			value: resolved,
			badge: resolved,
			icon: item.icon,
			aliases: item.aliases || [item.key],
			keywords: `aktueller wert ${item.keywords || ''}`,
			priority: 19,
		})
	}

	for (const ph of PLACEHOLDER_ITEMS) {
		const resolved = resolvePlaceholder(ph.key, placeholderContext) || ''
		placeholders.push({
			id: ph.id,
			kind: 'placeholder',
			label: ph.label,
			detail: resolved ? t('cocalculator', '{description} · Current: {value}', { description: ph.detail, value: resolved }, { escape: false, sanitize: false }) : ph.detail,
			snippet: ph.snippet,
			value: resolved,
			badge: resolved || t('cocalculator', 'Dynamic'),
			icon: 'FlashOutline',
			aliases: ph.aliases || [ph.key],
			keywords: ph.keywords || '',
			priority: 18,
		})
	}

	return [
		{ id: 'variables', title: t('cocalculator', 'Variables'), icon: 'Variable', items: [...variables, ...otherAreas] },
		{ id: 'values', title: t('cocalculator', 'Current values'), icon: 'CalendarClockOutline', items: values },
		{ id: 'placeholders', title: t('cocalculator', 'Dynamic placeholders'), icon: 'FlashOutline', items: placeholders },
	].filter(group => group.items.length)
}

// A table data cell has its own text input. Only variable insertion is routed
// there; other inline commands work on the surrounding CodeMirror source.
function availableAtTarget(item, target) {
	if (!target || target === 'empty') return true
	switch (item.kind) {
		case 'block': return target === 'text' && !item.block
		case 'template':
		case 'new-variable': return false
		case 'total': return target === 'text' && !item.block
		case 'variable': return target === 'text' || target === 'cell'
		case 'function':
		case 'inline-format':
		case 'placeholder':
		case 'data': return target === 'text'
		default: return true
	}
}

export function lineMenuSections(context) {
	const target = context.insertionTarget
	const sections = [
		...insertGroups,
		{ id: 'math-functions', title: t('cocalculator', 'Mathematical functions'), groups: functionGroups },
		{ id: 'variables-and-values', title: t('cocalculator', 'Variables & values', {}, { sanitize: false }),
			actions: variableActions, groups: variableAndValueGroups(context) },
	]
	if (!target || target === 'empty') return sections
	const filter = items => items?.filter(item => availableAtTarget(item, target))
	return sections.map(section => ({
		...section,
		items: filter(section.items),
		actions: filter(section.actions),
		groups: section.groups?.map(group => ({ ...group, items: filter(group.items) })).filter(group => group.items.length),
	})).filter(section => section.items?.length || section.actions?.length || section.groups?.length)
}

export function searchLineMenuCatalog(query, context = {}) {
	const cleanQuery = String(query || '').trim().replace(/^\/+/, '').trim().toLocaleLowerCase('de')
	if (!cleanQuery) return []

	const tokens = cleanQuery.split(/\s+/).filter(Boolean)
	if (!tokens.length) return []

	const templateItems = (context.templates ?? []).map(tpl => ({
		id: `tpl_${tpl.id}`,
		kind: 'template',
		template: tpl,
		label: t('cocalculator', 'Template: {title}', { title: tpl.title }, { escape: false }),
		detail: tpl.description || t('cocalculator', 'Insert template at the cursor'),
		badge: t('cocalculator', 'Template'),
		icon: 'FileDocumentOutline',
		aliases: [tpl.id, tpl.title],
		keywords: 'vorlagen templates',
		priority: 20,
	}))
	const areaItems = (context.areaItems ?? []).filter(item => !item.disabled)
	const valueItems = variableAndValueGroups(context).flatMap(group => group.items)
	const { canDelete = true, canPaste, canNote } = context
	const candidates = [...rowActionItems(context), ...insertMenuItems, ...variableActions, ...valueItems, ...templateItems, ...areaItems]
	for (const item of CODE_LANGUAGE_SEARCH_ITEMS) candidates.push({ ...item, kind: 'code-lang', priority: 25 })

	// 9. Line Transformations (used as the single entry for transformable block types)
	for (const tr of TRANSFORM_SEARCH_ITEMS) {
		candidates.push({
			...tr,
			kind: 'transform',
			badge: t('cocalculator', 'Convert'),
			priority: 24,
		})
	}

	// 10. Line Colors & Context Actions
	if (canDelete) {
		for (const color of MENU_COLORS) {
			candidates.push({
				id: `color_${color.id}`,
				kind: 'color',
				colorId: color.id,
				label: t('cocalculator', 'Row color: {color}', { color: color.label }, { escape: false, sanitize: false }),
				detail: t('cocalculator', 'Change the row background color'),
				badge: t('cocalculator', 'Color'),
				icon: 'PaletteOutline',
				aliases: [],
				keywords: `zeilenfarbe farbe hintergrund ${color.label} ${color.id}`,
				priority: 10,
			})
		}
		candidates.push({
			id: 'color_none',
			kind: 'color',
			colorId: null,
			label: t('cocalculator', 'Row color: no color'),
			detail: t('cocalculator', 'Remove the row background color'),
			badge: t('cocalculator', 'Color'),
			icon: 'PaletteOutline',
			aliases: [],
			keywords: 'zeilenfarbe farbe entfernen zurücksetzen keine',
			priority: 9,
		})
		candidates.push(
			{ id: 'act_copy', kind: 'action', action: 'copy', label: t('cocalculator', 'Copy row'), detail: t('cocalculator', 'Copy the current row to the clipboard'), badge: t('cocalculator', 'Action'), icon: 'ContentCopy', keywords: 'zeile kopieren copy', priority: 11 },
			{ id: 'act_cut', kind: 'action', action: 'cut', label: t('cocalculator', 'Cut row'), detail: t('cocalculator', 'Cut the current row'), badge: t('cocalculator', 'Action'), icon: 'ContentCut', keywords: 'zeile ausschneiden cut', priority: 11 },
			{ id: 'act_delete', kind: 'action', action: 'delete', label: t('cocalculator', 'Delete row'), detail: t('cocalculator', 'Remove the current row'), badge: t('cocalculator', 'Action'), icon: 'DeleteOutline', keywords: 'zeile löschen entfernen delete', priority: 11 },
		)
	}
	if (canPaste) {
		candidates.push({ id: 'act_paste', kind: 'action', action: 'paste', position: 'below', label: t('cocalculator', 'Paste row'), detail: t('cocalculator', 'Paste the copied row below'), badge: t('cocalculator', 'Action'), icon: 'ClipboardArrowDownOutline', keywords: 'zeile einfügen paste', priority: 11 })
	}
	if (canNote) {
		candidates.push({ id: 'act_note', kind: 'action', action: 'note', label: t('cocalculator', 'Row note'), detail: t('cocalculator', 'Add or edit a note for this row'), badge: t('cocalculator', 'Action'), icon: 'NoteTextOutline', keywords: 'zeilenanmerkung notiz kommentar anmerkung', priority: 11 })
	}
	return rankCandidates(candidates.filter(item => availableAtTarget(item, context.insertionTarget)), cleanQuery, tokens)
}

export function rowActionItems({ canDelete = true, canMove, canFold, isFolded, canRename, tableRole, hasChart, hasBar, hasTracker, hasCallout }) {
	const candidates = [
		{ id: 'act_above', kind: 'action', action: 'paragraph', position: 'above', label: t('cocalculator', 'Insert row above'), icon: 'TableRowPlusBefore', keywords: 'zeile darüber neue leerzeile' },
		{ id: 'act_below', kind: 'action', action: 'paragraph', position: 'below', label: t('cocalculator', 'Insert row below'), icon: 'TableRowPlusAfter', aliases: [t('cocalculator', 'Insert paragraph below')], keywords: 'absatz darunter neue zeile leerzeile' },
	]
	if (canRename) {
		candidates.push({ id: 'act_rename', kind: 'action', action: 'rename', label: t('cocalculator', 'Rename variable'), detail: t('cocalculator', 'Rename the variable throughout the sheet (F2)'), badge: t('cocalculator', 'Action'), icon: 'PencilOutline', keywords: 'variable umbenennen rename f2', priority: 14 })
	}
	if (canMove && canDelete) {
		candidates.push({ id: 'act_move', kind: 'action', action: 'move', label: t('cocalculator', 'Move to another area'), detail: t('cocalculator', 'Move the row to another calculation area'), badge: t('cocalculator', 'Action'), icon: 'ArrowRightBoldOutline', keywords: 'verschieben bereich abschnitt', priority: 11 })
	}
	if (canFold) {
		candidates.push({
			id: 'act_fold',
			kind: 'action',
			action: 'fold',
			label: isFolded ? t('cocalculator', 'Expand section') : t('cocalculator', 'Collapse section'),
			detail: t('cocalculator', 'Expand or collapse the heading section'),
			badge: t('cocalculator', 'Action'),
			icon: isFolded ? 'ChevronRight' : 'ChevronDown',
			keywords: 'abschnitt einklappen ausklappen falten',
			priority: 12,
		})
	}
	if (tableRole) {
		candidates.push({ id: 'act_edit_table', kind: 'action', action: 'edit-table', label: t('cocalculator', 'Edit table row'), detail: t('cocalculator', 'Open table row actions'), badge: t('cocalculator', 'Table'), icon: 'CogOutline', keywords: 'tabelle bearbeiten spalte rahmen zeilenaktionen', priority: 16 })
	}
	if (tableRole === 'row' || tableRole === 'footer') {
		candidates.push({ id: 'act_table_row_above', kind: 'action', action: 'table-row', position: 'above', label: t('cocalculator', 'Insert table row above'), badge: t('cocalculator', 'Table'), icon: 'TableRowPlusBefore', keywords: 'tabellenzeile darüber einfügen', priority: 15 })
	}
	if (tableRole === 'header' || tableRole === 'row') {
		candidates.push({ id: 'act_table_row', kind: 'action', action: 'table-row', position: 'below', label: t('cocalculator', 'Insert table row below'), detail: t('cocalculator', 'Append a data row to the table'), badge: t('cocalculator', 'Table'), icon: 'TableRowPlusAfter', keywords: 'tabellenzeile darunter einfügen', priority: 15 })
	}
	if (hasChart) {
		candidates.push({ id: 'act_edit_chart', kind: 'action', action: 'edit-chart', label: t('cocalculator', 'Edit chart'), detail: t('cocalculator', 'Open chart settings'), badge: t('cocalculator', 'Chart'), icon: 'CogOutline', keywords: 'diagramm bearbeiten einstellungen', priority: 15 })
	}
	if (hasBar) {
		candidates.push({ id: 'act_edit_bar', kind: 'action', action: 'edit-bar', label: t('cocalculator', 'Edit progress bar'), detail: t('cocalculator', 'Open progress bar settings'), badge: t('cocalculator', 'Bar'), icon: 'CogOutline', keywords: 'fortschrittsbalken balken bearbeiten', priority: 15 })
	}
	if (hasTracker) {
		candidates.push({ id: 'act_edit_tracker', kind: 'action', action: 'edit-tracker', label: t('cocalculator', 'Edit tracker'), detail: t('cocalculator', 'Open tracker settings'), badge: t('cocalculator', 'Tracker'), icon: 'CogOutline', keywords: 'tracker bearbeiten einstellungen', priority: 15 })
	}
	if (hasCallout) {
		candidates.push({ id: 'act_edit_callout', kind: 'action', action: 'edit-callout', label: t('cocalculator', 'Edit callout'), detail: t('cocalculator', 'Edit the callout label'), badge: t('cocalculator', 'Callout'), icon: 'CogOutline', keywords: 'infobox bearbeiten callout', priority: 15 })
	}

	return candidates
}

function rankCandidates(candidates, cleanQuery, tokens) {
	const exactNames = []
	const namePrefixes = []
	const scored = []
	for (const candidate of candidates) {
		// These candidates already follow the visible groups, including the template library.
		const name = (candidate.template?.title ?? candidate.label).toLocaleLowerCase('de')
		if (name.startsWith(cleanQuery)) {
			const matches = name === cleanQuery ? exactNames : namePrefixes
			matches.push(candidate)
			continue
		}
		const score = scoreCandidate(candidate, cleanQuery, tokens)
		if (score >= 0) {
			scored.push({ candidate, score })
		}
	}

	scored.sort((a, b) => b.score - a.score)
	return [...exactNames, ...namePrefixes, ...scored.map(entry => entry.candidate)]
}
