import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AUTH_ROUTES } from './auth.routes';
import { ReactiveFormsModule } from '@angular/forms';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';

@NgModule({
  declarations: [Login, Register],
  imports: [ReactiveFormsModule, RouterModule.forChild(AUTH_ROUTES)]
})
export class AuthModule {}
