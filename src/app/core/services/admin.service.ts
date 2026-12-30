import { Injectable } from '@angular/core';
import { Profile, UserRole } from '../models/planner.models';
import { AuthService } from './auth.service';
import { SupabaseClientService } from './supabase-client.service';
import { TripService } from './trip.service';

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  constructor(
    private readonly supabaseClient: SupabaseClientService,
    private readonly authService: AuthService,
    private readonly tripService: TripService
  ) {}

  async getAllProfiles(): Promise<Profile[]> {
    if (this.supabaseClient.isDemoMode) {
      return [...this.supabaseClient.getDemoState().profiles];
    }
    const { data, error } = await this.supabaseClient.client!
      .from('profiles')
      .select('*')
      .order('username', { ascending: true });
    if (error || !data) return [];
    return data as Profile[];
  }

  async resetUserPassword(targetUserId: string, newPassword: string): Promise<{ error?: string }> {
    if (newPassword.length < 6) {
      return { error: 'Das Passwort muss mindestens 6 Zeichen lang sein.' };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.passwords[targetUserId] = newPassword;
      this.supabaseClient.saveDemoState(state);
      return {};
    }

    const { data, error } = await this.supabaseClient.client!.functions.invoke(
      'admin-user-actions',
      {
        body: { action: 'reset-password', targetUserId, newPassword }
      }
    );
    if (error || data?.error) {
      return { error: data?.error || error?.message || 'Aktion fehlgeschlagen.' };
    }
    return {};
  }

  async updateUsername(targetUserId: string, username: string): Promise<{ error?: string }> {
    const trimmed = username.trim();
    if (!trimmed) {
      return { error: 'Der Name darf nicht leer sein.' };
    }

    const updatedAt = new Date().toISOString();

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.profiles.findIndex((p) => p.id === targetUserId);
      if (idx < 0) {
        return { error: 'Nutzer nicht gefunden.' };
      }
      const updatedProfile: Profile = {
        ...state.profiles[idx],
        username: trimmed,
        updated_at: updatedAt
      };
      state.profiles[idx] = updatedProfile;
      this.supabaseClient.saveDemoState(state);
      if (targetUserId === this.authService.currentUser$.value?.id) {
        this.authService.currentUser$.next(updatedProfile);
      }
      await this.tripService.loadTrips();
      return {};
    }

    const { error } = await this.supabaseClient.client!
      .from('profiles')
      .update({ username: trimmed, updated_at: updatedAt })
      .eq('id', targetUserId);

    if (error) {
      return { error: error.message };
    }

    await this.tripService.loadMembersForTrip(this.tripService.activeTrip?.id ?? null);
    const current = this.authService.currentUser$.value;
    if (current && targetUserId === current.id) {
      this.authService.currentUser$.next({
        ...current,
        username: trimmed,
        updated_at: updatedAt
      });
    }
    return {};
  }

  async toggleUserRole(targetUserId: string, nextRole: UserRole): Promise<{ error?: string }> {
    const current = this.authService.currentUser$.value;
    if (targetUserId === current?.id && nextRole !== 'admin') {
      return { error: 'Du kannst dir nicht selbst die Admin-Rechte entziehen.' };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.profiles.findIndex((p) => p.id === targetUserId);
      if (idx >= 0) {
        state.profiles[idx] = { ...state.profiles[idx], role: nextRole };
        state.tripMembers = state.tripMembers.map((tm) =>
          tm.user_id === targetUserId ? { ...tm, role: nextRole } : tm
        );
        this.supabaseClient.saveDemoState(state);
        await this.tripService.loadTrips();
      }
      return {};
    }

    const { data, error } = await this.supabaseClient.client!.functions.invoke(
      'admin-user-actions',
      {
        body: { action: 'toggle-role', targetUserId, role: nextRole }
      }
    );
    if (error || data?.error) {
      return { error: data?.error || error?.message || 'Aktion fehlgeschlagen.' };
    }
    await this.tripService.loadMembersForTrip(this.tripService.activeTrip?.id ?? null);
    return {};
  }

  async deleteUser(targetUserId: string): Promise<{ error?: string }> {
    const current = this.authService.currentUser$.value;
    if (targetUserId === current?.id) {
      return { error: 'Du kannst deinen eigenen Account hier nicht löschen.' };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.profiles = state.profiles.filter((p) => p.id !== targetUserId);
      state.tripMembers = state.tripMembers.filter((tm) => tm.user_id !== targetUserId);
      delete state.passwords[targetUserId];
      this.supabaseClient.saveDemoState(state);
      await this.tripService.loadTrips();
      return {};
    }

    const { data, error } = await this.supabaseClient.client!.functions.invoke(
      'admin-user-actions',
      {
        body: { action: 'delete-user', targetUserId }
      }
    );
    if (error || data?.error) {
      return { error: data?.error || error?.message || 'Aktion fehlgeschlagen.' };
    }
    await this.tripService.loadMembersForTrip(this.tripService.activeTrip?.id ?? null);
    return {};
  }
}
