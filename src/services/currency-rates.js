import { translate as t } from '@nextcloud/l10n'
import Decimal from 'decimal.js'
import { isCurrencyCode } from './currencies.js'

const D = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_UP })
export const currencyPair = (base, quote) => `${base}/${quote}`
const record = value => value && typeof value === 'object' && !Array.isArray(value)
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const timestamp = value => typeof value === 'string' && value.length <= 40 && /T/.test(value) && Number.isFinite(Date.parse(value))
export function validCurrencyRate(value, pair = currencyPair(value?.base, value?.quote)) {
	if (!record(value) || !isCurrencyCode(value.base) || !isCurrencyCode(value.quote) || value.base === value.quote || pair !== currencyPair(value.base, value.quote)
		|| typeof value.rate !== 'string' || value.rate.length > 100 || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value.rate)
		|| !date(value.date) || !timestamp(value.fetchedAt) || !['Frankfurter', 'manual'].includes(value.source)
		|| !Array.isArray(value.providers) || value.providers.length > 104 || value.providers.some(provider => typeof provider !== 'string' || !/^[A-Z0-9_-]{1,30}$/.test(provider))
		|| typeof value.stale !== 'boolean') return false
	try { const n = new D(value.rate); return n.isFinite() && n.gt(0) && n.lte('1e30') } catch { return false }
}
export function validateCurrencyRates(rates) {
	if (rates === undefined) return
	if (!record(rates) || Object.keys(rates).length > 4000) throw new Error(t('cocalculator', 'Invalid saved exchange rates.'))
	for (const [id, pairs] of Object.entries(rates)) {
		if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || !record(pairs) || Object.keys(pairs).length > 16 || Object.entries(pairs).some(([pair, rate]) => !validCurrencyRate(rate, pair))) throw new Error(t('cocalculator', 'Invalid saved exchange rates.'))
	}
}
export function rateFromCache(cache, base, quote) {
	const a = base === 'EUR' ? { rate: '1', date: cache?.rates?.[quote]?.date, providers: [] } : cache?.rates?.[base]
	const b = quote === 'EUR' ? { rate: '1', date: a?.date, providers: [] } : cache?.rates?.[quote]
	if (!a || !b) throw new Error(t('cocalculator', 'No exchange rate is available for {base} → {quote}.', { base, quote }, { escape: false }))
	const rate = { base, quote, rate: new D(b.rate).div(a.rate).toString(), date: a.date < b.date ? a.date : b.date, fetchedAt: cache.fetchedAt,
		source: 'Frankfurter', providers: [...new Set([...(a.providers || []), ...(b.providers || [])])], stale: Boolean(cache.stale) }
	if (!validCurrencyRate(rate)) throw new Error(t('cocalculator', 'Invalid exchange rate.'))
	return rate
}
export const copyCurrencyRates = rates => JSON.parse(JSON.stringify(rates || {}))
