import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

interface User { username: string; name: string }

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);
  private router = inject(Router);
  private api = '/v1/auth';
  user!: User;

  checkEmail(email: string) {
    return this.http.get<{ available: boolean }>(this.api + '/available', { params: { email } });
  }

  async register(name: string, username: string, password: string) {
    await firstValueFrom(this.http.post(this.api + '/register', { name, username, password }));
    await this.login(username, password);
  }

  async login(username: string, password: string) {
    const result = await firstValueFrom(
      this.http.post<User & { token: string }>(this.api + '/login', { username, password })
    );
    localStorage.setItem('token', result.token);
    await this.router.navigate(['/app/chat']);
  }

  async isAuthenticated() {
    if (!localStorage.getItem('token')) return false;
    try {
      this.user = await firstValueFrom(this.http.get<User>(this.api + '/me'));
      return true;
    } catch {
      return false;
    }
  }

  async logout() {
    try {
      await firstValueFrom(this.http.post(this.api + '/logout', {}, { timeout: 3000 }));
    } catch {
      // Даже при потере связи удаляем локальную сессию.
    } finally {
      localStorage.removeItem('token');
      await this.router.navigate(['/auth/login']);
    }
  }
}
