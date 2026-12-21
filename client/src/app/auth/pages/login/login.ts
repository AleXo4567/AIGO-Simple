import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.html'
})
export class Login {
  private auth = inject(Auth);
  private fb = inject(FormBuilder);
  isLoading = signal(false);
  errorMessage = signal('');
  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  async onSubmit() {
    if (this.form.invalid || this.isLoading()) return;
    const { email, password } = this.form.getRawValue();
    this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      await this.auth.login(email, password);
    } catch (error: any) {
      this.errorMessage.set(error.error?.detail || 'Не удалось войти');
    } finally {
      this.isLoading.set(false);
    }
  }
}
