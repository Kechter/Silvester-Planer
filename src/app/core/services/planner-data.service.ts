import { Injectable, OnDestroy } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { BehaviorSubject, combineLatest, Subscription } from 'rxjs';
import {
  Activity,
  ActivityCategory,
  ActivityStatus,
  BringCategory,
  BringItem,
  Car,
  CommentEntityType,
  CommentItem,
  Currency,
  DEFAULT_PERSONAL_PACKING,
  Expense,
  GameType,
  Meal,
  PersonalPackingItem,
  PhotoCategory,
  Poll,
  PollOption,
  Question,
  QuestionStatus,
  ShoppingCategory,
  ShoppingItem,
  TripPhoto,
  VoteValue
} from '../models/planner.models';
import {
  buildBringAssignmentPatch,
  getBringAssigneeIds,
  getBringFreeLabels,
  hasBringAssignees
} from '../utils/bring-item.utils';
import { convertToEur } from '../utils/expense.utils';
import { compressImage } from '../utils/image.utils';
import { detectShoppingCategory } from '../utils/shopping-category.utils';
import { AuthService } from './auth.service';
import { SupabaseClientService } from './supabase-client.service';
import { TripService } from './trip.service';

@Injectable({
  providedIn: 'root'
})
export class PlannerDataService implements OnDestroy {
  readonly meals$ = new BehaviorSubject<Meal[]>([]);
  readonly bringItems$ = new BehaviorSubject<BringItem[]>([]);
  readonly shoppingItems$ = new BehaviorSubject<ShoppingItem[]>([]);
  readonly personalPacking$ = new BehaviorSubject<PersonalPackingItem[]>([]);
  readonly activities$ = new BehaviorSubject<Activity[]>([]);
  readonly cars$ = new BehaviorSubject<Car[]>([]);
  readonly questions$ = new BehaviorSubject<Question[]>([]);
  readonly expenses$ = new BehaviorSubject<Expense[]>([]);
  readonly comments$ = new BehaviorSubject<CommentItem[]>([]);
  readonly polls$ = new BehaviorSubject<Poll[]>([]);
  readonly tripPhotos$ = new BehaviorSubject<TripPhoto[]>([]);
  readonly loading$ = new BehaviorSubject<boolean>(false);
  readonly error$ = new BehaviorSubject<string | null>(null);

