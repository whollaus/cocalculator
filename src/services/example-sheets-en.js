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

export const WELCOME_EXAMPLE_TITLE_EN = '01 Example – Welcome & Basics'

function buildWelcomeSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: WELCOME_EXAMPLE_TITLE_EN,
		icon: 'calculator',
		now,
		timezone,
		numberFormat: 'en-US',
	})
	const c1 = doc.containers[0]
	c1.note = 'Area notes let you capture background context or assumptions for an entire calculation area.'
	c1.showTotal = false

	const b = createAreaBuilder()
	b.add('# Welcome to CoCalculator')
	b.add('')
	b.add(calloutSource({
		type: 'tip',
		color: 'green',
		title: 'About CoCalculator',
		text: 'CoCalculator is your calculation notebook in Nextcloud: mix math, variables, units, and explanatory notes on one sheet with live results on the right. Every sheet also supports tables, input fields, trackers, counters, timers, progress bars, and charts.',
	}))
	b.add('')
	b.add(writeTocSource({ title: 'Contents of this sheet' }))
	b.add('')
	b.add('## 1. Line-by-Line Calculations & Variables')
	b.add('Write calculations and notes line by line – store values as variables, highlight or annotate rows, and link results live via @ row references.')
	b.add('hours = 4 // Working time in hours – change this value to test')
	b.add('hourly_rate = 65 USD')
	b.add({
		key: 'fee',
		text: 'Fee: hours * hourly_rate // Individual rows can be highlighted with a color and given a row annotation',
		color: 'blue',
		note: 'This row annotation belongs directly to the Fee row. Use the row menu on the row number to give any row a background color and your own note.',
	})
	b.add({ key: 'expenses', text: 'Expenses: 48.50 USD' })
	b.add('Subtotal: subtotal()')
	b.add({
		text: `Total with row reference: ${b.ref('fee')} + ${b.ref('expenses')}`,
		inlineNotes: [{
			match: 'row reference',
			title: 'Live Row Reference',
			description: 'Type @ on a row or choose "Insert row reference" from the row menu to link another row\'s result dynamically.',
			color: 'blue',
		}],
	})
	b.add('---')
	b.add('## 2. Percentages & Rounding')
	b.add('Calculate percentages, discounts, shares, and changes – and round amounts or durations to fixed steps such as five cents or 15 minutes.')
	b.add('20% of 150 USD: 150 USD * 20%')
	b.add('15% discount: 120 USD - 15%')
	b.add('Share of 80: (25 / 80) in %')
	b.add('Change from 80 to 100: ((100 - 80) / 80) in %')
	b.add('Cash rounding: roundto(19.93 USD; 0.05 USD)')
	b.add('Billing time: ceilto(83 min; 15 min)')
	b.add('')
	b.add('## 3. Conditions & Decisions')
	b.add('Use if … then … else to respond automatically to thresholds – ideal for tiered pricing, budgets, bonuses, or status messages.')
	b.add('quantity = 12')
	b.add('unit_price = 25 USD')
	b.add('discount = if quantity >= 20 then 15% elseif quantity >= 10 then 10% else 0%')
	b.add('Status: if quantity >= 10 then "Volume discount active" else "Standard price"')
	b.add('Final price: quantity * unit_price * (1 - discount)')
	b.add('')
	b.add('## 4. More Features at a Glance')
	b.add('Alongside formulas and interactive widgets, CoCalculator includes built-in tools to style, protect, and organize your sheets.')
	b.add({
		text: '* Colors: Give entire sheets, individual calculation areas, rows, table cells, or callouts their own color for clearer organization.',
		formats: [{ match: 'Colors:', bold: true }],
	})
	b.add({
		text: '* Notes & annotations: Attach area notes to a calculation area (top of area), row annotations to individual rows (like Fee), or inline notes directly to a word or number (like row reference).',
		formats: [{ match: 'Notes & annotations:', bold: true }],
	})
	b.add({
		text: '* Sheet lock: Click the lock icon in the title to switch to form mode – input fields stay editable while formulas and layout remain protected.',
		formats: [{ match: 'Sheet lock:', bold: true }],
	})
	b.add({
		text: '* Password encryption: Protect sensitive sheets with a password from the sheet menu – encrypted in storage and locally in your browser.',
		formats: [{ match: 'Password encryption:', bold: true }],
	})
	b.add({
		text: '* Sharing & organization: Every sheet is a standard .cocalc file in Nextcloud Files that you can share with view or edit permissions, organize into folders, mark as a favorite, tag, or link to a reminder.',
		formats: [{ match: 'Sharing & organization:', bold: true }],
	})
	b.add({
		text: '* Layout, files & templates: Arrange multiple calculation areas side by side, stacked, or in tabs, link Nextcloud files or images, save personal templates in Settings, and copy entire sheets with results as text.',
		formats: [{ match: 'Layout, files & templates:', bold: true }],
	})
	b.add('')
	b.add('## 5. First Steps to Try')
	b.add('Checklists track tasks right alongside your calculations and can even embed live values from other rows.')
	b.add('- [ ] Change hours = 4 above to 6 and watch Fee and the total update immediately')
	b.add('- [ ] Click an empty row and type / to explore commands, examples, or templates')
	b.add('- [ ] Open "Variables & results" from the sheet menu or press F2 to rename a variable')
	b.add(`- [x] First orientation complete (current Fee: ${b.ref('fee')})`)
	b.add('')
	b.add(calloutSource({
		type: 'info',
		color: 'blue',
		title: 'Good to know: Files, Sharing & Examples',
		text: 'Every sheet is a regular .cocalc file in your storage folder that you can share, favorite, or password-encrypt in Nextcloud. Feel free to edit or delete these example sheets anytime – you can restore missing examples from Settings whenever you want.',
		collapsed: true,
	}))
	b.add('Click the callout above to expand it. Callouts can be collapsed or expanded anytime and styled in different colors.')
	b.apply(c1)

	return validateDocument(doc)
}

function buildProjectCalculationSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: '02 Example – Project Estimate & Form',
		icon: 'briefcase',
		now,
		timezone,
		numberFormat: 'en-US',
	})
	const todayIso = toISODate(now)
	const fetchedAt = now.toISOString()

	const c1 = doc.containers[0]
	c1.title = 'Inputs & Schedule'
	c1.showTotal = false

	const c2 = createDocument().containers[0]
	c2.alias = 'c2'
	c2.title = 'Cost Summary'
	c2.showTotal = true

	doc.containers.push(c2)
	doc.layout = presetLayout([c1.id, c2.id], 'row')

	const b1 = createAreaBuilder()
	b1.add('')
	b1.add(calloutSource({
		type: 'info',
		color: 'blue',
		title: 'Form & Multiple Areas',
		text: 'Edit the values in the input fields – the table on the right recalculates live. Use the lock icon in the title to switch the sheet into protected form mode.',
	}))
	b1.add('')
	b1.add('## Input Fields')
	b1.add('Input fields turn a sheet into a reusable form – ideal for quotes, hourly rates, loans, or quantity estimates. In locked form mode, all formulas remain protected.')
	b1.add({
		text: 'hourly_rate = {{rate}} USD/h',
		inputs: [{ placeholder: 'rate', title: 'Hourly rate ($/h)', value: '90' }],
	})
	b1.add({
		text: 'design_hours = {{design}} h',
		inputs: [{ placeholder: 'design', title: 'Design (hrs)', value: '12' }],
	})
	b1.add({
		text: 'dev_hours = {{dev}} h',
		inputs: [{ placeholder: 'dev', title: 'Development (hrs)', value: '24' }],
	})
	b1.add({
		text: 'buffer = {{buffer}}%',
		inputs: [{ placeholder: 'buffer', title: 'Buffer (%)', value: '10' }],
	})
	b1.add('')
	b1.add('## Schedule & Workdays')
	b1.add('Plan milestones and capacity directly with workdays (Monday through Friday) – useful for delivery dates, sprints, or project timelines.')
	b1.add('Project start: today')
	b1.add('Planned completion: today in 10 workdays')
	b1.add('Capacity (7.5 h/day): workhours(10 workdays; 7.5 h)')
	b1.add('')
	b1.add('## Time Tracking (Timers)')
	b1.add('Track elapsed time directly inside your sheet – for client calls, project phases, study sessions, or breaks. Running timers keep counting across reloads and feed into formulas or charts.')
	b1.add({
		key: 'timerReview',
		text: timerSource('Coordination & Review'),
		timer: { elapsedMs: 5_400_000, startedAt: null },
	})
	b1.add({
		key: 'timerWorkshop',
		text: timerSource('Client Workshop'),
		timer: { elapsedMs: 0, startedAt: null },
	})
	b1.add(`Total tracked time: ${b1.ref('timerReview')} + ${b1.ref('timerWorkshop')}`)
	b1.add(`Timer cost so far: ((${b1.ref('timerReview')} + ${b1.ref('timerWorkshop')}) to h) * hourly_rate`)
	b1.add('')
	b1.add('## Currency Conversion')
	b1.add('Convert amounts between currencies, precious metals, or cryptocurrencies – handy for international quotes, travel budgets, or purchases. Click a currency code to inspect or override the rate.')
	b1.add('budget_usd = 4500 USD')
	const eurRowId = b1.add('Budget in EUR: budget_usd to EUR // Click "EUR" to view or change the exchange rate')
	const gbpRowId = b1.add('Budget in GBP: budget_usd to GBP')
	b1.apply(c1)

	doc.currencyRates = {
		[eurRowId]: {
			'USD/EUR': {
				base: 'USD',
				quote: 'EUR',
				rate: '0.922',
				date: todayIso,
				fetchedAt,
				source: 'manual',
				providers: [],
				stale: false,
			},
		},
		[gbpRowId]: {
			'USD/GBP': {
				base: 'USD',
				quote: 'GBP',
				rate: '0.788',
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
	b2.add('## Formula Cost Table')
	b2.add('Tables combine plain text with formulas (starting with "=") and can reference other areas via c1.variable_name. Column widths, colors, borders, and summary footers are customizable per table.')
	b2.add({ text: tableSource('header', ['Service', 'Effort', 'Amount']), tableColor: 'header', tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Design & Concept', '=c1.design_hours', '=c1.design_hours * c1.hourly_rate']), tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Development', '=c1.dev_hours', '=c1.dev_hours * c1.hourly_rate']), tableWidth: 'full' })
	b2.add({ text: tableSource('row', ['Contingency Buffer', '—', '=(c1.design_hours + c1.dev_hours) * c1.hourly_rate * c1.buffer']), tableWidth: 'full' })
	b2.add({ text: tableSource('footer', ['', '', '']), tableWidth: 'full' })
	b2.add('')
	b2.add('## Line Items by Tag')
	b2.add('Tag individual rows (using # before a word) to sum or average matching entries regardless of where they appear – great for budgets, expenses, or cost centers.')
	b2.add('Wireframes & structure: 450 USD #Design')
	b2.add('UI polish: 630 USD #Design')
	b2.add('Frontend implementation: 1,440 USD #Development')
	b2.add('Testing & documentation: 720 USD #Development')
	b2.add('Design total: tagsum("Design")')
	b2.add('Development total: tagsum("Development")')
	b2.add('Development average: tagaverage("Development")')
	b2.add('Tip – the area total below sums all individual line items in this area. You can save recurring blocks as personal templates in Settings and insert them via /.')
	b2.apply(c2)

	return validateDocument(doc)
}

