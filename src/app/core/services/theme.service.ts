import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type AppTheme = 'light' | 'dark';
const THEME_STORAGE_KEY = 'urlaubsplaner_theme';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  readonly theme$ = new BehaviorSubject<AppTheme>('light');

  constructor() {
    const saved =
      typeof localStorage !== 'undefined'
        ? (localStorage.getItem(THEME_STORAGE_KEY) as AppTheme | null)
        : null;
    const initial: AppTheme = saved === 'dark' ? 'dark' : 'light';
    this.applyTheme(initial);
  }

  toggle(): void {
    const next: AppTheme = this.theme$.value === 'dark' ? 'light' : 'dark';
    this.applyTheme(next);
  }

  private applyTheme(theme: AppTheme): void {
    this.theme$.next(theme);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    if (typeof document !== 'undefined') {
      if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', theme === 'dark' ? '#191917' : '#234236');
      }
    }
  }
}
