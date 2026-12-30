import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { combineLatest, Subscription } from 'rxjs';
import { AVATAR_COLORS, Profile, Trip } from 'src/app/core/models/planner.models';
import { AdminService } from 'src/app/core/services/admin.service';
import { AuthService } from 'src/app/core/services/auth.service';
import { TripService } from 'src/app/core/services/trip.service';
import { AvatarComponent } from 'src/app/shared/ui/avatar.component';

@Component({
  selector: 'app-profil',
  standalone: true,
  imports: [CommonModule, FormsModule, AvatarComponent],
  templateUrl: './profil.component.html'
})
export class ProfilComponent implements OnInit, OnDestroy {
  currentUser: Profile | null = null;
  activeTrip: Trip | null = null;
  trips: Trip[] = [];
  allProfiles: Profile[] = [];

  avatarColors = AVATAR_COLORS;

  // Own profile
  usernameDraft = '';
  colorDraft = '#234236';
  profileSaving = false;
  avatarUploading = false;
  profileMsg = '';
  profileError = '';

  // Change password
  newPassword = '';
  confirmPassword = '';
  pwMsg = '';
  pwError = '';

  // Join trip
  joinCode = '';
  joinMsg = '';
  joinError = '';

  // Admin: Trip settings
  tripTitle = '';
  tripSubtitle = '';
  tripStart = '';
  tripEnd = '';
  tripLocation = '';
  tripAccommodationUrl = '';
  tripAccommodationInfo = '';
  tripPinnedNotes = '';
  tripInviteCode = '';
  tripCzkRate = 25;
  tripSaving = false;
  coverUploading = false;
  tripMsg = '';
  linkCopied = false;

  // Admin: New Trip
  showNewTripForm = false;
  newTripTitle = '';
  newTripSubtitle = '';
  newTripStart = '';
  newTripEnd = '';
  newTripLocation = '';
  newTripInviteCode = '';
  newTripCreating = false;

  // Admin: User management
  editNameUserId: string | null = null;
  editNameDraft = '';
  editNameSaving = false;
  resetPwUserId: string | null = null;
  resetPwDraft = '';
  adminMsg = '';
  adminError = '';

  private sub?: Subscription;
  private loadedUserId: string | null = null;
  private loadedTripId: string | null = null;
  private loadedAdminKey: string | null = null;

  constructor(
    public readonly authService: AuthService,
    public readonly tripService: TripService,
    private readonly adminService: AdminService
  ) {}

