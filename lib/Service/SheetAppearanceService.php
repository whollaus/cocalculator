<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\Files\File;
use OCP\Files\Storage\ISharedStorage;
use OCP\ICache;
use OCP\ICacheFactory;

/** Derive sidebar appearance and a bounded first-area note preview from readable Files. */
class SheetAppearanceService {
	public const DEFAULT_ICON = 'page';
	public const ICONS = ['page', 'calculator', 'euro', 'chart', 'briefcase', 'home', 'cart', 'car', 'travel', 'clock', 'list', 'star', 'calendar', 'heart', 'food', 'school', 'gift', 'wrench'];
	public const COLORS = ['gray', 'blue', 'green', 'orange', 'red', 'purple', 'graphite', 'slate', 'midnight', 'aubergine'];
	private const DEFAULT_APPEARANCE = ['icon' => self::DEFAULT_ICON, 'color' => null];
	private const ELEMENTS = [
		'tracker' => 'tracker', 'gewohnheit' => 'tracker', 'habit' => 'tracker',
		'timer' => 'timer', 'counter' => 'counter', 'zaehler' => 'counter', 'zähler' => 'counter',
		'diagramm' => 'chart', 'bar' => 'bar', 'balken' => 'bar', 'code' => 'code',
		'callout' => 'callout', 'infobox' => 'callout', 'info' => 'callout',
		'tableheader' => 'table', 'tabellenkopf' => 'table', 'tabellenzeile' => 'table', 'tablerow' => 'table',
		'toc' => 'toc', 'inhaltsverzeichnis' => 'toc',
	];
	private const MAX_BYTES = 1_400_000;
	private const MAX_NOTE_CHARS = 10_000;
	private const MAX_PREVIEW_CHARS = 2_000;
	private const MAX_INLINE_TAGS = 30;
	private const MAX_TAG_LENGTH = 64;
	private ICache $cache;

	public function __construct(ICacheFactory $cacheFactory) {
		// Rebuild older entries that lack element types and the sheet lock.
		$this->cache = $cacheFactory->createDistributed('cocalculator.sheet-appearance.v8');
	}

