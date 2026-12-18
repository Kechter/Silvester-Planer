import { Currency, Expense, Profile } from '../models/planner.models';

export interface MemberBalance {
  memberId: string;
  name: string;
  paidEur: number;
  shareEur: number;
  netEur: number; // positive = gets money back, negative = owes money
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountEur: number;
}

export interface SettlementSummary {
  totalEur: number;
  balances: MemberBalance[];
  transfers: SettlementTransfer[];
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function convertToEur(amount: number, currency: Currency, czkRate: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  if (currency === 'EUR') {
    return roundCents(amount);
  }
  const safeRate = czkRate > 0 ? czkRate : 25;
  return roundCents(amount / safeRate);
}

/**
 * Computes per-member net balances and a greedy minimal list of settlement transfers
 * from unsettled expenses.
 */
export function calculateSettlements(
  expenses: Expense[],
  members: Profile[]
): SettlementSummary {
  const memberMap = new Map<string, Profile>();
  for (const m of members) {
    memberMap.set(m.id, m);
  }

  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();
  for (const m of members) {
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
  }

  let totalEur = 0;
  let splitExpenseIndex = 0;

  for (const exp of expenses) {
    if (exp.settled) {
      continue;
    }
    const amount = Number(exp.amount_eur) || 0;
    if (amount <= 0) {
      continue;
    }

    const payerId = exp.paid_by;
    const participants = (exp.split_between || []).filter((id) => memberMap.has(id));
    if (!payerId || !memberMap.has(payerId) || participants.length === 0) {
      continue;
    }

    totalEur = roundCents(totalEur + amount);
    paidMap.set(payerId, roundCents((paidMap.get(payerId) ?? 0) + amount));

    const splitCount = participants.length;
    const totalCents = Math.round(amount * 100);
    const baseCents = Math.floor(totalCents / splitCount);
    const remainder = totalCents - baseCents * splitCount;
    const startOffset = splitExpenseIndex % splitCount;
    splitExpenseIndex++;

    for (let idx = 0; idx < splitCount; idx++) {
      const pid = participants[(startOffset + idx) % splitCount];
      const extra = idx < remainder ? 1 : 0;
      const share = (baseCents + extra) / 100;
      shareMap.set(pid, roundCents((shareMap.get(pid) ?? 0) + share));
    }
  }

  const balances: MemberBalance[] = members.map((m) => {
    const paidEur = roundCents(paidMap.get(m.id) ?? 0);
    const shareEur = roundCents(shareMap.get(m.id) ?? 0);
    const netEur = roundCents(paidEur - shareEur);
    return {
      memberId: m.id,
      name: m.username,
      paidEur,
      shareEur,
      netEur
    };
  });

  const debtors = balances
    .filter((b) => b.netEur < -0.009)
    .map((b) => ({ id: b.memberId, name: b.name, cents: Math.round(-b.netEur * 100) }))
    .sort((a, b) => b.cents - a.cents);

  const creditors = balances
    .filter((b) => b.netEur > 0.009)
    .map((b) => ({ id: b.memberId, name: b.name, cents: Math.round(b.netEur * 100) }))
    .sort((a, b) => b.cents - a.cents);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const transferCents = Math.min(d.cents, c.cents);

    if (transferCents > 0) {
      transfers.push({
        fromId: d.id,
        fromName: d.name,
        toId: c.id,
        toName: c.name,
        amountEur: roundCents(transferCents / 100)
      });
    }

    d.cents -= transferCents;
    c.cents -= transferCents;
    if (d.cents === 0) i++;
    if (c.cents === 0) j++;
  }

  return {
    totalEur,
    balances,
    transfers
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an Excel-friendly (UTF-8 BOM + semicolon-separated) CSV report
 * containing all expenses and the computed settlement transfers.
 */
export function buildExpensesCsv(
  expenses: Expense[],
  members: Profile[],
  summary: SettlementSummary
): string {
  const nameById = new Map(members.map((m) => [m.id, m.username]));
  const lines: string[] = [
    'Datum;Titel;Originalbetrag;Währung;Betrag (EUR);Bezahlt von;Aufgeteilt auf;Beglichen;Notizen'
  ];

  for (const exp of expenses) {
    const payer = (exp.paid_by ? nameById.get(exp.paid_by) : null) || exp.paid_by_label || '';
    const splitNames = (exp.split_between || [])
      .map((id) => nameById.get(id) || id)
      .join(', ');
    lines.push(
      [
        exp.expense_date,
        exp.title,
        exp.original_amount.toFixed(2).replace('.', ','),
        exp.currency,
        exp.amount_eur.toFixed(2).replace('.', ','),
        payer,
        splitNames,
        exp.settled ? 'Ja' : 'Nein',
        exp.notes || ''
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  lines.push('');
  lines.push('Ausgleichszahlungen (Offene Ausgaben)');
  lines.push('Von;An;Betrag (EUR)');
  for (const t of summary.transfers) {
    lines.push(
      [t.fromName, t.toName, t.amountEur.toFixed(2).replace('.', ',')]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
