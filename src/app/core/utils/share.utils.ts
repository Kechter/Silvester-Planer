import { BRING_CATEGORY_LABELS, BringItem, ShoppingItem } from '../models/planner.models';
import { SettlementSummary } from './expense.utils';
import { SHOPPING_CATEGORY_META, SHOPPING_CATEGORY_ORDER } from './shopping-category.utils';

function formatEurDe(value: number): string {
  return value.toFixed(2).replace('.', ',') + ' €';
}

/**
 * Formats unsettled group settlement transfers into a clean WhatsApp/chat message.
 */
export function buildSettlementShareText(summary: SettlementSummary, tripTitle = 'Silvester'): string {
  const lines: string[] = [
    `💸 *${tripTitle} — Kosten-Ausgleich*`,
    `Offen gesamt: ${formatEurDe(summary.totalEur)}`,
    ''
  ];

  if (summary.transfers.length === 0) {
    lines.push('✅ Alle Kosten sind bereits ausgeglichen!');
  } else {
    lines.push('*Wer überweist wem?*');
    for (const t of summary.transfers) {
      lines.push(`• ${t.fromName} → ${t.toName}: *${formatEurDe(t.amountEur)}*`);
    }
  }

  return lines.join('\n');
}

/**
 * Formats open (unassigned) group bring items grouped by category for WhatsApp/chat sharing.
 */
export function buildOpenBringListShareText(
  items: BringItem[],
  tripTitle = 'Silvester'
): string {
  const openItems = items.filter((i) => i.status === 'open');
  const packedCount = items.filter((i) => i.status === 'packed').length;
  const claimedCount = items.filter((i) => i.status === 'claimed').length;

  const lines: string[] = [
    `🎒 *${tripTitle} — Mitbringliste*`,
    `Status: ${packedCount} eingepackt · ${claimedCount} übernommen · ${openItems.length} offen`,
    ''
  ];

  if (openItems.length === 0) {
    lines.push('✅ Alles ist bereits vergeben oder eingepackt!');
    return lines.join('\n');
  }

  lines.push('*Noch offen (wer übernimmt?):*');
  const grouped = new Map<string, BringItem[]>();
  for (const item of openItems) {
    const label = BRING_CATEGORY_LABELS[item.category] || item.category;
    const list = grouped.get(label) ?? [];
    list.push(item);
    grouped.set(label, list);
  }

  for (const [cat, list] of grouped.entries()) {
    lines.push(`\n_${cat}_`);
    for (const it of list) {
      const qty = it.quantity?.trim() ? ` (${it.quantity.trim()})` : '';
      lines.push(`• ${it.title}${qty}`);
    }
  }

  return lines.join('\n');
}

/**
 * Formats open shopping items grouped by supermarket aisle order for WhatsApp/chat sharing.
 */
export function buildOpenShoppingListShareText(
  items: ShoppingItem[],
  tripTitle = 'Silvester'
): string {
  const openItems = items.filter((i) => !i.checked);
  const checkedCount = items.filter((i) => i.checked).length;

  const lines: string[] = [
    `🛒 *${tripTitle} — Einkaufsliste*`,
    `Status: ${openItems.length} offen · ${checkedCount} abgehakt`,
    ''
  ];

  if (openItems.length === 0) {
    lines.push('✅ Alles auf der Einkaufsliste ist bereits abgehakt!');
    return lines.join('\n');
  }

  for (const cat of SHOPPING_CATEGORY_ORDER) {
    const group = openItems.filter((i) => i.category === cat);
    if (group.length === 0) continue;
    const meta = SHOPPING_CATEGORY_META[cat];
    lines.push(`${meta.icon} *${meta.label}*`);
    for (const it of group) {
      const qty = it.quantity?.trim() ? ` (${it.quantity.trim()})` : '';
      const note = it.notes?.trim() ? ` — ${it.notes.trim()}` : '';
      lines.push(`• ${it.title}${qty}${note}`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
