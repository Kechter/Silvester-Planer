import { Expense, Profile } from '../models/planner.models';
import { buildExpensesCsv, calculateSettlements, convertToEur } from './expense.utils';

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

  it('distributes indivisible cent remainders fairly across participants by rotating offset', () => {
    const makeExpense = (id: string, amount: number): Expense => ({
      id,
      trip_id: 't1',
      title: `Ausgabe ${id}`,
      original_amount: amount,
      currency: 'EUR',
      amount_eur: amount,
      paid_by: 'u1',
      paid_by_label: 'Jonathan',
      split_between: ['u1', 'u2', 'u3'],
      expense_date: '2026-12-30',
      settled: false,
      notes: '',
      created_by: 'u1'
    });

    // Three €10.00 expenses (1 cent remainder each): each member absorbs exactly 1 extra cent
    const threeTens = calculateSettlements(
      [makeExpense('e1', 10), makeExpense('e2', 10), makeExpense('e3', 10)],
      members
    );
    expect(threeTens.totalEur).toBe(30);
    expect(threeTens.balances.map((b) => b.shareEur)).toEqual([10, 10, 10]);

    // Three €10.01 expenses (2 cents remainder each): each member absorbs exactly 2 extra cents
    const threeTenOhOne = calculateSettlements(
      [makeExpense('e1', 10.01), makeExpense('e2', 10.01), makeExpense('e3', 10.01)],
      members
    );
    expect(threeTenOhOne.totalEur).toBe(30.03);
    expect(threeTenOhOne.balances.map((b) => b.shareEur)).toEqual([10.01, 10.01, 10.01]);

    // Single indivisible expense still sums to exact total with zero net drift
    const single = calculateSettlements([makeExpense('e1', 10)], members);
    const totalShares = single.balances.reduce((acc, b) => acc + Math.round(b.shareEur * 100), 0);
    const totalNet = single.balances.reduce((acc, b) => acc + Math.round(b.netEur * 100), 0);
    expect(totalShares).toBe(1000);
    expect(totalNet).toBe(0);
  });

  it('builds a UTF-8 BOM semicolon CSV with expenses and settlement transfers', () => {
    const expenses: Expense[] = [
      {
        id: 'e1',
        trip_id: 't1',
        title: 'Einkauf; Raclette',
        original_amount: 90,
        currency: 'EUR',
        amount_eur: 90,
        paid_by: 'u1',
        paid_by_label: 'Jonathan',
        split_between: ['u1', 'u2', 'u3'],
        expense_date: '2026-12-30',
        settled: false,
        notes: 'Käse & Brot',
        created_by: 'u1'
      }
    ];
    const summary = calculateSettlements(expenses, members);
    const csv = buildExpensesCsv(expenses, members, summary);
    expect(csv.startsWith('\uFEFFDatum;Titel;')).toBeTrue();
    expect(csv).toContain('"Einkauf; Raclette"');
    expect(csv).toContain('90,00;Jonathan');
    expect(csv).toContain('Paul;Jonathan;30,00');
  });
});
