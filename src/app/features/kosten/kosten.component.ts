import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { combineLatest, Subscription } from 'rxjs';
import { Currency, Expense, Profile, Trip } from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { formatDateDe } from 'src/app/core/utils/date.utils';
import {
  calculateSettlements,
  convertToEur,
  SettlementSummary
} from 'src/app/core/utils/expense.utils';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

@Component({
  selector: 'app-kosten',
  standalone: true,
  imports: [CommonModule, FormsModule, EmptyStateComponent],
  templateUrl: './kosten.component.html'
})
export class KostenComponent implements OnInit, OnDestroy {
  trip: Trip | null = null;
  expenses: Expense[] = [];
  members: Profile[] = [];
  currentUser: Profile | null = null;
  summary: SettlementSummary = { totalEur: 0, balances: [], transfers: [] };

  // New Expense Form
  newTitle = '';
  newAmount: number | null = null;
  newCurrency: Currency = 'EUR';
  newPaidBy = '';
  newDate = new Date().toISOString().slice(0, 10);
  selectedSplitIds = new Set<string>();
  saving = false;

  private sub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    public readonly tripService: TripService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.tripService.activeTrip$,
      this.plannerData.expenses$,
      this.tripService.members$,
      this.authService.currentUser$
    ]).subscribe(([trip, expenses, members, user]) => {
      this.trip = trip;
      this.expenses = expenses;
      this.members = members;
      this.currentUser = user;

      if (!this.newPaidBy && user) {
        this.newPaidBy = user.id;
      }
      if (this.selectedSplitIds.size === 0 && members.length > 0) {
        members.forEach((m) => this.selectedSplitIds.add(m.id));
      }
      this.summary = calculateSettlements(expenses, members);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get czkRate(): number {
    return this.trip?.czk_rate || 25;
  }

  get previewEur(): number {
    return convertToEur(Number(this.newAmount) || 0, this.newCurrency, this.czkRate);
  }

  isInSplit(memberId: string): boolean {
    return this.selectedSplitIds.has(memberId);
  }

  toggleSplitMember(memberId: string): void {
    if (this.selectedSplitIds.has(memberId)) {
      if (this.selectedSplitIds.size > 1) {
        this.selectedSplitIds.delete(memberId);
      }
    } else {
      this.selectedSplitIds.add(memberId);
    }
  }

  selectAllSplit(): void {
    this.members.forEach((m) => this.selectedSplitIds.add(m.id));
  }

  async onAddExpense(): Promise<void> {
    const amt = Number(this.newAmount);
    if (!this.newTitle.trim() || !Number.isFinite(amt) || amt <= 0 || !this.newPaidBy) return;

    this.saving = true;
    try {
      await this.plannerData.addExpense({
        title: this.newTitle,
        original_amount: amt,
        currency: this.newCurrency,
        paid_by: this.newPaidBy,
        split_between: Array.from(this.selectedSplitIds),
        expense_date: this.newDate
      });
      this.newTitle = '';
      this.newAmount = null;
    } finally {
      this.saving = false;
    }
  }

  async onToggleSettled(exp: Expense): Promise<void> {
    await this.plannerData.toggleExpenseSettled(exp);
  }

  async onDeleteExpense(id: string): Promise<void> {
    await this.plannerData.deleteExpense(id);
  }

  canDelete(exp: Expense): boolean {
    if (!this.currentUser) return false;
    return (
      exp.created_by === this.currentUser.id ||
      exp.created_by === null ||
      this.tripService.isCurrentUserTripAdmin()
    );
  }

  formatDate(iso: string): string {
    return formatDateDe(iso);
  }

  payerName(exp: Expense): string {
    return this.tripService.getMemberName(exp.paid_by, exp.paid_by_label);
  }

  splitNames(exp: Expense): string {
    return (exp.split_between || [])
      .map((id) => this.tripService.getMemberName(id, '?'))
      .join(', ');
  }
}
