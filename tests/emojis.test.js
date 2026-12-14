import test from 'node:test'
import assert from 'node:assert/strict'
import { emojiForCode, replaceEmojiShortcodes, EMOJI_SHORTCODE_PATTERN } from '../src/services/emojis.js'
import { noteMarkdown } from '../src/services/markdown.js'
import { inlineNoteParts } from '../src/services/note-content.js'

test('emojiForCode resolves GitHub emoji shortcodes case-insensitively', () => {
	assert.equal(emojiForCode('+1'), '👍')
	assert.equal(emojiForCode('-1'), '👎')
	assert.equal(emojiForCode('smile'), '😄')
	assert.equal(emojiForCode('SMILE'), '😄')
	assert.equal(emojiForCode('rocket'), '🚀')
	assert.equal(emojiForCode('tada'), '🎉')
	assert.equal(emojiForCode('fire'), '🔥')
	assert.equal(emojiForCode('star'), '⭐')
	assert.equal(emojiForCode('white_check_mark'), '✅')
	assert.equal(emojiForCode('check'), '✔️')
	assert.equal(emojiForCode('x'), '❌')
	assert.equal(emojiForCode('warning'), '⚠️')
	assert.equal(emojiForCode('bulb'), '💡')
	assert.equal(emojiForCode('memo'), '📝')
	assert.equal(emojiForCode('100'), '💯')
	assert.equal(emojiForCode('heart'), '❤️')
	assert.equal(emojiForCode('non_existent_code_xyz'), null)
	assert.equal(emojiForCode('constructor'), null)
	assert.equal(emojiForCode('__proto__'), null)
	assert.equal(emojiForCode('toString'), null)
})

test('replaceEmojiShortcodes replaces valid shortcodes while preserving text and colons', () => {
	assert.equal(replaceEmojiShortcodes('Great job! :+1: :tada:'), 'Great job! 👍 🎉')
	assert.equal(replaceEmojiShortcodes('Uhrzeit 12:30:00 Uhr'), 'Uhrzeit 12:30:00 Uhr')
	// Verify double colons for highlight are untouched
	assert.equal(replaceEmojiShortcodes('::markiert:: mit :rocket: Rakete'), '::markiert:: mit 🚀 Rakete')
	// Non-matching shortcode remains untouched
	assert.equal(replaceEmojiShortcodes('Hier ist :unbekannt_foo:'), 'Hier ist :unbekannt_foo:')
})

test('EMOJI_SHORTCODE_PATTERN does not match double colons', () => {
	const matches = [...'::markieren:: :+1: ::nochmal::'.matchAll(EMOJI_SHORTCODE_PATTERN)]
	assert.equal(matches.length, 1)
	assert.equal(matches[0][1], '+1')
})

test('noteMarkdown identifies emoji shortcodes in note text', () => {
	const source = 'Projekt :rocket: startet :tada: mit :+1:'
	const parsed = noteMarkdown(source)
	assert.equal(parsed.emojis.length, 3)
	assert.deepEqual(parsed.emojis.map(e => [e.code, e.emoji]), [
		['rocket', '🚀'],
		['tada', '🎉'],
		['+1', '👍'],
	])
})

test('inlineNoteParts renders emojis with annotation-emoji class', () => {
	const source = 'Status: :white_check_mark: Fertig!'
	const parts = inlineNoteParts(source)
	const emojiPart = parts.find(p => p.tag === 'span' && p.class === 'annotation-emoji')
	assert.ok(emojiPart)
	assert.deepEqual(emojiPart.children, ['✅'])
})