  ngOnInit(): void {
    this.sub = combineLatest([
      this.authService.currentUser$,
      this.tripService.activeTrip$,
      this.tripService.trips$,
      this.tripService.tripMemberships$
    ]).subscribe(([user, trip, trips]) => {
      this.currentUser = user;
      this.activeTrip = trip;
      this.trips = trips;

      if (!user) {
        this.loadedUserId = null;
        this.loadedTripId = null;
        this.loadedAdminKey = null;
        this.allProfiles = [];
        return;
      }

      if (this.loadedUserId !== user.id) {
        this.loadedUserId = user.id;
        this.usernameDraft = user.username;
        this.colorDraft = user.avatar_color || '#234236';
      }

      if (trip) {
        if (this.loadedTripId !== trip.id) {
          this.loadedTripId = trip.id;
          this.tripTitle = trip.title;
          this.tripSubtitle = trip.subtitle || '';
          this.tripStart = trip.start_date;
          this.tripEnd = trip.end_date;
          this.tripLocation = trip.location || '';
          this.tripAccommodationUrl = trip.accommodation_url || '';
          this.tripAccommodationInfo = trip.accommodation_info || '';
          this.tripPinnedNotes = trip.pinned_notes || '';
          this.tripInviteCode = trip.invite_code || '';
          this.tripCzkRate = trip.czk_rate || 25;
        }
      } else {
        this.loadedTripId = null;
      }

      if (this.tripService.isCurrentUserTripAdmin()) {
        const adminKey = `${user.id}:${trip?.id ?? ''}`;
        if (this.loadedAdminKey !== adminKey) {
          this.loadedAdminKey = adminKey;
          void this.loadAllProfiles();
        }
      } else {
        this.loadedAdminKey = null;
        this.allProfiles = [];
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get isAdmin(): boolean {
    return this.tripService.isCurrentUserTripAdmin();
  }

  get inviteLink(): string {
    return this.tripService.getInviteLink(this.activeTrip);
  }

  get whatsappInviteUrl(): string {
    return this.tripService.getWhatsAppInviteUrl(this.activeTrip);
  }

  async loadAllProfiles(): Promise<void> {
    this.allProfiles = await this.adminService.getAllProfiles();
  }

  async onAvatarSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.profileMsg = '';
    this.profileError = '';
    this.avatarUploading = true;
    try {
      const { error } = await this.authService.uploadAvatar(file);
      if (error) {
        this.profileError = error.message || 'Profilbild-Upload fehlgeschlagen.';
      } else {
        this.profileMsg = 'Profilbild aktualisiert.';
      }
    } finally {
      this.avatarUploading = false;
      input.value = '';
    }
  }

  async onRemoveAvatar(): Promise<void> {
    this.profileMsg = '';
    this.profileError = '';
    const { error } = await this.authService.removeAvatar();
    if (error) {
      this.profileError = error.message;
    } else {
      this.profileMsg = 'Profilbild entfernt.';
    }
  }

  async onSaveProfile(): Promise<void> {
    if (!this.usernameDraft.trim()) return;
    this.profileSaving = true;
    this.profileMsg = '';
    this.profileError = '';
    try {
      const { error } = await this.authService.updateOwnProfile({
        username: this.usernameDraft.trim(),
        avatar_color: this.colorDraft
      });
      if (error) {
        this.profileError = error.message;
      } else {
        this.profileMsg = 'Profil gespeichert.';
      }
    } finally {
      this.profileSaving = false;
    }
  }

  async onChangePassword(): Promise<void> {
    this.pwMsg = '';
    this.pwError = '';
    if (this.newPassword.length < 6) {
      this.pwError = 'Passwort muss mindestens 6 Zeichen lang sein.';
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.pwError = 'Passwörter stimmen nicht überein.';
      return;
    }
    const { error } = await this.authService.changePassword(this.newPassword);
    if (error) {
      this.pwError = this.authService.translateAuthError(error);
    } else {
      this.pwMsg = 'Passwort aktualisiert.';
      this.newPassword = '';
      this.confirmPassword = '';
    }
  }

  async onSelectTrip(tripId: string): Promise<void> {
    await this.tripService.selectTrip(tripId);
  }

  async onJoinTrip(): Promise<void> {
    this.joinMsg = '';
    this.joinError = '';
    const { error } = await this.tripService.joinTripByCode(this.joinCode);
    if (error) {
      this.joinError = error.message || 'Beitritt fehlgeschlagen.';
    } else {
      this.joinCode = '';
      this.joinMsg = 'Du bist dem Trip beigetreten.';
    }
  }

  async onCopyInviteLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.inviteLink);
      this.linkCopied = true;
      setTimeout(() => (this.linkCopied = false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async onCoverSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.tripMsg = '';
    this.coverUploading = true;
    try {
      const { error } = await this.tripService.uploadTripCover(file);
      this.tripMsg = error ? error.message : 'Titelbild gespeichert.';
    } finally {
      this.coverUploading = false;
      input.value = '';
    }
  }

  async onSaveTripSettings(): Promise<void> {
    if (!this.tripTitle.trim()) return;
    this.tripSaving = true;
    this.tripMsg = '';
    try {
      const { error } = await this.tripService.updateActiveTrip({
        title: this.tripTitle.trim(),
        subtitle: this.tripSubtitle.trim(),
        start_date: this.tripStart,
        end_date: this.tripEnd,
        location: this.tripLocation.trim(),
        accommodation_url: this.tripAccommodationUrl.trim(),
        accommodation_info: this.tripAccommodationInfo.trim(),
        pinned_notes: this.tripPinnedNotes.trim(),
        invite_code: this.tripInviteCode.trim(),
        czk_rate: Number(this.tripCzkRate) || 25
      });
      this.tripMsg = error ? error.message : 'Trip-Einstellungen gespeichert.';
    } finally {
      this.tripSaving = false;
    }
  }

  async onCreateTrip(): Promise<void> {
    if (!this.newTripTitle.trim() || !this.newTripStart || !this.newTripEnd) return;
    this.newTripCreating = true;
    try {
      const { error } = await this.tripService.createTrip({
        title: this.newTripTitle,
        subtitle: this.newTripSubtitle,
        start_date: this.newTripStart,
        end_date: this.newTripEnd,
        location: this.newTripLocation,
        invite_code: this.newTripInviteCode
      });
      if (!error) {
        this.showNewTripForm = false;
        this.newTripTitle = '';
        this.newTripSubtitle = '';
        this.newTripStart = '';
        this.newTripEnd = '';
        this.newTripLocation = '';
        this.newTripInviteCode = '';
      }
    } finally {
      this.newTripCreating = false;
    }
  }

  async onToggleRole(profile: Profile): Promise<void> {
    this.adminMsg = '';
    this.adminError = '';
    const nextRole = profile.role === 'admin' ? 'member' : 'admin';
    const res = await this.adminService.toggleUserRole(profile.id, nextRole);
    if (res.error) {
      this.adminError = res.error;
    } else {
      this.adminMsg = `Rolle für ${profile.username} aktualisiert.`;
      await this.loadAllProfiles();
    }
  }

  startEditName(profile: Profile): void {
    if (this.editNameUserId === profile.id) {
      this.editNameUserId = null;
      this.editNameDraft = '';
      return;
    }
    this.editNameUserId = profile.id;
    this.editNameDraft = profile.username;
    this.resetPwUserId = null;
    this.resetPwDraft = '';
  }

  async onSaveUserName(profile: Profile): Promise<void> {
    const trimmed = this.editNameDraft.trim();
    if (!trimmed) {
      this.adminError = 'Der Name darf nicht leer sein.';
      return;
    }
    this.adminMsg = '';
    this.adminError = '';
    this.editNameSaving = true;
    try {
      const res = await this.adminService.updateUsername(profile.id, trimmed);
      if (res.error) {
        this.adminError = res.error;
      } else {
        this.adminMsg = `Name zu „${trimmed}“ geändert.`;
        this.editNameUserId = null;
        this.editNameDraft = '';
        await this.loadAllProfiles();
      }
    } finally {
      this.editNameSaving = false;
    }
  }

  async onResetUserPassword(profile: Profile): Promise<void> {
    this.adminMsg = '';
    this.adminError = '';
    const res = await this.adminService.resetUserPassword(profile.id, this.resetPwDraft);
    if (res.error) {
      this.adminError = res.error;
    } else {
      this.adminMsg = `Passwort für ${profile.username} geändert.`;
      this.resetPwUserId = null;
      this.resetPwDraft = '';
    }
  }

  async onDeleteUser(profile: Profile): Promise<void> {
    if (
      !window.confirm(
        `Account „${profile.username}“ (${profile.email}) wirklich dauerhaft löschen?`
      )
    ) {
      return;
    }
    this.adminMsg = '';
    this.adminError = '';
    const res = await this.adminService.deleteUser(profile.id);
    if (res.error) {
      this.adminError = res.error;
    } else {
      this.adminMsg = `Account ${profile.username} gelöscht.`;
      await this.loadAllProfiles();
    }
  }
}
