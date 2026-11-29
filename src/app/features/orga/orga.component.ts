import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { combineLatest, Subscription } from 'rxjs';
import { Car, Profile, Question } from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { CommentsPanelComponent } from 'src/app/shared/ui/comments-panel.component';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

@Component({
  selector: 'app-orga',
  standalone: true,
  imports: [CommonModule, FormsModule, CommentsPanelComponent, EmptyStateComponent],
  templateUrl: './orga.component.html'
})
export class OrgaComponent implements OnInit, OnDestroy {
  activeTab: 'cars' | 'questions' = 'cars';

  cars: Car[] = [];
  questions: Question[] = [];
  members: Profile[] = [];
  currentUser: Profile | null = null;
  carError = '';

  // Add Car
  newDriverLabel = '';
  newSeatsTotal = 5;
  newDepartureInfo = '';
  newTrunkNotes = '';

  // Questions
  questionFilter: 'all' | 'open' | 'resolved' = 'all';
  newQuestionTitle = '';
  newQuestionDetails = '';
  answerDrafts: Record<string, string> = {};

  private sub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    public readonly tripService: TripService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.plannerData.cars$,
      this.plannerData.questions$,
      this.tripService.members$,
      this.authService.currentUser$
    ]).subscribe(([cars, questions, members, user]) => {
      this.cars = cars;
      this.questions = questions;
      this.members = members;
      this.currentUser = user;
      for (const q of questions) {
        if (this.answerDrafts[q.id] === undefined) {
          this.answerDrafts[q.id] = q.answer || '';
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get filteredQuestions(): Question[] {
    if (this.questionFilter === 'all') return this.questions;
    return this.questions.filter((q) => q.status === this.questionFilter);
  }

  canDelete(createdBy: string | null): boolean {
    if (!this.currentUser) return false;
    return (
      createdBy === this.currentUser.id ||
      createdBy === null ||
      this.tripService.isCurrentUserTripAdmin()
    );
  }

  // Cars
  occupiedSeats(car: Car): number {
    return 1 + (car.passenger_ids?.length || 0) + (car.passenger_labels?.length || 0);
  }

  isPassenger(car: Car): boolean {
    if (!this.currentUser) return false;
    return (car.passenger_ids || []).includes(this.currentUser.id);
  }

  passengerNames(car: Car): string[] {
    const names = (car.passenger_ids || []).map((id) => this.tripService.getMemberName(id, 'Mitfahrer'));
    return [...names, ...(car.passenger_labels || [])];
  }

  async onAddCar(): Promise<void> {
    if (!this.newDriverLabel.trim()) return;
    await this.plannerData.addCar({
      driver_label: this.newDriverLabel,
      seats_total: this.newSeatsTotal,
      departure_info: this.newDepartureInfo,
      trunk_notes: this.newTrunkNotes
    });
    this.newDriverLabel = '';
    this.newSeatsTotal = 5;
    this.newDepartureInfo = '';
    this.newTrunkNotes = '';
  }

  async onToggleSeat(car: Car): Promise<void> {
    this.carError = '';
    const res = await this.plannerData.toggleCarSeat(car);
    if (res.error) {
      this.carError = res.error;
    }
  }

  async onDeleteCar(carId: string): Promise<void> {
    await this.plannerData.deleteCar(carId);
  }

  // Questions
  async onAddQuestion(): Promise<void> {
    if (!this.newQuestionTitle.trim()) return;
    await this.plannerData.addQuestion({
      title: this.newQuestionTitle,
      details: this.newQuestionDetails
    });
    this.newQuestionTitle = '';
    this.newQuestionDetails = '';
  }

  async onToggleQuestionStatus(q: Question): Promise<void> {
    const next = q.status === 'open' ? 'resolved' : 'open';
    await this.plannerData.updateQuestion(q.id, { status: next });
  }

  async onAssignQuestion(q: Question, memberId: string): Promise<void> {
    if (!memberId) {
      await this.plannerData.updateQuestion(q.id, { assigned_to: null, assigned_label: '' });
      return;
    }
    const name = this.tripService.getMemberName(memberId, '');
    await this.plannerData.updateQuestion(q.id, { assigned_to: memberId, assigned_label: name });
  }

  async onSaveAnswer(q: Question): Promise<void> {
    const answer = (this.answerDrafts[q.id] || '').trim();
    await this.plannerData.updateQuestion(q.id, {
      answer,
      status: answer ? 'resolved' : q.status
    });
  }

  async onDeleteQuestion(id: string): Promise<void> {
    await this.plannerData.deleteQuestion(id);
  }
}
