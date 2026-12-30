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
  buildExpensesCsv,
  calculateSettlements,
  convertToEur,
  SettlementSummary
} from 'src/app/core/utils/expense.utils';
import { buildSettlementShareText, buildWhatsAppShareUrl } from 'src/app/core/utils/share.utils';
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

  // Edit Expense Form
  editingExpenseId: string | null = null;
  editTitle = '';
  editAmount: number | null = null;
  editCurrency: Currency = 'EUR';
  editPaidBy = '';
  editDate = '';
  editNotes = '';
  editSplitIds = new Set<string>();
  editSaving = false;
  shareCopied = false;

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
      const memberIdSet = new Set(members.map((m) => m.id));
      this.selectedSplitIds = new Set(
        Array.from(this.selectedSplitIds).filter((id) => memberIdSet.has(id))
      );
      if (this.selectedSplitIds.size === 0 && members.length > 0) {
        this.selectedSplitIds = new Set(members.map((m) => m.id));
      }
      this.summary = calculateSettlements(expenses, members);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  onExportCsv(): void {
    if (this.expenses.length === 0) return;
    const csv = buildExpensesCsv(this.expenses, this.members, this.summary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silvester-kosten-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  onShareWhatsApp(): void {
    const text = buildSettlementShareText(this.summary, this.trip?.title || 'Silvester');
    window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
  }

  async onCopySummary(): Promise<void> {
    const text = buildSettlementShareText(this.summary, this.trip?.title || 'Silvester');
    try {
      await navigator.clipboard.writeText(text);
      this.shareCopied = true;
      setTimeout(() => (this.shareCopied = false), 2200);
    } catch {
      this.onShareWhatsApp();
    }
  }

  get czkRate(): number {
    return this.trip?.czk_rate || 25;
  }

  get previewEur(): number {
    return convertToEur(Number(this.newAmount) || 0, this.newCurrency, this.czkRate);
  }

  get editPreviewEur(): number {
    return convertToEur(Number(this.editAmount) || 0, this.editCurrency, this.czkRate);
  }

  hasMember(memberId: string | null | undefined): boolean {
    if (!memberId) return false;
    return this.members.some((m) => m.id === memberId);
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

  async onDeleteExpense(exp: Expense): Promise<void> {
    if (!window.confirm(`Ausgabe „${exp.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteExpense(exp.id);
  }

  startEditExpense(exp: Expense): void {
    this.editingExpenseId = exp.id;
    this.editTitle = exp.title;
    this.editAmount = exp.original_amount;
    this.editCurrency = exp.currency;
    this.editPaidBy = exp.paid_by || '';
    this.editDate = exp.expense_date || new Date().toISOString().slice(0, 10);
    this.editNotes = exp.notes || '';
    const initialSplit =
      exp.split_between && exp.split_between.length > 0
        ? exp.split_between
        : this.members.map((m) => m.id);
    this.editSplitIds = new Set(initialSplit);
  }

  cancelEditExpense(): void {
    this.editingExpenseId = null;
  }

  isInEditSplit(memberId: string): boolean {
    return this.editSplitIds.has(memberId);
  }

  toggleEditSplitMember(memberId: string): void {
    if (this.editSplitIds.has(memberId)) {
      if (this.editSplitIds.size > 1) {
        this.editSplitIds.delete(memberId);
      }
    } else {
      this.editSplitIds.add(memberId);
    }
  }

  selectAllEditSplit(): void {
    this.members.forEach((m) => this.editSplitIds.add(m.id));
  }

  async saveEditExpense(exp: Expense): Promise<void> {
    const amt = Number(this.editAmount);
    if (
      !this.editTitle.trim() ||
      !Number.isFinite(amt) ||
      amt <= 0 ||
      this.editSplitIds.size === 0 ||
      this.editSaving
    ) {
      return;
    }

    this.editSaving = true;
    try {
      await this.plannerData.updateExpense(exp.id, {
        title: this.editTitle,
        original_amount: amt,
        currency: this.editCurrency,
        paid_by: this.editPaidBy || null,
        paid_by_label: this.editPaidBy ? undefined : exp.paid_by_label,
        split_between: Array.from(this.editSplitIds),
        expense_date: this.editDate,
        notes: this.editNotes
      });
      this.editingExpenseId = null;
    } finally {
      this.editSaving = false;
    }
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
