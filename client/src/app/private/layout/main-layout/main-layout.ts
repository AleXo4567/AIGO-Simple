import { Component } from '@angular/core';

import { TaskService } from '../../services/task';
import { ChatService } from '../../services/chat';
import { SettingsService } from '../../services/settings';

@Component({
  selector: 'app-main-layout',
  standalone: false,
  // При выходе Angular удаляет кабинет вместе с данными его сервисов.
  providers: [TaskService, ChatService, SettingsService],
  templateUrl: './main-layout.html'
})
export class MainLayout {}
