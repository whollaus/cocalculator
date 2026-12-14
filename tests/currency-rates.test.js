import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createDocument, setContainerText, parseDocument, serializeDocument, cloneDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { rateFromCache, validCurrencyRate } from '../src/services/currency-rates.js'
import { planVariableRename } from '../src/services/variable-renames.js'
import { presetLayout } from '../src/services/area-layout.js'
import { planRowMove } from '../src/services/row-moves.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'

const cache = { fetchedAt: '2026-10-04T09:15:00Z', stale: false, rates: { USD: { rate: '1.08', date: '2026-10-02', providers: ['ECB'] }, CHF: { rate: '0.94', date: '2026-10-02', providers: ['SNB'] }, JPY: { rate: '160', date: '2026-10-02', providers: ['ECB'] } } }
function sheet(text) { const d = createDocument(); setContainerText(d.containers[0], text); return d }
const rows = d => calculate(d.containers, d.settings, { currencyRates: d.currencyRates })[0].rows
function fixRates(d) {
	for (const area of calculate(d.containers, d.settings, { currencyRates: d.currencyRates })) for (const row of area.rows) for (const conversion of row.currencyConversions) d.currencyRates[row.id] = { ...d.currencyRates[row.id], [conversion.pair]: rateFromCache(cache, conversion.base, conversion.quote) }
}

