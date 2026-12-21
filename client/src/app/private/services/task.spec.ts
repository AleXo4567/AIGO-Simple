import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TaskService } from './task';

describe('TaskService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TaskService, provideHttpClient(), provideHttpClientTesting()]
    });
  });

  it('добавляет задачу в список только после ответа сервера', () => {
    const service = TestBed.inject(TaskService);
    const http = TestBed.inject(HttpTestingController);
    service.createTask('Показать Angular').subscribe();
    const request = http.expectOne({ method: 'POST', url: '/v1/tasks' });
    expect(request.request.body).toEqual({ title: 'Показать Angular' });
    expect(service.tasks()).toEqual([]);
    request.flush({ id: 1, title: 'Показать Angular', status: 'todo', steps: [] });
    expect(service.tasks()[0].title).toBe('Показать Angular');
    http.verify();
  });
});
