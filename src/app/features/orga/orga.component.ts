import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { Car, PhotoCategory, Profile, Question, TripPhoto } from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { PlannerDataService } from 'src/app/core/services/planner-data.service';
import { TripService } from 'src/app/core/services/trip.service';
import { AvatarComponent } from 'src/app/shared/ui/avatar.component';
import { CommentsPanelComponent } from 'src/app/shared/ui/comments-panel.component';
import { EmptyStateComponent } from 'src/app/shared/ui/empty-state.component';

@Component({
  selector: 'app-orga',
  standalone: true,
  imports: [CommonModule, FormsModule, AvatarComponent, CommentsPanelComponent, EmptyStateComponent],
  templateUrl: './orga.component.html'
})
export class OrgaComponent implements OnInit, OnDestroy {
  activeTab: 'cars' | 'questions' | 'photos' = 'cars';

  cars: Car[] = [];
  questions: Question[] = [];
  photos: TripPhoto[] = [];
  members: Profile[] = [];
  currentUser: Profile | null = null;
  carError = '';

  // Add & Edit Car
  newDriverLabel = '';
  newSeatsTotal = 5;
  newDepartureInfo = '';
  newTrunkNotes = '';
  editingCarId: string | null = null;
  editCarDriverLabel = '';
  editCarSeatsTotal = 5;
  editCarDepartureInfo = '';
  editCarTrunkNotes = '';

  // Questions
  questionFilter: 'all' | 'open' | 'resolved' = 'all';
  newQuestionTitle = '';
  newQuestionDetails = '';
  answerDrafts: Record<string, string> = {};
  answeringQuestionId: string | null = null;
  expandedAnswerIds = new Set<string>();
  editingQuestionId: string | null = null;
  editQuestionTitle = '';
  editQuestionDetails = '';
  editQuestionAnswer = '';

  // Photos
  photoFilter: 'all' | PhotoCategory = 'all';
  newPhotoCaption = '';
  newPhotoCategory: PhotoCategory = 'trip';
  uploadingPhoto = false;
  photoError = '';
  lightboxPhoto: TripPhoto | null = null;
  editingPhotoId: string | null = null;
  editPhotoCaption = '';
  editPhotoCategory: PhotoCategory = 'trip';

  private sub?: Subscription;
  private querySub?: Subscription;

