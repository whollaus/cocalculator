<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCA\CoCalculator\Service\TagService;
use OCP\IL10N;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\DB\Exception as DatabaseException;
use OCP\IRequest;
use OCP\IUserSession;

class TagController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private IUserSession $userSession,
		private TagService $tagService,
		private IL10N $l10n,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function forSheet(string $fileId): DataResponse {
		$user = $this->userSession->getUser();
		if ($user === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1) {
			return new DataResponse(['error' => $this->l10n->t('Invalid file id')], Http::STATUS_BAD_REQUEST);
		}
		$data = $this->tagService->tagsForSheet($user, $fileId);
		if ($data === null) {
			return new DataResponse(['error' => $this->l10n->t('Calculation sheet not found or not readable')], Http::STATUS_NOT_FOUND);
		}
		return new DataResponse($data);
	}

	#[NoAdminRequired]
	public function assign(string $fileId, string $tagId = '', string $name = ''): DataResponse {
		$user = $this->userSession->getUser();
		if ($user === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		return $this->tagResponse(fn () => $tagId !== ''
			? $this->tagService->assignTag($user, $fileId, $tagId)
			: (trim($name) !== ''
				? $this->tagService->createAndAssignTag($user, $fileId, $name)
				: ['status' => Http::STATUS_BAD_REQUEST, 'data' => ['error' => $this->l10n->t('A tag ID or name is required')]]));
	}

	#[NoAdminRequired]
	public function unassign(string $fileId, string $tagId): DataResponse {
		$user = $this->userSession->getUser();
		if ($user === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		return $this->tagResponse(fn () => $this->tagService->unassignTag($user, $fileId, $tagId));
	}

	private function tagResponse(callable $change): DataResponse {
		try {
			$result = $change();
		} catch (DatabaseException $e) {
			if (!in_array($e->getReason(), [DatabaseException::REASON_LOCK_WAIT_TIMEOUT, DatabaseException::REASON_DEADLOCK], true)) {
				throw $e;
			}
			return new DataResponse(['error' => $this->l10n->t('Tags are temporarily locked. Try again.')], 423);
		}
		return new DataResponse($result['data'], $result['status']);
	}
}
