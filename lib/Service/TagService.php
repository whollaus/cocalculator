<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\IL10N;
use OCP\Constants;
use OCP\Files\File;
use OCP\Files\IRootFolder;
use OCP\IUser;
use OCP\SystemTag\ISystemTag;
use OCP\SystemTag\ISystemTagManager;
use OCP\SystemTag\ISystemTagObjectMapper;
use OCP\SystemTag\TagAlreadyExistsException;
use OCP\SystemTag\TagCreationForbiddenException;

/** Read and manage Nextcloud native file tags for readable calculation sheets. */
class TagService {
	private const OBJECT_TYPE = 'files';
	private const MAX_TAG_LENGTH = 64;

	public function __construct(
		private ISystemTagManager $systemTagManager,
		private ISystemTagObjectMapper $systemTagObjectMapper,
		private IRootFolder $rootFolder,
		private IL10N $l10n,
	) {
	}

	/**
	 * @param list<string> $fileIds
	 * @return array<string, list<array{id: string, name: string, color: ?string, assignable: bool}>>
	 */
	public function tagsForFiles(IUser $user, array $fileIds): array {
		$ids = array_values(array_unique(array_filter(
			array_map(static fn ($id): string => (string)$id, $fileIds),
			static fn (string $id): bool => preg_match('/^[1-9]\d{0,19}$/', $id) === 1,
		)));
		if ($ids === []) {
			return [];
		}

		$visible = $this->visibleTagsById($user);
		if ($visible === []) {
			return [];
		}

		$mapping = $this->systemTagObjectMapper->getTagIdsForObjects($ids, self::OBJECT_TYPE);
		$result = [];
		foreach ($mapping as $fileId => $tagIds) {
			$tags = [];
			foreach ($tagIds as $tagId) {
				$key = (string)$tagId;
				if (!isset($visible[$key])) {
					continue;
				}
				$tags[] = $this->formatTag($visible[$key], $user);
			}
			usort($tags, static fn (array $left, array $right): int => strnatcasecmp($left['name'], $right['name']));
			if ($tags !== []) {
				$result[(string)$fileId] = $tags;
			}
		}
		return $result;
	}

	public function tagsForSheet(IUser $user, string $fileId): ?array {
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1) {
			return null;
		}
		$file = $this->findReadableSheet($user->getUID(), $fileId);
		if ($file === null) {
			return null;
		}

		$visible = $this->visibleTagsById($user);
		$available = [];
		foreach ($visible as $tag) {
			$available[] = $this->formatTag($tag, $user);
		}
		usort($available, static fn (array $left, array $right): int => strnatcasecmp($left['name'], $right['name']));

		$mapping = $this->systemTagObjectMapper->getTagIdsForObjects([(string)$file->getId()], self::OBJECT_TYPE);
		$assignedMap = array_flip(array_map('strval', $mapping[(string)$file->getId()] ?? []));
		$assigned = array_values(array_filter($available, static fn (array $tag): bool => isset($assignedMap[$tag['id']])));

