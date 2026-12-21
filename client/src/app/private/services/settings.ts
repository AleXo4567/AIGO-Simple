import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Auth } from '../../core/services/auth';

@Injectable()
export class SettingsService {
  private user = inject(Auth).user;
  private key = 'aigo_settings:' + this.user.username;
  defaults = {
    displayName: this.user.name,
    defaultModel: 'cloud',
    sendOnEnter: true,
    autoScroll: true,
    showSources: true
  };
  settings = signal<typeof this.defaults>({
    ...this.defaults, ...JSON.parse(localStorage.getItem(this.key) || '{}')
  });

  // Чат и настройки используют один список из конфигурации сервера.
  extraModels = signal<{ id: string; name: string }[]>([]);

  constructor() {
    inject(HttpClient).get<{ extra: { id: string; name: string }[] }>('/v1/models').subscribe({
      next: result => this.extraModels.set(result.extra ?? []),
      error: () => this.extraModels.set([])
    });
  }

  save(value: typeof this.defaults) {
    localStorage.setItem(this.key, JSON.stringify(value));
    this.settings.set(value);
  }
}
