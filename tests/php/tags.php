<?php

declare(strict_types=1);

namespace Psr\Log { interface LoggerInterface { public function error($message, $context = []); } }

namespace OCP {
	interface IUser { public function getUID(); }
	interface IRequest {}
	interface IUserSession { public function getUser(); }
	interface IConfig {
		public function getUserValue($userId, $appName, $key, $default = '');
		public function setUserValue($userId, $appName, $key, $value);
		public function deleteUserValue($userId, $appName, $key);
	}
	interface ITags {
		public function getFavorites();
		public function addToFavorites($objid);
		public function removeFromFavorites($objid);
	}
	interface ITagManager {
		public function load($type, $defaultTags = [], $includeShared = false, $userId = null);
	}
	class Constants {
		public const PERMISSION_READ = 1, PERMISSION_UPDATE = 2, PERMISSION_DELETE = 8, PERMISSION_SHARE = 16;
	}
	interface ICache {
		public function get($key);
		public function set($key, $value, $ttl);
	}
	interface ICacheFactory {
		public function createDistributed(string $prefix = ''): ICache;
	}
}

namespace OCP\AppFramework {
	class Controller { public function __construct($app, $request) {} }
	class Http {
		public const STATUS_OK = 200;
		public const STATUS_BAD_REQUEST = 400;
		public const STATUS_UNAUTHORIZED = 401;
		public const STATUS_FORBIDDEN = 403;
		public const STATUS_NOT_FOUND = 404;
		public const STATUS_INTERNAL_SERVER_ERROR = 500;
	}
}

namespace OCP\AppFramework\Http {
	class DataResponse {
		public function __construct(public $data, public $status = 200) {}
		public function getStatus() { return $this->status; }
		public function getData() { return $this->data; }
	}
}

namespace OCP\AppFramework\Http\Attribute {
	#[\Attribute]
	class NoAdminRequired {}
}

namespace OCP\Files {
	class NotFoundException extends \Exception {}
	class NotPermittedException extends \Exception {}
	interface Folder {}
	interface IRootFolder { public function getUserFolder($uid); }
	interface File {
		public function getId();
		public function getName();
		public function getPath();
		public function getEtag();
		public function getMTime();
		public function getSize();
		public function getExtension();
		public function getPermissions();
		public function getOwner();
		public function isReadable();
		public function isUpdateable();
		public function isDeletable();
		public function getInternalPath();
		public function getStorage();
		public function fopen($mode);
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
	interface ISystemTag {
		public function getId(): string;
		public function getName(): string;
		public function isUserVisible(): bool;
		public function isUserAssignable(): bool;
		public function getColor(): ?string;
	}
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
namespace OCP\DB {
	class Exception extends \Exception {
		public const REASON_LOCK_WAIT_TIMEOUT = 15;
		public const REASON_DEADLOCK = 5;
		public function getReason(): ?int { return $this->getCode(); }
	}
}

namespace CoCalculatorTests {
	use OCA\CoCalculator\Controller\SheetController;
	use OCA\CoCalculator\Controller\TagController;
	use OCA\CoCalculator\Service\FavoriteService;
	use OCA\CoCalculator\Service\SheetAppearanceService;
	use OCA\CoCalculator\Service\StorageFolderService;
	use OCA\CoCalculator\Service\TagService;

	require_once dirname(__DIR__, 2) . '/lib/Service/FavoriteService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/SheetAppearanceService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/SheetSearchQuery.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/StorageFolderService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/TagService.php';
	require_once dirname(__DIR__, 2) . '/lib/Controller/SheetController.php';
	require_once dirname(__DIR__, 2) . '/lib/Controller/TagController.php';

	$check = static function (bool $condition, string $message): void {
		if (!$condition) {
			throw new \RuntimeException($message);
		}
	};

