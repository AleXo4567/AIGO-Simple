import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TaskService } from '../../../services/task';

@Component({
  selector: 'app-task-list',
  imports: [FormsModule, RouterLink],
  templateUrl: './task-list.html'
})
export class TaskList {
  taskService = inject(TaskService);
  newTaskTitle = '';
  editingId: number | null = null;
  editTitle = '';
  error = signal('');

  ngOnInit() {
    this.taskService.loadTasks().subscribe({
      error: () => this.error.set('Не удалось загрузить список задач')
    });
  }

  onAddTask() {
    if (!this.newTaskTitle.trim()) return;
    this.taskService.createTask(this.newTaskTitle).subscribe({
      next: () => { this.newTaskTitle = ''; this.error.set(''); },
      error: () => this.error.set('Не удалось создать задачу')
    });
  }

  startEdit(id: number, title: string) {
    this.editingId = id;
    this.editTitle = title;
  }

  saveEdit(id: number) {
    if (!this.editTitle.trim()) return;
    this.taskService.updateTask(id, this.editTitle).subscribe({
      next: () => { this.editingId = null; this.error.set(''); },
      error: () => this.error.set('Не удалось изменить задачу')
    });
  }

  deleteTask(id: number) {
    this.taskService.deleteTask(id).subscribe({
      next: () => this.error.set(''),
      error: () => this.error.set('Не удалось удалить задачу')
    });
  }
}
