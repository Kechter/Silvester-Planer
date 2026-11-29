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
  Profile,
  Trip,
  VoteValue
} from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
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

  // Activities
  activityFilter: 'all' | ActivityStatus = 'all';
  newActivityTitle = '';
  newActivityCategory: ActivityCategory = 'daytrip';
  newActivityNotes = '';

  // Polls
  newPollQuestion = '';
  newPollOptions: string[] = ['', ''];
  newPollMultiple = false;

  // Games (backed by bring_items where category === 'games')
  newGameTitle = '';
  newGameType: GameType = 'board';
  newGamePlayers = '';
  newGameNotes = '';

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

  async onDeleteMeal(mealId: string): Promise<void> {
    await this.plannerData.deleteMeal(mealId);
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

  async onDeleteActivity(activityId: string): Promise<void> {
    await this.plannerData.deleteActivity(activityId);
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

  async onDeletePoll(pollId: string): Promise<void> {
    await this.plannerData.deletePoll(pollId);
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

  async onDeleteGame(id: string): Promise<void> {
    await this.plannerData.deleteBringItem(id);
  }

  gameAssigneeLabel(item: BringItem): string {
    if (item.assigned_to) {
      return this.tripService.getMemberName(item.assigned_to, item.assigned_label);
    }
    return item.assigned_label || 'Noch offen';
  }
}