	class TagMemoryFile implements \OCP\Files\File {
		public function __construct(
			private int $id,
			private string $name,
			private string $path,
			private string $ext,
			private bool $readable,
			private int $permissions,
			private string $content = '{"format":"cocalculator","version":12,"icon":"page","containers":[]}',
			private string $etag = 'etag-1',
			private int $mtime = 100,
			private string $ownerUid = 'alice',
		) {}
		public function getId() { return $this->id; }
		public function getName() { return $this->name; }
		public function getPath() { return $this->path; }
		public function getEtag() { return $this->etag; }
		public function getMTime() { return $this->mtime; }
		public function getSize() { return strlen($this->content); }
		public function getExtension() { return $this->ext; }
		public function getPermissions() { return $this->permissions; }
		public function getOwner() {
			$uid = $this->ownerUid;
			return new class($uid) implements \OCP\IUser {
				public function __construct(private string $uid) {}
				public function getUID() { return $this->uid; }
			};
		}
		public function isReadable() { return $this->readable; }
		public function isUpdateable() { return ($this->permissions & 2) !== 0; }
		public function isDeletable() { return ($this->permissions & 8) !== 0; }
		public function getInternalPath() { return ltrim($this->path, '/'); }
		public function getStorage() { return new class { public function instanceOfStorage($type) { return false; } public function getId() { return 'local::home'; } }; }
		public function fopen($mode) {
			$stream = fopen('php://temp', 'w+');
			fwrite($stream, $this->content);
			rewind($stream);
			return $stream;
		}
	}

	class MemorySystemTag implements \OCP\SystemTag\ISystemTag {
		public function __construct(
			private string $id,
			private string $name,
			private bool $visible = true,
			private bool $assignable = true,
			private ?string $color = null,
		) {}
		public function getId(): string { return $this->id; }
		public function getName(): string { return $this->name; }
		public function isUserVisible(): bool { return $this->visible; }
		public function isUserAssignable(): bool { return $this->assignable; }
		public function getColor(): ?string { return $this->color; }
	}

	$alice = new class implements \OCP\IUser { public function getUID() { return 'alice'; } };
	$bob = new class implements \OCP\IUser { public function getUID() { return 'bob'; } };

	$aliceWritable = new TagMemoryFile(
		10,
		'Urlaub.cocalc',
		'/alice/files/CoCalculator/Urlaub.cocalc',
		'cocalc',
		true,
		31,
		json_encode(['format' => 'cocalculator', 'version' => 12, 'icon' => 'travel', 'containers' => [['text' => "Hotel = 500 #Reise #Urlaub\n# Überschrift\n`#ignored`"]]]),
	);
	$aliceReadonly = new TagMemoryFile(11, 'Fix.cocalc', '/alice/files/CoCalculator/Fix.cocalc', 'cocalc', true, 1);
	$aliceHidden = new TagMemoryFile(12, 'Hidden.cocalc', '/alice/files/CoCalculator/Hidden.cocalc', 'cocalc', false, 31);
	$aliceText = new TagMemoryFile(13, 'Notes.txt', '/alice/files/Notes.txt', 'txt', true, 31);
	$bobSheet = new TagMemoryFile(20, 'Bob.cocalc', '/bob/files/CoCalculator/Bob.cocalc', 'cocalc', true, 31);

	$root = new class($aliceWritable, $aliceReadonly, $aliceHidden, $aliceText, $bobSheet) implements \OCP\Files\IRootFolder {
		public array $byUser = [];
		public function __construct($a1, $a2, $a3, $a4, $b1) {
			$this->byUser['alice'] = [10 => $a1, 11 => $a2, 12 => $a3, 13 => $a4];
			$this->byUser['bob'] = [20 => $b1];
		}
		public function getUserFolder($uid) {
			$files = $this->byUser[$uid] ?? [];
			return new class($files) implements \OCP\Files\Folder {
				public function __construct(private array $files) {}
				public function getById($id) { return isset($this->files[$id]) ? [$this->files[$id]] : []; }
				public function search($query) { return array_values($this->files); }
				public function get($name) {
					if ($name === 'CoCalculator') {
						return $this;
					}
					throw new \OCP\Files\NotFoundException();
				}
				public function isReadable() { return true; }
			};
		}
	};

