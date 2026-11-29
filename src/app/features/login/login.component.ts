import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Profile } from 'src/app/core/models/planner.models';
import { AuthService } from 'src/app/core/services/auth.service';
import { SupabaseClientService } from 'src/app/core/services/supabase-client.service';
import { AvatarComponent } from 'src/app/shared/ui/avatar.component';

export type AuthMode = 'login' | 'otp' | 'register' | 'forgot' | 'recovery';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AvatarComponent],
  templateUrl: './login.component.html'
})
export class LoginComponent implements OnInit, OnDestroy {
  authMode: AuthMode = 'login';

  loading = false;
  setupLoading = false;
  otpLoading = false;
  resetLoading = false;
  recoveryLoading = false;
  demoLoadingId: string | null = null;

  errorMessage = '';
  successMessage: string | null = null;

  otpSent = false;
  otpEmail = '';
  resetSent = false;
  resetEmail = '';

  demoProfiles: Profile[] = [];

  private recoverySub?: Subscription;
  private querySub?: Subscription;

  signInForm: FormGroup = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  setupForm: FormGroup = this.formBuilder.group({
    username: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    inviteCode: ['']
  });

  otpEmailForm: FormGroup = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]]
  });

  otpCodeForm: FormGroup = this.formBuilder.group({
    code: ['', [Validators.required]]
  });

  forgotForm: FormGroup = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]]
  });

  recoveryCodeForm: FormGroup = this.formBuilder.group({
    code: ['', [Validators.required]]
  });

  recoveryPasswordForm: FormGroup = this.formBuilder.group({
    newPassword: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', [Validators.required]]
  });

  constructor(
    public readonly supabaseClient: SupabaseClientService,
    private readonly authService: AuthService,
    private readonly formBuilder: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  async ngOnInit(): Promise<void> {
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      const invite = params.get('invite');
      if (invite) {
        this.authMode = 'register';
        this.setupForm.patchValue({ inviteCode: invite });
      }
    });

    this.recoverySub = this.authService.isPasswordRecovery$.subscribe((isRecovery) => {
      if (isRecovery) {
        this.authMode = 'recovery';
        this.clearMessages();
      }
    });

    if (!this.authService.isPasswordRecovery$.value) {
      const isAuth = await this.authService.isAuthenticated();
      if (isAuth && !this.authService.isPasswordRecovery$.value) {
        await this.router.navigate(['/plan']);
        return;
      }
    }

    if (this.supabaseClient.isDemoMode) {
      this.demoProfiles = [...this.supabaseClient.getDemoState().profiles];
    }
  }

  ngOnDestroy(): void {
    this.recoverySub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = null;
  }

  setAuthMode(mode: AuthMode): void {
    this.authMode = mode;
    this.clearMessages();
    if (mode !== 'otp') this.otpSent = false;
    if (mode !== 'forgot') this.resetSent = false;
  }

  openForgotPassword(): void {
    const email = (this.signInForm.value.email as string | undefined)?.trim() || '';
    this.setAuthMode('forgot');
    if (email) {
      this.forgotForm.patchValue({ email });
    }
  }

  async onSubmit(): Promise<void> {
    if (this.signInForm.invalid) {
      this.errorMessage = 'Bitte gib deine E-Mail-Adresse und dein Passwort ein.';
      return;
    }

    this.clearMessages();
    this.loading = true;
    try {
      const email = (this.signInForm.value.email || '').trim();
      const password = this.signInForm.value.password || '';
      const { error } = await this.authService.signIn(email, password);
      if (error) throw error;
      await this.router.navigate(['/plan']);
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.loading = false;
    }
  }

  async onSendMagicLinkOrOtp(): Promise<void> {
    if (this.supabaseClient.isDemoMode) return;
    if (this.otpEmailForm.invalid) {
      this.errorMessage = 'Bitte gib eine gültige E-Mail-Adresse ein.';
      return;
    }

    this.clearMessages();
    this.otpLoading = true;
    try {
      const email = (this.otpEmailForm.value.email || '').trim();
      const { error } = await this.authService.sendMagicLinkOrOtp(email);
      if (error) throw error;
      this.otpEmail = email;
      this.otpSent = true;
      this.otpCodeForm.reset();
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.otpLoading = false;
    }
  }

  async onVerifyEmailOtp(): Promise<void> {
    if (this.supabaseClient.isDemoMode) return;
    const cleanCode = String(this.otpCodeForm.value.code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      this.errorMessage = 'Bitte gib den 6-stelligen Code aus deiner E-Mail ein.';
      return;
    }

    this.clearMessages();
    this.otpLoading = true;
    try {
      const { error } = await this.authService.verifyEmailOtp(this.otpEmail, cleanCode);
      if (error) throw error;
      await this.router.navigate(['/plan']);
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.otpLoading = false;
    }
  }

  resetOtpStep(): void {
    this.otpSent = false;
    this.otpCodeForm.reset();
    this.clearMessages();
  }

  async onRequestPasswordReset(): Promise<void> {
    if (this.supabaseClient.isDemoMode) return;
    if (this.forgotForm.invalid) {
      this.errorMessage = 'Bitte gib eine gültige E-Mail-Adresse ein.';
      return;
    }

    this.clearMessages();
    this.resetLoading = true;
    try {
      const email = (this.forgotForm.value.email || '').trim();
      const { error } = await this.authService.requestPasswordReset(email);
      if (error) throw error;
      this.resetEmail = email;
      this.resetSent = true;
      this.recoveryCodeForm.reset();
      this.successMessage = `Reset-Link & Code wurden an ${email} gesendet.`;
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.resetLoading = false;
    }
  }

  async onVerifyRecoveryOtp(): Promise<void> {
    if (this.supabaseClient.isDemoMode) return;
    const cleanCode = String(this.recoveryCodeForm.value.code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      this.errorMessage = 'Bitte gib den 6-stelligen Recovery-Code ein.';
      return;
    }

    this.clearMessages();
    this.resetLoading = true;
    try {
      const { error } = await this.authService.verifyRecoveryOtp(this.resetEmail, cleanCode);
      if (error) throw error;
      this.authMode = 'recovery';
      this.recoveryPasswordForm.reset();
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.resetLoading = false;
    }
  }

  resetForgotStep(): void {
    this.resetSent = false;
    this.recoveryCodeForm.reset();
    this.clearMessages();
  }

  async onChangePasswordSubmit(): Promise<void> {
    const newPassword = String(this.recoveryPasswordForm.value.newPassword || '');
    const confirmPassword = String(this.recoveryPasswordForm.value.confirmPassword || '');
    if (newPassword.length < 6) {
      this.errorMessage = 'Das neue Passwort muss mindestens 6 Zeichen lang sein.';
      return;
    }
    if (newPassword !== confirmPassword) {
      this.errorMessage = 'Die beiden Passwörter stimmen nicht überein.';
      return;
    }

    this.clearMessages();
    this.recoveryLoading = true;
    try {
      const { error } = await this.authService.changePassword(newPassword);
      if (error) throw error;
      this.authService.clearPasswordRecovery();
      await this.router.navigate(['/plan']);
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.recoveryLoading = false;
    }
  }

  onSkipRecovery(): void {
    this.authService.clearPasswordRecovery();
    this.setAuthMode('login');
  }

  async onSetupSubmit(): Promise<void> {
    if (this.setupForm.invalid) {
      this.errorMessage = 'Bitte Name, gültige E-Mail und Passwort (min. 6 Zeichen) eingeben.';
      return;
    }

    this.clearMessages();
    this.setupLoading = true;
    try {
      const username = (this.setupForm.value.username || '').trim();
      const email = (this.setupForm.value.email || '').trim();
      const password = this.setupForm.value.password || '';
      const inviteCode = (this.setupForm.value.inviteCode || '').trim();

      const { data, error } = await this.authService.signUp(email, password, username, inviteCode);
      if (error) throw error;

      if (data?.session) {
        await this.router.navigate(['/plan']);
        return;
      }

      this.setAuthMode('login');
      this.successMessage = 'Konto angelegt. Du kannst dich jetzt anmelden.';
      this.signInForm.patchValue({ email });
    } catch (err: any) {
      this.errorMessage = this.authService.translateAuthError(err);
    } finally {
      this.setupLoading = false;
    }
  }

  async onDemoLogin(profile: Profile): Promise<void> {
    this.clearMessages();
    this.demoLoadingId = profile.id;
    try {
      await this.authService.demoSignIn(profile.id);
      await this.router.navigate(['/plan']);
    } catch (err: any) {
      this.errorMessage = err?.message || 'Schnell-Login fehlgeschlagen.';
    } finally {
      this.demoLoadingId = null;
    }
  }
}
