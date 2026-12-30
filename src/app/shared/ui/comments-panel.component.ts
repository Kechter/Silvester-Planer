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
          <div class="flex items-start gap-2 min-w-0 flex-1">
            <app-avatar
              [name]="c.author_name"
              [color]="authorProfile(c.author_id)?.avatar_color || '#234236'"
              [imageUrl]="authorProfile(c.author_id)?.avatar_url || ''"
              size="xs">
            </app-avatar>
            <div class="min-w-0 flex-1">
              <span class="font-semibold text-main">{{ c.author_name }}</span>
              <span class="text-muted ml-1.5 tabular-nums">{{ formatTime(c.created_at) }}</span>
              <p *ngIf="editingCommentId !== c.id" class="text-main/90 mt-0.5 break-words">{{ c.body }}</p>
              <form *ngIf="editingCommentId === c.id" (ngSubmit)="saveEdit(c)" class="flex flex-col sm:flex-row sm:items-center gap-1.5 mt-1.5">
                <input
                  type="text"
                  [(ngModel)]="editDraft"
                  [name]="'editCommentDraft-' + c.id"
                  class="input-field !min-h-[32px] !py-0.5 sm:!text-xs flex-1 min-w-0" />
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="submit"
                    [disabled]="!editDraft.trim() || editSaving"
                    class="btn btn-primary btn-sm">
                    Speichern
                  </button>
                  <button
                    type="button"
                    (click)="cancelEdit()"
                    class="btn btn-outline btn-sm">
                    Abbrechen
                  </button>
                </div>
              </form>
            </div>
          </div>
          <div *ngIf="editingCommentId !== c.id" class="flex items-center gap-0.5 shrink-0">
            <button
              *ngIf="canEdit(c)"
              type="button"
              (click)="startEdit(c)"
              title="Kommentar bearbeiten"
              class="text-muted hover:text-main p-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" />
              </svg>
            </button>
            <button
              *ngIf="canDelete(c)"
              type="button"
              (click)="onDelete(c)"
              title="Kommentar löschen"
              class="text-muted hover:text-danger p-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <form (ngSubmit)="onSubmit()" class="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            [(ngModel)]="draft"
            name="commentDraft"
            placeholder="Kurze Notiz oder Rückmeldung..."
            class="input-field !min-h-[32px] !py-1 sm:!text-xs flex-1 min-w-0" />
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
  editingCommentId: string | null = null;
  editDraft = '';
  editSaving = false;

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

  canEdit(comment: CommentItem): boolean {
    const user = this.authService.currentUser$.value;
    if (!user) return false;
    return comment.author_id === user.id || this.tripService.isCurrentUserTripAdmin();
  }

  canDelete(comment: CommentItem): boolean {
    return this.canEdit(comment);
  }

  startEdit(comment: CommentItem): void {
    this.editingCommentId = comment.id;
    this.editDraft = comment.body;
  }

  cancelEdit(): void {
    this.editingCommentId = null;
    this.editDraft = '';
  }

  async saveEdit(comment: CommentItem): Promise<void> {
    const text = this.editDraft.trim();
    if (!text || this.editSaving) return;
    this.editSaving = true;
    try {
      await this.plannerData.updateComment(comment.id, text);
      this.editingCommentId = null;
      this.editDraft = '';
    } finally {
      this.editSaving = false;
    }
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

  async onDelete(comment: CommentItem): Promise<void> {
    if (!window.confirm('Kommentar wirklich löschen?')) return;
    await this.plannerData.deleteComment(comment.id);
  }
}
