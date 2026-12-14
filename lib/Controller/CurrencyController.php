<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCA\CoCalculator\Service\CurrencyRateService;
use OCP\IL10N;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\DataResponse;
use OCP\IRequest;
use OCP\IUserSession;

class CurrencyController extends Controller {
	public function __construct(string $appName, IRequest $request, private CurrencyRateService $rates, private IUserSession $userSession, private IL10N $l10n) { parent::__construct($appName, $request); }
	#[NoAdminRequired]
	public function status(): DataResponse {
		if (!$this->userSession->getUser()) return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		return new DataResponse($this->rates->status());
	}
	#[NoAdminRequired]
	#[UserRateLimit(limit: 30, period: 60)]
	public function load(bool $force = false): DataResponse {
		if (!$this->userSession->getUser()) return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		try { return new DataResponse($this->rates->rates($force)); }
		catch (\RuntimeException $e) { return new DataResponse(['error' => $e->getMessage()], Http::STATUS_SERVICE_UNAVAILABLE); }
	}
}