	public function forFile(File $file, string $userId, bool $cachedOnly = false): ?array {
		// Permission checks precede the cache lookup, including after shares are revoked.
		if (!$file->isReadable() || strtolower($file->getExtension()) !== 'cocalc' || $file->getSize() > self::MAX_BYTES) return self::DEFAULT_APPEARANCE;
		$storage = $file->getStorage();
		if ($storage->instanceOfStorage(ISharedStorage::class) && !$storage->getShare()->canSeeContent()) {
			return self::DEFAULT_APPEARANCE;
		}
		$key = hash('sha256', json_encode([$userId, (string)$file->getId(), $file->getEtag()]));
		try {
			$cached = $this->cache->get($key);
			if (is_array($cached) && is_string($cached['icon'] ?? null) && in_array($cached['icon'], self::ICONS, true)
				&& (($cached['color'] ?? null) === null || is_string($cached['color']) && in_array($cached['color'], self::COLORS, true))) {
				$appearance = ['icon' => $cached['icon'], 'color' => $cached['color'] ?? null];
				if (($cached['encrypted'] ?? false) === true) $appearance['encrypted'] = true;
				else {
					$preview = $this->notePreview($cached['firstAreaNote'] ?? null);
					if ($preview !== '') $appearance['firstAreaNote'] = $preview;
					$tags = $this->validCachedTags($cached['tags'] ?? null);
					if ($tags !== []) $appearance['tags'] = $tags;
					if (($cached['formLocked'] ?? false) === true) $appearance['formLocked'] = true;
					$elements = $cached['elements'] ?? [];
					if (is_array($elements)) {
						$valid = array_filter($elements, static fn ($id) => in_array($id, ['checklist', 'input'], true) || in_array($id, self::ELEMENTS, true));
						if ($valid !== []) $appearance['elements'] = array_values(array_unique($valid));
					}
				}
				return $appearance;
			}
		} catch (\Throwable $e) {
			// A cache outage must not make the sheet list unavailable.
		}

		if ($cachedOnly) return null;

		try {
			$stream = $file->fopen('rb');
			if (!is_resource($stream)) return self::DEFAULT_APPEARANCE;
			try {
				$source = stream_get_contents($stream, self::MAX_BYTES + 1);
			} finally {
				fclose($stream);
			}
			if (!is_string($source) || strlen($source) > self::MAX_BYTES) return self::DEFAULT_APPEARANCE;
			$document = json_decode($source, true, 64);
			$supported = is_array($document) && ($document['format'] ?? '') === 'cocalculator' && in_array($document['version'] ?? 0, [9, 10, 11, 12], true);
			$icon = $supported ? ($document['icon'] ?? null) : null;
			$icon = is_string($icon) && in_array($icon, self::ICONS, true) ? $icon : self::DEFAULT_ICON;
			$color = $supported && $document['version'] >= 10 ? ($document['color'] ?? null) : null;
			$color = is_string($color) && in_array($color, self::COLORS, true) ? $color : null;
			$appearance = ['icon' => $icon, 'color' => $color];
			if (is_array($document) && ($document['format'] ?? '') === 'cocalculator-encrypted') $appearance['encrypted'] = true;
			elseif ($supported) {
				$note = $document['containers'][0]['note'] ?? null;
				$preview = $this->notePreview($note);
				if ($preview !== '') $appearance['firstAreaNote'] = $preview;
				$tags = $this->extractInlineTags($document);
				if ($tags !== []) $appearance['tags'] = $tags;
				if (($document['settings']['formLocked'] ?? false) === true) $appearance['formLocked'] = true;
				$elements = $this->elementTypes($document);
				if ($elements !== []) $appearance['elements'] = $elements;
			}
			// ETag keys invalidate on edits; stable file IDs survive renames/moves.
			try { $this->cache->set($key, $appearance, 86400); } catch (\Throwable $e) {}
			return $appearance;
		} catch (\Throwable $e) {
			// Old, malformed or temporarily unreadable sheets still have a visible icon.
			return self::DEFAULT_APPEARANCE;
		}
	}

	/** Only expose known types, never titles, values or element configuration. */
	private function elementTypes(array $document): array {
		if (!is_array($document['containers'] ?? null)) return [];
		$found = [];
		foreach ($document['containers'] as $container) {
			if (!is_string($container['text'] ?? null)) continue;
			if (!isset($found['input']) && is_array($container['inlineNotes'] ?? null)) {
				foreach ($container['inlineNotes'] as $ranges) {
					if (!is_array($ranges)) continue;
					foreach ($ranges as $range) {
						if (($range['type'] ?? null) === 'input') {
							$found['input'] = true;
							break 2;
						}
					}
				}
			}
			foreach (explode("\n", $container['text']) as $line) {
				$line = trim($line);
				if ($line === '') continue;
				if (preg_match('/^[-*+]\s+\[[ xX]\](?:\s|$)/', $line)) {
					$found['checklist'] = true;
				} elseif (preg_match('/^>\s*\[![\w-]+\]/', $line)) {
					$found['callout'] = true;
				} elseif (preg_match('/^(?:\[(?:toc|inhaltsverzeichnis)-?(?::.*)?\]|(?:toc|inhaltsverzeichnis)(?:-?:.*)?)$/iu', $line)) {
					$found['toc'] = true;
				} elseif (str_contains($line, '(') && preg_match('/^(?:[\p{L}_][\p{L}\p{N}_]*\s*=\s*|[\p{L}\p{N}_ -]+:\s*)?([\p{L}]+)\s*\(/u', $line, $match)) {
					$type = self::ELEMENTS[mb_strtolower($match[1], 'UTF-8')] ?? null;
					if ($type !== null) $found[$type] = true;
				}
			}
		}
		return array_keys($found);
	}

