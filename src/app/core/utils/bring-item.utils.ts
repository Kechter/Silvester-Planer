import { BringItem, BringStatus } from '../models/planner.models';

export interface BringAssignmentPatch {
  assigned_to_ids: string[];
  assigned_labels: string[];
  assigned_to: string | null;
  assigned_label: string;
  status: BringStatus;
}

function dedupeNonEmpty(values: readonly (string | null | undefined)[] | undefined): string[] {
  if (!values || values.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const val of values) {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Returns deduplicated member IDs assigned to a bring item,
 * falling back to legacy `assigned_to` if `assigned_to_ids` is absent or empty.
 */
export function getBringAssigneeIds(
  item: Pick<BringItem, 'assigned_to_ids' | 'assigned_to'>
): string[] {
  const fromArray = dedupeNonEmpty(item.assigned_to_ids);
  if (fromArray.length > 0) {
    return fromArray;
  }
  const legacyId = typeof item.assigned_to === 'string' ? item.assigned_to.trim() : '';
  return legacyId ? [legacyId] : [];
}

/**
 * Returns deduplicated free-text labels assigned to a bring item,
 * falling back to legacy `assigned_label` only when no member IDs are assigned.
 */
export function getBringFreeLabels(
  item: Pick<BringItem, 'assigned_labels' | 'assigned_to_ids' | 'assigned_to' | 'assigned_label'>
): string[] {
  const fromArray = dedupeNonEmpty(item.assigned_labels);
  if (fromArray.length > 0) {
    return fromArray;
  }
  if (getBringAssigneeIds(item).length === 0) {
    const legacyLabel = typeof item.assigned_label === 'string' ? item.assigned_label.trim() : '';
    return legacyLabel ? [legacyLabel] : [];
  }
  return [];
}

export function hasBringAssignees(
  item: Pick<BringItem, 'assigned_to_ids' | 'assigned_to' | 'assigned_labels' | 'assigned_label'>
): boolean {
  return getBringAssigneeIds(item).length > 0 || getBringFreeLabels(item).length > 0;
}

export function isBringItemClaimedBy(
  item: Pick<BringItem, 'assigned_to_ids' | 'assigned_to'>,
  userId: string | null | undefined
): boolean {
  return !!userId && getBringAssigneeIds(item).includes(userId);
}

export function formatBringAssignees(
  item: Pick<BringItem, 'assigned_to_ids' | 'assigned_to' | 'assigned_labels' | 'assigned_label'>,
  resolveName: (id: string) => string
): string {
  const names = getBringAssigneeIds(item)
    .map((id) => resolveName(id).trim())
    .filter(Boolean);
  const freeLabels = getBringFreeLabels(item);
  return [...names, ...freeLabels].join(', ');
}

export function buildBringAssignmentPatch(
  assigneeIds: readonly string[],
  freeLabels: readonly string[],
  resolveName: (id: string) => string,
  currentStatus: BringStatus
): BringAssignmentPatch {
  const uniqueIds = dedupeNonEmpty(assigneeIds);
  const uniqueFreeLabels = dedupeNonEmpty(freeLabels);

  const resolvedNames = uniqueIds
    .map((id) => resolveName(id).trim())
    .filter(Boolean);

  const status: BringStatus =
    uniqueIds.length === 0 && uniqueFreeLabels.length === 0
      ? 'open'
      : currentStatus === 'packed'
        ? 'packed'
        : 'claimed';

  return {
    assigned_to_ids: uniqueIds,
    assigned_labels: uniqueFreeLabels,
    assigned_to: uniqueIds[0] ?? null,
    assigned_label: [...resolvedNames, ...uniqueFreeLabels].join(', '),
    status
  };
}
