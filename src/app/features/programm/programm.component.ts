import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { combineLatest, Subscription } from 'rxjs';
import {
  Activity,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_STATUS_LABELS,
  ActivityCategory,
  ActivityStatus,
  BringItem,
  GAME_TYPE_LABELS,
  GameType,
  Meal,
  Poll,
  PollOption,
  Profile,
  Trip,
  VoteValue
} from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import {
  formatBringAssignees,
  hasBringAssignees,
  isBringItemClaimedBy
} from 'src/app/core/utils/bring-item.utils';
import { formatDayShort, getTripDays } from 'src/app/core/utils/date.utils';
import { AvatarComponent } from 'src/app/shared/ui/avatar.component';
import { CommentsPanelComponent } from 'src/app/shared/ui/comments-panel.component';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

@Component({
  selector: 'app-programm',
  standalone: true,
  imports: [CommonModule, FormsModule, AvatarComponent, CommentsPanelComponent, EmptyStateComponent],
  templateUrl: './programm.component.html'
})
export class ProgrammComponent implements OnInit, OnDestroy {
  activeTab: 'meals' | 'activities' | 'polls' | 'games' = 'meals';

  trip: Trip | null = null;
  days: string[] = [];
  meals: Meal[] = [];
  activities: Activity[] = [];
  polls: Poll[] = [];
  bringItems: BringItem[] = [];
  members: Profile[] = [];
  currentUser: Profile | null = null;

  // Meals
  newMealTitle = '';
  newMealNotes = '';
  ingredientDrafts: Record<string, string> = {};
  editingMealId: string | null = null;
  editMealTitle = '';
  editMealNotes = '';
  editMealDay = '';
  editingIngredientId: string | null = null;
  editIngredientTitle = '';
  editIngredientQuantity = '';

  // Activities
  activityFilter: 'all' | ActivityStatus = 'all';
  newActivityTitle = '';
  newActivityCategory: ActivityCategory = 'daytrip';
  newActivityNotes = '';
  editingActivityId: string | null = null;
  editActivityTitle = '';
  editActivityCategory: ActivityCategory = 'other';
  editActivityStatus: ActivityStatus = 'idea';
  editActivityDay = '';
  editActivityNotes = '';

  // Polls
  newPollQuestion = '';
  newPollOptions: string[] = ['', ''];
  newPollMultiple = false;
  editingPollId: string | null = null;
  editPollQuestion = '';
  editPollOptions: PollOption[] = [];
  editPollMultiple = false;

  // Games (backed by bring_items where category === 'games')
  newGameTitle = '';
  newGameType: GameType = 'board';
  newGamePlayers = '';
  newGameNotes = '';
  editingGameId: string | null = null;
  editGameTitle = '';
  editGameType: GameType = 'board';
  editGamePlayers = '';
  editGameNotes = '';

  activityCategoryLabels = ACTIVITY_CATEGORY_LABELS;
  activityStatusLabels = ACTIVITY_STATUS_LABELS;
  gameTypeLabels = GAME_TYPE_LABELS;
  activityCategories: ActivityCategory[] = ['party', 'daytrip', 'outdoor', 'games', 'wellness', 'other'];
  gameTypes: GameType[] = ['board', 'card', 'switch', 'other'];