	/** @return string[] */
	private function validCachedTags(mixed $raw): array {
		if (!is_array($raw)) return [];
		$tags = [];
		$seen = [];
		foreach ($raw as $tag) {
			if (!is_string($tag) || !mb_check_encoding($tag, 'UTF-8') || mb_strlen($tag, 'UTF-8') > self::MAX_TAG_LENGTH) continue;
			if (preg_match('/^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]{0,63}$/u', $tag) !== 1) continue;
			$key = mb_strtolower($tag, 'UTF-8');
			if (isset($seen[$key])) continue;
			$seen[$key] = true;
			$tags[] = $tag;
			if (count($tags) >= self::MAX_INLINE_TAGS) break;
		}
		return $tags;
	}

	/** @return string[] */
	private function extractInlineTags(array $document): array {
		$containers = $document['containers'] ?? null;
		if (!is_array($containers)) return [];
		$tags = [];
		$seen = [];
		foreach ($containers as $container) {
			if (!is_array($container) || !is_string($container['text'] ?? null)) continue;
			$text = $container['text'];
			if (!str_contains($text, '#') || !mb_check_encoding($text, 'UTF-8')) continue;
			foreach (explode("\n", $text) as $line) {
				if (!str_contains($line, '#')) continue;
				$masked = $this->maskLineProtectedRanges($line);
				if (preg_match_all('/(?<!\S)#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/u', $masked, $matches) !== false) {
					foreach ($matches[1] ?? [] as $name) {
						if (mb_strlen($name, 'UTF-8') > self::MAX_TAG_LENGTH) continue;
						$key = mb_strtolower($name, 'UTF-8');
						if (isset($seen[$key])) continue;
						$seen[$key] = true;
						$tags[] = $name;
						if (count($tags) >= self::MAX_INLINE_TAGS) return $tags;
					}
				}
			}
		}
		return $tags;
	}

	private function maskLineProtectedRanges(string $line): string {
		$mask = static fn (string $value): string => preg_replace('/[^\n]/u', ' ', $value) ?? '';
		// Mask code spans with matching backtick lengths first, matching src/services/tags.js.
		if (str_contains($line, '`') && preg_match_all('/`+/', $line, $runs, PREG_OFFSET_CAPTURE)) {
			$runList = $runs[0];
			$nextByLength = [];
			$closing = [];
			for ($i = count($runList) - 1; $i >= 0; $i--) {
				$length = strlen($runList[$i][0]);
				if (isset($nextByLength[$length])) $closing[$i] = $nextByLength[$length];
				$nextByLength[$length] = $i;
			}
			$masked = '';
			$cursor = 0;
			$count = count($runList);
			for ($i = 0; $i < $count; $i++) {
				if (!isset($closing[$i])) continue;
				$end = $closing[$i];
				$from = $runList[$i][1];
				$to = $runList[$end][1] + strlen($runList[$end][0]);
				$masked .= substr($line, $cursor, $from - $cursor) . str_repeat(' ', $to - $from);
				$cursor = $to;
				$i = $end;
			}
			$line = $masked . substr($line, $cursor);
		}
		$line = preg_replace_callback('/\[[^\[\]]*\]\([^()]*\)/u', static fn (array $m): string => $mask($m[0]), $line) ?? $line;
		return preg_replace_callback('/"(?:[^"\\\\]|\\\\.)*"/u', static fn (array $m): string => $mask($m[0]), $line) ?? $line;
	}

	private function notePreview(mixed $note): string {
		if (!is_string($note) || !mb_check_encoding($note, 'UTF-8') || mb_strlen($note, 'UTF-8') > self::MAX_NOTE_CHARS) return '';
		$lines = array_slice(explode("\n", trim($note)), 0, 10);
		return mb_substr(implode("\n", $lines), 0, self::MAX_PREVIEW_CHARS, 'UTF-8');
	}
}