test('currency question aliases retain source/positions and use exact stored rates', () => {
	const d = sheet('34 Euro sind wie viel $\n34€ in $\n34EUR in $ umrechnen\n34 eur in usd\n34 EUR to USD\n34 EUR sind wieviel USD?')
	fixRates(d)
	assert.ok(rows(d).every(row => !row.error && row.value.n.eq('36.72') && row.value.unit === 'USD'))
	for (const row of rows(d)) { const conversion = row.currencyConversions[0]; assert.match(row.source.slice(conversion.from, conversion.to), /^(?:\$|USD|usd)$/) }
	assert.equal(d.containers[0].text, '34 Euro sind wie viel $\n34€ in $\n34EUR in $ umrechnen\n34 eur in usd\n34 EUR to USD\n34 EUR sind wieviel USD?')
})
test('common leading symbols and spelled US dollars work without changing ordinary notes', () => {
	const d = sheet('€34 in $\n34 Euro in US-Dollar\n$34 in EUR\n£34 in £'); fixRates(d)
	assert.equal(rows(d)[0].value.n.toString(), '36.72')
	assert.equal(rows(d)[1].value.n.toString(), '36.72')
	assert.ok(!rows(d)[2].error && !rows(d)[3].error)
})
test('Swiss franc names work as source and target currencies with intact text and offsets', () => {
	const names = ['Schweizer Franken', 'Schweizerfranken', 'schweizer franken', 'SCHWEIZERFRANKEN', 'Schweizer  Franken', 'Schweizer\tFranken']
	const text = names.map(name => `100 ${name} in €`).concat(names.map(name => `100 Euro in ${name}`)).join('\n')
	const d = sheet(text); fixRates(d)
	for (const [index, row] of rows(d).entries()) {
		assert.equal(row.error, undefined, row.source)
		const conversion = row.currencyConversions[0]
		assert.equal(conversion.pair, index < names.length ? 'CHF/EUR' : 'EUR/CHF')
		assert.equal(row.result, index < names.length ? '106,38 €' : '94,00 CHF')
		assert.equal(row.source.slice(conversion.from, conversion.to), index < names.length ? '€' : names[index - names.length])
	}
	assert.equal(d.containers[0].text, text)
	const variable = sheet('Schweizerfranken2=4\nSchweizerfranken2+1\n100 Euro in Schweizer Franken2')
	assert.equal(rows(variable)[1].value.n.toString(), '5')
	assert.ok(rows(variable)[2].error)
	assert.deepEqual(rows(variable)[2].currencyConversions, [])
})
test('cross currency and reverse rates keep full precision, dates and provenance', () => {
	assert.equal(rateFromCache(cache, 'USD', 'EUR').rate, '0.9259259259259259259259259259259259')
	assert.equal(rateFromCache(cache, 'USD', 'CHF').rate, '0.8703703703703703703703703703703704')
	assert.deepEqual(rateFromCache(cache, 'USD', 'CHF').providers, ['ECB', 'SNB'])
	assert.throws(() => rateFromCache(cache, 'CAD', 'USD'), /Kein Wechselkurs/)
	const d = sheet('1 USD in CHF\n1 GBP in GBP\n1000 m in cm\n20 USD + 5 USD'); fixRates(d)
	assert.ok(!rows(d)[0].error)
	assert.equal(rows(d)[1].value.n.toString(), '1')
	assert.equal(rows(d)[2].value.n.toString(), '100000')
	assert.equal(rows(d)[3].value.n.toString(), '25')
})
test('reopening, cloning, amount edits and manual overrides keep the same saved quote', () => {
	const d = sheet('betrag=34 EUR\nbetrag in USD\n@{placeholder}'); fixRates(d)
	const c = d.containers[0]; c.text = c.text.replace('@{placeholder}', `@{${c.lineIds[1]}}+1 USD`)
	const opened = parseDocument(serializeDocument(d)), copied = cloneDocument(opened)
	assert.equal(rows(opened)[1].value.n.toString(), '36.72')
	assert.equal(rows(copied)[2].value.n.toString(), '37.72')
	opened.containers[0].text = opened.containers[0].text.replace('34 EUR', '50 EUR')
	assert.equal(rows(opened)[1].value.n.toString(), '54')
	assert.deepEqual(opened.currencyRates[c.lineIds[1]]['EUR/USD'], d.currencyRates[c.lineIds[1]]['EUR/USD'])
	opened.currencyRates[c.lineIds[1]]['EUR/USD'] = { ...d.currencyRates[c.lineIds[1]]['EUR/USD'], rate: '2', source: 'manual', providers: [] }
	assert.equal(rows(opened)[2].value.n.toString(), '101')
	const renamed = planVariableRename(opened, { containerId: c.id, lineId: c.lineIds[0], name: 'preis' })
	opened.containers = renamed.containers
	assert.equal(rows(opened)[1].value.n.toString(), '100')
})
test('stored quotes follow stable moved rows and support freezing a deleted source', () => {
	const d = sheet('34 EUR in USD'); fixRates(d)
	const c = d.containers[0], id = c.lineIds[0], second = { ...createDocument().containers[0], alias: 'c2' }
	setContainerText(second, `@{${id}}+1 USD`); d.containers.push(second); d.layout = presetLayout(d.containers.map(area => area.id))
	const moved = planRowMove(d, { sourceId: c.id, targetId: second.id, rowIds: [id], beforeLine: 1 })
	assert.deepEqual(moved.issues, [])
	d.containers = moved.containers
	assert.equal(calculate(d.containers, d.settings, { currencyRates: d.currencyRates })[1].rows[0].value.n.toString(), '36.72')
	const source = d.containers[1], deletion = planReferenceDeletion(d, { containerId: source.id, text: source.text.split('\n')[1], lineIds: [source.lineIds[1]], lineNotes: {}, inlineNotes: {}, lineColors: {} })
	d.containers = deletion.containers
	assert.equal(calculate(d.containers, d.settings, { currencyRates: d.currencyRates })[1].rows[0].value.n.toString(), '37.72')
})
test('outages use explicitly marked stored fallback; missing rates never invent a value', () => {
	const d = sheet('34 EUR in USD')
	const initial = rows(d)[0]
	assert.equal(initial.value, undefined)
	assert.equal(initial.currencyConversions[0].pair, 'EUR/USD')
	assert.match(initial.error, /Wechselkurs/)
	d.currencyRates[initial.id] = { 'EUR/USD': rateFromCache({ ...cache, stale: true }, 'EUR', 'USD') }
	assert.equal(rows(d)[0].value.n.toString(), '36.72')
	assert.match(rows(d)[0].currencyWarning, /2026-10-02/)
	assert.equal(calculate(d.containers, d.settings, { currencyErrors: { 'EUR/USD': 'Kein Cache' } })[0].rows[0].error, 'Kein Cache')
})
test('quote schema rejects wrong pairs, arbitrary source URLs, invalid/huge rates and old files migrate', () => {
	const rate = rateFromCache(cache, 'EUR', 'USD')
	for (const patch of [{ rate: '0' }, { rate: '-1' }, { rate: 'Infinity' }, { rate: '1e1000' }, { date: 'oops' }, { fetchedAt: 'today' }, { source: 'http://localhost/' }, { providers: ['<script>'] }]) assert.equal(validCurrencyRate({ ...rate, ...patch }), false)
	assert.equal(validCurrencyRate(rate, 'USD/EUR'), false)
	const d = sheet('34 EUR in USD'); d.version = 10; d.engineVersion = 12; delete d.currencyRates
	assert.deepEqual(parseDocument(JSON.stringify(d)).currencyRates, {})
	d.version = 11; d.engineVersion = 13; d.currencyRates = { bad: { 'EUR/USD': { ...rate, rate: '0' } } }
	assert.throws(() => parseDocument(JSON.stringify(d)), /Wechselkurse/)
})

