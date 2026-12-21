import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Task } from '../../core/models/task.model';

@Injectable()
export class TaskService {
  private http = inject(HttpClient);
  private apiUrl = '/v1/tasks';

  private tasksSignal = signal<Task[]>([]);
  readonly tasks = this.tasksSignal.asReadonly();

  // GET (все задачи)
  loadTasks(): Observable<Task[]> {
    return this.http.get<Task[]>(this.apiUrl).pipe(
      tap(tasks => this.tasksSignal.set(tasks))
    );
  }

  // Синхронный метод для получения задачи по ID из локального стейта
  getTaskById(id: number): Task | undefined {
    return this.tasksSignal().find(t => t.id === id);
  }

  // POST (создать задачу)
  createTask(title: string, proposalId?: string): Observable<Task> {
    // Для карточки сервер сам берёт проверенное название и шаги из истории.
    const body = proposalId ? { proposalId } : { title };
    return this.http.post<Task>(this.apiUrl, body).pipe(
      tap(newTask => this.tasksSignal.update(tasks => [...tasks, newTask]))
    );
  }

  cancelProposal(proposalId: string) {
    return this.http.post<void>(this.apiUrl, { proposalId, cancel: true });
  }

  updateTask(id: number, title: string): Observable<Task> {
    return this.http.put<Task>(`${this.apiUrl}/${id}`, { title }).pipe(
      tap(task => this.updateTaskInSignal(task))
    );
  }

  // DELETE (удалить задачу)
  deleteTask(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(
      tap(() => this.tasksSignal.update(tasks => tasks.filter(t => t.id !== id)))
    );
  }

  // POST (добавить шаг)
  addStep(taskId: number, title: string): Observable<Task> {
    return this.http.post<Task>(`${this.apiUrl}/${taskId}/steps`, { title }).pipe(
      tap(updatedTask => this.updateTaskInSignal(updatedTask))
    );
  }

  // PATCH (переключить шаг)
  toggleStep(taskId: number, stepId: number): Observable<Task> {
    return this.http.patch<Task>(`${this.apiUrl}/${taskId}/steps/${stepId}`, {}).pipe(
      tap(updatedTask => this.updateTaskInSignal(updatedTask))
    );
  }

  private updateTaskInSignal(updatedTask: Task) {
    this.tasksSignal.update(tasks =>
      tasks.map(t => (t.id === updatedTask.id ? updatedTask : t))
    );
  }
}
