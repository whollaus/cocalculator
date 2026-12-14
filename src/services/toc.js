export function readTocSource(source) {
	const raw = String(source || '')
	const trimmed = raw.trim()
	if (!trimmed) return null
	if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.includes('=')) return null

	// 1. Markdown-style brackets: [toc], [inhaltsverzeichnis], [toc-], [toc: Title], [toc-: Title], etc.
	const bracketMatch = /^\[(toc|inhaltsverzeichnis)(-)?(?:\s*:\s*(.*?))?\]$/iu.exec(trimmed)
	if (bracketMatch) {
		const collapsed = bracketMatch[2] === '-'
		let title = (bracketMatch[3] || '').trim()
		if (/^"(?:\\.|[^"\\])*"$/.test(title)) {
			try { title = JSON.parse(title) } catch {}
		}
		return {
			title,
			collapsed,
		}
	}

	// 2. Colon style: toc: [Title], inhaltsverzeichnis: [Title], toc-:, etc.
	const colonMatch = /^(toc|inhaltsverzeichnis)(-)?\s*:\s*(.*)$/iu.exec(trimmed)
	if (colonMatch) {
		const collapsed = colonMatch[2] === '-'
		let rest = (colonMatch[3] || '').trim()
		if (rest.startsWith('{') && rest.endsWith('}')) {
			try {
				const obj = JSON.parse(rest)
				return {
					title: typeof obj.title === 'string' ? obj.title.trim() : '',
					collapsed: Boolean(obj.collapsed || obj.fold === '-'),
				}
			} catch {}
		}
		if (/^"(?:\\.|[^"\\])*"$/.test(rest)) {
			try { rest = JSON.parse(rest) } catch {}
		}
		return {
			title: rest,
			collapsed,
		}
	}

	// 3. Function call style: toc() / toc("Title") / toc("Title", true) / inhaltsverzeichnis(...)
	const funcMatch = /^(toc|inhaltsverzeichnis)\s*\((.*?)\)$/iu.exec(trimmed)
	if (funcMatch) {
		const inner = funcMatch[2].trim()
		if (!inner) return { title: '', collapsed: false }
		if (inner.startsWith('{') && inner.endsWith('}')) {
			try {
				const obj = JSON.parse(inner)
				return {
					title: typeof obj.title === 'string' ? obj.title.trim() : '',
					collapsed: Boolean(obj.collapsed),
				}
			} catch {}
		}
		const parts = inner.split(/[,;]/).map(p => p.trim())
		let title = parts[0] || ''
		if (/^"(?:\\.|[^"\\])*"$/.test(title)) {
			try { title = JSON.parse(title) } catch {}
		}
		const collapsed = parts.length > 1 ? (parts[1] === 'true' || parts[1] === '-' || parts[1] === '"-"') : false
		return { title, collapsed }
	}

	// 4. Standalone keyword: toc or inhaltsverzeichnis
	if (/^(toc|inhaltsverzeichnis)$/iu.test(trimmed)) {
		return { title: '', collapsed: false }
	}

	return null
}

export function isTocExpression(source) {
	return readTocSource(source) !== null
}

export function writeTocSource({ title = '', collapsed = false } = {}) {
	const cleanTitle = typeof title === 'string' ? title.replace(/[\r\n]+/g, ' ').trim() : ''
	const hasCustomTitle = cleanTitle && cleanTitle.toLowerCase() !== 'inhaltsverzeichnis' && cleanTitle.toLowerCase() !== 'toc'
	const dash = collapsed ? '-' : ''
	if (hasCustomTitle) {
		const safeTitle = cleanTitle.includes(']') ? JSON.stringify(cleanTitle) : cleanTitle
		return `[toc${dash}: ${safeTitle}]`
	}
	return `[toc${dash}]`
}

export function collectHeadings(lineTexts, ids = []) {
	const headings = []
	for (let i = 0; i < lineTexts.length; i++) {
		const text = lineTexts[i]
		const match = /^(\s*)(#{1,6})[ \t]+(.*)/.exec(text)
		if (match) {
			const level = match[2].length
			const rawTitle = match[3].trim()
			// Clean any trailing comments if present
			const commentIndex = rawTitle.indexOf('//')
			const title = (commentIndex >= 0 ? rawTitle.slice(0, commentIndex) : rawTitle).trim()
			if (title) {
				headings.push({
					level,
					title,
					lineNumber: i + 1,
					id: ids[i] || null,
				})
			}
		}
	}
	return headings
}
