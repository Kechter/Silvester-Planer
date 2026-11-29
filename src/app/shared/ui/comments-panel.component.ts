import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommentEntityType, CommentItem, Profile } from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { AvatarComponent } from './avatar.component';

@Component({
  selector: 'app-comments-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, AvatarComponent],
  template: `
    <div class="mt-2">
      <button
        type="button"
        (click)="expanded = !expanded"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-main transition-colors">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8 10h8m-8 4h5m-9 6 3.5-3H19a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h.5V20Z" />
        </svg>
        <span>{{ comments.length > 0 ? comments.length + (comments.length === 1 ? ' Kommentar' : ' Kommentare') : 'Kommentieren' }}</span>
      </button>

      <div *ngIf="expanded" class="mt-2.5 pl-3 border-l-2 border-border space-y-2">
        <div *ngFor="let c of comments" class="flex items-start justify-between gap-2 text-xs">
          <div class="flex items-start gap-2 min-w-0">
            <app-avatar
              [name]="c.author_name"
              [color]="authorProfile(c.author_id)?.avatar_color || '#234236'"
              [imageUrl]="authorProfile(c.author_id)?.avatar_url || ''"
              size="xs">
            </app-avatar>
            <div class="min-w-0">
              <span class="font-semibold text-main">{{ c.author_name }}</span>
              <span class="text-muted ml-1.5 tabular-nums">{{ formatTime(c.created_at) }}</span>
              <p class="text-main/90 mt-0.5 break-words">{{ c.body }}</p>
            </div>
          </div>
          <button
            *ngIf="canDelete(c)"
            type="button"
            (click)="onDelete(c.id)"
            title="Kommentar löschen"
            class="text-muted hover:text-danger p-0.5 shrink-0">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form (ngSubmit)="onSubmit()" class="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            [(ngModel)]="draft"
            name="commentDraft"
            placeholder="Kurze Notiz oder Rückmeldung..."
            class="input-field !min-h-[32px] !py-1 !text-xs flex-1" />
          <button
            type="submit"
            [disabled]="!draft.trim() || sending"
            class="btn btn-outline btn-sm shrink-0">
            Senden
          </button>
        </form>
      </div>
    </div>
  `
})
export class CommentsPanelComponent {
  @Input({ required: true }) entityType!: CommentEntityType;
  @Input({ required: true }) entityId!: string;

  expanded = false;
  draft = '';
  sending = false;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    private readonly tripService: TripService
  ) {}

  get comments(): CommentItem[] {
    return this.plannerData.getCommentsFor(this.entityType, this.entityId);
  }

  authorProfile(authorId: string | null): Profile | undefined {
    if (!authorId) return undefined;
    return this.tripService.members$.value.find((m) => m.id === authorId);
  }

  canDelete(comment: CommentItem): boolean {
    const user = this.authService.currentUser$.value;
    if (!user) return false;
    return comment.author_id === user.id || this.tripService.isCurrentUserTripAdmin();
  }

  formatTime(iso: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) +
      ' ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  }

  async onSubmit(): Promise<void> {
    const text = this.draft.trim();
    if (!text || this.sending) return;
    this.sending = true;
    try {
      await this.plannerData.addComment(this.entityType, this.entityId, text);
      this.draft = '';
    } finally {
      this.sending = false;
    }
  }

  async onDelete(id: string): Promise<void> {
    await this.plannerData.deleteComment(id);
  }
}
