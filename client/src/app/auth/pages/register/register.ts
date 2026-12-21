import { Component, inject, signal } from '@angular/core';
import { AsyncValidatorFn, FormBuilder, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, timer } from 'rxjs';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-register',
  standalone: false,
  templateUrl: './register.html'
})
export class Register {
  private auth = inject(Auth);
  private fb = inject(FormBuilder);
  isLoading = signal(false);
  errorMessage = signal('');

  private emailFree: AsyncValidatorFn = control => timer(300).pipe(
    switchMap(() => this.auth.checkEmail(control.value)),
    map(result => result.available ? null : { taken: true }),
    catchError(() => of({ offline: true }))
  );

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40), Validators.pattern(/^\s*\S.*\S\s*$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254), Validators.pattern(/.+@.+\..+/)], [this.emailFree]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    consent: [false, Validators.requiredTrue]
  });
  status = toSignal(this.form.statusChanges, { initialValue: this.form.status });

  async onSubmit() {
    if (!this.form.valid || this.isLoading()) return;
    const { name, email, password } = this.form.getRawValue();
    this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      await this.auth.register(name, email, password);
    } catch (error: any) {
      this.errorMessage.set(error.error?.detail || 'Не удалось создать аккаунт');
    } finally {
      this.isLoading.set(false);
    }
  }
}
