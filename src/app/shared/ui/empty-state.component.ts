import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="py-8 px-4 text-center border border-dashed border-border rounded-card bg-surface/50">
      <p class="text-sm font-medium text-main">{{ title }}</p>
      <p *ngIf="subtitle" class="text-xs text-muted mt-1">{{ subtitle }}</p>
    </div>
  `
})
export class EmptyStateComponent {
  @Input() title = 'Noch keine Einträge';
  @Input() subtitle = '';
}
