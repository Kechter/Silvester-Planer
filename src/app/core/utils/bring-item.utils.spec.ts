import { BringItem } from '../models/planner.models';
import {
  buildBringAssignmentPatch,
  formatBringAssignees,
  getBringAssigneeIds,
  getBringFreeLabels,
  hasBringAssignees,
  isBringItemClaimedBy
} from './bring-item.utils';

describe('bring-item.utils', () => {
  const names: Record<string, string> = {
    'u-jonathan': 'Jonathan',
    'u-paul': 'Paul',
    'u-pawel': 'Pawel'
  };
  const resolveName = (id: string) => names[id] || '';

  const makeItem = (overrides: Partial<BringItem> = {}): BringItem => ({
    id: 'item-1',
    trip_id: 'trip-1',
    category: 'food',
    title: 'Getränke',
    quantity: '',
    notes: '',
    assigned_to: null,
    assigned_label: '',
    status: 'open',
    meal_id: null,
    game_type: null,
    game_players: '',
    created_by: 'u-jonathan',
    ...overrides
  });

  it('falls back to legacy single assigned_to when assigned_to_ids is absent or empty', () => {
    const legacy = makeItem({
      assigned_to: 'u-paul',
      assigned_label: 'Paul',
      status: 'claimed'
    });
    expect(getBringAssigneeIds(legacy)).toEqual(['u-paul']);
    expect(getBringFreeLabels(legacy)).toEqual([]);
    expect(hasBringAssignees(legacy)).toBeTrue();
    expect(isBringItemClaimedBy(legacy, 'u-paul')).toBeTrue();
    expect(isBringItemClaimedBy(legacy, 'u-jonathan')).toBeFalse();
    expect(formatBringAssignees(legacy, resolveName)).toBe('Paul');

    const emptyArrays = makeItem({
      assigned_to: 'u-paul',
      assigned_label: 'Paul',
      assigned_to_ids: [],
      assigned_labels: [],
      status: 'claimed'
    });
    expect(getBringAssigneeIds(emptyArrays)).toEqual(['u-paul']);
    expect(getBringFreeLabels(emptyArrays)).toEqual([]);
  });

  it('falls back to legacy free-text assigned_label when assigned_to is null', () => {
    const freeText = makeItem({
      assigned_to: null,
      assigned_label: 'Paul',
      status: 'claimed'
    });
    expect(getBringAssigneeIds(freeText)).toEqual([]);
    expect(getBringFreeLabels(freeText)).toEqual(['Paul']);
    expect(hasBringAssignees(freeText)).toBeTrue();
    expect(isBringItemClaimedBy(freeText, 'u-paul')).toBeFalse();
    expect(formatBringAssignees(freeText, resolveName)).toBe('Paul');
  });

  it('keeps the first claimer when adding a second claimer', () => {
    const first = makeItem({
      assigned_to: 'u-paul',
      assigned_label: 'Paul',
      assigned_to_ids: ['u-paul'],
      assigned_labels: [],
      status: 'claimed'
    });

    const currentIds = getBringAssigneeIds(first);
    const currentLabels = getBringFreeLabels(first);
    const patch = buildBringAssignmentPatch(
      [...currentIds, 'u-jonathan'],
      currentLabels,
      resolveName,
      first.status
    );

    expect(patch.assigned_to_ids).toEqual(['u-paul', 'u-jonathan']);
    expect(patch.assigned_labels).toEqual([]);
    expect(patch.assigned_to).toBe('u-paul');
    expect(patch.assigned_label).toBe('Paul, Jonathan');
    expect(patch.status).toBe('claimed');
  });

  it('keeps claimed or packed status and updates legacy fields when removing one of two claimers', () => {
    const patchClaimed = buildBringAssignmentPatch(
      ['u-jonathan'],
      [],
      resolveName,
      'claimed'
    );
    expect(patchClaimed).toEqual({
      assigned_to_ids: ['u-jonathan'],
      assigned_labels: [],
      assigned_to: 'u-jonathan',
      assigned_label: 'Jonathan',
      status: 'claimed'
    });

    const patchPacked = buildBringAssignmentPatch(
      ['u-pawel'],
      ['Gast'],
      resolveName,
      'packed'
    );
    expect(patchPacked).toEqual({
      assigned_to_ids: ['u-pawel'],
      assigned_labels: ['Gast'],
      assigned_to: 'u-pawel',
      assigned_label: 'Pawel, Gast',
      status: 'packed'
    });
  });

  it('resets status to open when removing the last claimer (even if previously packed)', () => {
    const patchFromClaimed = buildBringAssignmentPatch([], [], resolveName, 'claimed');
    expect(patchFromClaimed).toEqual({
      assigned_to_ids: [],
      assigned_labels: [],
      assigned_to: null,
      assigned_label: '',
      status: 'open'
    });

    const patchFromPacked = buildBringAssignmentPatch([], [], resolveName, 'packed');
    expect(patchFromPacked.status).toBe('open');
    expect(patchFromPacked.assigned_to).toBeNull();
    expect(patchFromPacked.assigned_label).toBe('');
  });

  it('deduplicates and trims assignee IDs and free labels', () => {
    const item = makeItem({
      assigned_to_ids: [' u-paul ', 'u-paul', '', '  ', 'u-jonathan'],
      assigned_labels: [' Oli ', 'Oli', ''],
      status: 'claimed'
    });

    expect(getBringAssigneeIds(item)).toEqual(['u-paul', 'u-jonathan']);
    expect(getBringFreeLabels(item)).toEqual(['Oli']);
    expect(formatBringAssignees(item, resolveName)).toBe('Paul, Jonathan, Oli');

    const patch = buildBringAssignmentPatch(
      [' u-paul ', 'u-paul', '', 'u-pawel'],
      [' Gast ', 'Gast', '   '],
      resolveName,
      'open'
    );
    expect(patch).toEqual({
      assigned_to_ids: ['u-paul', 'u-pawel'],
      assigned_labels: ['Gast'],
      assigned_to: 'u-paul',
      assigned_label: 'Paul, Pawel, Gast',
      status: 'claimed'
    });
  });
});
