<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCA\CoCalculator\Service\StorageFolderService;
use OCP\IL10N;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\InvalidPathException;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Lock\LockedException;
use Psr\Log\LoggerInterface;

/** Folder operations are restricted to the authenticated user's app directory. */
class FolderController extends Controller {
	private const MAX_FOLDERS = 1000;
	private const MAX_DEPTH = 32;

	public function __construct(
		string $appName,
		IRequest $request,
		private IRootFolder $rootFolder,
		private IUserSession $userSession,
		private LoggerInterface $logger,
		private StorageFolderService $storageFolder,
		private IL10N $l10n,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function index(): DataResponse {
		return $this->respond(function (Folder $userFolder, string $rootRelative): array {
			$root = $this->appRoot($userFolder, $rootRelative);
			$rootPath = '/' . $rootRelative;
			if (!$root) return ['root' => null, 'rootPath' => $rootPath, 'folders' => [], 'truncated' => false];
			$folders = [];
			$truncated = false;
			$walk = function (array $children, int $depth) use (&$walk, &$folders, &$truncated, $userFolder, $rootRelative): void {
				foreach ($children as $node) {
					if (!$node instanceof Folder || !$node->isReadable()) continue;
					if (count($folders) >= self::MAX_FOLDERS || $depth > self::MAX_DEPTH) { $truncated = true; continue; }
					$contents = $node->getDirectoryListing();
					$folders[] = $this->metadata($node, $userFolder, $rootRelative, $contents === []);
					$walk($contents, $depth + 1);
				}
			};
			$contents = $root->getDirectoryListing();
			$walk($contents, 1);
			return ['root' => $this->metadata($root, $userFolder, $rootRelative, $contents === []), 'rootPath' => $rootPath, 'folders' => $folders, 'truncated' => $truncated];
		});
	}

	#[NoAdminRequired]
	public function show(string $folderId): DataResponse {
		return $this->respond(fn (Folder $userFolder, string $rootRelative): array => $this->metadata($this->resolve($userFolder, $rootRelative, $folderId), $userFolder, $rootRelative));
	}

	#[NoAdminRequired]
	public function create(string $name, string $parentId = ''): DataResponse {
		return $this->respond(function (Folder $userFolder, string $rootRelative) use ($name, $parentId): array {
			$name = trim($name);
			if ($name === '' || $name === '.' || $name === '..' || strlen($name) > 200 || preg_match('/[\x00-\x1f\x7f\/\\\\]/u', $name)) {
				throw new \InvalidArgumentException($this->l10n->t('Enter a valid folder name.'));
			}
			$parent = $this->resolve($userFolder, $rootRelative, $parentId, true);
			if (!$parent->isCreatable()) throw new NotPermittedException();
			$parent->getStorage()->verifyPath($parent->getInternalPath(), $name);
			if ($parent->nodeExists($name)) throw new \DomainException($this->l10n->t('An item with this name already exists.'));
			return $this->metadata($parent->newFolder($name), $userFolder, $rootRelative);
		});
	}

	#[NoAdminRequired]
	public function destroy(string $folderId, string $etag): DataResponse {
		if ($this->userSession->getUser() === null) return new DataResponse(['error' => $this->l10n->t('Authentication required')], 401);
		// Folder::delete() is recursive. No supported atomic "delete only if empty"
		// operation exists across storage providers; a prior listing/ETag is not safe.
		return new DataResponse(['error' => $this->l10n->t('Manage folders in Nextcloud Files.')], 405);
	}

	private function appRoot(Folder $userFolder, string $rootRelative, bool $create = false): ?Folder {
		return $this->storageFolder->resolveRoot($userFolder, $rootRelative, $create);
	}

	private function resolve(Folder $userFolder, string $rootRelative, string $folderId, bool $createRoot = false): Folder {
		if ($folderId === '') {
			$root = $this->appRoot($userFolder, $rootRelative, $createRoot);
			if (!$root) throw new NotFoundException();
			return $root;
		}
		if (preg_match('/^[1-9]\d{0,19}$/', $folderId) !== 1) throw new \InvalidArgumentException($this->l10n->t('Invalid folder ID.'));
		$prefix = $userFolder->getPath() . '/' . $rootRelative;
		foreach ($userFolder->getById((int)$folderId) as $node) {
			if ($node instanceof Folder && $node->isReadable() && ($node->getPath() === $prefix || str_starts_with($node->getPath(), $prefix . '/'))) return $node;
		}
		throw new NotFoundException();
	}

	private function metadata(Folder $folder, Folder $userFolder, string $rootRelative, ?bool $empty = null): array {
		$path = substr($folder->getPath(), strlen($userFolder->getPath()));
		$root = $path === '/' . $rootRelative;
		$movable = !$root && $folder->getInternalPath() !== '' && $folder->isUpdateable() && $folder->isDeletable();
		return [
			'folderId' => (string)$folder->getId(), 'name' => $folder->getName(), 'path' => $path,
			'parentId' => $root ? '' : (string)$folder->getParent()->getId(),
			'etag' => trim($folder->getEtag(), '"'),
			'storageKey' => hash('sha256', $folder->getStorage()->getId()),
			'creatable' => $folder->isCreatable(), 'movable' => $movable,
			'deletable' => false,
			'empty' => $empty ?? ($folder->getDirectoryListing() === []),
		];
	}

	private function respond(callable $operation): DataResponse {
		$userId = $this->userSession->getUser()?->getUID();
		if ($userId === null) return new DataResponse(['error' => $this->l10n->t('Authentication required')], 401);
		try {
			$rootRelative = $this->storageFolder->forUser($userId);
			return new DataResponse($operation($this->rootFolder->getUserFolder($userId), $rootRelative));
		}
		catch (\InvalidArgumentException $e) { return new DataResponse(['error' => $e->getMessage()], 400); }
		catch (InvalidPathException $e) { return new DataResponse(['error' => $this->l10n->t('Nextcloud does not allow this folder name.')], 400); }
		catch (\DomainException $e) { return new DataResponse(['error' => $e->getMessage()], 409); }
		catch (NotFoundException $e) { return new DataResponse(['error' => $this->l10n->t('The folder is no longer available.')], 404); }
		catch (NotPermittedException $e) { return new DataResponse(['error' => $this->l10n->t('You do not have the required permissions for this folder.')], 403); }
		catch (LockedException $e) { return new DataResponse(['error' => $this->l10n->t('The folder is being changed. Try again.')], 423); }
		catch (\Throwable $e) {
			$this->logger->error('CoCalculator folder operation failed', ['app' => 'cocalculator', 'exception' => $e]);
			return new DataResponse(['error' => $this->l10n->t('Could not complete the folder operation.')], 500);
		}
	}
}
