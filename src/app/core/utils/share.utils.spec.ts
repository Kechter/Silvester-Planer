import { BringItem } from '../models/planner.models';
import { SettlementSummary } from './expense.utils';
import {
  buildOpenBringListShareText,
  buildSettlementShareText,
  buildWhatsAppShareUrl
} from './share.utils';

describe('share.utils', () => {
  it('formats settlement transfers for WhatsApp', () => {
    const summary: SettlementSummary = {
      totalEur: 45.5,
      balances: [],
      transfers: [
        { fromId: '1', fromName: 'Anna', toId: '2', toName: 'Max', amountEur: 22.75 }
      ]
    };
    const text = buildSettlementShareText(summary, 'Prag 2026');
    expect(text).toContain('Prag 2026');
    expect(text).toContain('45,50 €');
    expect(text).toContain('Anna → Max: *22,75 €*');
  });

  it('handles zero open transfers cleanly', () => {
    const text = buildSettlementShareText({ totalEur: 0, balances: [], transfers: [] });
    expect(text).toContain('ausgeglichen');
  });

  it('formats open bring items grouped by category', () => {
    const items = [
      { id: '1', title: 'Raclette-Käse', category: 'food', status: 'open', quantity: '1 kg' },
      { id: '2', title: 'Boxen', category: 'tech', status: 'packed', quantity: '' }
    ] as BringItem[];
    const text = buildOpenBringListShareText(items, 'Silvester');
    expect(text).toContain('1 eingepackt · 0 übernommen · 1 offen');
    expect(text).toContain('Raclette-Käse (1 kg)');
    expect(text).not.toContain('Boxen');
  });

  it('encodes WhatsApp share URLs', () => {
    const url = buildWhatsAppShareUrl('Hallo Silvester!');
    expect(url).toBe('https://wa.me/?text=Hallo%20Silvester!');
  });
});
