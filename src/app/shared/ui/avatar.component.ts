import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span
      class="inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none"
      [ngClass]="sizeClass"
      [style.background-color]="color || '#234236'"
      [title]="name">
      {{ initials }}
    </span>
  `
})
export class AvatarComponent {
  @Input() name = '';
  @Input() color = '#234236';
  @Input() size: 'xs' | 'sm' | 'md' = 'sm';

  get initials(): string {
    const clean = (this.name || '?').trim();
    if (!clean) return '?';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  get sizeClass(): string {
    if (this.size === 'xs') return 'w-5 h-5 text-[10px]';
    if (this.size === 'md') return 'w-9 h-9 text-xs';
    return 'w-7 h-7 text-[11px]';
  }
}
