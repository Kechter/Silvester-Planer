import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import {
  BRING_CATEGORY_LABELS,
  BRING_STATUS_LABELS,
  BringCategory,
  BringItem,
  GAME_TYPE_LABELS,
  GameType,
  Meal,
  PersonalPackingItem,
  Profile
} from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { AvatarComponent } from 'src/app/shared/ui/avatar.component';
import { CommentsPanelComponent } from 'src/app/shared/ui/comments-panel.component';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';
import {
  getBringAssigneeIds,
  getBringFreeLabels,
  hasBringAssignees,
  isBringItemClaimedBy
} from 'src/app/core/utils/bring-item.utils';
import { buildOpenBringListShareText, buildWhatsAppShareUrl } from 'src/app/core/utils/share.utils';

@Component({
  selector: 'app-mitbringen',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AvatarComponent, CommentsPanelComponent, EmptyStateComponent],
  templateUrl: './mitbringen.component.html'
})
export class MitbringenComponent implements OnInit, OnDestroy {
  activeTab: 'group' | 'personal' = 'group';

  bringItems: BringItem[] = [];
  personalItems: PersonalPackingItem[] = [];
  members: Profile[] = [];
  meals: Meal[] = [];
  currentUser: Profile | null = null;

  // Group Filters
  selectedCategory: 'all' | BringCategory = 'all';
  scopeFilter: 'all' | 'open' | 'mine' = 'all';

  // Quick Add Group Item
  newTitle = '';
  newCategory: BringCategory = 'cooking';
  newQuantity = '';
  newAssigneeIds: string[] = [];
  adding = false;

  // Edit Item
  editingItemId: string | null = null;
  editTitle = '';
  editCategory: BringCategory = 'cooking';
  editQuantity = '';
  editNotes = '';
  editMealId = '';
  editGameType: GameType = 'board';
  editGamePlayers = '';

  // Personal Packing Add & Edit
  newPersonalTitle = '';
  newPersonalCategory = 'Kleidung';
  editingPersonalId: string | null = null;
  editPersonalTitle = '';
  editPersonalCategory = 'Allgemein';
  personalCategories = ['Kleidung', 'Bad', 'Dokumente', 'Geld', 'Allgemein'];

  categoryLabels = BRING_CATEGORY_LABELS;
  statusLabels = BRING_STATUS_LABELS;
  gameTypeLabels = GAME_TYPE_LABELS;
  categories: BringCategory[] = ['cooking', 'food', 'tech', 'games', 'other'];
  gameTypes: GameType[] = ['board', 'card', 'switch', 'other'];
  shareCopied = false;

