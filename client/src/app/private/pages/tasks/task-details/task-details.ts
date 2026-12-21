import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TaskService } from '../../../services/task';

@Component({
  selector: 'app-task-details',
  imports: [RouterLink, FormsModule],
  templateUrl: './task-details.html'
})
export class TaskDetails {
  private tasks = inject(TaskService);
  private id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  task = computed(() => this.tasks.getTaskById(this.id));
  newStepTitle = '';
  error = signal('');

  ngOnInit() {
    if (!this.task()) this.tasks.loadTasks().subscribe({
      next: () => { if (!this.task()) this.error.set('Задача не найдена'); },
      error: () => this.error.set('Не удалось получить задачу')
    });
  }

  onAddStep() {
    if (!this.newStepTitle.trim()) return;
    this.tasks.addStep(this.id, this.newStepTitle).subscribe({
      next: () => { this.newStepTitle = ''; this.error.set(''); },
      error: () => this.error.set('Не удалось добавить шаг')
    });
  }

  onToggleStep(id: number) {
    this.tasks.toggleStep(this.id, id).subscribe({
      next: () => this.error.set(''),
      error: () => this.error.set('Не удалось изменить шаг')
    });
  }
}
