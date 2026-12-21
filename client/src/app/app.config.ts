import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors, HttpInterceptorFn } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

// Во всех сервисах достаточно указать URL. Токен добавляется здесь.
const withToken: HttpInterceptorFn = (request, next) => {
  const token = localStorage.getItem('token');
  if (token && request.url.startsWith('/v1/')) {
    request = request.clone({ setHeaders: { Authorization: 'Bearer ' + token } });
  }
  return next(request);
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([withToken]))
  ]
};