const extendedCache = {
	fetchedAt: '2026-11-22T09:00:00Z',
	stale: false,
	rates: {
		...cache.rates,
		BTC: { rate: '0.000017991', date: '2026-11-21', providers: ['CM'] },
		ETH: { rate: '0.00064308', date: '2026-11-21', providers: ['CM'] },
		SOL: { rate: '0.015131', date: '2026-11-21', providers: ['CM'] },
		BCH: { rate: '0.003', date: '2026-11-21', providers: ['CM'] },
		LINK: { rate: '0.125', date: '2026-11-21', providers: ['CM'] },
		USDC: { rate: '1.0989', date: '2026-11-21', providers: ['CM'] },
		XAU: { rate: '0.00030071', date: '2026-11-22', providers: ['ECB'] },
		XAG: { rate: '0.024543', date: '2026-11-22', providers: ['ECB'] },
		XPT: { rate: '0.00080715', date: '2026-11-20', providers: ['ECB'] },
		XPD: { rate: '0.0011797', date: '2026-11-20', providers: ['ECB'] },
	},
}
function fixExtendedRates(d) {
	for (const area of calculate(d.containers, d.settings, { currencyRates: d.currencyRates })) {
		for (const row of area.rows) {
			for (const conversion of row.currencyConversions) {
				d.currencyRates[row.id] = { ...d.currencyRates[row.id], [conversion.pair]: rateFromCache(extendedCache, conversion.base, conversion.quote) }
			}
		}
	}
}

test('cryptocurrencies and "wie viele" phrasing convert with up to 8 decimal places while fiat keeps 2', () => {
	const d = sheet('20000€ sind wie viele BTC\n20000€ sind wieviele btc?\n20000€ in ₿\n₿1 in €\n100 EUR in BTC\n1 EUR in USDC\n100 EUR in USDC')
	fixExtendedRates(d)
	const evaluated = rows(d)
	assert.equal(evaluated[0].result, '0,35982 BTC')
	assert.equal(evaluated[1].result, '0,35982 BTC')
	assert.equal(evaluated[2].result, '0,35982 BTC')
	assert.equal(evaluated[3].result, '55.583,35 €')
	assert.equal(evaluated[4].result, '0,0017991 BTC')
	assert.equal(evaluated[5].result, '1,0989 USDC')
	assert.equal(evaluated[6].result, '109,89 USDC')
})

test('precious metals, cross-asset conversions and natural names work and persist with 4-letter pairs', () => {
	const d = sheet('Gold in Bitcoin\n2 Gold in Silber\n1 Feinunze Gold in €\nFeinunze Gold in Silber\n1 Platin in Palladium\n1 ETH in SOL\n10 LINK in EUR\n10 Chainlink in EUR\nBitcoin Cash in EUR')
	fixExtendedRates(d)
	const evaluated = rows(d)
	assert.ok(evaluated.every(row => !row.error), evaluated.map(row => row.error).join('; '))
	assert.equal(evaluated[0].currencyConversions[0].pair, 'XAU/BTC')
	assert.equal(evaluated[0].result, '0,05982841 BTC')
	assert.equal(evaluated[1].result, '163,23368029 XAG')
	assert.equal(evaluated[2].result, '3.325,46 €')
	assert.equal(evaluated[3].result, '81,61684014 XAG')
	assert.equal(evaluated[4].result, '1,46156229 XPD')
	assert.equal(evaluated[5].currencyConversions[0].pair, 'ETH/SOL')
	assert.equal(evaluated[6].currencyConversions[0].pair, 'LINK/EUR')
	assert.equal(evaluated[6].result, '80,00 €')
	assert.equal(evaluated[7].result, '80,00 €')
	assert.equal(evaluated[8].currencyConversions[0].pair, 'BCH/EUR')
	const reopened = parseDocument(serializeDocument(d))
	assert.equal(rows(reopened)[0].result, '0,05982841 BTC')
	assert.equal(validCurrencyRate(rateFromCache(extendedCache, 'XAU', 'USDC')), true)
})

test('ambiguous crypto tickers require uppercase and user variables still take precedence over aliases', () => {
	const prose = sheet('Link in der Doku\nlink in bio\netc in der Liste\nUni in Wien\nAtom im Molekül\nDot in der Mitte\nNear im Text\nMana im Spiel\n100 EUR in link')
	const evaluated = rows(prose)
	for (let i = 0; i < 8; i++) assert.equal(evaluated[i].kind, 'note', `Expected note at line ${i + 1}: ${evaluated[i].source}`)
	assert.deepEqual(evaluated[8].currencyConversions, [])
	assert.ok(evaluated[8].error)
	const shadowed = rows(sheet('gold = 10\ngold * 2\nlink = 5\nlink * 3'))
	assert.equal(shadowed[1].result, '20')
	assert.equal(shadowed[3].result, '15')
})