  private activeTripSub?: Subscription;
  private realtimeChannel: RealtimeChannel | null = null;
  private currentTripId: string | null = null;
  private lastRefreshAt = 0;
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly realtimeDebounceMs = 250;
  private readonly realtimeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly onVisibilityChange = (): void => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      this.currentTripId &&
      Date.now() - this.lastRefreshAt > 15_000
    ) {
      void this.refreshAll(this.currentTripId);
    }
  };

  constructor(
    private readonly supabaseClient: SupabaseClientService,
    private readonly authService: AuthService,
    private readonly tripService: TripService
  ) {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.activeTripSub = combineLatest([
      this.authService.currentUser$,
      this.tripService.activeTrip$
    ]).subscribe(([user, trip]) => {
      if (!user || !trip) {
        this.currentTripId = null;
        this.teardownRealtime();
        this.clearData();
        return;
      }
      if (this.currentTripId !== trip.id) {
        this.currentTripId = trip.id;
        void this.refreshAll(trip.id);
        this.setupRealtime(trip.id);
      }
    });
  }

  ngOnDestroy(): void {
    this.activeTripSub?.unsubscribe();
    this.teardownRealtime();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
    }
  }

  clearError(): void {
    this.error$.next(null);
    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
      this.errorTimer = null;
    }
  }

  private reportError(actionLabel: string, error: any): void {
    const raw = String(error?.message || error || '');
    const isOffline =
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      /failed to fetch|networkerror|load failed/i.test(raw);
    const msg = isOffline
      ? `${actionLabel} fehlgeschlagen: Keine Internetverbindung.`
      : `${actionLabel} fehlgeschlagen${raw ? `: ${raw}` : '.'}`;
    this.error$.next(msg);
    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
    }
    this.errorTimer = setTimeout(() => {
      this.error$.next(null);
      this.errorTimer = null;
    }, 6000);
  }

  private clearData(): void {
    this.meals$.next([]);
    this.bringItems$.next([]);
    this.shoppingItems$.next([]);
    this.personalPacking$.next([]);
    this.activities$.next([]);
    this.cars$.next([]);
    this.questions$.next([]);
    this.expenses$.next([]);
    this.comments$.next([]);
    this.polls$.next([]);
    this.tripPhotos$.next([]);
  }

  private scheduleRealtimeReload(key: string, tripId: string, loader: () => Promise<void> | void): void {
    const existing = this.realtimeTimers.get(key);
    if (existing) {
      clearTimeout(existing);
    }
    const timer = setTimeout(() => {
      this.realtimeTimers.delete(key);
      if (this.currentTripId === tripId) {
        void loader();
      }
    }, this.realtimeDebounceMs);
    this.realtimeTimers.set(key, timer);
  }

  private clearRealtimeTimers(): void {
    for (const timer of this.realtimeTimers.values()) {
      clearTimeout(timer);
    }
    this.realtimeTimers.clear();
  }

  private setupRealtime(tripId: string): void {
    this.teardownRealtime();
    if (this.supabaseClient.isDemoMode || !this.supabaseClient.client) {
      return;
    }

    const filter = `trip_id=eq.${tripId}`;
    this.realtimeChannel = this.supabaseClient.client
      .channel(`trip-sync-${tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meals', filter }, () => {
        this.scheduleRealtimeReload('meals', tripId, () => this.loadMeals(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bring_items', filter }, () => {
        this.scheduleRealtimeReload('bring_items', tripId, () => this.loadBringItems(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items', filter }, () => {
        this.scheduleRealtimeReload('shopping_items', tripId, () => this.loadShoppingItems(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities', filter }, () => {
        this.scheduleRealtimeReload('activities', tripId, () => this.loadActivities(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cars', filter }, () => {
        this.scheduleRealtimeReload('cars', tripId, () => this.loadCars(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'questions', filter }, () => {
        this.scheduleRealtimeReload('questions', tripId, () => this.loadQuestions(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, () => {
        this.scheduleRealtimeReload('expenses', tripId, () => this.loadExpenses(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter }, () => {
        this.scheduleRealtimeReload('comments', tripId, () => this.loadComments(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'polls', filter }, () => {
        this.scheduleRealtimeReload('polls', tripId, () => this.loadPolls(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_photos', filter }, () => {
        this.scheduleRealtimeReload('trip_photos', tripId, () => this.loadTripPhotos(tripId));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter }, () => {
        this.scheduleRealtimeReload('members', tripId, () => this.tripService.loadMembersForTrip(tripId));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => {
        this.scheduleRealtimeReload('members', tripId, () => this.tripService.loadMembersForTrip(tripId));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, () => {
        this.scheduleRealtimeReload('trips', tripId, () => this.tripService.loadTrips());
      })
      .subscribe();
  }

  private teardownRealtime(): void {
    this.clearRealtimeTimers();
    if (this.realtimeChannel && this.supabaseClient.client) {
      void this.supabaseClient.client.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }
  }

  async refreshAll(tripId: string | null = this.currentTripId): Promise<void> {
    if (!tripId) return;
    this.lastRefreshAt = Date.now();
    this.loading$.next(true);
    try {
      await Promise.all([
        this.loadMeals(tripId),
        this.loadBringItems(tripId),
        this.loadShoppingItems(tripId),
        this.loadPersonalPacking(tripId),
        this.loadActivities(tripId),
        this.loadCars(tripId),
        this.loadQuestions(tripId),
        this.loadExpenses(tripId),
        this.loadComments(tripId),
        this.loadPolls(tripId),
        this.loadTripPhotos(tripId)
      ]);
    } finally {
      this.loading$.next(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Loaders
  // ---------------------------------------------------------------------------
  private async loadMeals(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.meals$.next(state.meals.filter((m) => m.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('meals')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.meals$.next(data as Meal[]);
  }

  private async loadBringItems(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.bringItems$.next(state.bringItems.filter((b) => b.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('bring_items')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.bringItems$.next(data as BringItem[]);
  }

  private async loadShoppingItems(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.shoppingItems$.next((state.shoppingItems ?? []).filter((s) => s.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('shopping_items')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.shoppingItems$.next(data as ShoppingItem[]);
  }

  private async loadPersonalPacking(tripId: string): Promise<void> {
    const user = this.authService.currentUser$.value;
    if (!user) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.personalPacking$.next(
        state.personalPackingItems.filter((p) => p.trip_id === tripId && p.user_id === user.id)
      );
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('personal_packing_items')
      .select('*')
      .eq('trip_id', tripId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    if (data) this.personalPacking$.next(data as PersonalPackingItem[]);
  }

  private async loadActivities(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.activities$.next(state.activities.filter((a) => a.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('activities')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.activities$.next(data as Activity[]);
  }

  private async loadCars(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.cars$.next(state.cars.filter((c) => c.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('cars')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.cars$.next(data as Car[]);
  }

  private async loadQuestions(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.questions$.next(state.questions.filter((q) => q.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('questions')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.questions$.next(data as Question[]);
  }

  private async loadExpenses(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.expenses$.next(state.expenses.filter((e) => e.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('expenses')
      .select('*')
      .eq('trip_id', tripId)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (data) this.expenses$.next(data as Expense[]);
  }

  private async loadComments(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.comments$.next(state.comments.filter((c) => c.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('comments')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.comments$.next(data as CommentItem[]);
  }

  // ---------------------------------------------------------------------------
  // Meals
  // ---------------------------------------------------------------------------
  async addMeal(input: { title: string; planned_day?: string | null; notes?: string }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !input.title.trim()) return;

    const payload = {
      trip_id: tripId,
      title: input.title.trim(),
      planned_day: input.planned_day || null,
      cook_ids: [] as string[],
      notes: (input.notes || '').trim(),
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.meals.push({ ...payload, id: 'meal-' + Date.now(), created_at: new Date().toISOString() });
      this.supabaseClient.saveDemoState(state);
      await this.loadMeals(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('meals').insert(payload);
    if (error) {
      this.reportError('Gericht speichern', error);
      return;
    }
    await this.loadMeals(tripId);
  }

  async updateMeal(mealId: string, updates: Partial<Pick<Meal, 'title' | 'planned_day' | 'cook_ids' | 'notes'>>): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.meals.findIndex((m) => m.id === mealId);
      if (idx >= 0) {
        state.meals[idx] = { ...state.meals[idx], ...updates };
        this.supabaseClient.saveDemoState(state);
        await this.loadMeals(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('meals').update(updates).eq('id', mealId);
    if (error) {
      this.reportError('Gericht aktualisieren', error);
      return;
    }
    await this.loadMeals(tripId);
  }

  async toggleMealCook(meal: Meal, memberId: string): Promise<void> {
    const exists = meal.cook_ids.includes(memberId);
    const next = exists ? meal.cook_ids.filter((id) => id !== memberId) : [...meal.cook_ids, memberId];
    await this.updateMeal(meal.id, { cook_ids: next });
  }

  async deleteMeal(mealId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.meals = state.meals.filter((m) => m.id !== mealId);
      this.supabaseClient.saveDemoState(state);
      await this.loadMeals(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('meals').delete().eq('id', mealId);
    if (error) {
      this.reportError('Gericht löschen', error);
      return;
    }
    await this.loadMeals(tripId);
  }

  // ---------------------------------------------------------------------------
  // Bring Items (Unified Mitbringliste + Spieleliste)
  // ---------------------------------------------------------------------------
  async addBringItem(input: {
    title: string;
    category: BringCategory;
    quantity?: string;
    notes?: string;
    assigned_to?: string | null;
    assigned_to_ids?: string[];
    assigned_label?: string;
    meal_id?: string | null;
    game_type?: GameType | null;
    game_players?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !input.title.trim()) return;

    const initialIds =
      input.assigned_to_ids && input.assigned_to_ids.length > 0
        ? input.assigned_to_ids
        : input.assigned_to
          ? [input.assigned_to]
          : [];
    const initialFreeLabels =
      initialIds.length === 0 && input.assigned_label?.trim()
        ? [input.assigned_label.trim()]
        : [];
    const assignmentPatch = buildBringAssignmentPatch(
      initialIds,
      initialFreeLabels,
      (id) => this.tripService.getMemberName(id, ''),
      'open'
    );

    const payload = {
      trip_id: tripId,
      category: input.category,
      title: input.title.trim(),
      quantity: (input.quantity || '').trim(),
      notes: (input.notes || '').trim(),
      ...assignmentPatch,
      meal_id: input.meal_id || null,
      game_type: input.game_type ?? null,
      game_players: (input.game_players || '').trim(),
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.bringItems.push({
        ...payload,
        id: 'bring-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        created_at: new Date().toISOString()
      });
      this.supabaseClient.saveDemoState(state);
      await this.loadBringItems(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('bring_items').insert(payload);
    if (error) {
      this.reportError('Eintrag speichern', error);
      return;
    }
    await this.loadBringItems(tripId);
  }

  async updateBringItem(
    itemId: string,
    updates: Partial<
      Pick<
        BringItem,
        | 'title'
        | 'category'
        | 'quantity'
        | 'notes'
        | 'assigned_to'
        | 'assigned_label'
        | 'assigned_to_ids'
        | 'assigned_labels'
        | 'status'
        | 'meal_id'
        | 'game_type'
        | 'game_players'
      >
    >
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.bringItems.findIndex((b) => b.id === itemId);
      if (idx >= 0) {
        state.bringItems[idx] = { ...state.bringItems[idx], ...updates };
        this.supabaseClient.saveDemoState(state);
        await this.loadBringItems(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('bring_items').update(updates).eq('id', itemId);
    if (error) {
      this.reportError('Eintrag aktualisieren', error);
      return;
    }
    await this.loadBringItems(tripId);
  }

  async toggleClaimBringItem(item: BringItem): Promise<void> {
    const user = this.authService.currentUser$.value;
    if (!user) return;
    await this.toggleMemberBringItem(item, user.id);
  }

  async toggleMemberBringItem(item: BringItem, memberId: string): Promise<void> {
    if (!memberId) return;
    const ids = getBringAssigneeIds(item);
    const freeLabels = getBringFreeLabels(item);
    const nextIds = ids.includes(memberId)
      ? ids.filter((id) => id !== memberId)
      : [...ids, memberId];

    await this.updateBringItem(
      item.id,
      buildBringAssignmentPatch(
        nextIds,
        freeLabels,
        (id) => this.tripService.getMemberName(id, ''),
        item.status
      )
    );
  }

  async removeBringFreeLabel(item: BringItem, label: string): Promise<void> {
    const ids = getBringAssigneeIds(item);
    const freeLabels = getBringFreeLabels(item);
    const nextLabels = freeLabels.filter((l) => l !== label);

    await this.updateBringItem(
      item.id,
      buildBringAssignmentPatch(
        ids,
        nextLabels,
        (id) => this.tripService.getMemberName(id, ''),
        item.status
      )
    );
  }

  async cycleBringStatus(item: BringItem): Promise<void> {
    const user = this.authService.currentUser$.value;
    if (item.status === 'open') {
      if (!hasBringAssignees(item) && user) {
        await this.updateBringItem(
          item.id,
          buildBringAssignmentPatch(
            [user.id],
            [],
            (id) => this.tripService.getMemberName(id, ''),
            'claimed'
          )
        );
      } else {
        await this.updateBringItem(item.id, { status: 'claimed' });
      }
    } else if (item.status === 'claimed') {
      await this.updateBringItem(item.id, { status: 'packed' });
    } else {
      await this.updateBringItem(item.id, {
        status: hasBringAssignees(item) ? 'claimed' : 'open'
      });
    }
  }

  async deleteBringItem(itemId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.bringItems = state.bringItems.filter((b) => b.id !== itemId);
      this.supabaseClient.saveDemoState(state);
      await this.loadBringItems(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('bring_items').delete().eq('id', itemId);
    if (error) {
      this.reportError('Eintrag löschen', error);
      return;
    }
    await this.loadBringItems(tripId);
  }

  // ---------------------------------------------------------------------------
  // Smart Shopping List (Einkaufsliste)
  // ---------------------------------------------------------------------------
  async addShoppingItem(payload: {
    title: string;
    quantity?: string;
    category?: ShoppingCategory;
    notes?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    const title = payload.title.trim();
    if (!tripId || !user || !title) return;

    const category = payload.category ?? detectShoppingCategory(title);
    const row = {
      trip_id: tripId,
      title,
      quantity: (payload.quantity || '').trim(),
      category,
      notes: (payload.notes || '').trim(),
      checked: false,
      checked_by: null,
      checked_at: null,
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.shoppingItems = state.shoppingItems ?? [];
      state.shoppingItems.push({
        ...row,
        id: 'shop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        created_at: new Date().toISOString()
      });
      this.supabaseClient.saveDemoState(state);
      await this.loadShoppingItems(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('shopping_items').insert(row);
    if (error) {
      this.reportError('Einkaufspunkt speichern', error);
      return;
    }
    await this.loadShoppingItems(tripId);
  }

  async updateShoppingItem(id: string, patch: Partial<ShoppingItem>): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    const cleanPatch: Partial<ShoppingItem> = { ...patch };
    if (cleanPatch.title !== undefined) {
      const trimmed = cleanPatch.title.trim();
      if (!trimmed) return;
      cleanPatch.title = trimmed;
    }
    if (cleanPatch.quantity !== undefined) {
      cleanPatch.quantity = cleanPatch.quantity.trim();
    }
    if (cleanPatch.notes !== undefined) {
      cleanPatch.notes = cleanPatch.notes.trim();
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.shoppingItems = state.shoppingItems ?? [];
      const idx = state.shoppingItems.findIndex((s) => s.id === id);
      if (idx >= 0) {
        state.shoppingItems[idx] = { ...state.shoppingItems[idx], ...cleanPatch };
        this.supabaseClient.saveDemoState(state);
        await this.loadShoppingItems(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!
      .from('shopping_items')
      .update(cleanPatch)
      .eq('id', id);
    if (error) {
      this.reportError('Einkaufspunkt aktualisieren', error);
      return;
    }
    await this.loadShoppingItems(tripId);
  }

  async toggleShoppingItem(item: ShoppingItem): Promise<void> {
    const user = this.authService.currentUser$.value;
    const nextChecked = !item.checked;
    await this.updateShoppingItem(item.id, {
      checked: nextChecked,
      checked_by: nextChecked ? (user?.id ?? null) : null,
      checked_at: nextChecked ? new Date().toISOString() : null
    });
  }

  async deleteShoppingItem(id: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.shoppingItems = (state.shoppingItems ?? []).filter((s) => s.id !== id);
      this.supabaseClient.saveDemoState(state);
      await this.loadShoppingItems(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('shopping_items').delete().eq('id', id);
    if (error) {
      this.reportError('Einkaufspunkt löschen', error);
      return;
    }
    await this.loadShoppingItems(tripId);
  }

  async clearCheckedShoppingItems(): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.shoppingItems = (state.shoppingItems ?? []).filter(
        (s) => !(s.trip_id === tripId && s.checked)
      );
      this.supabaseClient.saveDemoState(state);
      await this.loadShoppingItems(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!
      .from('shopping_items')
      .delete()
      .eq('trip_id', tripId)
      .eq('checked', true);
    if (error) {
      this.reportError('Abgehakte Einkäufe leeren', error);
      return;
    }
    await this.loadShoppingItems(tripId);
  }

  // ---------------------------------------------------------------------------
  // Personal Packing List
  // ---------------------------------------------------------------------------
  async addPersonalPackingItem(title: string, category = 'Allgemein'): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !title.trim()) return;

    const payload = {
      trip_id: tripId,
      user_id: user.id,
      title: title.trim(),
      category: category.trim() || 'Allgemein',
      checked: false
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.personalPackingItems.push({
        ...payload,
        id: 'pack-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        created_at: new Date().toISOString()
      });
      this.supabaseClient.saveDemoState(state);
      await this.loadPersonalPacking(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('personal_packing_items').insert(payload);
    if (error) {
      this.reportError('Packpunkt speichern', error);
      return;
    }
    await this.loadPersonalPacking(tripId);
  }

  async loadDefaultPersonalPacking(): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user) return;

    const existingTitles = new Set(this.personalPacking$.value.map((i) => i.title.toLowerCase()));
    const toInsert = DEFAULT_PERSONAL_PACKING.filter(
      (d) => !existingTitles.has(d.title.toLowerCase())
    ).map((d) => ({
      trip_id: tripId,
      user_id: user.id,
      title: d.title,
      category: d.category,
      checked: false
    }));

    if (toInsert.length === 0) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const now = new Date().toISOString();
      toInsert.forEach((item, idx) => {
        state.personalPackingItems.push({
          ...item,
          id: `pack-${Date.now()}-${idx}`,
          created_at: now
        });
      });
      this.supabaseClient.saveDemoState(state);
      await this.loadPersonalPacking(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('personal_packing_items').insert(toInsert);
    if (error) {
      this.reportError('Standard-Packliste laden', error);
      return;
    }
    await this.loadPersonalPacking(tripId);
  }

  async updatePersonalPackingItem(
    itemId: string,
    updates: Partial<Pick<PersonalPackingItem, 'title' | 'category' | 'checked'>>
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    const cleanUpdates: Partial<Pick<PersonalPackingItem, 'title' | 'category' | 'checked'>> = {};
    if (updates.title !== undefined) {
      const trimmed = updates.title.trim();
      if (!trimmed) return;
      cleanUpdates.title = trimmed;
    }
    if (updates.category !== undefined) {
      cleanUpdates.category = updates.category.trim() || 'Allgemein';
    }
    if (updates.checked !== undefined) {
      cleanUpdates.checked = updates.checked;
    }
    if (Object.keys(cleanUpdates).length === 0) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.personalPackingItems.findIndex((p) => p.id === itemId);
      if (idx >= 0) {
        state.personalPackingItems[idx] = { ...state.personalPackingItems[idx], ...cleanUpdates };
        this.supabaseClient.saveDemoState(state);
        await this.loadPersonalPacking(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!
      .from('personal_packing_items')
      .update(cleanUpdates)
      .eq('id', itemId);
    if (error) {
      this.reportError('Packpunkt aktualisieren', error);
      return;
    }
    await this.loadPersonalPacking(tripId);
  }

  async togglePersonalPackingItem(item: PersonalPackingItem): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.personalPackingItems.findIndex((p) => p.id === item.id);
      if (idx >= 0) {
        state.personalPackingItems[idx] = {
          ...state.personalPackingItems[idx],
          checked: !item.checked
        };
        this.supabaseClient.saveDemoState(state);
        await this.loadPersonalPacking(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!
      .from('personal_packing_items')
      .update({ checked: !item.checked })
      .eq('id', item.id);
    if (error) {
      this.reportError('Packpunkt aktualisieren', error);
      return;
    }
    await this.loadPersonalPacking(tripId);
  }

  async deletePersonalPackingItem(itemId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.personalPackingItems = state.personalPackingItems.filter((p) => p.id !== itemId);
      this.supabaseClient.saveDemoState(state);
      await this.loadPersonalPacking(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('personal_packing_items').delete().eq('id', itemId);
    if (error) {
      this.reportError('Packpunkt löschen', error);
      return;
    }
    await this.loadPersonalPacking(tripId);
  }

  // ---------------------------------------------------------------------------
  // Activities & Voting
  // ---------------------------------------------------------------------------
  async addActivity(input: {
    title: string;
    category: ActivityCategory;
    planned_day?: string | null;
    status?: ActivityStatus;
    notes?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !input.title.trim()) return;

    const payload = {
      trip_id: tripId,
      title: input.title.trim(),
      category: input.category,
      planned_day: input.planned_day || null,
      status: input.status || (input.planned_day ? 'planned' : 'idea'),
      notes: (input.notes || '').trim(),
      votes: { [user.id]: 'yes' as VoteValue },
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.activities.push({ ...payload, id: 'act-' + Date.now(), created_at: new Date().toISOString() });
      this.supabaseClient.saveDemoState(state);
      await this.loadActivities(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('activities').insert(payload);
    if (error) {
      this.reportError('Aktivität speichern', error);
      return;
    }
    await this.loadActivities(tripId);
  }

  async updateActivity(
    activityId: string,
    updates: Partial<Pick<Activity, 'title' | 'category' | 'planned_day' | 'status' | 'notes'>>
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.activities.findIndex((a) => a.id === activityId);
      if (idx >= 0) {
        state.activities[idx] = { ...state.activities[idx], ...updates };
        this.supabaseClient.saveDemoState(state);
        await this.loadActivities(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('activities').update(updates).eq('id', activityId);
    if (error) {
      this.reportError('Aktivität aktualisieren', error);
      return;
    }
    await this.loadActivities(tripId);
  }

  async voteActivity(activity: Activity, vote: VoteValue): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user) return;

    const currentVote = activity.votes?.[user.id];
    const nextVote: VoteValue | 'clear' = currentVote === vote ? 'clear' : vote;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.activities.findIndex((a) => a.id === activity.id);
      if (idx >= 0) {
        const nextVotes = { ...(state.activities[idx].votes || {}) };
        if (nextVote === 'clear') {
          delete nextVotes[user.id];
        } else {
          nextVotes[user.id] = nextVote;
        }
        state.activities[idx] = { ...state.activities[idx], votes: nextVotes };
        this.supabaseClient.saveDemoState(state);
        await this.loadActivities(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.rpc('vote_activity', {
      p_activity_id: activity.id,
      p_vote: nextVote
    });
    if (error) {
      this.reportError('Abstimmung speichern', error);
      return;
    }
    await this.loadActivities(tripId);
  }

  async deleteActivity(activityId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.activities = state.activities.filter((a) => a.id !== activityId);
      this.supabaseClient.saveDemoState(state);
      await this.loadActivities(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('activities').delete().eq('id', activityId);
    if (error) {
      this.reportError('Aktivität löschen', error);
      return;
    }
    await this.loadActivities(tripId);
  }

  // ---------------------------------------------------------------------------
  // Cars
  // ---------------------------------------------------------------------------
  async addCar(input: {
    driver_id?: string | null;
    driver_label: string;
    seats_total: number;
    departure_info?: string;
    trunk_notes?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !input.driver_label.trim()) return;

    const payload = {
      trip_id: tripId,
      driver_id: input.driver_id || null,
      driver_label: input.driver_label.trim(),
      seats_total: Math.max(1, Math.min(12, Number(input.seats_total) || 5)),
      departure_info: (input.departure_info || '').trim(),
      trunk_notes: (input.trunk_notes || '').trim(),
      passenger_ids: [] as string[],
      passenger_labels: [] as string[],
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.cars.push({ ...payload, id: 'car-' + Date.now(), created_at: new Date().toISOString() });
      this.supabaseClient.saveDemoState(state);
      await this.loadCars(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('cars').insert(payload);
    if (error) {
      this.reportError('Auto speichern', error);
      return;
    }
    await this.loadCars(tripId);
  }

  async updateCar(
    carId: string,
    updates: Partial<Pick<Car, 'driver_label' | 'seats_total' | 'departure_info' | 'trunk_notes'>>
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    const cleanUpdates: Partial<Pick<Car, 'driver_label' | 'seats_total' | 'departure_info' | 'trunk_notes'>> = {};
    if (updates.driver_label !== undefined) {
      const trimmed = updates.driver_label.trim();
      if (!trimmed) return;
      cleanUpdates.driver_label = trimmed;
    }
    if (updates.seats_total !== undefined) {
      cleanUpdates.seats_total = Math.max(1, Math.min(12, Number(updates.seats_total) || 5));
    }
    if (updates.departure_info !== undefined) {
      cleanUpdates.departure_info = updates.departure_info.trim();
    }
    if (updates.trunk_notes !== undefined) {
      cleanUpdates.trunk_notes = updates.trunk_notes.trim();
    }
    if (Object.keys(cleanUpdates).length === 0) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.cars.findIndex((c) => c.id === carId);
      if (idx >= 0) {
        state.cars[idx] = { ...state.cars[idx], ...cleanUpdates };
        this.supabaseClient.saveDemoState(state);
        await this.loadCars(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('cars').update(cleanUpdates).eq('id', carId);
    if (error) {
      this.reportError('Auto aktualisieren', error);
      return;
    }
    await this.loadCars(tripId);
  }

  async toggleCarSeat(car: Car): Promise<{ error?: string }> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user) return {};

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.cars.findIndex((c) => c.id === car.id);
      if (idx >= 0) {
        const current = state.cars[idx];
        const isIn = current.passenger_ids.includes(user.id);
        if (isIn) {
          current.passenger_ids = current.passenger_ids.filter((id) => id !== user.id);
        } else {
          const occupied = current.passenger_ids.length + current.passenger_labels.length;
          if (occupied >= Math.max(0, current.seats_total - 1)) {
            return { error: 'In diesem Auto sind leider keine Plätze mehr frei.' };
          }
          current.passenger_ids = [...current.passenger_ids, user.id];
        }
        this.supabaseClient.saveDemoState(state);
        await this.loadCars(tripId);
      }
      return {};
    }

    const { error } = await this.supabaseClient.client!.rpc('toggle_car_seat', {
      p_car_id: car.id
    });
    if (error) {
      return { error: error.message };
    }
    await this.loadCars(tripId);
    return {};
  }

  async deleteCar(carId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.cars = state.cars.filter((c) => c.id !== carId);
      this.supabaseClient.saveDemoState(state);
      await this.loadCars(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('cars').delete().eq('id', carId);
    if (error) {
      this.reportError('Auto löschen', error);
      return;
    }
    await this.loadCars(tripId);
  }

  // ---------------------------------------------------------------------------
  // Questions
  // ---------------------------------------------------------------------------
  async addQuestion(input: {
    title: string;
    details?: string;
    assigned_to?: string | null;
    assigned_label?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !input.title.trim()) return;

    const assignedTo = input.assigned_to || null;
    const assignedLabel =
      input.assigned_label?.trim() ||
      (assignedTo ? this.tripService.getMemberName(assignedTo, '') : '');

    const payload = {
      trip_id: tripId,
      title: input.title.trim(),
      details: (input.details || '').trim(),
      answer: '',
      status: 'open' as QuestionStatus,
      assigned_to: assignedTo,
      assigned_label: assignedLabel,
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const now = new Date().toISOString();
      state.questions.push({ ...payload, id: 'q-' + Date.now(), updated_at: now, created_at: now });
      this.supabaseClient.saveDemoState(state);
      await this.loadQuestions(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('questions').insert(payload);
    if (error) {
      this.reportError('Frage speichern', error);
      return;
    }
    await this.loadQuestions(tripId);
  }

  async updateQuestion(
    questionId: string,
    updates: Partial<
      Pick<Question, 'title' | 'details' | 'answer' | 'status' | 'assigned_to' | 'assigned_label'>
    >
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    const withTime = { ...updates, updated_at: new Date().toISOString() };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.questions.findIndex((q) => q.id === questionId);
      if (idx >= 0) {
        state.questions[idx] = { ...state.questions[idx], ...withTime };
        this.supabaseClient.saveDemoState(state);
        await this.loadQuestions(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('questions').update(withTime).eq('id', questionId);
    if (error) {
      this.reportError('Frage aktualisieren', error);
      return;
    }
    await this.loadQuestions(tripId);
  }

  async deleteQuestion(questionId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.questions = state.questions.filter((q) => q.id !== questionId);
      this.supabaseClient.saveDemoState(state);
      await this.loadQuestions(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('questions').delete().eq('id', questionId);
    if (error) {
      this.reportError('Frage löschen', error);
      return;
    }
    await this.loadQuestions(tripId);
  }

  // ---------------------------------------------------------------------------
  // Expenses
  // ---------------------------------------------------------------------------
  async addExpense(input: {
    title: string;
    original_amount: number;
    currency: Currency;
    paid_by: string;
    split_between: string[];
    expense_date?: string;
    notes?: string;
  }): Promise<void> {
    const tripId = this.currentTripId;
    const trip = this.tripService.activeTrip;
    const user = this.authService.currentUser$.value;
    if (!tripId || !trip || !user || !input.title.trim()) return;

    const amountEur = convertToEur(input.original_amount, input.currency, trip.czk_rate || 25);
    const paidByLabel = this.tripService.getMemberName(input.paid_by, user.username);

    const payload = {
      trip_id: tripId,
      title: input.title.trim(),
      original_amount: input.original_amount,
      currency: input.currency,
      amount_eur: amountEur,
      paid_by: input.paid_by,
      paid_by_label: paidByLabel,
      split_between: input.split_between,
      expense_date: input.expense_date || new Date().toISOString().slice(0, 10),
      settled: false,
      notes: (input.notes || '').trim(),
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.expenses.unshift({ ...payload, id: 'exp-' + Date.now(), created_at: new Date().toISOString() });
      this.supabaseClient.saveDemoState(state);
      await this.loadExpenses(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('expenses').insert(payload);
    if (error) {
      this.reportError('Ausgabe speichern', error);
      return;
    }
    await this.loadExpenses(tripId);
  }

  async updateExpense(
    expenseId: string,
    input: {
      title: string;
      original_amount: number;
      currency: Currency;
      paid_by: string | null;
      paid_by_label?: string;
      split_between: string[];
      expense_date: string;
      notes?: string;
    }
  ): Promise<void> {
    const tripId = this.currentTripId;
    const trip = this.tripService.activeTrip;
    if (
      !tripId ||
      !trip ||
      !input.title.trim() ||
      !Number.isFinite(input.original_amount) ||
      input.original_amount <= 0
    ) {
      return;
    }

    const amountEur = convertToEur(input.original_amount, input.currency, trip.czk_rate || 25);
    const paidByLabel = input.paid_by
      ? this.tripService.getMemberName(input.paid_by, input.paid_by_label || '')
      : (input.paid_by_label || '').trim();

    const cleanUpdates = {
      title: input.title.trim(),
      original_amount: input.original_amount,
      currency: input.currency,
      amount_eur: amountEur,
      paid_by: input.paid_by || null,
      paid_by_label: paidByLabel,
      split_between: input.split_between,
      expense_date: input.expense_date || new Date().toISOString().slice(0, 10),
      notes: (input.notes || '').trim()
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.expenses.findIndex((e) => e.id === expenseId);
      if (idx >= 0) {
        state.expenses[idx] = { ...state.expenses[idx], ...cleanUpdates };
        this.supabaseClient.saveDemoState(state);
        await this.loadExpenses(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('expenses').update(cleanUpdates).eq('id', expenseId);
    if (error) {
      this.reportError('Ausgabe aktualisieren', error);
      return;
    }
    await this.loadExpenses(tripId);
  }

  async toggleExpenseSettled(expense: Expense): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.expenses.findIndex((e) => e.id === expense.id);
      if (idx >= 0) {
        state.expenses[idx] = { ...state.expenses[idx], settled: !expense.settled };
        this.supabaseClient.saveDemoState(state);
        await this.loadExpenses(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!
      .from('expenses')
      .update({ settled: !expense.settled })
      .eq('id', expense.id);
    if (error) {
      this.reportError('Status aktualisieren', error);
      return;
    }
    await this.loadExpenses(tripId);
  }

  async deleteExpense(expenseId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.expenses = state.expenses.filter((e) => e.id !== expenseId);
      this.supabaseClient.saveDemoState(state);
      await this.loadExpenses(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('expenses').delete().eq('id', expenseId);
    if (error) {
      this.reportError('Ausgabe löschen', error);
      return;
    }
    await this.loadExpenses(tripId);
  }

  // ---------------------------------------------------------------------------
  // Comments
  // ---------------------------------------------------------------------------
  getCommentsFor(entityType: CommentEntityType, entityId: string): CommentItem[] {
    return this.comments$.value.filter(
      (c) => c.entity_type === entityType && c.entity_id === entityId
    );
  }

  async addComment(entityType: CommentEntityType, entityId: string, body: string): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || !body.trim()) return;

    const payload = {
      trip_id: tripId,
      entity_type: entityType,
      entity_id: entityId,
      author_id: user.id,
      author_name: user.username,
      body: body.trim()
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.comments.push({
        ...payload,
        id: 'cmt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        created_at: new Date().toISOString()
      });
      this.supabaseClient.saveDemoState(state);
      await this.loadComments(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('comments').insert(payload);
    if (error) {
      this.reportError('Kommentar senden', error);
      return;
    }
    await this.loadComments(tripId);
  }

  async updateComment(commentId: string, body: string): Promise<void> {
    const tripId = this.currentTripId;
    const trimmed = body.trim();
    if (!tripId || !trimmed) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.comments.findIndex((c) => c.id === commentId);
      if (idx >= 0) {
        state.comments[idx] = { ...state.comments[idx], body: trimmed };
        this.supabaseClient.saveDemoState(state);
        await this.loadComments(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('comments').update({ body: trimmed }).eq('id', commentId);
    if (error) {
      this.reportError('Kommentar bearbeiten', error);
      return;
    }
    await this.loadComments(tripId);
  }

  async deleteComment(commentId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.comments = state.comments.filter((c) => c.id !== commentId);
      this.supabaseClient.saveDemoState(state);
      await this.loadComments(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('comments').delete().eq('id', commentId);
    if (error) {
      this.reportError('Kommentar löschen', error);
      return;
    }
    await this.loadComments(tripId);
  }

  // ---------------------------------------------------------------------------
  // Polls (Kurz-Umfragen)
  // ---------------------------------------------------------------------------
  private async loadPolls(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.polls$.next((state.polls || []).filter((p) => p.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('polls')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });
    if (data) this.polls$.next(data as Poll[]);
  }

  async addPoll(input: { question: string; options: string[]; multiple_choice: boolean }): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    const cleanOptions: PollOption[] = input.options
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((label, idx) => ({ id: `opt_${Date.now()}_${idx}`, label }));

    if (!tripId || !user || !input.question.trim() || cleanOptions.length < 2) return;

    const payload = {
      trip_id: tripId,
      question: input.question.trim(),
      options: cleanOptions,
      multiple_choice: input.multiple_choice,
      votes: {} as Record<string, string[]>,
      closed: false,
      created_by: user.id
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.polls = state.polls || [];
      state.polls.push({ ...payload, id: 'poll-' + Date.now(), created_at: new Date().toISOString() });
      this.supabaseClient.saveDemoState(state);
      await this.loadPolls(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('polls').insert(payload);
    if (error) {
      this.reportError('Umfrage erstellen', error);
      return;
    }
    await this.loadPolls(tripId);
  }

  async updatePoll(
    pollId: string,
    input: { question: string; options: PollOption[]; multiple_choice: boolean }
  ): Promise<void> {
    const tripId = this.currentTripId;
    const cleanOptions: PollOption[] = input.options
      .map((opt, idx) => ({
        id: opt.id?.trim() || `opt_${Date.now()}_${idx}`,
        label: opt.label.trim()
      }))
      .filter((opt) => opt.label.length > 0);

    if (!tripId || !input.question.trim() || cleanOptions.length < 2) return;

    const validOptionIds = new Set(cleanOptions.map((o) => o.id));
    const sanitizeVotes = (rawVotes: Record<string, string[]> | undefined): Record<string, string[]> => {
      const next: Record<string, string[]> = {};
      for (const [uid, picks] of Object.entries(rawVotes || {})) {
        if (!Array.isArray(picks)) continue;
        const filtered = picks.filter((id) => validOptionIds.has(id));
        next[uid] = input.multiple_choice ? filtered : filtered.slice(0, 1);
      }
      return next;
    };

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = (state.polls || []).findIndex((p) => p.id === pollId);
      if (idx >= 0) {
        const current = state.polls[idx];
        state.polls[idx] = {
          ...current,
          question: input.question.trim(),
          options: cleanOptions,
          multiple_choice: input.multiple_choice,
          votes: sanitizeVotes(current.votes)
        };
        this.supabaseClient.saveDemoState(state);
        await this.loadPolls(tripId);
      }
      return;
    }

    const existing = this.polls$.value.find((p) => p.id === pollId);
    const sanitizedVotes = sanitizeVotes(existing?.votes);

    const { error } = await this.supabaseClient.client!
      .from('polls')
      .update({
        question: input.question.trim(),
        options: cleanOptions,
        multiple_choice: input.multiple_choice,
        votes: sanitizedVotes
      })
      .eq('id', pollId);
    if (error) {
      this.reportError('Umfrage aktualisieren', error);
      return;
    }
    await this.loadPolls(tripId);
  }

  async votePoll(poll: Poll, optionId: string): Promise<void> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user || poll.closed) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = (state.polls || []).findIndex((p) => p.id === poll.id);
      if (idx >= 0) {
        const target = state.polls[idx];
        const curr = Array.isArray(target.votes?.[user.id]) ? [...target.votes[user.id]] : [];
        let next: string[];
        if (target.multiple_choice) {
          next = curr.includes(optionId) ? curr.filter((x) => x !== optionId) : [...curr, optionId];
        } else {
          next = curr.includes(optionId) ? [] : [optionId];
        }
        target.votes = { ...(target.votes || {}), [user.id]: next };
        this.supabaseClient.saveDemoState(state);
        await this.loadPolls(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.rpc('vote_poll', {
      p_poll_id: poll.id,
      p_option_id: optionId
    });
    if (error) {
      this.reportError('Stimme speichern', error);
      return;
    }
    await this.loadPolls(tripId);
  }

  async togglePollClosed(poll: Poll): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = (state.polls || []).findIndex((p) => p.id === poll.id);
      if (idx >= 0) {
        state.polls[idx] = { ...state.polls[idx], closed: !poll.closed };
        this.supabaseClient.saveDemoState(state);
        await this.loadPolls(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('polls').update({ closed: !poll.closed }).eq('id', poll.id);
    if (error) {
      this.reportError('Umfrage-Status ändern', error);
      return;
    }
    await this.loadPolls(tripId);
  }

  async deletePoll(pollId: string): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.polls = (state.polls || []).filter((p) => p.id !== pollId);
      this.supabaseClient.saveDemoState(state);
      await this.loadPolls(tripId);
      return;
    }

    const { error } = await this.supabaseClient.client!.from('polls').delete().eq('id', pollId);
    if (error) {
      this.reportError('Umfrage löschen', error);
      return;
    }
    await this.loadPolls(tripId);
  }

  // ---------------------------------------------------------------------------
  // Trip Photos (Galerie)
  // ---------------------------------------------------------------------------
  private async loadTripPhotos(tripId: string): Promise<void> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      this.tripPhotos$.next((state.tripPhotos || []).filter((p) => p.trip_id === tripId));
      return;
    }
    const { data } = await this.supabaseClient.client!
      .from('trip_photos')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: false });
    if (data) this.tripPhotos$.next(data as TripPhoto[]);
  }

  async uploadTripPhoto(file: File, caption = '', category: PhotoCategory = 'trip'): Promise<{ error?: string }> {
    const tripId = this.currentTripId;
    const user = this.authService.currentUser$.value;
    if (!tripId || !user) return { error: 'Nicht angemeldet.' };

    try {
      const { blob, dataUrl } = await compressImage(file, { maxSize: 1400, squareCrop: false, quality: 0.82 });

      if (this.supabaseClient.isDemoMode) {
        const state = this.supabaseClient.getDemoState();
        state.tripPhotos = state.tripPhotos || [];
        state.tripPhotos.unshift({
          id: 'ph-' + Date.now(),
          trip_id: tripId,
          image_url: dataUrl,
          caption: caption.trim(),
          category,
          uploaded_by: user.id,
          uploaded_by_name: user.username,
          created_at: new Date().toISOString()
        });
        this.supabaseClient.saveDemoState(state);
        await this.loadTripPhotos(tripId);
        return {};
      }

      const path = `trips/${tripId}/gallery/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error: uploadErr } = await this.supabaseClient.client!.storage
        .from('trip-media')
        .upload(path, blob, { upsert: false, contentType: 'image/jpeg' });

      if (uploadErr) {
        return { error: uploadErr.message };
      }

      const { data: pub } = this.supabaseClient.client!.storage
        .from('trip-media')
        .getPublicUrl(path);

      const { error: insErr } = await this.supabaseClient.client!.from('trip_photos').insert({
        trip_id: tripId,
        image_url: pub.publicUrl,
        storage_path: path,
        caption: caption.trim(),
        category,
        uploaded_by: user.id,
        uploaded_by_name: user.username
      });

      if (insErr) {
        return { error: insErr.message };
      }

      await this.loadTripPhotos(tripId);
      return {};
    } catch (err: any) {
      return { error: err?.message || 'Upload fehlgeschlagen.' };
    }
  }

  async updateTripPhoto(
    photoId: string,
    updates: Partial<Pick<TripPhoto, 'caption' | 'category'>>
  ): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    const cleanUpdates: Partial<Pick<TripPhoto, 'caption' | 'category'>> = {};
    if (updates.caption !== undefined) {
      cleanUpdates.caption = updates.caption.trim();
    }
    if (updates.category !== undefined) {
      cleanUpdates.category = updates.category;
    }
    if (Object.keys(cleanUpdates).length === 0) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = (state.tripPhotos || []).findIndex((p) => p.id === photoId);
      if (idx >= 0) {
        state.tripPhotos[idx] = { ...state.tripPhotos[idx], ...cleanUpdates };
        this.supabaseClient.saveDemoState(state);
        await this.loadTripPhotos(tripId);
      }
      return;
    }

    const { error } = await this.supabaseClient.client!.from('trip_photos').update(cleanUpdates).eq('id', photoId);
    if (error) {
      this.reportError('Foto aktualisieren', error);
      return;
    }
    await this.loadTripPhotos(tripId);
  }

  async deleteTripPhoto(photo: TripPhoto): Promise<void> {
    const tripId = this.currentTripId;
    if (!tripId) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.tripPhotos = (state.tripPhotos || []).filter((p) => p.id !== photo.id);
      this.supabaseClient.saveDemoState(state);
      await this.loadTripPhotos(tripId);
      return;
    }

    if (photo.storage_path) {
      await this.supabaseClient.client!.storage.from('trip-media').remove([photo.storage_path]);
    }
    const { error } = await this.supabaseClient.client!.from('trip_photos').delete().eq('id', photo.id);
    if (error) {
      this.reportError('Foto löschen', error);
      return;
    }
    await this.loadTripPhotos(tripId);
  }
}
