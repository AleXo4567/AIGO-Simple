import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Attachment, ChatMessage, ChatRequest, ChatSummary } from '../../core/models/chat.model';

@Injectable()
export class ChatService {
  private http = inject(HttpClient);
  sessions = signal<ChatSummary[]>([]);
  messages = signal<ChatMessage[]>([]);
  chatId: string = crypto.randomUUID();
  busy = signal(false);
  error = signal('');

  async loadSessions() {
    try {
      const chats = await firstValueFrom(this.http.get<ChatSummary[]>('/v1/chats'));
      this.sessions.set(chats);
    } catch {
      this.error.set('Не удалось загрузить список диалогов');
    }
  }

  newChat() {
    this.chatId = crypto.randomUUID();
    this.messages.set([]);
    this.error.set('');
  }

  async open(id: string) {
    this.busy.set(true);
    this.error.set('');
    try {
      const messages = await firstValueFrom(this.http.get<ChatMessage[]>('/v1/chats/' + id));
      this.chatId = id;
      this.messages.set(messages);
    } catch {
      this.error.set('Не удалось открыть диалог');
    } finally {
      this.busy.set(false);
    }
  }

  async remove(id: string) {
    try {
      await firstValueFrom(this.http.delete('/v1/chats/' + id));
      if (id === this.chatId) this.newChat();
      await this.loadSessions();
    } catch {
      this.error.set('Не удалось удалить диалог');
    }
  }

  async send(text: string, model: string, mode: string, file?: File) {
    this.busy.set(true);
    this.error.set('');
    const body: ChatRequest = { chat_id: this.chatId, text, model, mode };
    try {
      if (file) {
        const data = new FormData();
        data.append('file', file);
        const upload = await firstValueFrom(this.http.post<Attachment>('/v1/upload', data));
        body.file_id = upload.id;
      }
      const result = await firstValueFrom(this.http.post<ChatMessage[]>('/v1/chat/completions', body));
      this.messages.set(result);
      await this.loadSessions();
      return true;
    } catch (error: any) {
      this.error.set(error.error?.detail || 'Не удалось отправить сообщение');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  loadFile(id: string) {
    return this.http.get('/v1/files/' + encodeURIComponent(id), { responseType: 'blob' });
  }
}
