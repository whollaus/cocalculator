<?php

declare(strict_types=1);

// Small standalone doubles: the PHP contract runner does not bootstrap Nextcloud.
namespace Psr\Log { interface LoggerInterface { public function error($message, $context = []); } }
namespace OCP {
	interface IUser { public function getUID(); } interface IRequest {} interface IUserSession { public function getUser(); }
	interface IConfig { public function getUserValue($userId, $appName, $key, $default = ''); public function setUserValue($userId, $appName, $key, $value); public function deleteUserValue($userId, $appName, $key); }
	interface ITags { public function getFavorites(); public function addToFavorites($objid); public function removeFromFavorites($objid); }
	interface ITagManager { public function load($type, $defaultTags = [], $includeShared = false, $userId = null); }
	class Constants { public const PERMISSION_UPDATE = 2, PERMISSION_DELETE = 8, PERMISSION_SHARE = 16; }
	interface ICache { public function get($key); public function set($key, $value, $ttl); }
	interface ICacheFactory { public function createDistributed(string $prefix = ''): ICache; }
}
namespace OCP\AppFramework {
	class Controller { public function __construct($app, $request) {} }
	class Http { public const STATUS_UNAUTHORIZED = 401, STATUS_BAD_REQUEST = 400, STATUS_NOT_FOUND = 404, STATUS_INTERNAL_SERVER_ERROR = 500; }
}
namespace OCP\AppFramework\Http { class DataResponse { public function __construct(public $data, public $status = 200) {} public function getStatus() { return $this->status; } public function getData() { return $this->data; } } }
namespace OCP\AppFramework\Http\Attribute { #[\Attribute] class NoAdminRequired {} }
namespace OCP\Share { interface IManager {} }
namespace OCP\Files {
	class NotFoundException extends \Exception {}
	class NotPermittedException extends \Exception {}
	interface Folder {}
	interface IRootFolder { public function getUserFolder($uid); }
	interface File {
		public function isReadable(); public function getExtension(); public function getSize();
		public function getId(); public function getEtag(); public function fopen($mode);
	}
}
namespace OCP\Files\Search {
	interface ISearchOperator { public function getQueryHint(string $name, $default); public function setQueryHint(string $name, $value): void; }
	interface ISearchComparison extends ISearchOperator { public function getType(): string; public function getField(): string; public function getValue(): string|int|bool|\DateTime|array; public function getExtra(): string; }
	interface ISearchBinaryOperator extends ISearchOperator { public function getType(); public function getArguments(); }
	interface ISearchOrder { const DIRECTION_DESCENDING = 'desc'; public function getDirection(): string; public function getField(): string; public function getExtra(): string; public function sortFileInfo(\OCP\Files\FileInfo $a, \OCP\Files\FileInfo $b): int; }
	interface ISearchQuery { public function getSearchOperation(); public function getLimit(); public function getOffset(); public function getOrder(); public function getUser(); public function limitToHome(): bool; public function getSelectFields(): array; }
}
namespace OCP\SystemTag {
	interface ISystemTag { public function getId(): string; public function getName(): string; public function isUserVisible(): bool; public function isUserAssignable(): bool; public function getColor(): ?string; }
	interface ISystemTagManager {
		public function getAllTags($visibilityFilter = null, $nameSearchPattern = null): array;
		public function createTag(string $tagName, bool $userVisible, bool $userAssignable, ?\OCP\IUser $user = null): ISystemTag;
		public function canUserAssignTag(ISystemTag $tag, ?\OCP\IUser $user): bool;
		public function canUserCreateTag(?\OCP\IUser $user): bool;
		public function canUserSeeTag(ISystemTag $tag, ?\OCP\IUser $user): bool;
	}
	interface ISystemTagObjectMapper {
		public function getTagIdsForObjects($objIds, string $objectType): array;
		public function assignTags(string $objId, string $objectType, $tagIds);
		public function unassignTags(string $objId, string $objectType, $tagIds);
	}
	class TagAlreadyExistsException extends \Exception {}
	class TagCreationForbiddenException extends \Exception {}
}
namespace CoCalculatorTests {
	use OCA\CoCalculator\Service\SheetAppearanceService;