	$tagManager = new class implements \OCP\SystemTag\ISystemTagManager {
		public array $tags = [];
		public int $nextId = 100;
		public bool $canCreate = true;
		public bool $throwForbiddenOnCreate = false;
		public bool $throwExistsOnCreate = false;

		public function getAllTags($visibilityFilter = null, $nameSearchPattern = null): array {
			return array_values($this->tags);
		}
		public function createTag(string $tagName, bool $userVisible, bool $userAssignable, ?\OCP\IUser $user = null): \OCP\SystemTag\ISystemTag {
			if ($this->throwForbiddenOnCreate) {
				throw new \OCP\SystemTag\TagCreationForbiddenException('forbidden');
			}
			if ($this->throwExistsOnCreate) {
				throw new \OCP\SystemTag\TagAlreadyExistsException('exists');
			}
			$id = (string)$this->nextId++;
			$tag = new MemorySystemTag($id, $tagName, $userVisible, $userAssignable, null);
			$this->tags[$id] = $tag;
			return $tag;
		}
		public function canUserAssignTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool {
			return $tag->isUserVisible() && $tag->isUserAssignable();
		}
		public function canUserCreateTag(?\OCP\IUser $user): bool {
			return $this->canCreate;
		}
		public function canUserSeeTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool {
			return $tag->isUserVisible();
		}
	};

	$tagManager->tags = [
		'1' => new MemorySystemTag('1', 'Steuern', true, true, '#1A73E8'),
		'2' => new MemorySystemTag('2', 'Archiv', true, true, 'javascript:alert(1)'),
		'3' => new MemorySystemTag('3', 'System-Restricted', true, false, '5A8D76'),
		'4' => new MemorySystemTag('4', 'Invisible-Admin', false, false, '#000000'),
	];

	$mapper = new class implements \OCP\SystemTag\ISystemTagObjectMapper {
		public ?\OCP\DB\Exception $writeFailure = null;
		public array $assignments = [];
		public function getTagIdsForObjects($objIds, string $objectType): array {
			if ($objectType !== 'files') {
				throw new \RuntimeException('Expected files objectType');
			}
			$out = [];
			foreach ($objIds as $id) {
				$key = (string)$id;
				if (!empty($this->assignments[$key])) {
					$out[$key] = $this->assignments[$key];
				}
			}
			return $out;
		}
		public function assignTags(string $objId, string $objectType, $tagIds) {
			if ($this->writeFailure) throw $this->writeFailure;
			$existing = $this->assignments[$objId] ?? [];
			foreach ($tagIds as $tagId) {
				if (!in_array((string)$tagId, $existing, true)) {
					$existing[] = (string)$tagId;
				}
			}
			$this->assignments[$objId] = $existing;
		}
		public function unassignTags(string $objId, string $objectType, $tagIds) {
			$remove = array_map('strval', $tagIds);
			$this->assignments[$objId] = array_values(array_filter(
				$this->assignments[$objId] ?? [],
				static fn (string $id): bool => !in_array($id, $remove, true),
			));
		}
	};

	$mapper->assignments['10'] = ['2', '1', '4', '3'];
	$l10n = require __DIR__ . '/fixtures/l10n.php';
	$tagService = new TagService($tagManager, $mapper, $root, $l10n);

	// 1. tagsForFiles skips invisible tags, sanitizes colors, sorts case-insensitively, preserves assignable flag.
	$batch = $tagService->tagsForFiles($alice, ['10', '999', '../evil']);
	$check(array_map('strval', array_keys($batch)) === ['10'], 'Batch query must ignore invalid IDs and unassigned sheets.');
	$check(array_column($batch['10'], 'name') === ['Archiv', 'Steuern', 'System-Restricted'], 'Visible tags must be sorted naturally and invisible tags excluded.');
	$check($batch['10'][0]['color'] === null, 'Unsafe non-hex tag colors must be sanitized to null.');
	$check($batch['10'][1]['color'] === '#1a73e8', 'Valid hex colors must be preserved lowercased.');
	$check($batch['10'][2]['color'] === '#5a8d76', 'Native Nextcloud tag colors must receive a CSS prefix.');
	$check($batch['10'][2]['assignable'] === false, 'Restricted system tags must expose assignable = false.');

	// 2. tagsForSheet validation & permissions.
	$check($tagService->tagsForSheet($alice, '0') === null, 'Invalid sheet IDs must return null.');
	$check($tagService->tagsForSheet($alice, '12') === null, 'Unreadable sheets must not expose tags.');
	$check($tagService->tagsForSheet($alice, '13') === null, 'Non-.cocalc files must be rejected.');
	$check($tagService->tagsForSheet($alice, '20') === null, 'Other user files must not be accessible.');
	$readonlyData = $tagService->tagsForSheet($alice, '11');
	$check($readonlyData !== null && $readonlyData['writable'] === false, 'Read-only sheets must expose writable = false.');

