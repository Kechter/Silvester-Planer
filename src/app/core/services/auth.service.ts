import { Injectable } from '@angular/core';
import { AuthSession } from '@supabase/supabase-js';
import { BehaviorSubject } from 'rxjs';
import { Profile } from '../models/planner.models';
import { compressImage } from '../utils/image.utils';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  readonly currentUser$ = new BehaviorSubject<Profile | null>(null);
  readonly isPasswordRecovery$ = new BehaviorSubject<boolean>(false);

  private _session: AuthSession | null = null;

  constructor(private readonly supabaseClient: SupabaseClientService) {
    if (!this.supabaseClient.isDemoMode && this.supabaseClient.client) {
      this.supabaseClient.client.auth.onAuthStateChange((event, session) => {
        this._session = session;
        if (event === 'PASSWORD_RECOVERY') {
          this.isPasswordRecovery$.next(true);
          if (session?.user) {
            void this.getCurrentProfile();
          }
          return;
        }
        if (event === 'SIGNED_OUT') {
          this.isPasswordRecovery$.next(false);
          this.currentUser$.next(null);
          return;
        }
        if (session?.user) {
          void this.getCurrentProfile();
        } else {
          this.currentUser$.next(null);
        }
      });
    }

    void this.initSession();
  }

  get isDemoMode(): boolean {
    return this.supabaseClient.isDemoMode;
  }

  async initSession(): Promise<Profile | null> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const current = state.currentUserId
        ? state.profiles.find((p) => p.id === state.currentUserId) || null
        : null;
      this.currentUser$.next(current);
      return current;
    }

    try {
      const { data, error } = await this.supabaseClient.client!.auth.getSession();
      if (error || !data.session?.user) {
        this._session = null;
        this.currentUser$.next(null);
        return null;
      }
      this._session = data.session;
      return await this.getCurrentProfile();
    } catch {
      this.currentUser$.next(null);
      return null;
    }
  }

  async isAuthenticated(): Promise<boolean> {
    if (this.supabaseClient.isDemoMode) {
      return this.currentUser$.value !== null;
    }
    if (this.currentUser$.value) {
      return true;
    }
    const { data } = await this.supabaseClient.client!.auth.getSession();
    if (!data.session?.user) {
      return false;
    }
    await this.getCurrentProfile();
    return true;
  }

  async getCurrentProfile(): Promise<Profile | null> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const profile = state.currentUserId
        ? state.profiles.find((p) => p.id === state.currentUserId) || null
        : null;
      this.currentUser$.next(profile);
      return profile;
    }

    const {
      data: { user }
    } = await this.supabaseClient.client!.auth.getUser();
    if (!user) {
      this.currentUser$.next(null);
      return null;
    }

    const { data, error } = await this.supabaseClient.client!
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error || !data) {
      const fallback: Profile = {
        id: user.id,
        email: user.email || '',
        username:
          (user.user_metadata?.['username'] as string) ||
          (user.email ? user.email.split('@')[0] : 'Benutzer'),
        role: 'member',
        avatar_color: '#234236',
        updated_at: new Date().toISOString()
      };
      this.currentUser$.next(fallback);
      return fallback;
    }

    const profile = data as Profile;
    this.currentUser$.next(profile);
    return profile;
  }

  async updateOwnProfile(updates: { username?: string; avatar_color?: string; avatar_url?: string }): Promise<{ error: any }> {
    const current = this.currentUser$.value;
    if (!current) {
      return { error: new Error('Nicht angemeldet.') };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const idx = state.profiles.findIndex((p) => p.id === current.id);
      if (idx >= 0) {
        state.profiles[idx] = {
          ...state.profiles[idx],
          ...updates,
          updated_at: new Date().toISOString()
        };
        this.supabaseClient.saveDemoState(state);
        this.currentUser$.next(state.profiles[idx]);
      }
      return { error: null };
    }

    const { data, error } = await this.supabaseClient.client!
      .from('profiles')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', current.id)
      .select()
      .single();

    if (!error && data) {
      this.currentUser$.next(data as Profile);
    }
    return { error };
  }

  async uploadAvatar(file: File): Promise<{ error: any }> {
    const current = this.currentUser$.value;
    if (!current) {
      return { error: new Error('Nicht angemeldet.') };
    }

    try {
      const { blob, dataUrl } = await compressImage(file, { maxSize: 256, squareCrop: true, quality: 0.85 });

      if (this.supabaseClient.isDemoMode) {
        return await this.updateOwnProfile({ avatar_url: dataUrl });
      }

      const path = `avatars/${current.id}/avatar.jpg`;
      const { error: uploadErr } = await this.supabaseClient.client!.storage
        .from('trip-media')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadErr) {
        return { error: uploadErr };
      }

      const { data: pub } = this.supabaseClient.client!.storage
        .from('trip-media')
        .getPublicUrl(path);

      const urlWithBust = `${pub.publicUrl}?t=${Date.now()}`;
      return await this.updateOwnProfile({ avatar_url: urlWithBust });
    } catch (err) {
      return { error: err };
    }
  }

  async removeAvatar(): Promise<{ error: any }> {
    return await this.updateOwnProfile({ avatar_url: '' });
  }

  async signIn(email: string, password: string): Promise<{ data: any; error: any }> {
    const cleanEmail = email.trim();
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const profile = state.profiles.find(
        (p) => p.email.toLowerCase() === cleanEmail.toLowerCase()
      );
      if (!profile) {
        return {
          data: null,
          error: new Error('Kein Benutzer mit dieser E-Mail-Adresse gefunden.')
        };
      }
      const userPw = state.passwords[profile.id] || 'silvester26';
      if (password !== userPw && password !== 'silvester26') {
        return {
          data: null,
          error: new Error('Ungültiges Passwort. (Demo-Passwort: silvester26)')
        };
      }
      state.currentUserId = profile.id;
      this.supabaseClient.saveDemoState(state);
      this.currentUser$.next(profile);
      return { data: { user: profile, session: { user: profile } }, error: null };
    }

    const res = await this.supabaseClient.client!.auth.signInWithPassword({
      email: cleanEmail,
      password
    });
    if (!res.error && res.data.user) {
      this._session = res.data.session;
      await this.getCurrentProfile();
    }
    return res;
  }

  async demoSignIn(profileId: string): Promise<Profile | null> {
    if (!this.supabaseClient.isDemoMode) {
      throw new Error('demoSignIn ist nur im Demo-Modus verfügbar.');
    }
    const state = this.supabaseClient.getDemoState();
    const profile = state.profiles.find((p) => p.id === profileId) || null;
    if (profile) {
      state.currentUserId = profile.id;
      this.supabaseClient.saveDemoState(state);
      this.currentUser$.next(profile);
    }
    return profile;
  }

  async validateInviteCode(code: string): Promise<boolean> {
    const clean = code.trim().toLowerCase();
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const requiresCode = state.trips.some((t) => t.invite_code.trim() !== '');
      if (!requiresCode || state.profiles.length === 0) {
        return true;
      }
      return state.trips.some((t) => t.invite_code.trim().toLowerCase() === clean);
    }

    const { data, error } = await this.supabaseClient.client!.rpc('validate_invite_code', {
      p_code: clean
    });
    if (error) {
      return false;
    }
    return Boolean(data);
  }

  async signUp(
    email: string,
    password: string,
    username?: string,
    inviteCode?: string
  ): Promise<{ data: any; error: any }> {
    const cleanEmail = email.trim();
    const displayName = username?.trim() || cleanEmail.split('@')[0] || 'Mitglied';
    const cleanCode = (inviteCode || '').trim();

    const codeValid = await this.validateInviteCode(cleanCode);
    if (!codeValid) {
      return {
        data: null,
        error: new Error('Der Einladungscode ist ungültig oder fehlt.')
      };
    }

    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      const exists = state.profiles.some(
        (p) => p.email.toLowerCase() === cleanEmail.toLowerCase()
      );
      if (exists) {
        return {
          data: null,
          error: new Error('Ein Konto mit dieser E-Mail-Adresse existiert bereits.')
        };
      }
      const role = state.profiles.length === 0 ? 'admin' : 'member';
      const newProfile: Profile = {
        id: 'demo-user-' + Date.now(),
        email: cleanEmail,
        username: displayName,
        role,
        avatar_color: '#234236',
        updated_at: new Date().toISOString()
      };
      state.profiles.push(newProfile);
      state.passwords[newProfile.id] = password;
      state.currentUserId = newProfile.id;

      const matchedTrip =
        state.trips.find(
          (t) => cleanCode && t.invite_code.trim().toLowerCase() === cleanCode.toLowerCase()
        ) || state.trips[0];

      if (matchedTrip) {
        state.tripMembers.push({
          id: 'tm-' + Date.now(),
          trip_id: matchedTrip.id,
          user_id: newProfile.id,
          role,
          joined_at: new Date().toISOString()
        });
        state.activeTripId = matchedTrip.id;
      }

      this.supabaseClient.saveDemoState(state);
      this.currentUser$.next(newProfile);
      return { data: { user: newProfile, session: { user: newProfile } }, error: null };
    }

    const res = await this.supabaseClient.client!.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          username: displayName,
          invite_code: cleanCode
        }
      }
    });
    if (!res.error && res.data.session) {
      this._session = res.data.session;
      await this.getCurrentProfile();
    }
    return res;
  }

  async signOut(): Promise<{ error: any }> {
    if (this.supabaseClient.isDemoMode) {
      const state = this.supabaseClient.getDemoState();
      state.currentUserId = null;
      this.supabaseClient.saveDemoState(state);
      this.currentUser$.next(null);
      this.isPasswordRecovery$.next(false);
      return { error: null };
    }
    this.currentUser$.next(null);
    this.isPasswordRecovery$.next(false);
    this._session = null;
    return this.supabaseClient.client!.auth.signOut();
  }

  async changePassword(newPassword: string): Promise<{ data?: any; error: any }> {
    if (this.supabaseClient.isDemoMode) {
      const current = this.currentUser$.value;
      if (!current) {
        return { error: new Error('Nicht angemeldet.') };
      }
      const state = this.supabaseClient.getDemoState();
      state.passwords[current.id] = newPassword;
      this.supabaseClient.saveDemoState(state);
      return { data: { user: current }, error: null };
    }
    const res = await this.supabaseClient.client!.auth.updateUser({ password: newPassword });
    if (!res.error) {
      this.isPasswordRecovery$.next(false);
    }
    return res;
  }

  async sendMagicLinkOrOtp(email: string): Promise<{ error: any }> {
    if (this.supabaseClient.isDemoMode) {
      return {
        error: new Error('E-Mail-Code & Magic Link stehen nur mit aktiver Supabase-Verbindung zur Verfügung.')
      };
    }

    const { error } = await this.supabaseClient.client!.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
        emailRedirectTo: this.supabaseClient.getAppBaseUrl()
      }
    });
    return { error };
  }

  async verifyEmailOtp(email: string, token: string): Promise<{ data: any; error: any }> {
    if (this.supabaseClient.isDemoMode) {
      return {
        data: null,
        error: new Error('E-Mail-Code-Verifizierung steht nur mit Supabase zur Verfügung.')
      };
    }

    const res = await this.supabaseClient.client!.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'email'
    });
    if (!res.error && res.data.session) {
      this._session = res.data.session;
      await this.getCurrentProfile();
    }
    return res;
  }

  async requestPasswordReset(email: string): Promise<{ error: any }> {
    if (this.supabaseClient.isDemoMode) {
      return {
        error: new Error('Passwort-Reset per E-Mail steht nur mit Supabase zur Verfügung.')
      };
    }

    const { error } = await this.supabaseClient.client!.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: this.supabaseClient.getAppBaseUrl() }
    );
    return { error };
  }

  async verifyRecoveryOtp(email: string, token: string): Promise<{ data: any; error: any }> {
    if (this.supabaseClient.isDemoMode) {
      return {
        data: null,
        error: new Error('Recovery-Code-Verifizierung steht nur mit Supabase zur Verfügung.')
      };
    }

    const res = await this.supabaseClient.client!.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'recovery'
    });
    if (!res.error && res.data.session) {
      this._session = res.data.session;
      this.isPasswordRecovery$.next(true);
      await this.getCurrentProfile();
    }
    return res;
  }

  clearPasswordRecovery(): void {
    this.isPasswordRecovery$.next(false);
  }

  translateAuthError(err: any): string {
    const rawMsg =
      typeof err === 'string'
        ? err
        : (err?.message as string | undefined) ||
          (err?.error_description as string | undefined) ||
          '';
    const msg = rawMsg.toLowerCase();

    if (!msg) {
      return 'Bei der Anmeldung ist ein unbekannter Fehler aufgetreten.';
    }
    if (msg.includes('invalid login credentials')) {
      return 'E-Mail-Adresse oder Passwort ist leider nicht korrekt.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Deine E-Mail-Adresse wurde noch nicht bestätigt.';
    }
    if (msg.includes('user already registered')) {
      return 'Ein Konto mit dieser E-Mail-Adresse existiert bereits.';
    }
    if (msg.includes('signups not allowed for otp')) {
      return 'Für diese E-Mail existiert noch kein Konto. Bitte registriere dich zuerst.';
    }
    if (msg.includes('token has expired') || msg.includes('otp_expired') || msg.includes('invalid token')) {
      return 'Der eingegebene Code ist ungültig oder abgelaufen.';
    }
    if (msg.includes('password should be at least')) {
      return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
    }
    if (msg.includes('for security purposes, you can only request this after')) {
      return 'Bitte warte kurz, bevor du erneut eine E-Mail anforderst.';
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
      return 'Zu viele Anfragen in kurzer Zeit. Bitte versuche es gleich erneut.';
    }
    if (msg.includes('unable to validate email address') || msg.includes('invalid email')) {
      return 'Bitte gib eine gültige E-Mail-Adresse ein.';
    }
    return rawMsg;
  }
}
