import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { PRIVATE_ROUTES } from './private.routes';
import { FormsModule } from '@angular/forms';
import { MainLayout } from './layout/main-layout/main-layout';
import { SidebarComponent } from './layout/sidebar/sidebar';
import { Settings } from './pages/settings/settings';

@NgModule({
  declarations: [MainLayout, SidebarComponent, Settings],
  imports: [FormsModule, RouterModule.forChild(PRIVATE_ROUTES)]
})
export class PrivateModule {}