	// 3. Assign / unassign / create validation and permission boundaries.
	$check($tagService->assignTag($alice, '10', '0')['status'] === 400, 'Invalid tag IDs must return 400.');
	$check($tagService->assignTag($alice, '12', '1')['status'] === 404, 'Unreadable sheets cannot be tagged.');
	$check($tagService->assignTag($alice, '11', '1')['status'] === 403, 'Read-only sheets cannot be tagged.');
	$check($tagService->assignTag($alice, '10', '4')['status'] === 404, 'Invisible tags cannot be assigned.');
	$check($tagService->assignTag($alice, '10', '3')['status'] === 403, 'Non-assignable tags must return 403.');
	$check($tagService->unassignTag($alice, '11', '1')['status'] === 403, 'Read-only sheets cannot have tags removed.');
	$check($tagService->unassignTag($alice, '10', '3')['status'] === 403, 'Non-assignable tags cannot be unassigned.');

	$unassignOk = $tagService->unassignTag($alice, '10', '2');
	$check($unassignOk['status'] === 200 && !in_array('2', $unassignOk['data']['assignedTagIds'], true), 'Unassigning a writable tag must succeed.');
	$assignOk = $tagService->assignTag($alice, '10', '2');
	$check($assignOk['status'] === 200 && in_array('2', $assignOk['data']['assignedTagIds'], true), 'Reassigning an assignable tag must succeed.');

	// Case-insensitive reuse works even if tag creation is forbidden.
	$tagManager->canCreate = false;
	$mapper->assignments['10'] = ['1'];
	$reuseOk = $tagService->createAndAssignTag($alice, '10', '  archiv ');
	$check($reuseOk['status'] === 200 && in_array('2', $reuseOk['data']['assignedTagIds'], true) && count($tagManager->tags) === 4, 'Matching existing tag names must reuse existing tags case-insensitively.');
	$check($tagService->createAndAssignTag($alice, '10', 'system-restricted')['status'] === 403, 'Reusing an unassignable tag name must fail with 403.');
	$check($tagService->createAndAssignTag($alice, '10', 'Neu')['status'] === 403, 'Creating new tags when forbidden must return 403.');

	$tagManager->canCreate = true;
	$check($tagService->createAndAssignTag($alice, '10', "bad\nname")['status'] === 400, 'Control characters in tag names must return 400.');
	$check($tagService->createAndAssignTag($alice, '10', str_repeat('a', 65))['status'] === 400, 'Tag names longer than 64 characters must return 400.');
	$createOk = $tagService->createAndAssignTag($alice, '10', 'Projekte');
	$check($createOk['status'] === 200 && in_array('100', $createOk['data']['assignedTagIds'], true), 'Allowed users must be able to create and assign new Nextcloud tags.');

	$tagManager->throwExistsOnCreate = true;
	$check($tagService->createAndAssignTag($alice, '10', 'Kollision')['status'] === 409, 'TagAlreadyExistsException must map cleanly to 409.');
	$tagManager->throwExistsOnCreate = false;
	$tagManager->throwForbiddenOnCreate = true;
	$check($tagService->createAndAssignTag($alice, '10', 'Verboten')['status'] === 403, 'TagCreationForbiddenException must map cleanly to 403.');
	$tagManager->throwForbiddenOnCreate = false;

	// 4. TagController auth and parameter checks.
	$session = new class($alice) implements \OCP\IUserSession {
		public function __construct(public ?\OCP\IUser $user) {}
		public function getUser() { return $this->user; }
	};
	$tagController = new TagController('cocalculator', new class implements \OCP\IRequest {}, $session, $tagService, $l10n);
	$check($tagController->forSheet('10')->getStatus() === 200, 'Authenticated sheet tag lookup must return 200.');
	$check($tagController->forSheet('abc')->getStatus() === 400, 'Invalid fileId in TagController must return 400.');
	$check($tagController->forSheet('13')->getStatus() === 404, 'Non-sheet lookup in TagController must return 404.');
	$check($tagController->assign('10', '', '   ')->getStatus() === 400, 'Assign without tagId or non-empty name must return 400.');
	$check($tagController->assign('10', '', 'Haushalt')->getStatus() === 200, 'Assign by name must create and assign tag.');
	$mapper->writeFailure = new \OCP\DB\Exception('Synthetic lock', \OCP\DB\Exception::REASON_LOCK_WAIT_TIMEOUT);
	$check($tagController->assign('10', '', 'Haushalt')->getStatus() === 423, 'A temporary database write lock must allow the client to retry.');
	$mapper->writeFailure = new \OCP\DB\Exception('Other storage failure', 6);
	try {
		$tagController->assign('10', '', 'Haushalt');
		throw new \RuntimeException('Unexpected database errors must propagate.');
	} catch (\OCP\DB\Exception $e) { $check($e === $mapper->writeFailure, 'Other database errors remain visible.'); }
	$mapper->writeFailure = null;
	$check($tagController->unassign('10', '101')->getStatus() === 200, 'Unassign via controller must return 200.');