function buildTrackersAndChartsSheet({ now, timezone }) {
	const doc = createBaseDocument({
		title: '03 Example – Trackers, Counters & Charts',
		icon: 'chart',
		now,
		timezone,
		numberFormat: 'en-US',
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
		title: 'Interactive Elements & Charts',
		text: 'Check off days in a tracker, click the counters, or hover over the charts. Use the chart menu to export any chart as PNG, SVG, or CSV.',
	}))
	b.add('')
	b.add('## 1. Trackers (Calendar & List)')
	b.add('Record habits, workouts, or daily quantities in a calendar or a fixed list – such as running, reading, water, study time, or routines. Goals, streaks, and totals are ready for formulas right away.')
	const runId = b.add({
		key: 'trackerRunning',
		text: `running = ${writeHabitSource({
			title: 'Running',
			entries: runEntries,
			options: { valueType: 'number', target: 20, targetPeriod: 'week', unit: 'km', color: 'green' },
		})}`,
	})
	const readId = b.add({
		key: 'trackerReading',
		text: `reading = ${writeHabitSource({
			title: 'Reading',
			entries: readEntries,
			options: { target: 5, targetPeriod: 'week', color: 'blue' },
		})}`,
	})
	b.add(`water = ${writeHabitSource({
		title: 'Water (glasses)',
		entries: [1, 1, 1, 1, 1, 0, 0, 0],
		options: { mode: 'count', target: 8, unit: 'glasses', unitSingular: 'glass', color: 'purple' },
	})}`)
	b.add('')
	b.add('## 2. Summary & Progress Bars')
	b.add('Reference tracker metrics directly in formulas (.week, .remaining, .streak, .percent) and visualize progress with bars – dynamically computed or adjusted manually with a slider for project status and savings goals.')
	b.add('Running distance this week: running.week')
	b.add('Remaining to weekly goal: running.remaining')
	b.add('Current reading streak: reading.streak')
	b.add(barSource({
		expression: 'min(running.percent; 100%)',
		label: 'Weekly running goal ({running.week} / {running.target})',
		color: 'green',
		value: 'running.percent',
	}))
	b.add(barSource({
		expression: '65%',
		label: 'Project progress (slider)',
		color: 'blue',
	}))
	b.add('')
	b.add('## 3. Counters')
	b.add('Counters increment or decrement a value per click by any step (including decimals or negative steps) – handy for item counts, drinks, remaining vacation days, inventory, or scores.')
	b.add(counterSource({ title: 'Coffee today', value: '2', step: '1' }))
	b.add(counterSource({ title: 'Remaining vacation (days)', value: '14', step: '-0.5' }))
	b.add('')
	b.add('## 4. Charts')
	b.add('Charts visualize trends, shares, comparisons, and goal progress from trackers, timers, rows, or table totals. From the chart menu you can export graphics as PNG or SVG and data as CSV.')
	b.add(chartSource({
		title: 'Running Distance (14 Days)',
		mode: 'trend',
		appearance: 'area',
		selection: 'selected',
		metric: '14tage',
		reference: { statistic: 'average', label: 'Average' },
		sources: [{ id: runId }],
	}))
	b.add('Sample values for the share chart below – change any amount to see the distribution update live.')
	const housingId = b.add('Housing: 950 USD')
	const foodId = b.add('Groceries: 420 USD')
	const mobilityId = b.add('Transport: 180 USD')
	const leisureId = b.add('Leisure: 210 USD')
	b.add(chartSource({
		title: 'Monthly Expenses by Category',
		mode: 'share',
		appearance: 'donut',
		legendVisible: true,
		selection: 'selected',
		metric: 'gesamt',
		sources: [{ id: housingId }, { id: foodId }, { id: mobilityId }, { id: leisureId }],
	}))
	b.add(chartSource({
		title: 'Weekly Goals Overview',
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
		title: '04 Example – Units, Dates & Technical',
		icon: 'wrench',
		now,
		timezone,
		numberFormat: 'en-US',
	})
	const c1 = doc.containers[0]
	c1.showTotal = false
	const year = now.getFullYear()

	const b = createAreaBuilder()
	b.add('')
	b.add(writeTocSource({ title: 'Overview' }))
	b.add(calloutSource({
		type: 'info',
		color: 'orange',
		title: 'Collapsible Sections & Units',
		text: 'Collapse or expand any heading using the small arrow at the start of its row. CoCalculator calculates natively with physical units, data sizes, energy, calendar dates, and clock times.',
	}))
	b.add('')
	b.add('## 1. Length, Weight & Temperature')
	b.add('Mix metric and imperial units freely within one formula – helpful for recipes, DIY projects, land area, weather, or travel.')
	b.add('2 kg + 500 g')
	b.add('(2 m + 35 cm) to cm')
	b.add('5 ft 10 inch to cm')
	b.add('1 ha to m2')
	b.add('22 °C to °F')
	b.add('90 km / 2 h to m/s')
	b.add('')
	b.add('## 2. Data, Networking & Energy')
	b.add('Compute storage sizes (decimal and binary), transfer times, power consumption, and electricity costs – compatible dimensions cancel automatically.')
	b.add('Binary vs. decimal: 1 GiB to MiB')
	b.add('Bandwidth: 100 Mbit/s to MB/s')
	b.add('Download time for 1 GB: 1 GB / (100 Mbit/s) to s')
	b.add('power_rate = 0.32 USD/kWh')
	b.add('Consumption (2 kW for 3.5 h): 2 kW * 3.5 h')
	b.add('Electricity cost: (2 kW * 3.5 h) * power_rate')
	b.add('')
	b.add('## 3. Calendar, Times & Workdays')
	b.add('Calculate deadlines, vacation days, ISO weeks, or shift durations including overnight spans across midnight – always based on the sheet timezone.')
	b.add('Weekday today: weekday(today)')
	b.add('Current ISO week: weeknum(today)')
	b.add('Days in current month: daysinmonth(today)')
	b.add('Deadline: today + 1 month + 3 days')
	b.add(`Days until year end: daysbetween(today; ${year}-12-31)`)
	b.add(`Vacation duration: inclusivedays(${year}-07-01; ${year}-07-14)`)
	b.add(`Workdays in period: inclusiveworkdays(${year}-07-01; ${year}-07-14)`)
	b.add('Night shift: 22:00 bis 06:30 // Overnight interval across midnight')
	b.add('Clock out: 08:30 + 8 h 15 min')
	b.add('')
	b.add('## 4. Math Functions & Note Elements')
	b.add('Beyond statistics and math functions (such as average, min, max, or sqrt), keep assumptions and documentation right in the sheet with quotes, footnotes, and code blocks.')
	b.add('Average: average(12.4; 13.1; 11.8; 12.7)')
	b.add('Range: max(12.4; 13.1; 11.8; 12.7) - min(12.4; 13.1; 11.8; 12.7)')
	b.add('Hypotenuse: sqrt(3^2 + 4^2)')
	b.add(calloutSource({
		type: 'quote',
		color: 'gray',
		title: 'Quote',
		text: 'Calculations and supporting notes belong together on one sheet – easy to verify for anyone reviewing the numbers later.',
	}))
	b.add('This paragraph demonstrates a text line with an explanatory footnote[^1].')
	b.add(codeSource('json', '{\n  "currency": "USD",\n  "tax": 0.20,\n  "note": "Code block with syntax highlighting"\n}'))
	b.add('[^1]: Footnotes automatically link at the bottom of the sheet or section.')
	b.apply(c1)

	return validateDocument(doc)
}

export function buildEnglishExampleSheets({ now, timezone }) {
	return [
		buildWelcomeSheet({ now, timezone }),
		buildProjectCalculationSheet({ now, timezone }),
		buildTrackersAndChartsSheet({ now, timezone }),
		buildUnitsCalendarAndTechSheet({ now, timezone }),
	]
}
