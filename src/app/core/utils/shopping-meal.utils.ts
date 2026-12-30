import { Meal, ShoppingCategory, ShoppingItem } from '../models/planner.models';
import { SHOPPING_CATEGORY_ORDER } from './shopping-category.utils';

export type ShoppingMealGroupKind = 'meal' | 'all_meals' | 'unassigned';

export interface ShoppingMealGroup {
  id: string;
  title: string;
  plannedDay: string | null;
  icon: string;
  kind: ShoppingMealGroupKind;
  meal?: Meal;
  items: ShoppingItem[];
}

export interface ItemMealMatchResult {
  mealIds: string[];
  isAllMeals: boolean;
}

const STOP_WORDS = new Set<string>([
  'oder',
  'was',
  'anderem',
  'mit',
  'und',
  'für',
  'aus',
  'der',
  'die',
  'das',
  'den',
  'dem',
  'ein',
  'eine',
  'einen',
  'pro',
  'person',
  'beilage',
  'alternativ'
]);

const CATEGORY_RANK = new Map<ShoppingCategory, number>(
  SHOPPING_CATEGORY_ORDER.map((category, index) => [category, index])
);

const SHORT_LABEL_MAX_LEN = 22;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function hasUnicodeToken(text: string, token: string): boolean {
  if (!text || !token) {
    return false;
  }
  const pattern = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${escapeRegex(token)}(?:$|[^\\p{L}\\p{N}])`,
    'iu'
  );
  return pattern.test(text);
}

function extractSignificantKeywords(title: string): string[] {
  const normalized = normalizeWhitespace(title.toLowerCase());
  if (!normalized) {
    return [];
  }

  const splitWords = (segment: string): string[] =>
    segment
      .split(/[^\p{L}\p{N}]+/u)
      .map((w) => w.trim())
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  // Prefer keywords from the leading dish name before "mit" or "oder"
  // (e.g. "Bowl mit Lachs oder was anderem" -> "bowl")
  const leadingSegment = normalized.split(/(?:^|\s+)(?:mit|oder)(?:\s+|$)/u)[0] ?? '';
  const leadingKeywords = splitWords(leadingSegment);
  if (leadingKeywords.length > 0) {
    return Array.from(new Set(leadingKeywords));
  }

  return Array.from(new Set(splitWords(normalized)));
}

function compareShoppingItems(a: ShoppingItem, b: ShoppingItem): number {
  const rankA = CATEGORY_RANK.get(a.category) ?? Number.MAX_SAFE_INTEGER;
  const rankB = CATEGORY_RANK.get(b.category) ?? Number.MAX_SAFE_INTEGER;
  if (rankA !== rankB) {
    return rankA - rankB;
  }
  return a.title.localeCompare(b.title, 'de', { sensitivity: 'base' });
}

/**
 * Matches a shopping item's notes (case-insensitive) against planned meals.
 */
export function extractItemMealMatches(
  item: Pick<ShoppingItem, 'notes'>,
  meals: Meal[]
): ItemMealMatchResult {
  const normalizedNotes = normalizeWhitespace((item.notes || '').toLowerCase());
  if (!normalizedNotes) {
    return { mealIds: [], isAllMeals: false };
  }

  const isAllMeals = normalizedNotes.includes('alle gerichte');
  const mealIds: string[] = [];

  for (const meal of meals) {
    const normalizedTitle = normalizeWhitespace((meal.title || '').toLowerCase());
    if (!normalizedTitle) {
      continue;
    }

    if (hasUnicodeToken(normalizedNotes, normalizedTitle)) {
      mealIds.push(meal.id);
      continue;
    }

    const keywords = extractSignificantKeywords(normalizedTitle);
    if (keywords.some((kw) => hasUnicodeToken(normalizedNotes, kw))) {
      mealIds.push(meal.id);
    }
  }

  return { mealIds, isAllMeals };
}

/**
 * Returns a concise display label for meal filter/selection chips and tags.
 */
export function getShortMealLabel(meal: Pick<Meal, 'title'>): string {
  const raw = normalizeWhitespace(meal.title || '');
  if (!raw) {
    return '';
  }

  const beforeOder = normalizeWhitespace(raw.split(/\s+oder\s+/i)[0] ?? raw);
  if (beforeOder.length <= SHORT_LABEL_MAX_LEN) {
    return beforeOder;
  }

  const beforeMit = normalizeWhitespace(beforeOder.split(/\s+mit\s+/i)[0] ?? beforeOder);
  if (beforeMit.length >= 4 && beforeMit.length <= SHORT_LABEL_MAX_LEN) {
    return beforeMit;
  }

  const words = beforeOder.split(' ');
  let truncated = '';
  for (const word of words) {
    const candidate = truncated ? `${truncated} ${word}` : word;
    if (candidate.length > SHORT_LABEL_MAX_LEN - 1) {
      break;
    }
    truncated = candidate;
  }

  if (truncated.length >= 4) {
    return `${truncated}…`;
  }
  return `${beforeOder.slice(0, SHORT_LABEL_MAX_LEN - 1).trimEnd()}…`;
}

/**
 * Groups shopping items by planned meal (chronologically by planned_day, nulls last),
 * plus optional "Basis & Alle Gerichte" and "Ohne Gericht / Allgemein" groups.
 */
export function buildShoppingMealGroups(
  items: ShoppingItem[],
  meals: Meal[]
): ShoppingMealGroup[] {
  const sortedMeals = [...meals].sort((a, b) => {
    const dayA = a.planned_day?.trim() || '';
    const dayB = b.planned_day?.trim() || '';
    if (dayA && dayB) {
      return dayA.localeCompare(dayB);
    }
    if (dayA) return -1;
    if (dayB) return 1;
    return 0;
  });

  const mealBuckets = new Map<string, ShoppingItem[]>(sortedMeals.map((m) => [m.id, []]));
  const allMealsItems: ShoppingItem[] = [];
  const unassignedItems: ShoppingItem[] = [];

  for (const item of items) {
    const { mealIds, isAllMeals } = extractItemMealMatches(item, sortedMeals);

    for (const mealId of mealIds) {
      mealBuckets.get(mealId)?.push(item);
    }

    if (isAllMeals) {
      allMealsItems.push(item);
    }

    if (mealIds.length === 0 && !isAllMeals) {
      unassignedItems.push(item);
    }
  }

  const groups: ShoppingMealGroup[] = sortedMeals.map((meal) => ({
    id: meal.id,
    title: meal.title,
    plannedDay: meal.planned_day,
    icon: '🍳',
    kind: 'meal',
    meal,
    items: (mealBuckets.get(meal.id) ?? []).slice().sort(compareShoppingItems)
  }));

  if (allMealsItems.length > 0) {
    groups.push({
      id: 'all-meals',
      title: 'Basis & Alle Gerichte',
      plannedDay: null,
      icon: '🧂',
      kind: 'all_meals',
      items: allMealsItems.slice().sort(compareShoppingItems)
    });
  }

  if (unassignedItems.length > 0) {
    groups.push({
      id: 'unassigned',
      title: 'Ohne Gericht / Allgemein',
      plannedDay: null,
      icon: '📦',
      kind: 'unassigned',
      items: unassignedItems.slice().sort(compareShoppingItems)
    });
  }

  return groups;
}

/**
 * Cleanly combines selected meal labels with any existing non-meal free-text notes.
 * When `knownMeals` is supplied, pure meal tokens from those meals that are no longer
 * selected are also replaced cleanly without touching free-text notes.
 */
export function mergeMealsIntoNotes(
  existingNotes: string,
  selectedMealLabels: string[],
  knownMeals: Meal[] = []
): string {
  const cleanLabels: string[] = [];
  const seenLabels = new Set<string>();
  for (const label of selectedMealLabels) {
    const trimmed = normalizeWhitespace(label);
    const key = trimmed.toLowerCase();
    if (trimmed && !seenLabels.has(key)) {
      seenLabels.add(key);
      cleanLabels.push(trimmed);
    }
  }

  const knownTokens = new Set<string>(seenLabels);
  for (const meal of knownMeals) {
    const full = normalizeWhitespace(meal.title || '').toLowerCase();
    const short = getShortMealLabel(meal).toLowerCase();
    if (full) knownTokens.add(full);
    if (short) knownTokens.add(short);
    for (const kw of extractSignificantKeywords(meal.title || '')) {
      knownTokens.add(kw);
    }
  }

  const freeTextParts: string[] = [];
  const existingParts = (existingNotes || '')
    .split(',')
    .map((part) => normalizeWhitespace(part))
    .filter(Boolean);

  for (const part of existingParts) {
    const key = part.toLowerCase();
    if (knownTokens.has(key)) {
      continue;
    }
    freeTextParts.push(part);
  }

  return [...cleanLabels, ...freeTextParts].join(', ');
}