	$session->user = null;
	$check($tagController->forSheet('10')->getStatus() === 401, 'Unauthenticated forSheet must return 401.');
	$check($tagController->assign('10', '1', '')->getStatus() === 401, 'Unauthenticated assign must return 401.');
	$check($tagController->unassign('10', '1')->getStatus() === 401, 'Unauthenticated unassign must return 401.');
	$session->user = $alice;

	// 5. SheetController attaches fileTags & keeps inline #tags unmapped to Nextcloud SystemTags.
	$cacheFactory = new class implements \OCP\ICacheFactory {
		public array $values = [];
		public function createDistributed(string $prefix = ''): \OCP\ICache {
			$store = &$this->values;
			return new class($store) implements \OCP\ICache {
				public function __construct(private array &$store) {}
				public function get($key) { return $this->store[$key] ?? null; }
				public function set($key, $value, $ttl) { $this->store[$key] = $value; }
			};
		}
	};
	$config = new class implements \OCP\IConfig {
		public function getUserValue($userId, $appName, $key, $default = '') { return $default; }
		public function setUserValue($userId, $appName, $key, $value) {}
		public function deleteUserValue($userId, $appName, $key) {}
	};
	$ncTagManager = new class implements \OCP\ITagManager {
		public function load($type, $defaultTags = [], $includeShared = false, $userId = null) {
			return new class implements \OCP\ITags {
				public function getFavorites() { return []; }
				public function addToFavorites($objid) { return true; }
				public function removeFromFavorites($objid) { return true; }
			};
		}
	};
	$favorites = new FavoriteService($ncTagManager, $root, $config);
	$appearance = new SheetAppearanceService($cacheFactory);
	$sheetController = new SheetController(
		'cocalculator',
		new class implements \OCP\IRequest {},
		$root,
		$session,
		$favorites,
		$appearance,
		$tagService,
		new class implements \Psr\Log\LoggerInterface { public function error($message, $context = []) { throw $context['exception']; } },
		new StorageFolderService($config, $root, $l10n),
		$l10n,
	);

	$lightweight = $sheetController->show('10', false);
	$check($lightweight->getStatus() === 200 && !array_key_exists('tags', $lightweight->getData()) && !array_key_exists('fileTags', $lightweight->getData()), 'Lightweight polling show(id, false) must omit tags and fileTags.');

	$tagCountBefore = count($tagManager->tags);
	$mapperBefore = $mapper->assignments['10'];
	$detailed = $sheetController->show('10', true)->getData();
	$check($detailed['tags'] === ['Reise', 'Urlaub'], 'Detailed sheet metadata must include extracted inline #tags without markdown headings or code spans.');
	$check(count($detailed['fileTags']) >= 1, 'Detailed sheet metadata must include assigned Nextcloud fileTags.');
	$check(count($tagManager->tags) === $tagCountBefore && $mapper->assignments['10'] === $mapperBefore, 'Reading inline #tags must never create or assign Nextcloud SystemTags.');

	$listed = $sheetController->index()->getData();
	$sheet10 = array_values(array_filter($listed['sheets'], static fn (array $s): bool => $s['fileId'] === '10'))[0];
	$check($sheet10['tags'] === ['Reise', 'Urlaub'] && count($sheet10['fileTags']) >= 1, 'Sheet index listing with warm cache must expose both inline tags and Nextcloud fileTags.');

	echo "Native tags PHP behavior passed.\n";
}
