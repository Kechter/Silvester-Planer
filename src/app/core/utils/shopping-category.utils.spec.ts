import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  detectShoppingCategory
} from './shopping-category.utils';

describe('shopping-category.utils', () => {
  it('defines metadata for every category in supermarket order', () => {
    expect(SHOPPING_CATEGORY_ORDER.length).toBe(11);
    for (const cat of SHOPPING_CATEGORY_ORDER) {
      expect(SHOPPING_CATEGORY_META[cat].label).toBeTruthy();
      expect(SHOPPING_CATEGORY_META[cat].icon).toBeTruthy();
    }
  });

  it('matches compound keywords before generic substrings', () => {
    expect(detectShoppingCategory('Apfelsaft')).toBe('drinks');
    expect(detectShoppingCategory('Glühwein')).toBe('drinks');
    expect(detectShoppingCategory('Eistee Pfirsich')).toBe('drinks');
    expect(detectShoppingCategory('Kräutertee')).toBe('drinks');
    expect(detectShoppingCategory('Erdnussbutter')).toBe('pantry');
    expect(detectShoppingCategory('Kakaobutter')).toBe('pantry');
    expect(detectShoppingCategory('Passierte Tomaten')).toBe('pantry');
    expect(detectShoppingCategory('Olivenöl')).toBe('pantry');
    expect(detectShoppingCategory('Kräuterbutter')).toBe('cheese_dairy');
    expect(detectShoppingCategory('Hafermilch')).toBe('cheese_dairy');
    expect(detectShoppingCategory('Leberkäse')).toBe('meat_fish');
    expect(detectShoppingCategory('Fischstäbchen')).toBe('frozen');
    expect(detectShoppingCategory('TK Spinat')).toBe('frozen');
    expect(detectShoppingCategory('TK-Pizza')).toBe('frozen');
    expect(detectShoppingCategory('Eiswürfel')).toBe('frozen');
    expect(detectShoppingCategory('Tortillachips')).toBe('snacks');
    expect(detectShoppingCategory('Weingummi')).toBe('snacks');
    expect(detectShoppingCategory('Kräuterbaguette')).toBe('bakery');
    expect(detectShoppingCategory('Eisbergsalat')).toBe('produce_veg');
  });

  it('avoids false substring matches on short words and umlauts', () => {
    expect(detectShoppingCategory('Reis')).toBe('pantry');
    expect(detectShoppingCategory('Speiseöl')).toBe('pantry');
    expect(detectShoppingCategory('Öl')).toBe('pantry');
    expect(detectShoppingCategory('Eier')).toBe('cheese_dairy');
    expect(detectShoppingCategory('6 Ei')).toBe('cheese_dairy');
    expect(detectShoppingCategory('Schweineschnitzel')).toBe('meat_fish');
    expect(detectShoppingCategory('Rotwein')).toBe('drinks');
    expect(detectShoppingCategory('Wein')).toBe('drinks');
    expect(detectShoppingCategory('Rotkohl')).toBe('produce_veg');
    expect(detectShoppingCategory('Kohl')).toBe('produce_veg');
    expect(detectShoppingCategory('Eis')).toBe('frozen');
    expect(detectShoppingCategory('Speisekarte')).toBe('other');
  });

  it('falls back to other for unknown or blank inputs', () => {
    expect(detectShoppingCategory('')).toBe('other');
    expect(detectShoppingCategory('   ')).toBe('other');
    expect(detectShoppingCategory('Wunderkerzen XXL')).toBe('other');
  });
});
