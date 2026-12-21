import { Component, inject, signal } from '@angular/core';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-sidebar',
  standalone: false,
  templateUrl: './sidebar.html'
})
export class SidebarComponent {
  isSettingsOpen = signal(false);
  auth = inject(Auth);
}
