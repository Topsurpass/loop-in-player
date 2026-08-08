/**
 * Move the item at `fromIndex` to `toIndex`, returning a new array.
 *
 * Out of range indices return the original array rather than throwing, because
 * the caller is a drag gesture and a dropped frame should not crash a reorder.
 */
export function moveItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Remove duplicates, keeping first occurrence order. */
export function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

/**
 * Group items by a derived key, preserving encounter order within each group.
 * Backs the Albums and Artists sections of the library.
 */
export function groupBy<T, K extends string>(
  items: readonly T[],
  keyOf: (item: T) => K,
): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** Look items up by id, skipping ids that are no longer in the library. */
export function resolveByIds<T>(
  ids: readonly string[],
  index: ReadonlyMap<string, T>,
): T[] {
  const resolved: T[] = [];
  for (const id of ids) {
    const item = index.get(id);
    if (item) resolved.push(item);
  }
  return resolved;
}
