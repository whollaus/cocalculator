<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\Files\FileInfo;
use OCP\Files\Search\ISearchBinaryOperator;
use OCP\Files\Search\ISearchComparison;
use OCP\Files\Search\ISearchOperator;
use OCP\Files\Search\ISearchOrder;
use OCP\Files\Search\ISearchQuery;
use OCP\IUser;

/** Use public Files search contracts (NC 35), with limits applied by storage. */
final class SheetSearchQuery implements ISearchQuery {
	public function __construct(private IUser $user, private int $limit, private string $term = '', private ?int $until = null, private int $offset = 0) {}
	public function getLimit(): int { return $this->limit; }
	public function getOffset(): int { return $this->offset; }
	public function getUser(): ?IUser { return $this->user; }
	public function limitToHome(): bool { return false; }
	public function getSelectFields(): array { return []; }
	public function getSearchOperation(): ISearchOperator {
		$filters = [
			$this->compare('like', 'name', '%.cocalc'),
			$this->combine('not', [$this->compare('eq', 'mimetype', 'httpd/unix-directory')]),
		];
		if ($this->until !== null) $filters[] = $this->compare('lte', 'mtime', $this->until);
		if ($this->term !== '') {
			// Treat LIKE metacharacters as candidate wildcards across DB drivers.
			// The controller verifies the literal text in the user's visible path.
			$pattern = '%' . strtr($this->term, ['%' => '_', '\\' => '_']) . '%';
			$filters[] = $this->combine('or', [
				$this->compare('like', 'name', $pattern),
				$this->compare('like', 'path', $pattern),
			]);
		}
		return $this->combine('and', $filters);
	}
	public function getOrder(): array {
		return array_map(static fn ($field) => new class($field) implements ISearchOrder {
			public function __construct(private string $field) {}
			public function getDirection(): string { return self::DIRECTION_DESCENDING; }
			public function getField(): string { return $this->field; }
			public function getExtra(): string { return ''; }
			public function sortFileInfo(FileInfo $a, FileInfo $b): int {
				return $this->field === 'mtime' ? $b->getMTime() <=> $a->getMTime() : $b->getId() <=> $a->getId();
			}
		}, ['mtime', 'fileid']);
	}
	private function compare(string $type, string $field, string|int $value): ISearchComparison {
		return new class($type, $field, $value) implements ISearchComparison {
			private array $hints = [];
			public function __construct(private string $type, private string $field, private string|int $value) {}
			public function getType(): string { return $this->type; }
			public function getField(): string { return $this->field; }
			public function getValue(): string|int { return $this->value; }
			// Nextcloud's query optimizer also compares string representations.
			public function __toString(): string { return $this->field . ' ' . $this->type . ' ' . json_encode($this->value); }
			public function getExtra(): string { return ''; }
			public function getQueryHint(string $name, $default) { return $this->hints[$name] ?? $default; }
			public function setQueryHint(string $name, $value): void { $this->hints[$name] = $value; }
		};
	}
	private function combine(string $type, array $arguments): ISearchBinaryOperator {
		return new class($type, $arguments) implements ISearchBinaryOperator {
			private array $hints = [];
			public function __construct(private string $type, private array $arguments) {}
			public function getType(): string { return $this->type; }
			public function getArguments(): array { return $this->arguments; }
			public function __toString(): string { return '(' . $this->type . ' ' . implode(' ', $this->arguments) . ')'; }
			public function getQueryHint(string $name, $default) { return $this->hints[$name] ?? $default; }
			public function setQueryHint(string $name, $value): void { $this->hints[$name] = $value; }
		};
	}
}
