import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { BringItem, Meal, ShoppingCategory, ShoppingItem } from 'src/app/core/models/planner.models';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { formatDayShort } from 'src/app/core/utils/date.utils';
import { buildOpenShoppingListShareText, buildWhatsAppShareUrl } from 'src/app/core/utils/share.utils';
import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  detectShoppingCategory
} from 'src/app/core/utils/shopping-category.utils';
import {
  ShoppingMealGroup,
  buildShoppingMealGroups,
  extractItemMealMatches,
  getShortMealLabel,
  mergeMealsIntoNotes
} from 'src/app/core/utils/shopping-meal.utils';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

export type ShoppingViewMode = 'category' | 'meal';

export interface ShoppingCategorySection {
  category: ShoppingCategory;
  meta: { label: string; icon: string };
  items: ShoppingItem[];
}

const VIEW_MODE_STORAGE_KEY = 'urlaubsplaner_shopping_view';

@Component({
  selector: 'app-einkaufen',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, EmptyStateComponent],
  templateUrl: './einkaufen.component.html'
})
export class EinkaufenComponent implements OnInit, OnDestroy {
  @ViewChild('quickAddInput') quickAddInput?: ElementRef<HTMLInputElement>;

  items: ShoppingItem[] = [];
  bringItems: BringItem[] = [];
  meals: Meal[] = [];

  viewMode: ShoppingViewMode = this.loadSavedViewMode();

  // Quick-add form state
  newTitle = '';
  newQuantity = '';
  newCategory: 'auto' | ShoppingCategory = 'auto';
  newSelectedMealIds: string[] = [];
  adding = false;

  // Inline edit state
  editingItemId: string | null = null;
  editingScopeKey: string | null = null;
  editTitle = '';
  editQuantity = '';
  editCategory: ShoppingCategory = 'other';
  editNotes = '';

  // Collapsible checked section (collapsed by default)
  showChecked = false;
  shareCopied = false;

  readonly categoryOrder = SHOPPING_CATEGORY_ORDER;
  readonly categoryMeta = SHOPPING_CATEGORY_META;

