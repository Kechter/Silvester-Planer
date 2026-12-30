import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { BringItem, ShoppingCategory, ShoppingItem } from 'src/app/core/models/planner.models';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { buildOpenShoppingListShareText, buildWhatsAppShareUrl } from 'src/app/core/utils/share.utils';
import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  detectShoppingCategory
} from 'src/app/core/utils/shopping-category.utils';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

export interface ShoppingCategorySection {
  category: ShoppingCategory;
  meta: { label: string; icon: string };
  items: ShoppingItem[];
}

@Component({
  selector: 'app-einkaufen',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, EmptyStateComponent],
  templateUrl: './einkaufen.component.html'
})
export class EinkaufenComponent implements OnInit, OnDestroy {
  items: ShoppingItem[] = [];
  bringItems: BringItem[] = [];

  // Quick-add form state
  newTitle = '';
  newQuantity = '';
  newCategory: 'auto' | ShoppingCategory = 'auto';
  adding = false;

  // Inline edit state
  editingItemId: string | null = null;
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
      this.plannerData.bringItems$
    ]).subscribe(([shoppingItems, bringItems]) => {
      this.items = shoppingItems;
      this.bringItems = bringItems;
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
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

  get openBringCount(): number {
    return this.bringItems.filter((item) => item.status === 'open').length;
  }

  get autoDetectedCategory(): ShoppingCategory {
    return detectShoppingCategory(this.newTitle);
  }

  get autoDetectedMeta(): { label: string; icon: string } {
    return SHOPPING_CATEGORY_META[this.autoDetectedCategory];
  }

  trackByCategory(_index: number, section: ShoppingCategorySection): string {
    return section.category;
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
      await this.plannerData.addShoppingItem({
        title: this.newTitle,
        quantity: this.newQuantity,
        category: this.newCategory === 'auto' ? undefined : this.newCategory
      });
      this.newTitle = '';
      this.newQuantity = '';
      this.newCategory = 'auto';
    } finally {
      this.adding = false;
    }
  }

  async onToggleItem(item: ShoppingItem): Promise<void> {
    await this.plannerData.toggleShoppingItem(item);
  }

  startEdit(item: ShoppingItem): void {
    this.editingItemId = item.id;
    this.editTitle = item.title;
    this.editQuantity = item.quantity || '';
    this.editCategory = item.category;
    this.editNotes = item.notes || '';
  }

  cancelEdit(): void {
    this.editingItemId = null;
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
}
