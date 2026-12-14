export const MAX_CONTAINER_CHARS = 100_000
export const MAX_CALC_LINES = 1_000
export const MAX_LINE_CHARS = 2_000

// IDs are also keys in JSON metadata maps. Inherited Object names must never
// resolve to a value when the file contains no metadata for that row.
const reservedIds = [...Object.getOwnPropertyNames(Object.prototype), 'prototype'].join('|')
export const LINE_ID_PATTERN = new RegExp(`^(?!(?:${reservedIds})$)[a-zA-Z0-9_-]{1,80}$`)
export const createLineId = () => globalThis.crypto?.randomUUID?.() ?? `line-${Date.now()}-${Math.random().toString(16).slice(2)}`