  private sub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    public readonly tripService: TripService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.tripService.activeTrip$,
      this.plannerData.meals$,
      this.plannerData.activities$,
      this.plannerData.polls$,
      this.plannerData.bringItems$,
      this.tripService.members$,
      this.authService.currentUser$
    ]).subscribe(([trip, meals, activities, polls, bringItems, members, user]) => {
      this.trip = trip;
      this.days = trip ? getTripDays(trip.start_date, trip.end_date) : [];
      this.meals = meals;
      this.activities = activities;
      this.polls = polls;
      this.bringItems = bringItems;
      this.members = members;
      this.currentUser = user;
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get filteredActivities(): Activity[] {
    if (this.activityFilter === 'all') return this.activities;
    return this.activities.filter((a) => a.status === this.activityFilter);
  }

  get gameItems(): BringItem[] {
    return this.bringItems.filter((i) => i.category === 'games');
  }

  formatDay(day: string): string {
    return formatDayShort(day);
  }

  ingredientsForMeal(mealId: string): BringItem[] {
    return this.bringItems.filter((b) => b.meal_id === mealId);
  }

  ingredientAssigneeLabel(ing: BringItem): string {
    return formatBringAssignees(ing, (id) => this.tripService.getMemberName(id, ''));
  }

  canDelete(createdBy: string | null): boolean {
    if (!this.currentUser) return false;
    return (
      createdBy === this.currentUser.id ||
      createdBy === null ||
      this.tripService.isCurrentUserTripAdmin()
    );
  }

  // Meals actions
  async onAddMeal(): Promise<void> {
    if (!this.newMealTitle.trim()) return;
    await this.plannerData.addMeal({
      title: this.newMealTitle,
      notes: this.newMealNotes
    });
    this.newMealTitle = '';
    this.newMealNotes = '';
  }

  async onSetMealDay(meal: Meal, day: string): Promise<void> {
    await this.plannerData.updateMeal(meal.id, { planned_day: day || null });
  }

  async onToggleCook(meal: Meal, memberId: string): Promise<void> {
    await this.plannerData.toggleMealCook(meal, memberId);
  }

  async onAddMealIngredient(meal: Meal): Promise<void> {
    const title = (this.ingredientDrafts[meal.id] || '').trim();
    if (!title) return;
    await this.plannerData.addBringItem({
      title,
      category: 'food',
      meal_id: meal.id
    });
    this.ingredientDrafts[meal.id] = '';
  }

  async onDeleteMeal(meal: Meal): Promise<void> {
    if (!window.confirm(`Gericht „${meal.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteMeal(meal.id);
  }

  startEditMeal(meal: Meal): void {
    this.editingMealId = meal.id;
    this.editMealTitle = meal.title;
    this.editMealNotes = meal.notes || '';
    this.editMealDay = meal.planned_day || '';
  }

  cancelEditMeal(): void {
    this.editingMealId = null;
  }

  async saveEditMeal(meal: Meal): Promise<void> {
    if (!this.editMealTitle.trim()) return;
    await this.plannerData.updateMeal(meal.id, {
      title: this.editMealTitle.trim(),
      notes: this.editMealNotes.trim(),
      planned_day: this.editMealDay || null
    });
    this.editingMealId = null;
  }

  editingIngredientForMeal(mealId: string): BringItem | undefined {
    if (!this.editingIngredientId) return undefined;
    return this.ingredientsForMeal(mealId).find((i) => i.id === this.editingIngredientId);
  }

  startEditIngredient(ing: BringItem): void {
    this.editingIngredientId = ing.id;
    this.editIngredientTitle = ing.title;
    this.editIngredientQuantity = ing.quantity || '';
  }

  cancelEditIngredient(): void {
    this.editingIngredientId = null;
  }

  async saveEditIngredient(ing: BringItem): Promise<void> {
    if (!this.editIngredientTitle.trim()) return;
    await this.plannerData.updateBringItem(ing.id, {
      title: this.editIngredientTitle.trim(),
      quantity: this.editIngredientQuantity.trim()
    });
    this.editingIngredientId = null;
  }

  async onDeleteIngredient(ing: BringItem): Promise<void> {
    if (!window.confirm(`Zutat „${ing.title}“ wirklich von der Mitbringliste löschen?`)) return;
    await this.plannerData.deleteBringItem(ing.id);
    if (this.editingIngredientId === ing.id) {
      this.editingIngredientId = null;
    }
  }

  // Activity actions
  async onAddActivity(): Promise<void> {
    if (!this.newActivityTitle.trim()) return;
    await this.plannerData.addActivity({
      title: this.newActivityTitle,
      category: this.newActivityCategory,
      notes: this.newActivityNotes
    });
    this.newActivityTitle = '';
    this.newActivityNotes = '';
  }

  async onVote(activity: Activity, vote: VoteValue): Promise<void> {
    await this.plannerData.voteActivity(activity, vote);
  }

  myVote(activity: Activity): VoteValue | null {
    if (!this.currentUser) return null;
    return activity.votes?.[this.currentUser.id] || null;
  }

  voteCount(activity: Activity, vote: VoteValue): number {
    return Object.values(activity.votes || {}).filter((v) => v === vote).length;
  }

  votersText(activity: Activity, vote: VoteValue): string {
    const ids = Object.entries(activity.votes || {})
      .filter(([, v]) => v === vote)
      .map(([id]) => this.tripService.getMemberName(id, ''));
    return ids.join(', ');
  }

  async onSetActivityDay(activity: Activity, day: string): Promise<void> {
    await this.plannerData.updateActivity(activity.id, {
      planned_day: day || null,
      status: day ? 'planned' : activity.status === 'planned' ? 'idea' : activity.status
    });
  }

  async onSetActivityStatus(activity: Activity, status: ActivityStatus): Promise<void> {
    await this.plannerData.updateActivity(activity.id, { status });
  }

  async onDeleteActivity(act: Activity): Promise<void> {
    if (!window.confirm(`Aktivität „${act.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteActivity(act.id);
  }

  startEditActivity(act: Activity): void {
    this.editingActivityId = act.id;
    this.editActivityTitle = act.title;
    this.editActivityCategory = act.category;
    this.editActivityStatus = act.status;
    this.editActivityDay = act.planned_day || '';
    this.editActivityNotes = act.notes || '';
  }

  cancelEditActivity(): void {
    this.editingActivityId = null;
  }

  async saveEditActivity(act: Activity): Promise<void> {
    if (!this.editActivityTitle.trim()) return;
    const nextDay = this.editActivityDay || null;
    await this.plannerData.updateActivity(act.id, {
      title: this.editActivityTitle.trim(),
      category: this.editActivityCategory,
      status: this.editActivityStatus,
      planned_day: nextDay,
      notes: this.editActivityNotes.trim()
    });
    this.editingActivityId = null;
  }

  // Polls actions
  trackOptionIndex(idx: number): number {
    return idx;
  }

  addPollOptionField(): void {
    if (this.newPollOptions.length < 8) {
      this.newPollOptions.push('');
    }
  }

  removePollOptionField(idx: number): void {
    if (this.newPollOptions.length > 2) {
      this.newPollOptions.splice(idx, 1);
    }
  }

  get canCreatePoll(): boolean {
    return (
      this.newPollQuestion.trim().length > 0 &&
      this.newPollOptions.filter((o) => o.trim().length > 0).length >= 2
    );
  }

  async onAddPoll(): Promise<void> {
    if (!this.canCreatePoll) return;
    await this.plannerData.addPoll({
      question: this.newPollQuestion,
      options: this.newPollOptions,
      multiple_choice: this.newPollMultiple
    });
    this.newPollQuestion = '';
    this.newPollOptions = ['', ''];
    this.newPollMultiple = false;
  }

  async onVotePoll(poll: Poll, optionId: string): Promise<void> {
    await this.plannerData.votePoll(poll, optionId);
  }

  hasVotedOption(poll: Poll, optionId: string): boolean {
    if (!this.currentUser) return false;
    const picks = poll.votes?.[this.currentUser.id] || [];
    return Array.isArray(picks) && picks.includes(optionId);
  }

  optionVoters(poll: Poll, optionId: string): Profile[] {
    const ids = Object.entries(poll.votes || {})
      .filter(([, picks]) => Array.isArray(picks) && picks.includes(optionId))
      .map(([uid]) => uid);
    return ids
      .map((uid) => this.members.find((m) => m.id === uid))
      .filter((p): p is Profile => Boolean(p));
  }

  totalPollVotes(poll: Poll): number {
    return Object.values(poll.votes || {}).reduce(
      (sum, picks) => sum + (Array.isArray(picks) ? picks.length : 0),
      0
    );
  }

  optionPercent(poll: Poll, optionId: string): number {
    const total = this.totalPollVotes(poll);
    if (total === 0) return 0;
    const count = this.optionVoters(poll, optionId).length;
    return Math.round((count / total) * 100);
  }

  async onTogglePollClosed(poll: Poll): Promise<void> {
    await this.plannerData.togglePollClosed(poll);
  }

  async onDeletePoll(poll: Poll): Promise<void> {
    if (!window.confirm(`Umfrage „${poll.question}“ wirklich löschen?`)) return;
    await this.plannerData.deletePoll(poll.id);
  }

  startEditPoll(poll: Poll): void {
    this.editingPollId = poll.id;
    this.editPollQuestion = poll.question;
    this.editPollOptions = (poll.options || []).map((o) => ({ ...o }));
    while (this.editPollOptions.length < 2) {
      this.editPollOptions.push({ id: `opt_${Date.now()}_${this.editPollOptions.length}`, label: '' });
    }
    this.editPollMultiple = poll.multiple_choice;
  }

  cancelEditPoll(): void {
    this.editingPollId = null;
  }

  addEditPollOption(): void {
    if (this.editPollOptions.length < 8) {
      this.editPollOptions.push({
        id: `opt_${Date.now()}_${this.editPollOptions.length}`,
        label: ''
      });
    }
  }

  removeEditPollOption(idx: number): void {
    if (this.editPollOptions.length > 2) {
      this.editPollOptions.splice(idx, 1);
    }
  }

  get canSavePollEdit(): boolean {
    return (
      this.editPollQuestion.trim().length > 0 &&
      this.editPollOptions.filter((o) => o.label.trim().length > 0).length >= 2
    );
  }

  async saveEditPoll(poll: Poll): Promise<void> {
    if (!this.canSavePollEdit) return;
    await this.plannerData.updatePoll(poll.id, {
      question: this.editPollQuestion,
      options: this.editPollOptions,
      multiple_choice: this.editPollMultiple
    });
    this.editingPollId = null;
  }

  // Games actions (synced with bring_items)
  async onAddGame(): Promise<void> {
    if (!this.newGameTitle.trim()) return;
    await this.plannerData.addBringItem({
      title: this.newGameTitle,
      category: 'games',
      game_type: this.newGameType,
      game_players: this.newGamePlayers,
      notes: this.newGameNotes
    });
    this.newGameTitle = '';
    this.newGamePlayers = '';
    this.newGameNotes = '';
  }

  async onToggleClaimGame(item: BringItem): Promise<void> {
    await this.plannerData.toggleClaimBringItem(item);
  }

  async onDeleteGame(game: BringItem): Promise<void> {
    if (!window.confirm(`Spiel „${game.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteBringItem(game.id);
  }

  startEditGame(game: BringItem): void {
    this.editingGameId = game.id;
    this.editGameTitle = game.title;
    this.editGameType = game.game_type || 'board';
    this.editGamePlayers = game.game_players || '';
    this.editGameNotes = game.notes || '';
  }

  cancelEditGame(): void {
    this.editingGameId = null;
  }

  async saveEditGame(game: BringItem): Promise<void> {
    if (!this.editGameTitle.trim()) return;
    await this.plannerData.updateBringItem(game.id, {
      title: this.editGameTitle.trim(),
      game_type: this.editGameType,
      game_players: this.editGamePlayers.trim(),
      notes: this.editGameNotes.trim()
    });
    this.editingGameId = null;
  }

  gameAssigneeLabel(item: BringItem): string {
    return formatBringAssignees(item, (id) => this.tripService.getMemberName(id, '')) || 'Noch offen';
  }

  isGameClaimedByMe(item: BringItem): boolean {
    return isBringItemClaimedBy(item, this.currentUser?.id);
  }

  hasGameAssignees(item: BringItem): boolean {
    return hasBringAssignees(item);
  }
}