	require_once dirname(__DIR__, 2) . '/lib/Service/SheetAppearanceService.php';
	class IconCache implements \OCP\ICache {
		public int $reads = 0;
		public array $values = [];
		public bool $fail = false;
		public function get($key) { $this->reads++; if ($this->fail) throw new \RuntimeException('Cache unavailable'); return $this->values[$key] ?? null; }
		public function set($key, $value, $ttl) { if ($this->fail) throw new \RuntimeException('Cache unavailable'); $this->values[$key] = $value; }
	}
	class IconCacheFactory implements \OCP\ICacheFactory {
		public function __construct(public IconCache $cache) {}
		public function createDistributed(string $prefix = ''): \OCP\ICache { return $this->cache; }
	}
	class IconFile implements \OCP\Files\File {
		public int $permissions = 31;
		public bool $readable = true;
		public bool $fail = false;
		public int $opens = 0;
		public ?int $size = null;
		public string $extension = 'cocalc';
		public string $etag = 'one';
		public function __construct(public string $content) {}
		public function isReadable() { return $this->readable; }
		public function getExtension() { return $this->extension; }
		public function getSize() { return $this->size ?? strlen($this->content); }
		public function getId() { return 42; }
		public function getEtag() { return $this->etag; }
		public function getPermissions() { return $this->permissions; }
		public function getPath() { return '/alice/files/CoCalculator/Test.cocalc'; }
		public function getParent() {
			return new class('/alice/files/CoCalculator') implements \OCP\Files\Folder {
				public function __construct(private string $path) {}
				public function getPath() { return $this->path; }
				public function getId() { return 11; }
				public function getParent() { return new self(dirname($this->path)); }
			};
		}
		public function getName() { return 'Test.cocalc'; }
		public function getMTime() { return 1; }
		public function getOwner() { return null; }
		public function getInternalPath() { return 'CoCalculator/Test.cocalc'; }
		public function isUpdateable() { return ($this->permissions & 2) !== 0; }
		public function isDeletable() { return ($this->permissions & 8) !== 0; }
		public function getStorage() { return new class { public function instanceOfStorage($type) { return false; } public function getId() { return 'disk'; } }; }
		public function fopen($mode) {
			if ($mode !== 'rb') throw new \RuntimeException('Icon reads must be read-only');
			$this->opens++;
			if ($this->fail) throw new \RuntimeException('File unavailable');
			$stream = fopen('php://temp', 'w+'); fwrite($stream, $this->content); rewind($stream); return $stream;
		}
	}
	$check = static function (bool $condition, string $message): void { if (!$condition) throw new \RuntimeException($message); };
	$cache = new IconCache(); $service = new SheetAppearanceService(new IconCacheFactory($cache));
	$file = new IconFile('{"format":"cocalculator","version":9,"icon":"travel","containers":[{"text":"private source"}]}');
	$check($service->forFile($file, 'alice')['icon'] === 'travel', 'A valid canonical icon must appear.');
	$check($service->forFile($file, 'alice')['icon'] === 'travel' && $file->opens === 1, 'Unchanged ETags should reuse the derived icon cache.');
	$sharedFile = new class($file->content) extends IconFile {
		public bool $canSeeContent = true;
		public function getStorage() { return $this; }
		public function instanceOfStorage($type) { return $type === \OCP\Files\Storage\ISharedStorage::class; }
		public function getShare() { return $this; }
		public function canSeeContent() { return $this->canSeeContent; }
	};
	$check($service->forFile($sharedFile, 'recipient')['icon'] === 'travel', 'A permitted share can warm its preview cache.');
	$sharedFile->canSeeContent = false;
	$reads = $cache->reads;
	foreach ([true, false] as $cachedOnly) {
		$check($service->forFile($sharedFile, 'recipient', $cachedOnly) === ['icon' => 'page', 'color' => null], 'Restricted shares return neutral appearance.');
	}
	$check($cache->reads === $reads && $sharedFile->opens === 1, 'A restricted share cannot read cached or fresh previews.');
	$file->readable = false;
	$check($service->forFile($file, 'alice')['icon'] === 'page' && $file->opens === 1, 'Revoked access must be checked before cache use.');
	$file->readable = true; $file->etag = 'two'; $file->content = '{"format":"cocalculator","version":9,"icon":"home"}';
	$check($service->forFile($file, 'alice')['icon'] === 'home' && $file->opens === 2, 'A new ETag must read the latest shared icon.');
	$check($service->forFile($file, 'bob')['icon'] === 'home' && $file->opens === 3, 'Accounts must have separate cache keys.');
	$check($service->forFile($file, 'alice')['color'] === null, 'Version 9 icon-only sheets must remain neutral.');
	$file->extension = 'txt';
	$check($service->forFile($file, 'alice')['icon'] === 'page' && $file->opens === 3, 'Unrelated files must not be read.');
	$file->extension = 'cocalc'; $file->size = 1_400_001;
	$check($service->forFile($file, 'alice')['icon'] === 'page' && $file->opens === 3, 'Oversized files must not be read.');
	$file->etag = 'three'; $file->size = 1; $file->content = str_repeat('x', 1_400_001);
	$check($service->forFile($file, 'alice')['icon'] === 'page', 'Stream reads must be bounded even with stale size metadata.');
	$file->size = null;
	$file->etag = 'colored'; $file->content = '{"format":"cocalculator","version":10,"icon":"travel","color":"blue","containers":[{"color":"green"}]}';
	$check($service->forFile($file, 'alice') === ['icon' => 'travel', 'color' => 'blue'], 'Only the sheet color belongs in the sidebar, not an area override.');
	$opens = $file->opens;
	$check($service->forFile($file, 'alice')['color'] === 'blue' && $file->opens === $opens, 'Icons and colors must share one canonical read/cache entry.');
	$file->etag = 'recolored'; $file->content = '{"format":"cocalculator","version":10,"icon":"travel","color":"green"}';
	$check($service->forFile($file, 'alice')['color'] === 'green', 'Remote color edits must invalidate the ETag cache.');
	foreach (['graphite', 'slate', 'midnight', 'aubergine'] as $color) {
		$file->etag = 'dark-' . $color;
		$file->content = json_encode(['format' => 'cocalculator', 'version' => 12, 'icon' => 'home', 'color' => $color]);
		$check($service->forFile($file, 'alice')['color'] === $color, 'Dark sheet colors must survive canonical sidebar metadata reads.');
		$opens = $file->opens;
		$check($service->forFile($file, 'alice')['color'] === $color && $file->opens === $opens, 'Dark colors must survive the appearance cache without extra reads.');
	}
	foreach (['none', 'blue; color:red', '#fff', '<svg>'] as $index => $color) {
		$file->etag = 'bad-color-' . $index; $file->content = json_encode(['format' => 'cocalculator', 'version' => 10, 'icon' => 'home', 'color' => $color]);
		$check($service->forFile($file, 'alice') === ['icon' => 'home', 'color' => null], 'Unsafe colors must not reach sidebar styles or discard a valid icon.');
	}
	foreach (['{}', '{"format":"other","version":9,"icon":"home"}', '{"format":"cocalculator","version":8,"icon":"home"}', '{"format":"cocalculator","version":99,"icon":"home"}', '{"format":"cocalculator","version":9,"icon":"<svg>"}', '{"format":"cocalculator","version":9,"icon":null}', '{broken'] as $index => $content) {
		$file->etag = 'fallback-' . $index; $file->content = $content;
		$check($service->forFile($file, 'alice')['icon'] === 'page', 'Legacy, malformed and unsupported IDs must fall back to a blank page.');
	}
	$file->etag = 'transient'; $file->fail = true;
	$check($service->forFile($file, 'alice')['icon'] === 'page', 'Read failures must not break the sheet list.');
	$file->fail = false; $file->content = '{"format":"cocalculator","version":9,"icon":"star"}'; $cache->fail = true;
	$check($service->forFile($file, 'alice')['icon'] === 'star', 'Cache failures must still allow canonical icon reads.');
	$cache->fail = false;
	$file->etag = 'area-note'; $file->content = json_encode(['format' => 'cocalculator', 'version' => 10, 'icon' => 'page', 'containers' => [['note' => "# Erste Notiz\n**Details**"], ['note' => 'Zweiter Bereich bleibt privat in diesem Menü']]]);
	$check($service->forFile($file, 'alice')['firstAreaNote'] === "# Erste Notiz\n**Details**", 'Only the first canonical area note must appear in the sidebar.');
	$opens = $file->opens;
	$check($service->forFile($file, 'alice')['firstAreaNote'] === "# Erste Notiz\n**Details**" && $file->opens === $opens, 'Unchanged notes must use the ETag cache.');
	$file->readable = false;
	$check(!isset($service->forFile($file, 'alice')['firstAreaNote']) && $file->opens === $opens, 'Revoked access must never expose a cached note preview.');
	$file->readable = true;
	$check($service->forFile($file, 'bob')['firstAreaNote'] === "# Erste Notiz\n**Details**" && $file->opens === $opens + 1, 'Note caches must remain account isolated.');
	$file->etag = 'long-note'; $file->content = json_encode(['format' => 'cocalculator', 'version' => 10, 'containers' => [['note' => implode("\n", array_fill(0, 12, str_repeat('ö', 250)))]]]);
	$preview = $service->forFile($file, 'alice')['firstAreaNote'];
	$check(mb_strlen($preview) === 2000 && mb_check_encoding($preview, 'UTF-8') && count(explode("\n", $preview)) <= 10, 'Sidebar previews must stay bounded and preserve Unicode.');
	foreach ([null, false, [], str_repeat('a', 10001), '  '] as $index => $note) {
		$file->etag = 'invalid-note-' . $index; $file->content = json_encode(['format' => 'cocalculator', 'version' => 10, 'containers' => [['note' => $note]]]);
		$check(!isset($service->forFile($file, 'alice')['firstAreaNote']), 'Invalid or empty notes must not create sidebar icons.');
	}
	$file->etag = 'inline-tags';
	$file->content = json_encode([
		'format' => 'cocalculator',
		'version' => 12,
		'icon' => 'travel',
		'containers' => [[
			'text' => implode("\n", [
				'# Überschrift bleibt ignoriert',
				'Flug = 400 #Urlaub #urlaub foo#bar `#code` `` `#double` ``',
				'Siehe [Details](#kapitel) und "Notiz #quoted" sowie #fix-1',
			]),
		]],
	]);
	$tagResult = $service->forFile($file, 'alice');
	$check($tagResult === ['icon' => 'travel', 'color' => null, 'tags' => ['Urlaub', 'fix-1']], 'Inline #tags must be extracted cleanly while ignoring headings, code spans, markdown links, double quotes, and duplicates.');
	$opens = $file->opens;
	$check($service->forFile($file, 'alice') === ['icon' => 'travel', 'color' => null, 'tags' => ['Urlaub', 'fix-1']] && $file->opens === $opens, 'Inline #tags must survive derived appearance cache lookups.');

