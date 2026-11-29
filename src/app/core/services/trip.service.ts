import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Profile, Trip, TripMember } from '../models/planner.models';
import { compressImage } from '../utils/image.utils';
import { AuthService } from './auth.service';
import { SupabaseClientService } from './supabase-client.service';

const ACTIVE_TRIP_STORAGE_KEY = 'urlaubsplaner_active_trip_id';

@Injectable({
  providedIn: 'root'
})
export class TripService {
  readonly trips$ = new BehaviorSubject<Trip[]>([]);
  readonly activeTrip$ = new BehaviorSubject<Trip | null>(null);
  readonly members$ = new BehaviorSubject<Profile[]>([]);
  readonly tripMemberships$ = new BehaviorSubject<TripMember[]>([]);

  private loadedForUserId: string | null = null;

  constructor(
    private readonly supabaseClient: SupabaseClientService,
    private readonly authService: AuthService
  ) {
    this.authService.currentUser$.subscribe((user) => {
      if (!user) {
        this.loadedForUserId = null;
        this.trips$.next([]);
        this.activeTrip$.next(null);
        this.members$.next([]);
        this.tripMemberships$.next([]);
        return;
      }
      if (this.loadedForUserId !== user.id) {
        this.loadedForUserId = user.id;
        void this.loadTrips();
      } else if (this.members$.value.length > 0) {
        this.members$.next(
          this.members$.value.map((m) => (m.id === user.id ? user : m))
        );
      }
    });
  }

  get activeTrip(): Trip | null {
    return this.activeTrip$.value;
  }

  isCurrentUserTripAdmin(): boolean {
    const user = this.authService.currentUser$.value;
    const trip = this.activeTrip$.value;
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (!trip) return false;
    return this.tripMemberships$.value.some(
      (tm) => tm.trip_id === trip.id && tm.user_id === user.id && tm.role === 'admin'
    );
  }

  async loadTrips(): Promise<void> {
    const user = this.authService.currentUser$.value;
    if (!user) return;

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const userTripIds = new Set(
        state.tripMembers.filter((tm) => tm.user_id === user.id).map((tm) => tm.trip_id)
      );
      const userTrips =
        user.role === 'admin'
          ? [...state.trips]
          : state.trips.filter((t) => userTripIds.has(t.id));

      this.trips$.next(userTrips);

      const savedId =
        typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_TRIP_STORAGE_KEY) : null;
      const chosen =
        userTrips.find((t) => t.id === savedId) ||
        userTrips.find((t) => t.id === state.activeTripId) ||
        userTrips[0] ||
        null;

