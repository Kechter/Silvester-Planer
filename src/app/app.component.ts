import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional } from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { Profile, Trip } from './core/models/planner.models';
import { AuthService } from './core/services/auth.service';
import { PlannerDataService } from './core/services/planner-data.service';
import { SupabaseClientService } from './core/services/supabase-client.service';
import { ThemeService } from './core/services/theme.service';
import { TripService } from './core/services/trip.service';
import { AvatarComponent } from './shared/ui/avatar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterModule, AvatarComponent],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit, OnDestroy {
  currentUser: Profile | null = null;
  activeTrip: Trip | null = null;
  isLoginPage = false;
  updateAvailable = false;
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  dataError: string | null = null;

  private authSub?: Subscription;
  private tripSub?: Subscription;
  private recoverySub?: Subscription;
  private routerSub?: Subscription;
  private swUpdateSub?: Subscription;
  private errorSub?: Subscription;
  private readonly onOnline = (): void => {
    this.isOnline = true;
  };
  private readonly onOffline = (): void => {
    this.isOnline = false;
  };

  constructor(
    public readonly authService: AuthService,
    public readonly supabaseClient: SupabaseClientService,
    public readonly themeService: ThemeService,
    public readonly tripService: TripService,
    private readonly plannerData: PlannerDataService,
    private readonly router: Router,
    @Optional() private readonly swUpdate?: SwUpdate
  ) {}

  ngOnInit(): void {
    void this.plannerData;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
      window.addEventListener('offline', this.onOffline);
    }

    this.errorSub = this.plannerData.error$.subscribe((msg) => {
      this.dataError = msg;
    });

    this.authSub = this.authService.currentUser$.subscribe((user) => {
      this.currentUser = user;
    });

    this.tripSub = this.tripService.activeTrip$.subscribe((trip) => {
      this.activeTrip = trip;
    });

    this.recoverySub = this.authService.isPasswordRecovery$
      .pipe(filter((isRecovery) => isRecovery))
      .subscribe(() => {
        void this.router.navigate(['/login']);
      });

    if (this.swUpdate?.isEnabled) {
      this.swUpdateSub = this.swUpdate.versionUpdates
        .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
        .subscribe(() => {
          this.updateAvailable = true;
        });
    }

    this.checkCurrentRoute(this.router.url);
    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.checkCurrentRoute(event.urlAfterRedirects || event.url);
      });
  }

  ngOnDestroy(): void {
    this.authSub?.unsubscribe();
    this.tripSub?.unsubscribe();
    this.recoverySub?.unsubscribe();
    this.routerSub?.unsubscribe();
    this.swUpdateSub?.unsubscribe();
    this.errorSub?.unsubscribe();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
    }
  }

  dismissDataError(): void {
    this.plannerData.clearError();
  }

  private checkCurrentRoute(url: string): void {
    this.isLoginPage = url.startsWith('/login');
  }

  reloadApp(): void {
    document.location.reload();
  }

  dismissUpdateBanner(): void {
    this.updateAvailable = false;
  }

  async onSignOut(): Promise<void> {
    await this.authService.signOut();
    await this.router.navigate(['/login']);
  }
}
