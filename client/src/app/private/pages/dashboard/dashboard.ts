import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TaskService } from '../../services/task';
import { ChatService } from '../../services/chat';
import { SettingsService } from '../../services/settings';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe],
  templateUrl: './dashboard.html'
})
export class Dashboard {
  currentDate = new Date();
  chat = inject(ChatService);
  settings = inject(SettingsService);
  tasks = inject(TaskService);
  error = signal('');
  tasksCompleted = computed(() => this.tasks.tasks().filter(t => t.status === 'done').length);
  steps = computed(() => this.tasks.tasks().flatMap(task => task.steps));
  completedSteps = computed(() => this.steps().filter(step => step.completed).length);

  ngOnInit() {
    this.chat.loadSessions();
    this.tasks.loadTasks().subscribe({ error: () => this.error.set('Не удалось получить задачи') });
  }
}
