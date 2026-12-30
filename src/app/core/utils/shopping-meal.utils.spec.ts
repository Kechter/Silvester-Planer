import { Meal, ShoppingCategory, ShoppingItem } from '../models/planner.models';
import {
  buildShoppingMealGroups,
  extractItemMealMatches,
  getShortMealLabel,
  mergeMealsIntoNotes
} from './shopping-meal.utils';

function makeMeal(overrides: Partial<Meal> & Pick<Meal, 'id' | 'title'>): Meal {
  return {
    trip_id: 'trip-1',
    planned_day: null,
    cook_ids: [],
    notes: '',
    created_by: null,
    ...overrides
  };
}

function makeItem(
  overrides: Partial<ShoppingItem> & Pick<ShoppingItem, 'id' | 'title'>
): ShoppingItem {
  return {
    trip_id: 'trip-1',
    quantity: '',
    category: 'other' as ShoppingCategory,
    notes: '',
    checked: false,
    checked_by: null,
    checked_at: null,
    created_by: null,
    ...overrides
  };
}

describe('shopping-meal.utils', () => {
  const meals: Meal[] = [
    makeMeal({ id: 'm-pizza', title: 'Pizza', planned_day: '2026-12-29' }),
    makeMeal({ id: 'm-raclette', title: 'Raclette', planned_day: '2026-12-31' }),
    makeMeal({ id: 'm-chili', title: 'Chili con Carne', planned_day: '2026-12-30' }),
    makeMeal({ id: 'm-burger', title: 'Burger', planned_day: '2027-01-01' }),
    makeMeal({
      id: 'm-bowl',
      title: 'Bowl mit Lachs oder was anderem',
      planned_day: null
    })
  ];

  describe('extractItemMealMatches', () => {
    it('matches single meal names case-insensitively', () => {
      expect(extractItemMealMatches(makeItem({ id: '1', title: 'Käse', notes: 'Raclette' }), meals))
        .toEqual({ mealIds: ['m-raclette'], isAllMeals: false });

      expect(
        extractItemMealMatches(
          makeItem({ id: '2', title: 'Burger-Buns', notes: 'Burger (ca. 2 pro Person)' }),
          meals
        )
      ).toEqual({ mealIds: ['m-burger'], isAllMeals: false });

      expect(
        extractItemMealMatches(
          makeItem({ id: '3', title: 'Lachsfilet', notes: 'Bowl mit Lachs' }),
          meals
        )
      ).toEqual({ mealIds: ['m-bowl'], isAllMeals: false });
    });

    it('matches multi-meal items across all 5 Silvester meals', () => {
      expect(
        extractItemMealMatches(
          makeItem({
            id: '4',
            title: 'Paprika',
            notes: 'Pizza, Raclette, Chili, Bowl'
          }),
          meals
        )
      ).toEqual({
        mealIds: ['m-pizza', 'm-raclette', 'm-chili', 'm-bowl'],
        isAllMeals: false
      });
    });

    it('detects "Alle Gerichte" without matching individual meals unless named', () => {
      expect(
        extractItemMealMatches(
          makeItem({ id: '5', title: 'Salz & Pfeffer', notes: 'Alle Gerichte' }),
          meals
        )
      ).toEqual({ mealIds: [], isAllMeals: true });

      expect(
        extractItemMealMatches(
          makeItem({ id: '6', title: 'Olivenöl', notes: 'Für alle Gerichte verwenden' }),
          meals
        )
      ).toEqual({ mealIds: [], isAllMeals: true });
    });

    it('does not match stop words or unrelated notes', () => {
      expect(
        extractItemMealMatches(makeItem({ id: '7', title: 'Brötchen', notes: '' }), meals)
      ).toEqual({ mealIds: [], isAllMeals: false });

      expect(
        extractItemMealMatches(
          makeItem({ id: '8', title: 'Marmelade', notes: 'Frühstück' }),
          meals
        )
      ).toEqual({ mealIds: [], isAllMeals: false });

      expect(
        extractItemMealMatches(
          makeItem({
            id: '9',
            title: 'Dip',
            notes: 'oder was anderem mit pro Person Beilage alternativ'
          }),
          meals
        )
      ).toEqual({ mealIds: [], isAllMeals: false });
    });

    it('respects Unicode word boundaries (no partial word false positives)', () => {
      expect(
        extractItemMealMatches(
          makeItem({ id: '10', title: 'Gewürz', notes: 'Chilipulver für Beilage' }),
          meals
        )
      ).toEqual({ mealIds: [], isAllMeals: false });

      expect(
        extractItemMealMatches(
          makeItem({ id: '11', title: 'Kidneybohnen', notes: 'Chili con Carne' }),
          meals
        )
      ).toEqual({ mealIds: ['m-chili'], isAllMeals: false });
    });
  });

  describe('getShortMealLabel', () => {
    it('strips "oder ..." alternatives and keeps concise labels intact', () => {
      expect(
        getShortMealLabel({ title: 'Bowl mit Lachs oder was anderem' })
      ).toBe('Bowl mit Lachs');
      expect(getShortMealLabel({ title: 'Chili con Carne' })).toBe('Chili con Carne');
      expect(getShortMealLabel({ title: 'Pizza' })).toBe('Pizza');
    });

    it('shortens very long titles cleanly to around 22 characters', () => {
      const short = getShortMealLabel({
        title: 'Überbackener Kartoffelauflauf mit Gemüse'
      });
      expect(short.length).toBeLessThanOrEqual(22);
      expect(short).toContain('Überbackener');
    });
  });

  describe('buildShoppingMealGroups', () => {
    it('sorts meals chronologically (nulls last), duplicates multi-meal items, and sorts items by category then title', () => {
      const items: ShoppingItem[] = [
        makeItem({
          id: 'i-cheese',
          title: 'Mozzarella',
          category: 'cheese_dairy',
          notes: 'Pizza'
        }),
        makeItem({
          id: 'i-paprika',
          title: 'Paprika',
          category: 'produce_veg',
          notes: 'Pizza, Raclette, Chili, Bowl'
        }),
        makeItem({
          id: 'i-beans',
          title: 'Kidneybohnen',
          category: 'pantry',
          notes: 'Chili'
        }),
        makeItem({
          id: 'i-corn',
          title: 'Mais',
          category: 'produce_veg',
          notes: 'Chili'
        }),
        makeItem({
          id: 'i-salt',
          title: 'Salz',
          category: 'pantry',
          notes: 'Alle Gerichte'
        }),
        makeItem({
          id: 'i-beer',
          title: 'Bier',
          category: 'drinks',
          notes: ''
        }),
        makeItem({
          id: 'i-jam',
          title: 'Erdbeermarmelade',
          category: 'pantry',
          notes: 'Frühstück'
        })
      ];

      const groups = buildShoppingMealGroups(items, meals);

      // Expected chronological meal order: Pizza (12-29), Chili (12-30), Raclette (12-31), Burger (01-01), Bowl (null), Basis, Ohne Gericht
      expect(groups.map((g) => g.title)).toEqual([
        'Pizza',
        'Chili con Carne',
        'Raclette',
        'Burger',
        'Bowl mit Lachs oder was anderem',
        'Basis & Alle Gerichte',
        'Ohne Gericht / Allgemein'
      ]);

      // Pizza has Paprika (produce_veg) before Mozzarella (cheese_dairy)
      expect(groups[0].items.map((i) => i.title)).toEqual(['Paprika', 'Mozzarella']);

      // Chili has Mais & Paprika (produce_veg, alpha) before Kidneybohnen (pantry)
      expect(groups[1].items.map((i) => i.title)).toEqual(['Mais', 'Paprika', 'Kidneybohnen']);

      // Raclette & Bowl also contain Paprika
      expect(groups[2].items.map((i) => i.title)).toEqual(['Paprika']);
      expect(groups[4].items.map((i) => i.title)).toEqual(['Paprika']);

      // Burger has 0 items but still appears as a planned meal card
      expect(groups[3].kind).toBe('meal');
      expect(groups[3].items).toEqual([]);

      // Basis & Alle Gerichte
      expect(groups[5].kind).toBe('all_meals');
      expect(groups[5].icon).toBe('🧂');
      expect(groups[5].items.map((i) => i.title)).toEqual(['Salz']);

      // Unassigned
      expect(groups[6].kind).toBe('unassigned');
      expect(groups[6].icon).toBe('📦');
      expect(groups[6].items.map((i) => i.title)).toEqual(['Erdbeermarmelade', 'Bier']);
    });

    it('omits Basis and Ohne Gericht groups when no items belong to them', () => {
      const items: ShoppingItem[] = [
        makeItem({ id: 'i-1', title: 'Pizzateig', category: 'bakery', notes: 'Pizza' })
      ];
      const groups = buildShoppingMealGroups(items, [meals[0]]);
      expect(groups.length).toBe(1);
      expect(groups[0].id).toBe('m-pizza');
    });
  });

  describe('mergeMealsIntoNotes', () => {
    it('combines selected meal labels cleanly when no existing note is set', () => {
      expect(mergeMealsIntoNotes('', ['Pizza', 'Burger'])).toBe('Pizza, Burger');
    });

    it('preserves non-meal free text and avoids duplicating already selected meals', () => {
      expect(
        mergeMealsIntoNotes('Pizza, extra scharf', ['Pizza', 'Burger'])
      ).toBe('Pizza, Burger, extra scharf');

      expect(
        mergeMealsIntoNotes('ca. 200g pro Person', ['Raclette'])
      ).toBe('Raclette, ca. 200g pro Person');
    });

    it('replaces deselected known meal tokens while keeping free text intact', () => {
      expect(
        mergeMealsIntoNotes('Pizza, Raclette, bio bitte', ['Pizza'], meals)
      ).toBe('Pizza, bio bitte');

      expect(
        mergeMealsIntoNotes('Bowl mit Lachs, frisch', [], meals)
      ).toBe('frisch');
    });
  });
});
