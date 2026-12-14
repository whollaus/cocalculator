<?php
// Standalone controller tests: filesystem boundary doubles, real access/scope checks.
namespace Psr\Log { interface LoggerInterface { public function error($message, $context = []); } }
namespace OCP {
	interface IRequest {}
	interface IUserSession { public function getUser(); }
	interface IConfig {
		public function getUserValue($userId, $appName, $key, $default = '');
		public function setUserValue($userId, $appName, $key, $value);
		public function deleteUserValue($userId, $appName, $key);
	}
}
namespace OCP\AppFramework { class Controller { public function __construct($app, $request) {} } }
namespace OCP\AppFramework\Http { class DataResponse { public function __construct(public $data, public $status = 200) {} } }
namespace OCP\AppFramework\Http\Attribute { #[\Attribute] class NoAdminRequired {} }
namespace OCP\Files {
	class InvalidPathException extends \Exception {} class NotFoundException extends \Exception {} class NotPermittedException extends \Exception {}
	interface Folder {} interface IRootFolder { public function getUserFolder($uid); }
}
namespace OCP\Lock { class LockedException extends \Exception {} }
namespace {
require dirname(__DIR__, 2) . '/lib/Service/StorageFolderService.php';
require dirname(__DIR__, 2) . '/lib/Controller/FolderController.php';
use OCA\CoCalculator\Controller\FolderController;
use OCA\CoCalculator\Service\StorageFolderService;
use OCP\Files\Folder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
class TestFolder implements Folder {
	public array $children = [];
	public bool $readable = true, $creatable = true, $deletable = true, $deleted = false;
	public string $etag = 'etag';
	public int $listingReads = 0;
	public function __construct(public string $path, public int $id, public ?self $parent = null) {}
	public function getPath() { return $this->path; }
	public function getId() { return $this->id; }
	public function getName() { return basename($this->path); }
	public function getParent() { return $this->parent; }
	public function getInternalPath() { return $this->path; }
	public function isReadable() { return $this->readable; }
	public function isCreatable() { return $this->creatable; }
	public function isDeletable() { return $this->deletable; }
	public function isUpdateable() { return $this->deletable; }
	public function getEtag() { return $this->etag; }
	public function getStorage() { return new class { public function getId() { return 'disk'; } public function verifyPath($path, $name) {} }; }
	public function getDirectoryListing() { $this->listingReads++; return array_values($this->children); }
	public function nodeExists($name) { return isset($this->children[$name]); }
	public function get($name) { return $this->children[$name] ?? throw new NotFoundException(); }
	public function newFolder($name) { return $this->children[$name] = new self($this->path . '/' . $name, 99, $this); }
	public function delete() { $this->deleted = true; }
	public function getById($id) {
		$result = $this->id === $id ? [$this] : [];
		foreach ($this->children as $child) if ($child instanceof self) $result = array_merge($result, $child->getById($id));
		return $result;
	}
}
function check($value, $message) { if (!$value) throw new \RuntimeException($message); }
class TestConfig implements \OCP\IConfig {
	public array $values = [];
	public function getUserValue($userId, $appName, $key, $default = '') {
		return $this->values["{$userId}|{$appName}|{$key}"] ?? $default;
	}
	public function setUserValue($userId, $appName, $key, $value) {
		$this->values["{$userId}|{$appName}|{$key}"] = (string)$value;
	}
	public function deleteUserValue($userId, $appName, $key) {
		unset($this->values["{$userId}|{$appName}|{$key}"]);
	}
}
$user = new TestFolder('/alice/files', 1);
$root = $user->children['CoCalculator'] = new TestFolder('/alice/files/CoCalculator', 2, $user);
$folder = $root->children['Project'] = new TestFolder('/alice/files/CoCalculator/Project', 3, $root);
$outside = $user->children['CoCalculatorOther'] = new TestFolder('/alice/files/CoCalculatorOther', 4, $user);
$session = new class implements \OCP\IUserSession { public $uid = 'alice'; public function getUser() { return $this->uid === null ? null : new class { public function getUID() { return 'alice'; } }; } };
$fs = new class($user) implements \OCP\Files\IRootFolder { public function __construct(public $user) {} public function getUserFolder($uid) { check($uid === 'alice', 'Account isolation'); return $this->user; } };
$config = new TestConfig();
$l10n = require __DIR__ . '/fixtures/l10n.php';
$storageFolder = new StorageFolderService($config, $fs, $l10n);
$controller = new FolderController('cocalculator', new class implements \OCP\IRequest {}, $fs, $session, new class implements \Psr\Log\LoggerInterface { public function error($message, $context = []) { throw $context['exception']; } }, $storageFolder, $l10n);
$listing = $controller->index()->data;
check(count($listing['folders']) === 1, 'Lists app folders including empty folders');
check($root->listingReads === 1 && $folder->listingReads === 1, 'Folder navigation reads each directory only once');
check($listing['root']['empty'] === false && $listing['folders'][0]['empty'] === true, 'Reused listings retain accurate empty-folder flags');
check($controller->show('4')->status === 404, 'Rejects lookalike root prefix outside app');
check($controller->show('../alice')->status === 400, 'Validates numeric IDs');
foreach (['..', 'A/B', 'A\\B', '', "A\x00B"] as $name) check($controller->create($name, '2')->status === 400, 'Reject invalid names');
check($controller->create('Project', '2')->status === 409, 'Never replace existing entries');
check($controller->create('Test', '4')->status === 404, 'Reject creation outside root');
$folder->creatable = false;
check($controller->create('Test', '3')->status === 403, 'Enforces create permission');
$folder->creatable = true;
check($controller->create('Nested', '3')->status === 200, 'Create in stable parent ID');
// The beta endpoint fails closed for every folder, including stale clients.
foreach ([['2', 'etag'], ['3', 'etag'], ['3', 'old'], ['4', 'etag'], ['999', 'etag'], ['../alice', 'etag']] as [$id, $etag]) {
	check($controller->destroy($id, $etag)->status === 405 && !$folder->deleted && !$root->deleted, 'Folder deletion must never reach recursive storage deletion');
}
$folder->children = ['unrelated.txt' => new \stdClass()];
check($controller->destroy('3', 'etag')->status === 405 && count($folder->children) === 1, 'Concurrent or unrelated children remain untouched');
check($controller->show('3')->data['deletable'] === false, 'Navigation must not offer folder deletion');
$session->uid = null;
check($controller->index()->status === 401 && $controller->create('Test')->status === 401 && $controller->destroy('3', 'etag')->status === 401, 'Authentication required');
$session->uid = 'alice';
unset($user->children['CoCalculator']);
check($controller->index()->data['root'] === null && !isset($user->children['CoCalculator']), 'Listing must not create root');
check($controller->create('First')->status === 200 && isset($user->children['CoCalculator']), 'Explicit folder creation may create root');

// StorageFolderService validation and custom nested root behavior.
check($storageFolder->normalize(' /Finanzen/ ') === 'Finanzen', 'Normalize trims leading and trailing slashes and whitespace');
check($storageFolder->normalize('/Dokumente/Rechnen/') === 'Dokumente/Rechnen', 'Normalize preserves nested folder segments');
foreach (['', '/', '/  /', 'A/ /B', '.', '. ', '..', '.. ', 'A/../B', 'A/.. /B', 'A/. /B', 'A\\B', "A\x01B", str_repeat('a', 181)] as $invalidPath) {
	$rejected = false;
	try { $storageFolder->normalize($invalidPath); } catch (\InvalidArgumentException) { $rejected = true; }
	check($rejected, 'Invalid storage folder path must be rejected');
}
$config->setUserValue('alice', 'cocalculator', StorageFolderService::CONFIG_KEY, '../bad');
check($storageFolder->forUser('alice') === 'CoCalculator', 'Corrupted stored folder falls back to default CoCalculator');

$fileNode = $user->children['datei.txt'] = new \stdClass();
$readonlyFolder = $user->children['ReadOnly'] = new TestFolder('/alice/files/ReadOnly', 20, $user);
$readonlyFolder->creatable = false;
$unreadableFolder = $user->children['Hidden'] = new TestFolder('/alice/files/Hidden', 21, $user);
$unreadableFolder->readable = false;
foreach ([
	['datei.txt', \InvalidArgumentException::class],
	['ReadOnly', NotPermittedException::class],
	['Hidden', NotPermittedException::class],
	['MissingFolder', NotFoundException::class],
] as [$path, $expectedException]) {
	$threw = false;
	try { $storageFolder->assertSelectable('alice', $path); } catch (\Throwable $e) { $threw = $e instanceof $expectedException; }
	check($threw, "assertSelectable must reject {$path}");
}
unset($user->children['CoCalculator']);
$storageFolder->assertSelectable('alice', 'CoCalculator');

// Custom single-segment root.
$config->setUserValue('alice', 'cocalculator', StorageFolderService::CONFIG_KEY, 'Finanzen');
$finanzen = $user->children['Finanzen'] = new TestFolder('/alice/files/Finanzen', 30, $user);
check($controller->index()->data['rootPath'] === '/Finanzen' && $controller->index()->data['root']['folderId'] === '30', 'Custom single root resolves');

// Custom nested root with lookalike sibling and lazy creation.
$docs = $user->children['Dokumente'] = new TestFolder('/alice/files/Dokumente', 40, $user);
$lookalike = $docs->children['Rechnen2'] = new TestFolder('/alice/files/Dokumente/Rechnen2', 42, $docs);
$config->setUserValue('alice', 'cocalculator', StorageFolderService::CONFIG_KEY, 'Dokumente/Rechnen');
$nestedEmpty = $controller->index()->data;
check($nestedEmpty['root'] === null && $nestedEmpty['rootPath'] === '/Dokumente/Rechnen' && !isset($docs->children['Rechnen']), 'Listing missing nested custom root must not create it');
check($controller->show('42')->status === 404, 'Custom nested root rejects lookalike sibling prefix');
check($controller->create('Steuern')->status === 200 && isset($docs->children['Rechnen']->children['Steuern']), 'Creating folder under missing custom nested root creates chain safely');

echo "Folder controller tests passed.\n";
}
