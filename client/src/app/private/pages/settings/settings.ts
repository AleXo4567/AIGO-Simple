import { Component, EventEmitter, inject, Output } from '@angular/core';
import { SettingsService } from '../../services/settings';

@Component({
  selector: 'app-settings',
  standalone: false,
  templateUrl: './settings.html'
})
export class Settings {
  @Output() closeModal = new EventEmitter<void>();
  service = inject(SettingsService);
  form = { ...this.service.settings() };

  reset() {
    this.form = { ...this.service.defaults };
  }

  save() {
    this.service.save(this.form);
    this.closeModal.emit();
  }
}