  constructor(
    private readonly plannerData: PlannerDataService,
    private readonly authService: AuthService,
    public readonly tripService: TripService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab');
      if (tab === 'photos' || tab === 'questions' || tab === 'cars') {
        this.activeTab = tab;
      }
    });

    this.sub = combineLatest([
      this.plannerData.cars$,
      this.plannerData.questions$,
      this.plannerData.tripPhotos$,
      this.tripService.members$,
      this.authService.currentUser$
    ]).subscribe(([cars, questions, photos, members, user]) => {
      this.cars = cars;
      this.questions = questions;
      this.photos = photos;
      this.members = members;
      this.currentUser = user;
      for (const q of questions) {
        if (this.answeringQuestionId !== q.id) {
          this.answerDrafts[q.id] = q.answer || '';
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  get filteredQuestions(): Question[] {
    if (this.questionFilter === 'all') return this.questions;
    return this.questions.filter((q) => q.status === this.questionFilter);
  }

  get filteredPhotos(): TripPhoto[] {
    if (this.photoFilter === 'all') return this.photos;
    return this.photos.filter((p) => p.category === this.photoFilter);
  }

  canDelete(createdBy: string | null): boolean {
    if (!this.currentUser) return false;
    return (
      createdBy === this.currentUser.id ||
      createdBy === null ||
      this.tripService.isCurrentUserTripAdmin()
    );
  }

  profileById(id: string | null | undefined): Profile | undefined {
    if (!id) return undefined;
    return this.members.find((m) => m.id === id);
  }

  // Cars
  occupiedSeats(car: Car): number {
    return 1 + (car.passenger_ids?.length || 0) + (car.passenger_labels?.length || 0);
  }

  isPassenger(car: Car): boolean {
    if (!this.currentUser) return false;
    return (car.passenger_ids || []).includes(this.currentUser.id);
  }

  passengerEntries(car: Car): Array<{ name: string; profile?: Profile }> {
    const fromIds = (car.passenger_ids || []).map((id) => ({
      name: this.tripService.getMemberName(id, 'Mitfahrer'),
      profile: this.profileById(id)
    }));
    const fromLabels = (car.passenger_labels || []).map((name) => ({ name }));
    return [...fromIds, ...fromLabels];
  }

  async onAddCar(): Promise<void> {
    if (!this.newDriverLabel.trim()) return;
    await this.plannerData.addCar({
      driver_label: this.newDriverLabel,
      seats_total: this.newSeatsTotal,
      departure_info: this.newDepartureInfo,
      trunk_notes: this.newTrunkNotes
    });
    this.newDriverLabel = '';
    this.newSeatsTotal = 5;
    this.newDepartureInfo = '';
    this.newTrunkNotes = '';
  }

  async onToggleSeat(car: Car): Promise<void> {
    this.carError = '';
    const res = await this.plannerData.toggleCarSeat(car);
    if (res.error) {
      this.carError = res.error;
    }
  }

  async onDeleteCar(car: Car): Promise<void> {
    if (!window.confirm(`Auto „${car.driver_label}“ wirklich löschen?`)) return;
    await this.plannerData.deleteCar(car.id);
  }

  minSeatsForCar(car: Car): number {
    return Math.max(1, this.occupiedSeats(car));
  }

  startEditCar(car: Car): void {
    this.carError = '';
    this.editingCarId = car.id;
    this.editCarDriverLabel = car.driver_label;
    this.editCarSeatsTotal = car.seats_total;
    this.editCarDepartureInfo = car.departure_info || '';
    this.editCarTrunkNotes = car.trunk_notes || '';
  }

  cancelEditCar(): void {
    this.editingCarId = null;
  }

  async saveEditCar(car: Car): Promise<void> {
    const driver = this.editCarDriverLabel.trim();
    if (!driver) return;
    const seats = Number(this.editCarSeatsTotal);
    const minSeats = this.minSeatsForCar(car);
    if (!Number.isFinite(seats) || seats < minSeats) {
      this.carError = 'Plätze dürfen nicht kleiner als die aktuell belegten Plätze sein.';
      return;
    }
    this.carError = '';
    await this.plannerData.updateCar(car.id, {
      driver_label: driver,
      seats_total: Math.min(12, seats),
      departure_info: this.editCarDepartureInfo.trim(),
      trunk_notes: this.editCarTrunkNotes.trim()
    });
    this.editingCarId = null;
  }

  // Questions
  async onAddQuestion(): Promise<void> {
    if (!this.newQuestionTitle.trim()) return;
    await this.plannerData.addQuestion({
      title: this.newQuestionTitle,
      details: this.newQuestionDetails
    });
    this.newQuestionTitle = '';
    this.newQuestionDetails = '';
  }

  async onToggleQuestionStatus(q: Question): Promise<void> {
    const next = q.status === 'open' ? 'resolved' : 'open';
    await this.plannerData.updateQuestion(q.id, { status: next });
  }

  async onAssignQuestion(q: Question, memberId: string): Promise<void> {
    if (memberId === '__label__') return;
    if (!memberId) {
      await this.plannerData.updateQuestion(q.id, { assigned_to: null, assigned_label: '' });
      return;
    }
    const name = this.tripService.getMemberName(memberId, '');
    await this.plannerData.updateQuestion(q.id, { assigned_to: memberId, assigned_label: name });
  }

  isLongText(text: string | null | undefined, limit = 220): boolean {
    return (text || '').length > limit;
  }

  isAnswerExpanded(qId: string): boolean {
    return this.expandedAnswerIds.has(qId);
  }

  toggleAnswerExpanded(qId: string): void {
    if (this.expandedAnswerIds.has(qId)) {
      this.expandedAnswerIds.delete(qId);
    } else {
      this.expandedAnswerIds.add(qId);
    }
  }

  startAnswer(q: Question): void {
    this.answeringQuestionId = q.id;
    this.answerDrafts[q.id] = q.answer || '';
  }

  cancelAnswer(): void {
    this.answeringQuestionId = null;
  }

  async onSaveAnswer(q: Question): Promise<void> {
    const answer = (this.answerDrafts[q.id] || '').trim();
    await this.plannerData.updateQuestion(q.id, {
      answer,
      status: answer ? 'resolved' : q.status
    });
    this.answerDrafts[q.id] = answer;
    this.answeringQuestionId = null;
  }

  async onDeleteQuestion(q: Question): Promise<void> {
    if (!window.confirm(`Frage „${q.title}“ wirklich löschen?`)) return;
    await this.plannerData.deleteQuestion(q.id);
  }

  startEditQuestion(q: Question): void {
    this.editingQuestionId = q.id;
    this.editQuestionTitle = q.title;
    this.editQuestionDetails = q.details || '';
    this.editQuestionAnswer = q.answer || '';
  }

  cancelEditQuestion(): void {
    this.editingQuestionId = null;
  }

  async saveEditQuestion(q: Question): Promise<void> {
    const title = this.editQuestionTitle.trim();
    if (!title) return;
    const trimmedAnswer = this.editQuestionAnswer.trim();
    await this.plannerData.updateQuestion(q.id, {
      title,
      details: this.editQuestionDetails.trim(),
      answer: trimmedAnswer
    });
    this.answerDrafts[q.id] = trimmedAnswer;
    this.editingQuestionId = null;
  }

  // Photos
  async onUploadPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.photoError = '';
    this.uploadingPhoto = true;
    try {
      const res = await this.plannerData.uploadTripPhoto(file, this.newPhotoCaption, this.newPhotoCategory);
      if (res.error) {
        this.photoError = res.error;
      } else {
        this.newPhotoCaption = '';
      }
    } finally {
      this.uploadingPhoto = false;
      input.value = '';
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.lightboxPhoto) return;
    if (event.key === 'Escape') {
      this.closeLightbox();
      return;
    }
    const tag = (event.target as HTMLElement | null)?.tagName || '';
    if (this.editingPhotoId || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      this.prevLightboxPhoto();
    } else if (event.key === 'ArrowRight') {
      this.nextLightboxPhoto();
    }
  }

  get lightboxList(): TripPhoto[] {
    return this.filteredPhotos.length > 0 ? this.filteredPhotos : this.photos;
  }

  get lightboxIndex(): number {
    if (!this.lightboxPhoto) return -1;
    return this.lightboxList.findIndex((p) => p.id === this.lightboxPhoto!.id);
  }

  prevLightboxPhoto(): void {
    const list = this.lightboxList;
    if (list.length <= 1 || !this.lightboxPhoto) return;
    const idx = this.lightboxIndex;
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
    this.openLightbox(list[prevIdx]);
  }

  nextLightboxPhoto(): void {
    const list = this.lightboxList;
    if (list.length <= 1 || !this.lightboxPhoto) return;
    const idx = this.lightboxIndex;
    const nextIdx = idx < 0 || idx >= list.length - 1 ? 0 : idx + 1;
    this.openLightbox(list[nextIdx]);
  }

  openLightbox(photo: TripPhoto): void {
    this.lightboxPhoto = photo;
    this.editingPhotoId = null;
  }

  closeLightbox(): void {
    this.lightboxPhoto = null;
    this.editingPhotoId = null;
  }

  startEditPhoto(photo: TripPhoto): void {
    this.editingPhotoId = photo.id;
    this.editPhotoCaption = photo.caption || '';
    this.editPhotoCategory = photo.category;
  }

  cancelEditPhoto(): void {
    this.editingPhotoId = null;
  }

  async saveEditPhoto(photo: TripPhoto): Promise<void> {
    const caption = this.editPhotoCaption.trim();
    await this.plannerData.updateTripPhoto(photo.id, {
      caption,
      category: this.editPhotoCategory
    });
    if (this.lightboxPhoto?.id === photo.id) {
      this.lightboxPhoto = {
        ...this.lightboxPhoto,
        caption,
        category: this.editPhotoCategory
      };
    }
    this.editingPhotoId = null;
  }

  async onDeletePhoto(photo: TripPhoto): Promise<void> {
    if (!window.confirm(`Foto „${photo.caption || 'ohne Titel'}“ wirklich löschen?`)) return;
    await this.plannerData.deleteTripPhoto(photo);
    if (this.lightboxPhoto?.id === photo.id) {
      this.closeLightbox();
    }
  }
}