		return [
			'fileId' => (string)$file->getId(),
			'writable' => $this->isSheetWritable($file),
			'canCreate' => $this->systemTagManager->canUserCreateTag($user),
			'assignedTagIds' => array_column($assigned, 'id'),
			'fileTags' => $assigned,
			'availableTags' => $available,
		];
	}

	/** @return array{status: int, data: array} */
	public function assignTag(IUser $user, string $fileId, string $tagId): array {
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1 || preg_match('/^[1-9]\d{0,19}$/', $tagId) !== 1) {
			return ['status' => 400, 'data' => ['error' => $this->l10n->t('Invalid file or tag ID')]];
		}
		$file = $this->findReadableSheet($user->getUID(), $fileId);
		if ($file === null) {
			return ['status' => 404, 'data' => ['error' => $this->l10n->t('Calculation sheet not found or not readable')]];
		}
		if (!$this->isSheetWritable($file)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('Tags cannot be changed on read-only sheets')]];
		}

		$visible = $this->visibleTagsById($user);
		$tag = $visible[$tagId] ?? null;
		if ($tag === null) {
			return ['status' => 404, 'data' => ['error' => $this->l10n->t('Tag not found')]];
		}
		if (!$this->systemTagManager->canUserAssignTag($tag, $user)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('You do not have permission to assign this tag')]];
		}

		$this->systemTagObjectMapper->assignTags((string)$file->getId(), self::OBJECT_TYPE, [$tag->getId()]);
		return ['status' => 200, 'data' => $this->tagsForSheet($user, $fileId) ?? []];
	}

	/** @return array{status: int, data: array} */
	public function unassignTag(IUser $user, string $fileId, string $tagId): array {
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1 || preg_match('/^[1-9]\d{0,19}$/', $tagId) !== 1) {
			return ['status' => 400, 'data' => ['error' => $this->l10n->t('Invalid file or tag ID')]];
		}
		$file = $this->findReadableSheet($user->getUID(), $fileId);
		if ($file === null) {
			return ['status' => 404, 'data' => ['error' => $this->l10n->t('Calculation sheet not found or not readable')]];
		}
		if (!$this->isSheetWritable($file)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('Tags cannot be changed on read-only sheets')]];
		}

		$visible = $this->visibleTagsById($user);
		$tag = $visible[$tagId] ?? null;
		if ($tag === null) {
			return ['status' => 404, 'data' => ['error' => $this->l10n->t('Tag not found')]];
		}
		if (!$this->systemTagManager->canUserAssignTag($tag, $user)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('You do not have permission to remove this tag')]];
		}

		$this->systemTagObjectMapper->unassignTags((string)$file->getId(), self::OBJECT_TYPE, [$tag->getId()]);
		return ['status' => 200, 'data' => $this->tagsForSheet($user, $fileId) ?? []];
	}

	/** @return array{status: int, data: array} */
	public function createAndAssignTag(IUser $user, string $fileId, string $name): array {
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1) {
			return ['status' => 400, 'data' => ['error' => $this->l10n->t('Invalid file id')]];
		}
		$clean = trim($name);
		if (
			$clean === ''
			|| !mb_check_encoding($clean, 'UTF-8')
			|| mb_strlen($clean, 'UTF-8') > self::MAX_TAG_LENGTH
			|| preg_match('/[\x00-\x1F\x7F]/u', $clean) === 1
		) {
			return ['status' => 400, 'data' => ['error' => $this->l10n->t('Enter a tag name with 1 to 64 characters')]];
		}

		$file = $this->findReadableSheet($user->getUID(), $fileId);
		if ($file === null) {
			return ['status' => 404, 'data' => ['error' => $this->l10n->t('Calculation sheet not found or not readable')]];
		}
		if (!$this->isSheetWritable($file)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('Tags cannot be changed on read-only sheets')]];
		}

		$needle = mb_strtolower($clean, 'UTF-8');
		foreach ($this->visibleTagsById($user) as $existing) {
			if (mb_strtolower($existing->getName(), 'UTF-8') === $needle) {
				if (!$this->systemTagManager->canUserAssignTag($existing, $user)) {
					return ['status' => 403, 'data' => ['error' => $this->l10n->t('You do not have permission to assign this tag')]];
				}
				$this->systemTagObjectMapper->assignTags((string)$file->getId(), self::OBJECT_TYPE, [$existing->getId()]);
				return ['status' => 200, 'data' => $this->tagsForSheet($user, $fileId) ?? []];
			}
		}

		if (!$this->systemTagManager->canUserCreateTag($user)) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('You do not have permission to create tags')]];
		}

		try {
			$created = $this->systemTagManager->createTag($clean, true, true, $user);
		} catch (TagCreationForbiddenException) {
			return ['status' => 403, 'data' => ['error' => $this->l10n->t('You do not have permission to create tags')]];
		} catch (TagAlreadyExistsException) {
			return ['status' => 409, 'data' => ['error' => $this->l10n->t('A tag with this name already exists')]];
		}

		$this->systemTagObjectMapper->assignTags((string)$file->getId(), self::OBJECT_TYPE, [$created->getId()]);
		return ['status' => 200, 'data' => $this->tagsForSheet($user, $fileId) ?? []];
	}

	/** @return array<string, ISystemTag> */
	private function visibleTagsById(IUser $user): array {
		$visible = [];
		foreach ($this->systemTagManager->getAllTags() as $tag) {
			if ($this->systemTagManager->canUserSeeTag($tag, $user)) {
				$visible[(string)$tag->getId()] = $tag;
			}
		}
		return $visible;
	}

	/** @return array{id: string, name: string, color: ?string, assignable: bool} */
	private function formatTag(ISystemTag $tag, IUser $user): array {
		return [
			'id' => (string)$tag->getId(),
			'name' => $tag->getName(),
			'color' => $this->sanitizeColor($tag->getColor()),
			'assignable' => $this->systemTagManager->canUserAssignTag($tag, $user),
		];
	}

	private function sanitizeColor(?string $color): ?string {
		if (!is_string($color)) {
			return null;
		}
		// Nextcloud 35 stores system tag colors as six digits without a CSS prefix.
		if (strlen($color) === 6) {
			$color = '#' . $color;
		}
		return strlen($color) === 7 && preg_match('/^#[0-9a-fA-F]{6}$/', $color) === 1 ? strtolower($color) : null;
	}

	private function isSheetWritable(File $file): bool {
		return ($file->getPermissions() & Constants::PERMISSION_UPDATE) === Constants::PERMISSION_UPDATE;
	}

	private function findReadableSheet(string $userId, string $fileId): ?File {
		$userFolder = $this->rootFolder->getUserFolder($userId);
		foreach ($userFolder->getById((int)$fileId) as $node) {
			if ($node instanceof File && strtolower($node->getExtension()) === 'cocalc' && $node->isReadable()) {
				return $node;
			}
		}
		return null;
	}
}
