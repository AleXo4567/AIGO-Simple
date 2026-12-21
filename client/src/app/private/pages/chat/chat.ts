import { Component, ElementRef, ViewChild, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TaskProposal } from '../../../core/models/chat.model';
import { TaskService } from '../../services/task';
import { ChatAttachment } from './attachment';
import { ChatService } from '../../services/chat';
import { SettingsService } from '../../services/settings';

@Component({
  selector: 'app-chat',
  imports: [FormsModule, ChatAttachment],
  templateUrl: './chat.html'
})
export class Chat {
  private tasks = inject(TaskService);
  chat = inject(ChatService);
  extraModels = inject(SettingsService).extraModels;
  settings = inject(SettingsService).settings;
  model = this.settings().defaultModel;
  mode = 'chat';
  text = '';
  file?: File;
  historyOpen = false;
  pending = signal('');
  modes = [
    { id: 'chat', label: 'Чат' },
    { id: 'knowledge', label: 'База знаний' },
    { id: 'web', label: 'Интернет' },
    { id: 'image', label: 'Изображение' },
    { id: 'memory', label: 'Память' }
  ];

  @ViewChild('bottom') bottom?: ElementRef<HTMLElement>;

  constructor() {
    this.chat.loadSessions();
    effect(() => {
      this.chat.messages();
      if (this.settings().autoScroll) setTimeout(() => this.bottom?.nativeElement.scrollIntoView());
    });
  }

  openDialog(id?: string) {
    this.historyOpen = false;
    this.file = undefined;
    this.text = '';
    this.mode = 'chat';
    this.model = this.settings().defaultModel;
    if (id) this.chat.open(id);
    else this.chat.newChat();
  }

  deleteDialog(id: string) {
    if (confirm('Удалить диалог?')) this.chat.remove(id);
  }

  onEnter(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && (this.settings().sendOnEnter || event.ctrlKey)) {
      event.preventDefault();
      this.send();
    }
  }

  // Блокируем повторный клик до ответа сервера.
  async decide(proposal: TaskProposal, confirm: boolean) {
    if (this.chat.busy() || proposal.status !== 'pending') return;
    this.chat.busy.set(true);
    this.chat.error.set('');
    try {
      if (confirm) {
        await firstValueFrom(this.tasks.createTask(proposal.title, proposal.id));
        proposal.status = 'created';
      } else {
        await firstValueFrom(this.tasks.cancelProposal(proposal.id));
        proposal.status = 'cancelled';
      }
    } catch (error: any) {
      if (error.status === 409) await this.chat.open(this.chat.chatId);
      else this.chat.error.set('Не удалось сохранить выбор. Попробуйте ещё раз.');
    } finally {
      this.chat.busy.set(false);
    }
  }

  async send() {
    if (this.chat.busy() || (!this.text.trim() && !this.file)) return;
    this.pending.set(this.text.trim() || this.file!.name);
    const sent = await this.chat.send(this.text.trim(), this.model, this.mode, this.file);
    this.pending.set('');
    if (sent) {
      this.text = '';
      this.file = undefined;
    }
  }
}
