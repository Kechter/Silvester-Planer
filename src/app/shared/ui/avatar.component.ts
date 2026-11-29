import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges } from '@angular/core';

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span
      class="inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none overflow-hidden"
      [ngClass]="sizeClass"
      [style.background-color]="showImage ? 'transparent' : (color || '#234236')"
      [title]="name">
      <img
        *ngIf="showImage"
        [src]="imageUrl"
        [alt]="name"
        (error)="imgFailed = true"
        class="w-full h-full object-cover" />
      <ng-container *ngIf="!showImage">{{ initials }}</ng-container>
    </span>
  `
})
export class AvatarComponent implements OnChanges {
  @Input() name = '';
  @Input() color = '#234236';
  @Input() imageUrl = '';
  @Input() size: 'xs' | 'sm' | 'md' | 'lg' = 'sm';

  imgFailed = false;

  ngOnChanges(): void {
    this.imgFailed = false;
  }

  get showImage(): boolean {
    return Boolean(this.imageUrl && !this.imgFailed);
  }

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
    if (this.size === 'lg') return 'w-14 h-14 text-base';
    return 'w-7 h-7 text-[11px]';
  }
}