	$manyTags = implode(' ', array_map(static fn (int $n): string => '#t' . $n, range(1, 35)));
	$file->etag = 'inline-tags-cap';
	$file->content = json_encode(['format' => 'cocalculator', 'version' => 12, 'containers' => [['text' => $manyTags]]]);
	$cappedTags = $service->forFile($file, 'alice')['tags'] ?? [];
	$check(count($cappedTags) === 30 && $cappedTags[0] === 't1' && $cappedTags[29] === 't30', 'Inline #tag extraction must be capped at 30 tags.');

	$file->etag = 'encrypted'; $file->content = '{"format":"cocalculator-encrypted","version":1,"data":"ciphertext","icon":"home","color":"red","containers":[{"note":"Do not leak this","text":"#SecretTag"}]}';
	$check($service->forFile($file, 'alice') === ['icon' => 'page', 'color' => null, 'encrypted' => true], 'Encrypted sheets expose only their protection flag, never untrusted appearance fields or tags.');
	$opens = $file->opens;
	$check($service->forFile($file, 'alice')['encrypted'] === true && $file->opens === $opens, 'Protection state must survive cached metadata reads.');
	$file->etag = 'overview-filters';
	$data = ['format' => 'cocalculator', 'version' => 12, 'settings' => ['formLocked' => true], 'containers' => [
		['text' => "x = tracker(\"Test\")\nTimer(\"Zeit\")\n- [x] Done\n// diagramm(ignored)\n\"bar(10)\""],
		['text' => '?{abc}', 'inlineNotes' => ['line' => [['type' => 'input', 'id' => 'abc']]]],
		['text' => "Zähler({})\ntimer(\"B\")\ncode(\"php\", \"callout(\")\ntabellenkopf(\"X\")\n[toc]"],
	]];
	$file->content = json_encode($data);
	$filters = $service->forFile($file, 'alice');
	$check($filters['formLocked'] && $filters['elements'] === ['tracker', 'timer', 'checklist', 'input', 'counter', 'code', 'table', 'toc'], 'Return unique element types across areas without quoted or commented expressions.');
	$check($service->forFile($file, 'alice', true) === $filters, 'Cached filter metadata must match its source.');
	$sharedFile->content = $file->content;
	$sharedFile->etag = 'overview-restricted';
	$check($service->forFile($sharedFile, 'recipient') === ['icon' => 'page', 'color' => null], 'Restricted shares must omit element types and lock metadata.');
	$file->etag = 'overview-encrypted';
	$data['format'] = 'cocalculator-encrypted';
	$file->content = json_encode($data);
	$check($service->forFile($file, 'alice') === ['icon' => 'page', 'color' => null, 'encrypted' => true], 'Do not derive element types or lock state from an encrypted envelope.');
	$allowedKeySets = [
		['icon', 'color', 'formLocked', 'elements'],
		['icon', 'color'],
		['icon', 'color', 'firstAreaNote'],
		['icon', 'color', 'tags'],
		['icon', 'color', 'firstAreaNote', 'tags'],
		['icon', 'color', 'encrypted'],
	];
	foreach ($cache->values as $appearance) { $check(in_array(array_keys($appearance), $allowedKeySets, true) && in_array($appearance['icon'], SheetAppearanceService::ICONS, true) && ($appearance['color'] === null || in_array($appearance['color'], SheetAppearanceService::COLORS, true)), 'The derived cache must contain only safe appearance IDs, bounded note previews, inline tags, or the protection flag, never calculation source.'); }
	echo "Sheet appearance PHP behavior passed.\n";