      this.activeTrip$.next(chosen);
      await this.loadMembersForTrip(chosen?.id ?? null);
      return;
    }

    const { data, error } = await this.supabaseClient.client!
      .from('trips')
      .select('*')
      .order('start_date', { ascending: true });

    if (error) {
      console.error('Fehler beim Laden der Trips:', error);
      return;
    }

    const trips = (data || []) as Trip[];
    this.trips$.next(trips);

    const savedId =
      typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_TRIP_STORAGE_KEY) : null;
    const currentId = this.activeTrip$.value?.id;
    const chosen =
      trips.find((t) => t.id === currentId) ||
      trips.find((t) => t.id === savedId) ||
      trips[0] ||
      null;

    this.activeTrip$.next(chosen);
    await this.loadMembersForTrip(chosen?.id ?? null);
  }

  async selectTrip(tripId: string): Promise<void> {
    const trip = this.trips$.value.find((t) => t.id === tripId) || null;
    if (!trip) return;

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, trip.id);
    }
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.activeTripId = trip.id;
      this.supabaseClient.saveDemoState(state);
    }
    this.activeTrip$.next(trip);
    await this.loadMembersForTrip(trip.id);
  }

  async loadMembersForTrip(tripId: string | null): Promise<void> {
    if (!tripId) {
      this.members$.next([]);
      this.tripMemberships$.next([]);
      return;
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const memberships = state.tripMembers.filter((tm) => tm.trip_id === tripId);
      const memberIds = new Set(memberships.map((m) => m.user_id));
      const members = state.profiles.filter((p) => memberIds.has(p.id));
      this.tripMemberships$.next(memberships);
      this.members$.next(members);
      return;
    }

    const { data: tmData, error: tmErr } = await this.supabaseClient.client!
      .from('trip_members')
      .select('id, trip_id, user_id, role, joined_at')
      .eq('trip_id', tripId);

    if (tmErr) {
      console.error('Fehler beim Laden der Trip-Mitglieder:', tmErr);
      return;
    }

    const memberships = (tmData || []) as TripMember[];
    this.tripMemberships$.next(memberships);

    const userIds = memberships.map((m) => m.user_id);
    if (userIds.length === 0) {
      this.members$.next([]);
      return;
    }

    const { data: profData, error: profErr } = await this.supabaseClient.client!
      .from('profiles')
      .select('*')
      .in('id', userIds)
      .order('username', { ascending: true });

    if (!profErr && profData) {
      this.members$.next(profData as Profile[]);
    }
  }

  async updateActiveTrip(
    updates: Partial<
      Pick<
        Trip,
        | 'title'
        | 'subtitle'
        | 'start_date'
        | 'end_date'
        | 'location'
        | 'accommodation_url'
        | 'accommodation_info'
        | 'cover_image_url'
        | 'pinned_notes'
        | 'invite_code'
        | 'czk_rate'
      >
    >
  ): Promise<{ error: any }> {
    const trip = this.activeTrip$.value;
    if (!trip) {
      return { error: new Error('Kein aktiver Trip ausgewählt.') };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.trips.findIndex((t) => t.id === trip.id);
      if (idx >= 0) {
        state.trips[idx] = { ...state.trips[idx], ...updates };
        this.supabaseClient.saveDemoState(state);
        this.trips$.next([...state.trips]);
        this.activeTrip$.next(state.trips[idx]);
      }
      return { error: null };
    }

    const { data, error } = await this.supabaseClient.client!
      .from('trips')
      .update(updates)
      .eq('id', trip.id)
      .select()
      .single();

    if (!error && data) {
      const updated = data as Trip;
      this.activeTrip$.next(updated);
      this.trips$.next(this.trips$.value.map((t) => (t.id === updated.id ? updated : t)));
    }
    return { error };
  }

  async uploadTripCover(file: File): Promise<{ error: any }> {
    const trip = this.activeTrip$.value;
    if (!trip) {
      return { error: new Error('Kein aktiver Trip ausgewählt.') };
    }

    try {
      const { blob, dataUrl } = await compressImage(file, { maxSize: 1400, squareCrop: false, quality: 0.82 });

      if (this.supabaseClient.isDemoMode) {
        return await this.updateActiveTrip({ cover_image_url: dataUrl });
      }

      const path = `trips/${trip.id}/cover.jpg`;
      const { error: uploadErr } = await this.supabaseClient.client!.storage
        .from('trip-media')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadErr) {
        return { error: uploadErr };
      }

      const { data: pub } = this.supabaseClient.client!.storage
        .from('trip-media')
        .getPublicUrl(path);

      return await this.updateActiveTrip({ cover_image_url: `${pub.publicUrl}?t=${Date.now()}` });
    } catch (err) {
      return { error: err };
    }
  }

  async createTrip(input: {
    title: string;
    subtitle: string;
    start_date: string;
    end_date: string;
    location: string;
    invite_code: string;
  }): Promise<{ tripId?: string; error: any }> {
    const user = this.authService.currentUser$.value;
    if (!user) {
      return { error: new Error('Nicht angemeldet.') };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const newTrip: Trip = {
        id: 'trip-' + Date.now(),
        title: input.title.trim(),
        subtitle: input.subtitle.trim(),
        start_date: input.start_date,
        end_date: input.end_date,
        location: input.location.trim(),
        accommodation_url: '',
        pinned_notes: '',
        invite_code: input.invite_code.trim(),
        czk_rate: 25.0,
        created_by: user.id,
        created_at: new Date().toISOString()
      };
      state.trips.push(newTrip);
      state.tripMembers.push({
        id: 'tm-' + Date.now(),
        trip_id: newTrip.id,
        user_id: user.id,
        role: 'admin',
        joined_at: new Date().toISOString()
      });
      state.activeTripId = newTrip.id;
      this.supabaseClient.saveDemoState(state);
      await this.loadTrips();
      await this.selectTrip(newTrip.id);
      return { tripId: newTrip.id, error: null };
    }

    const { data, error } = await this.supabaseClient.client!.rpc('create_trip', {
      p_title: input.title.trim(),
      p_subtitle: input.subtitle.trim(),
      p_start_date: input.start_date,
      p_end_date: input.end_date,
      p_location: input.location.trim(),
      p_invite_code: input.invite_code.trim()
    });

    if (error) {
      return { error };
    }

    const newTripId = data as string;
    await this.loadTrips();
    await this.selectTrip(newTripId);
    return { tripId: newTripId, error: null };
  }

  async joinTripByCode(code: string): Promise<{ error: any }> {
    const user = this.authService.currentUser$.value;
    if (!user) {
      return { error: new Error('Nicht angemeldet.') };
    }
    const clean = code.trim().toLowerCase();
    if (!clean) {
      return { error: new Error('Bitte gib einen Einladungscode ein.') };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const trip = state.trips.find((t) => t.invite_code.trim().toLowerCase() === clean);
      if (!trip) {
        return { error: new Error('Kein Trip mit diesem Einladungscode gefunden.') };
      }
      const already = state.tripMembers.some(
        (tm) => tm.trip_id === trip.id && tm.user_id === user.id
      );
      if (!already) {
        state.tripMembers.push({
          id: 'tm-' + Date.now(),
          trip_id: trip.id,
          user_id: user.id,
          role: 'member',
          joined_at: new Date().toISOString()
        });
        this.supabaseClient.saveDemoState(state);
      }
      await this.loadTrips();
      await this.selectTrip(trip.id);
      return { error: null };
    }

    const { data, error } = await this.supabaseClient.client!.rpc('join_trip_by_code', {
      p_code: clean
    });
    if (error) {
      return { error };
    }
    await this.loadTrips();
    if (data) {
      await this.selectTrip(data as string);
    }
    return { error: null };
  }

  getInviteLink(trip: Trip | null = this.activeTrip$.value): string {
    const base = this.supabaseClient.getAppBaseUrl().replace(/\/$/, '');
    const code = trip?.invite_code?.trim();
    if (code) {
      return `${base}/#/login?invite=${encodeURIComponent(code)}`;
    }
    return `${base}/#/login`;
  }

  getWhatsAppInviteUrl(trip: Trip | null = this.activeTrip$.value): string {
    const link = this.getInviteLink(trip);
    const title = trip?.title || 'unseren Trip';
    const codePart = trip?.invite_code?.trim() ? ` (Code: ${trip.invite_code.trim()})` : '';
    const text = `Hey! Hier ist der Link für unseren Planer zu "${title}"${codePart}: ${link}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  getMemberName(userId: string | null | undefined, fallbackLabel = ''): string {
    if (userId) {
      const found = this.members$.value.find((m) => m.id === userId);
      if (found) return found.username;
    }
    return fallbackLabel || 'Offen';
  }
}
