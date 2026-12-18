import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import {
  Activity,
  ACTIVITY_STATUS_LABELS,
  BringItem,
  Car,
  Meal,
  Profile,
  Question,
  Trip,
  TripPhoto
} from 'src/app/core/models/planner.models';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import {
  buildIcsFilename,
  buildTripIcs,
  formatDateDe,
  formatDayShort,
  getDaysUntil,
  getTripDays
} from 'src/app/core/utils/date.utils';

@Component({
  selector: 'app-plan',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './plan.component.html'
})
export class PlanComponent implements OnInit, OnDestroy {
  trip: Trip | null = null;
  trips: Trip[] = [];
  members: Profile[] = [];
  meals: Meal[] = [];
  activities: Activity[] = [];
  bringItems: BringItem[] = [];
  cars: Car[] = [];
  questions: Question[] = [];
  photos: TripPhoto[] = [];

  days: string[] = [];
  statusLabels = ACTIVITY_STATUS_LABELS;
  showAccommodationDetails = false;

  editingMealId: string | null = null;
  editMealTitle = '';
  editMealNotes = '';
  editMealDay = '';

  editingActivityId: string | null = null;
  editActivityTitle = '';
  editActivityNotes = '';
  editActivityDay = '';

  private sub?: Subscription;

  constructor(
    public readonly tripService: TripService,
    private readonly plannerData: PlannerDataService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.tripService.activeTrip$,
      this.tripService.trips$,
      this.tripService.members$,
      this.plannerData.meals$,
      this.plannerData.activities$,
      this.plannerData.bringItems$,
      this.plannerData.cars$,
      this.plannerData.questions$,
      this.plannerData.tripPhotos$
    ]).subscribe(([trip, trips, members, meals, activities, bringItems, cars, questions, photos]) => {
      this.trip = trip;
      this.trips = trips;
      this.members = members;
      this.meals = meals;
      this.activities = activities;
      this.bringItems = bringItems;
      this.cars = cars;
      this.questions = questions;
      this.photos = photos;
      this.days = trip ? getTripDays(trip.start_date, trip.end_date) : [];
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  onSwitchTrip(tripId: string): void {
    void this.tripService.selectTrip(tripId);
  }

  onExportCalendar(): void {
    if (!this.trip || typeof document === 'undefined') {
      return;
    }
    const ics = buildTripIcs({
      trip: this.trip,
      meals: this.meals,
      activities: this.activities,
      members: this.members
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildIcsFilename(this.trip.title);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  get cabinPreviewPhotos(): TripPhoto[] {
    const cabin = this.photos.filter((p) => p.category === 'cabin');
    return (cabin.length > 0 ? cabin : this.photos).slice(0, 4);
  }

  get countdownText(): string {
    if (!this.trip) return '';
    const diff = getDaysUntil(this.trip.start_date);
    if (diff === null) return '';
    if (diff > 1) return `in ${diff} Tagen`;
    if (diff === 1) return 'morgen';
    if (diff === 0) return 'heute';
    return 'läuft / vorbei';
  }

  get dateRangeText(): string {
    if (!this.trip) return '';
    return `${formatDateDe(this.trip.start_date)} – ${formatDateDe(this.trip.end_date)}`;
  }

  get openBringCount(): number {
    return this.bringItems.filter((i) => i.status === 'open').length;
  }

  get openQuestionsCount(): number {
    return this.questions.filter((q) => q.status === 'open').length;
  }

  get freeCarSeats(): number {
    return this.cars.reduce((sum, car) => {
      const passengerCapacity = Math.max(0, car.seats_total - 1);
      const occupied = (car.passenger_ids?.length || 0) + (car.passenger_labels?.length || 0);
      return sum + Math.max(0, passengerCapacity - occupied);
    }, 0);
  }

  get unscheduledMeals(): Meal[] {
    return this.meals.filter((m) => !m.planned_day || !this.days.includes(m.planned_day));
  }

  get unscheduledActivities(): Activity[] {
    return this.activities.filter((a) => !a.planned_day || !this.days.includes(a.planned_day));
  }

  mealsForDay(day: string): Meal[] {
    return this.meals.filter((m) => m.planned_day === day);
  }

  activitiesForDay(day: string): Activity[] {
    return this.activities.filter((a) => a.planned_day === day);
  }

  formatDay(day: string): string {
    return formatDayShort(day);
  }

  cookNames(meal: Meal): string {
    if (!meal.cook_ids || meal.cook_ids.length === 0) return 'Kochteam offen';
    return meal.cook_ids.map((id) => this.tripService.getMemberName(id, '?')).join(', ');
  }

  async assignMealDay(mealId: string, day: string): Promise<void> {
    if (!day) return;
    await this.plannerData.updateMeal(mealId, { planned_day: day });
  }

  async unassignMealDay(mealId: string): Promise<void> {
    await this.plannerData.updateMeal(mealId, { planned_day: null });
  }

  async assignActivityDay(activityId: string, day: string): Promise<void> {
    if (!day) return;
    await this.plannerData.updateActivity(activityId, { planned_day: day, status: 'planned' });
  }

  async unassignActivityDay(activityId: string): Promise<void> {
    await this.plannerData.updateActivity(activityId, { planned_day: null, status: 'idea' });
  }

  startEditMeal(m: Meal): void {
    this.editingMealId = m.id;
    this.editMealTitle = m.title;
    this.editMealNotes = m.notes || '';
    this.editMealDay = m.planned_day || '';
  }

  cancelEditMeal(): void {
    this.editingMealId = null;
  }

  async saveEditMeal(m: Meal): Promise<void> {
    if (!this.editMealTitle.trim()) return;
    await this.plannerData.updateMeal(m.id, {
      title: this.editMealTitle.trim(),
      notes: this.editMealNotes.trim(),
      planned_day: this.editMealDay || null
    });
    this.editingMealId = null;
  }

  startEditActivity(a: Activity): void {
    this.editingActivityId = a.id;
    this.editActivityTitle = a.title;
    this.editActivityNotes = a.notes || '';
    this.editActivityDay = a.planned_day || '';
  }

  cancelEditActivity(): void {
    this.editingActivityId = null;
  }

  async saveEditActivity(a: Activity): Promise<void> {
    if (!this.editActivityTitle.trim()) return;
    const nextDay = this.editActivityDay || null;
    await this.plannerData.updateActivity(a.id, {
      title: this.editActivityTitle.trim(),
      notes: this.editActivityNotes.trim(),
      planned_day: nextDay,
      status: nextDay
        ? a.status === 'idea'
          ? 'planned'
          : a.status
        : a.status === 'planned'
          ? 'idea'
          : a.status
    });
    this.editingActivityId = null;
  }
}