  private sub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    public readonly tripService: TripService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.plannerData.bringItems$,
      this.plannerData.personalPacking$,
      this.tripService.members$,
      this.plannerData.meals$,
      this.authService.currentUser$
    ]).subscribe(([bringItems, personal, members, meals, user]) => {
      this.bringItems = bringItems;
      this.personalItems = personal;
      this.members = members;
      this.meals = meals;
      this.currentUser = user;
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get filteredItems(): BringItem[] {
    return this.bringItems.filter((item) => {
      if (this.selectedCategory !== 'all' && item.category !== this.selectedCategory) {
        return false;
      }
      if (this.scopeFilter === 'open' && item.status !== 'open') {
        return false;
      }
      if (this.scopeFilter === 'mine' && !isBringItemClaimedBy(item, this.currentUser?.id)) {
        return false;
      }
      return true;
    });
  }

  get personalCheckedCount(): number {
    return this.personalItems.filter((i) => i.checked).length;
  }

  onShareOpenWhatsApp(): void {
    const title = this.tripService.activeTrip?.title || 'Silvester';
    const text = buildOpenBringListShareText(this.bringItems, title);
    window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
  }

  async onCopyOpenList(): Promise<void> {
    const title = this.tripService.activeTrip?.title || 'Silvester';
    const text = buildOpenBringListShareText(this.bringItems, title);
    try {
      await navigator.clipboard.writeText(text);
      this.shareCopied = true;
      setTimeout(() => (this.shareCopied = false), 2200);
    } catch {
      this.onShareOpenWhatsApp();
    }
  }

  get groupPackedCount(): number {
    return this.bringItems.filter((i) => i.status === 'packed').length;
  }

  get groupClaimedCount(): number {
    return this.bringItems.filter((i) => i.status === 'claimed').length;
  }

  get groupOpenCount(): number {
    return this.bringItems.filter((i) => i.status === 'open').length;
  }

  get groupReadyPct(): number {
    if (this.bringItems.length === 0) return 0;
    const weighted = this.groupPackedCount + this.groupClaimedCount * 0.5;
    return Math.round((weighted / this.bringItems.length) * 100);
  }

  isClaimedByMe(item: BringItem): boolean {
    return isBringItemClaimedBy(item, this.currentUser?.id);
  }

  hasAssignees(item: BringItem): boolean {
    return hasBringAssignees(item);
  }

  assigneeProfiles(item: BringItem): Profile[] {
    return getBringAssigneeIds(item)
      .map((id) => this.members.find((m) => m.id === id))
      .filter((p): p is Profile => Boolean(p));
  }

  freeLabels(item: BringItem): string[] {
    return getBringFreeLabels(item);
  }

  unassignedMembers(item: BringItem): Profile[] {
    const assigned = new Set(getBringAssigneeIds(item));
    return this.members.filter((m) => !assigned.has(m.id));
  }

  toggleNewAssignee(memberId: string): void {
    if (this.newAssigneeIds.includes(memberId)) {
      this.newAssigneeIds = this.newAssigneeIds.filter((id) => id !== memberId);
    } else {
      this.newAssigneeIds = [...this.newAssigneeIds, memberId];
    }
  }

  mealTitle(mealId: string | null): string {
    if (!mealId) return '';
    return this.meals.find((m) => m.id === mealId)?.title || '';
  }

  canDelete(item: BringItem): boolean {
    if (!this.currentUser) return false;
    return (
      item.created_by === this.currentUser.id ||
      item.created_by === null ||
      this.tripService.isCurrentUserTripAdmin()
    );
  }

  async onAddGroupItem(): Promise<void> {
    if (!this.newTitle.trim() || this.adding) return;
    this.adding = true;
    try {
      await this.plannerData.addBringItem({
        title: this.newTitle,
        category: this.newCategory,
        quantity: this.newQuantity,
        assigned_to_ids: this.newAssigneeIds
      });
      this.newTitle = '';
      this.newQuantity = '';
      this.newAssigneeIds = [];
    } finally {
      this.adding = false;
    }
  }

  async onToggleClaim(item: BringItem): Promise<void> {
    await this.plannerData.toggleClaimBringItem(item);
  }

  async onCycleStatus(item: BringItem): Promise<void> {
    await this.plannerData.cycleBringStatus(item);
  }

  async onToggleMember(item: BringItem, memberId: string): Promise<void> {
    await this.plannerData.toggleMemberBringItem(item, memberId);
  }

  async onAddMember(item: BringItem, memberId: string, selectEl?: HTMLSelectElement): Promise<void> {
    if (!memberId) return;
    if (!isBringItemClaimedBy(item, memberId)) {
      await this.plannerData.toggleMemberBringItem(item, memberId);
    }
    if (selectEl) {
      selectEl.value = '';
    }
  }

  async onRemoveFreeLabel(item: BringItem, label: string): Promise<void> {
    await this.plannerData.removeBringFreeLabel(item, label);
  }

  startEdit(item: BringItem): void {
    this.editingItemId = item.id;
    this.editTitle = item.title;
    this.editCategory = item.category;
    this.editQuantity = item.quantity || '';
    this.editNotes = item.notes || '';
    this.editMealId = item.meal_id || '';
    this.editGameType = item.game_type || 'board';
    this.editGamePlayers = item.game_players || '';
  }

  cancelEdit(): void {
    this.editingItemId = null;
  }

  async saveEdit(item: BringItem): Promise<void> {
    if (!this.editTitle.trim()) return;
    await this.plannerData.updateBringItem(item.id, {
      title: this.editTitle.trim(),
      category: this.editCategory,
      quantity: this.editQuantity.trim(),
      notes: this.editNotes.trim(),
      meal_id: this.editMealId || null,
      game_type: this.editCategory === 'games' ? this.editGameType : null,
      game_players: this.editCategory === 'games' ? this.editGamePlayers.trim() : ''
    });
    this.editingItemId = null;
  }

  async onDeleteItem(item: BringItem): Promise<void> {
    if (!window.confirm(`Eintrag „${item.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteBringItem(item.id);
  }

  personalCategoryOptions(current: string): string[] {
    if (!current || this.personalCategories.includes(current)) {
      return this.personalCategories;
    }
    return [...this.personalCategories, current];
  }

  startEditPersonal(item: PersonalPackingItem): void {
    this.editingPersonalId = item.id;
    this.editPersonalTitle = item.title;
    this.editPersonalCategory = item.category || 'Allgemein';
  }

  cancelEditPersonal(): void {
    this.editingPersonalId = null;
  }

  async saveEditPersonal(item: PersonalPackingItem): Promise<void> {
    if (!this.editPersonalTitle.trim()) return;
    await this.plannerData.updatePersonalPackingItem(item.id, {
      title: this.editPersonalTitle.trim(),
      category: this.editPersonalCategory.trim() || 'Allgemein'
    });
    this.editingPersonalId = null;
  }

  async onAddPersonal(): Promise<void> {
    if (!this.newPersonalTitle.trim()) return;
    await this.plannerData.addPersonalPackingItem(this.newPersonalTitle, this.newPersonalCategory);
    this.newPersonalTitle = '';
  }

  async onLoadPersonalDefaults(): Promise<void> {
    await this.plannerData.loadDefaultPersonalPacking();
  }

  async onTogglePersonal(item: PersonalPackingItem): Promise<void> {
    await this.plannerData.togglePersonalPackingItem(item);
  }

  async onDeletePersonal(item: PersonalPackingItem): Promise<void> {
    if (!window.confirm(`Packpunkt „${item.title}“ wirklich entfernen?`)) return;
    await this.plannerData.deletePersonalPackingItem(item.id);
  }
}
