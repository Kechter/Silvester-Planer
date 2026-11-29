import { Expense, Profile } from '../models/planner.models';
import { calculateSettlements, convertToEur } from './expense.utils';

describe('expense.utils', () => {
  const members: Profile[] = [
    { id: 'u1', email: 'a@test.de', username: 'Jonathan', role: 'admin', avatar_color: '#234236' },
    { id: 'u2', email: 'b@test.de', username: 'Paul', role: 'member', avatar_color: '#2B465E' },
    { id: 'u3', email: 'c@test.de', username: 'Pawel', role: 'member', avatar_color: '#6B4F3B' }
  ];

  it('converts EUR and CZK accurately', () => {
    expect(convertToEur(42.5, 'EUR', 25)).toBe(42.5);
    expect(convertToEur(500, 'CZK', 25)).toBe(20);
    expect(convertToEur(0, 'CZK', 25)).toBe(0);
  });

  it('calculates even split and minimal transfers', () => {
    const expenses: Expense[] = [
      {
        id: 'e1',
        trip_id: 't1',
        title: 'Einkauf',
        original_amount: 90,
        currency: 'EUR',
        amount_eur: 90,
        paid_by: 'u1',
        paid_by_label: 'Jonathan',
        split_between: ['u1', 'u2', 'u3'],
        expense_date: '2026-12-30',
        settled: false,
        notes: '',
        created_by: 'u1'
      }
    ];

    const res = calculateSettlements(expenses, members);
    expect(res.totalEur).toBe(90);
    expect(res.balances.find((b) => b.memberId === 'u1')?.netEur).toBe(60);
    expect(res.balances.find((b) => b.memberId === 'u2')?.netEur).toBe(-30);
    expect(res.balances.find((b) => b.memberId === 'u3')?.netEur).toBe(-30);
    expect(res.transfers.length).toBe(2);
    expect(res.transfers.every((t) => t.toId === 'u1' && t.amountEur === 30)).toBeTrue();
  });

  it('excludes settled expenses and supports subset splits', () => {
    const expenses: Expense[] = [
      {
        id: 'e1',
        trip_id: 't1',
        title: 'Skipass',
        original_amount: 100,
        currency: 'EUR',
        amount_eur: 100,
        paid_by: 'u2',
        paid_by_label: 'Paul',
        split_between: ['u2', 'u3'],
        expense_date: '2026-12-31',
        settled: false,
        notes: '',
        created_by: 'u2'
      },
      {
        id: 'e2',
        trip_id: 't1',
        title: 'Bereits beglichen',
        original_amount: 50,
        currency: 'EUR',
        amount_eur: 50,
        paid_by: 'u1',
        paid_by_label: 'Jonathan',
        split_between: ['u1', 'u2'],
        expense_date: '2026-12-31',
        settled: true,
        notes: '',
        created_by: 'u1'
      }
    ];

    const res = calculateSettlements(expenses, members);
    expect(res.totalEur).toBe(100);
    expect(res.transfers).toEqual([
      { fromId: 'u3', fromName: 'Pawel', toId: 'u2', toName: 'Paul', amountEur: 50 }
    ]);
  });
});
