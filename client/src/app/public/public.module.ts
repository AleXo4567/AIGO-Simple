import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { PUBLIC_ROUTES } from './public.routes';
import { Landing } from './pages/landing/landing';

@NgModule({
  declarations: [Landing],
  imports: [RouterModule.forChild(PUBLIC_ROUTES)]
})
export class PublicModule {}