	require_once dirname(__DIR__, 2) . '/lib/Service/FavoriteService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/SheetSearchQuery.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/StorageFolderService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/TagService.php';
	require_once dirname(__DIR__, 2) . '/lib/Controller/SheetController.php';
	$metadataFile = new IconFile('{"format":"cocalculator","version":12,"icon":"star","color":"blue","containers":[{"note":"Preview"}]}');
	$metadataCache = new IconCache(); $metadataCache->fail = true;
	$metadataService = new SheetAppearanceService(new IconCacheFactory($metadataCache));
	$session = new class implements \OCP\IUserSession {
		public bool $authenticated = true;
		public function getUser() { return $this->authenticated ? new class implements \OCP\IUser { public function getUID() { return 'alice'; } } : null; }
	};
	$root = new class($metadataFile) implements \OCP\Files\IRootFolder {
		public function __construct(public $file) {}
		public function getUserFolder($uid) {
			if ($uid !== 'alice') throw new \RuntimeException('Account boundary crossed');
			return new class($this->file) implements \OCP\Files\Folder {
				public function __construct(public $file) {}
				public function getById($id) { return $id === 42 ? [$this->file] : []; }
				public function search($query) { if ($query->getLimit() !== 501 || $query->limitToHome() || $query->getOrder()[0]->getField() !== 'mtime') throw new \RuntimeException('Unbounded or incorrectly scoped search'); return [$this->file]; }
				public function get($name) { if ($name === 'CoCalculator') return $this; throw new \OCP\Files\NotFoundException(); }
				public function isReadable() { return true; }
			};
		}
	};
	$config = new class implements \OCP\IConfig {
		public array $values = [];
		public function getUserValue($userId, $appName, $key, $default = '') { return $this->values["{$userId}|{$appName}|{$key}"] ?? $default; }
		public function setUserValue($userId, $appName, $key, $value) { $this->values["{$userId}|{$appName}|{$key}"] = (string)$value; }
		public function deleteUserValue($userId, $appName, $key) { unset($this->values["{$userId}|{$appName}|{$key}"]); }
	};
	$tagManager = new class implements \OCP\ITagManager {
		public function load($type, $defaultTags = [], $includeShared = false, $userId = null) {
			return new class implements \OCP\ITags {
				public function getFavorites() { return []; }
				public function addToFavorites($objid) { return true; }
				public function removeFromFavorites($objid) { return true; }
			};
		}
	};
	$favorites = new \OCA\CoCalculator\Service\FavoriteService($tagManager, $root, $config);
	$systemTagManager = new class implements \OCP\SystemTag\ISystemTagManager {
		public function getAllTags($visibilityFilter = null, $nameSearchPattern = null): array { return []; }
		public function createTag(string $tagName, bool $userVisible, bool $userAssignable, ?\OCP\IUser $user = null): \OCP\SystemTag\ISystemTag { throw new \RuntimeException('Unused'); }
		public function canUserAssignTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool { return false; }
		public function canUserCreateTag(?\OCP\IUser $user): bool { return false; }
		public function canUserSeeTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool { return false; }
	};
	$systemTagMapper = new class implements \OCP\SystemTag\ISystemTagObjectMapper {
		public function getTagIdsForObjects($objIds, string $objectType): array { return []; }
		public function assignTags(string $objId, string $objectType, $tagIds) {}
		public function unassignTags(string $objId, string $objectType, $tagIds) {}
	};
	$l10n = require __DIR__ . '/fixtures/l10n.php';
	$tagService = new \OCA\CoCalculator\Service\TagService($systemTagManager, $systemTagMapper, $root, $l10n);
	$storageFolder = new \OCA\CoCalculator\Service\StorageFolderService($config, $root, $l10n);
	$shares = new class implements \OCP\Share\IManager {
		public int $sharedId = 42;
		public function getSharesInFolder($uid, $folder, $reshares) {
			if ($uid !== 'alice' || !$reshares) throw new \RuntimeException('Incorrect share scope');
			$id = $folder->getPath() === '/alice/files' ? 11 : 42;
			return $id === $this->sharedId ? [$id => ['share']] : [];
		}
	};
	$controller = new \OCA\CoCalculator\Controller\SheetController('cocalculator', new class implements \OCP\IRequest {}, $root, $session, $favorites, $metadataService, $tagService, new class implements \Psr\Log\LoggerInterface { public function error($message, $context = []) { throw $context['exception']; } }, $storageFolder, $l10n, $shares);
	foreach ([31, 1] as $permissions) {
		$metadataFile->permissions = $permissions;
		$response = $controller->show('42', false);
		$check($response->status === 200 && $response->data['fileId'] === '42' && $response->data['etag'] === 'one', 'Lightweight reads retain file identity and revision.');
		$check($response->data['writable'] === ($permissions === 31), 'Lightweight reads always check current permissions.');
		$check($metadataFile->opens === 0, 'Polling must not open file contents even without a server cache.');
		foreach (['icon', 'color', 'encrypted', 'firstAreaNote'] as $field) $check(!array_key_exists($field, $response->data), 'Partial metadata must omit appearance fields instead of resetting them.');
	}
	$full = $controller->show('42')->data;
	$check($full['icon'] === 'star' && $full['color'] === 'blue' && $full['firstAreaNote'] === 'Preview' && $full['encrypted'] === false && $metadataFile->opens === 1, 'Default metadata still includes canonical sidebar appearance.');
	$check($controller->index()->data['sheets'][0]['appearancePending'] === true && $metadataFile->opens === 1, 'Cold/cache-outage listing must never open bodies.');
	$check($controller->index()->data['sheets'][0]['sharedByMe'], 'Direct outgoing shares must match.');
	$shares->sharedId = 11;
	$check($controller->index()->data['sheets'][0]['sharedByMe'], 'Shares inherited from a folder must match.');
	$shares->sharedId = 0;
	$check(!$controller->index()->data['sheets'][0]['sharedByMe'], 'Unshared files must not match.');
	$check($controller->index('42')->data['sheets'][0]['icon'] === 'star' && $metadataFile->opens === 2, 'Bounded hydration derives canonical appearance.');
	$check($controller->index(implode(',', range(1, 17)))->status === 400 && $controller->index('42,../alice')->status === 400, 'Hydration enforces batch size and valid IDs before reading.');
	$metadataFile->readable = false;
	$check($controller->index('42')->data['sheets'] === [], 'Revoked hydration returns no metadata or previews');
	$check($controller->show('42', false)->status === 404 && $controller->show('42')->status === 404 && $metadataFile->opens === 2, 'Both modes reject revoked access without reading content.');
	$metadataFile->readable = true; $metadataFile->extension = 'txt';
	$check($controller->show('42', false)->status === 404, 'Lightweight lookups remain limited to calculation sheets.');
	$check($controller->show('../42', false)->status === 400, 'Lightweight lookups reject invalid identities.');
	$session->authenticated = false;
	$check($controller->index('42')->status === 401, 'Hydration requires authentication');
	$check($controller->show('42', false)->status === 401, 'Lightweight lookups require authentication.');
	echo "Sheet metadata PHP behavior passed.\n";
}