  private sub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    public readonly tripService: TripService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.plannerData.shoppingItems$,
      this.plannerData.bringItems$,
      this.plannerData.meals$
    ]).subscribe(([shoppingItems, bringItems, meals]) => {
      this.items = shoppingItems;
      this.bringItems = bringItems;
      this.meals = meals;
      const validMealIds = new Set(meals.map((m) => m.id));
      this.newSelectedMealIds = this.newSelectedMealIds.filter((id) => validMealIds.has(id));
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get sortedMeals(): Meal[] {
    return [...this.meals].sort((a, b) => {
      const dayA = a.planned_day?.trim() || '';
      const dayB = b.planned_day?.trim() || '';
      if (dayA && dayB) {
        return dayA.localeCompare(dayB);
      }
      if (dayA) return -1;
      if (dayB) return 1;
      return 0;
    });
  }

  get openItems(): ShoppingItem[] {
    return this.items.filter((item) => !item.checked);
  }

  get checkedItems(): ShoppingItem[] {
    return this.items
      .filter((item) => item.checked)
      .slice()
      .sort((a, b) => {
        const timeA = a.checked_at ? Date.parse(a.checked_at) : 0;
        const timeB = b.checked_at ? Date.parse(b.checked_at) : 0;
        if (timeA !== timeB) {
          return timeB - timeA;
        }
        return a.title.localeCompare(b.title, 'de');
      });
  }

  get groupedOpenSections(): ShoppingCategorySection[] {
    const open = this.openItems;
    const sections: ShoppingCategorySection[] = [];
    for (const category of SHOPPING_CATEGORY_ORDER) {
      const catItems = open.filter((item) => item.category === category);
      if (catItems.length > 0) {
        sections.push({
          category,
          meta: SHOPPING_CATEGORY_META[category],
          items: catItems
        });
      }
    }
    return sections;
  }

  get groupedMealSections(): ShoppingMealGroup[] {
    return buildShoppingMealGroups(this.openItems, this.meals);
  }

  get openBringCount(): number {
    return this.bringItems.filter((item) => item.status === 'open').length;
  }

  get autoDetectedCategory(): ShoppingCategory {
    return detectShoppingCategory(this.newTitle);
  }

  get autoDetectedMeta(): { label: string; icon: string } {
    return SHOPPING_CATEGORY_META[this.autoDetectedCategory];
  }

  setViewMode(mode: ShoppingViewMode): void {
    this.viewMode = mode;
    this.editingItemId = null;
    this.editingScopeKey = null;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
      }
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
  }

  getMealChipLabel(meal: Meal): string {
    return getShortMealLabel(meal);
  }

  getCategoryMeta(category: ShoppingCategory): { label: string; icon: string } {
    return SHOPPING_CATEGORY_META[category] ?? SHOPPING_CATEGORY_META.other;
  }

  formatMealDay(isoDate: string | null): string {
    return isoDate ? formatDayShort(isoDate) : '';
  }

  isNewMealSelected(mealId: string): boolean {
    return this.newSelectedMealIds.includes(mealId);
  }

  toggleNewMeal(mealId: string): void {
    if (this.isNewMealSelected(mealId)) {
      this.newSelectedMealIds = this.newSelectedMealIds.filter((id) => id !== mealId);
    } else {
      this.newSelectedMealIds = [...this.newSelectedMealIds, mealId];
    }
  }

  onQuickAddForMeal(meal: Meal): void {
    this.newSelectedMealIds = [meal.id];
    const inputEl = this.quickAddInput?.nativeElement;
    if (inputEl) {
      inputEl.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      setTimeout(() => inputEl.focus({ preventScroll: true }), 180);
    }
  }

  isEditMealSelected(meal: Meal): boolean {
    return extractItemMealMatches({ notes: this.editNotes }, [meal]).mealIds.includes(meal.id);
  }

  toggleEditMeal(meal: Meal): void {
    const currentMatched = new Set(
      extractItemMealMatches({ notes: this.editNotes }, this.meals).mealIds
    );
    if (currentMatched.has(meal.id)) {
      currentMatched.delete(meal.id);
    } else {
      currentMatched.add(meal.id);
    }
    const selectedLabels = this.sortedMeals
      .filter((m) => currentMatched.has(m.id))
      .map((m) => getShortMealLabel(m));
    this.editNotes = mergeMealsIntoNotes(this.editNotes, selectedLabels, this.meals);
  }

  trackByCategory(_index: number, section: ShoppingCategorySection): string {
    return section.category;
  }

  trackByMealGroup(_index: number, group: ShoppingMealGroup): string {
    return group.id;
  }

  trackByMealId(_index: number, meal: Meal): string {
    return meal.id;
  }

  trackByItemId(_index: number, item: ShoppingItem): string {
    return item.id;
  }

  checkedByName(item: ShoppingItem): string {
    if (!item.checked_by) return '';
    return this.tripService.getMemberName(item.checked_by, '');
  }

  async onAddItem(): Promise<void> {
    if (!this.newTitle.trim() || this.adding) return;
    this.adding = true;
    try {
      const selectedMealLabels = this.sortedMeals
        .filter((m) => this.newSelectedMealIds.includes(m.id))
        .map((m) => getShortMealLabel(m));
      const notes = selectedMealLabels.length > 0 ? selectedMealLabels.join(', ') : undefined;

      await this.plannerData.addShoppingItem({
        title: this.newTitle,
        quantity: this.newQuantity,
        category: this.newCategory === 'auto' ? undefined : this.newCategory,
        notes
      });
      this.newTitle = '';
      this.newQuantity = '';
      this.newCategory = 'auto';
      this.newSelectedMealIds = [];
    } finally {
      this.adding = false;
    }
  }

  async onToggleItem(item: ShoppingItem): Promise<void> {
    await this.plannerData.toggleShoppingItem(item);
  }

  startEdit(item: ShoppingItem, scopeKey: string = item.id): void {
    this.editingItemId = item.id;
    this.editingScopeKey = scopeKey;
    this.editTitle = item.title;
    this.editQuantity = item.quantity || '';
    this.editCategory = item.category;
    this.editNotes = item.notes || '';
  }

  cancelEdit(): void {
    this.editingItemId = null;
    this.editingScopeKey = null;
  }

  async saveEdit(item: ShoppingItem): Promise<void> {
    if (!this.editTitle.trim()) return;
    await this.plannerData.updateShoppingItem(item.id, {
      title: this.editTitle.trim(),
      quantity: this.editQuantity.trim(),
      category: this.editCategory,
      notes: this.editNotes.trim()
    });
    this.editingItemId = null;
    this.editingScopeKey = null;
  }

  async onDeleteItem(item: ShoppingItem): Promise<void> {
    if (!window.confirm(`Eintrag „${item.title}“ von der Einkaufsliste löschen?`)) return;
    await this.plannerData.deleteShoppingItem(item.id);
  }

  async onClearChecked(event: Event): Promise<void> {
    event.stopPropagation();
    if (this.checkedItems.length === 0) return;
    if (
      !window.confirm(
        `Alle ${this.checkedItems.length} abgehakten Produkte endgültig von der Liste löschen?`
      )
    ) {
      return;
    }
    await this.plannerData.clearCheckedShoppingItems();
    this.showChecked = false;
  }

  onShareWhatsApp(): void {
    const title = this.tripService.activeTrip?.title || 'Silvester';
    const text = buildOpenShoppingListShareText(this.items, title);
    window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
  }

  async onCopyOpenList(): Promise<void> {
    const title = this.tripService.activeTrip?.title || 'Silvester';
    const text = buildOpenShoppingListShareText(this.items, title);
    try {
      await navigator.clipboard.writeText(text);
      this.shareCopied = true;
      setTimeout(() => (this.shareCopied = false), 2200);
    } catch {
      this.onShareWhatsApp();
    }
  }

  private loadSavedViewMode(): ShoppingViewMode {
    try {
      if (typeof localStorage === 'undefined') {
        return 'category';
      }
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      return saved === 'meal' || saved === 'category' ? saved : 'category';
    } catch {
      return 'category';
    }
  }
}
