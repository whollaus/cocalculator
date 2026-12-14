// Currency, precious metal and cryptocurrency codes supported by the current
// Frankfurter feed. Symbols with an ambiguous meaning have one explicit
// interpretation ($ = USD, £ = GBP, ₿ = BTC).
export const METAL_CODES = ['XAG', 'XAU', 'XPD', 'XPT']
export const CRYPTO_CODES = ('AAVE ADA ALGO APT ARB ATOM AVAX AXS BCH BTC CHZ CRV DOT ENA ETC ETH FIL HBAR ICP LINK LTC MANA NEAR ONDO POL SNX SOL SUI UNI USDC USDT XLM XRP XTZ ZEC').split(' ')
export const EXACT_CASE_CURRENCY_CODES = ['APT', 'ARB', 'ATOM', 'DOT', 'ETC', 'LINK', 'MANA', 'NEAR', 'POL', 'UNI']
const FIAT_AND_METAL_CODES = ('AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CMD CNH CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GGP GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS IMP INR IQD IRR ISK JEP JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XAG XAU XCD XCG XDR XOF XPD XPF XPT YER ZAR ZMW ZWG').split(' ')
export const CURRENCY_CODES = [...FIAT_AND_METAL_CODES, ...CRYPTO_CODES]
export const currencyNames = {
	EUR: ['Euro', 'Euros', '€'],
	USD: ['Dollar', 'US-Dollar', '$'],
	GBP: ['Pfund', '£'],
	CHF: ['Franken', 'Schweizerfranken', 'Schweizer Franken'],
	XAU: ['Gold', 'Feinunze Gold', 'Feinunzen Gold'],
	XAG: ['Silber', 'Feinunze Silber', 'Feinunzen Silber'],
	XPT: ['Platin', 'Feinunze Platin', 'Feinunzen Platin'],
	XPD: ['Palladium', 'Feinunze Palladium', 'Feinunzen Palladium'],
	BTC: ['Bitcoin', 'Bitcoins', '₿'],
	ETH: ['Ethereum', 'Ether'],
	BCH: ['Bitcoin Cash'],
	LTC: ['Litecoin', 'Litecoins'],
	SOL: ['Solana'],
	ADA: ['Cardano'],
	XRP: ['Ripple'],
	DOT: ['Polkadot'],
	USDT: ['Tether'],
	USDC: ['USD Coin'],
	XLM: ['Stellar'],
	XTZ: ['Tezos'],
	ZEC: ['Zcash'],
	AVAX: ['Avalanche'],
	LINK: ['Chainlink'],
	UNI: ['Uniswap'],
	FIL: ['Filecoin'],
	ALGO: ['Algorand'],
	HBAR: ['Hedera'],
	ATOM: ['Cosmos'],
	ARB: ['Arbitrum'],
	APT: ['Aptos'],
	POL: ['Polygon'],
	ETC: ['Ethereum Classic'],
	MANA: ['Decentraland'],
	AAVE: ['Aave'],
}
const currencyCodeSet = new Set(CURRENCY_CODES)
const highPrecisionSet = new Set([...METAL_CODES, ...CRYPTO_CODES])
export const isCurrencyCode = code => currencyCodeSet.has(code)
export const isHighPrecisionCurrency = code => highPrecisionSet.has(code)
