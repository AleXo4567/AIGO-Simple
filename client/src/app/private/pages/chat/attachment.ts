import { Component, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { Attachment } from '../../../core/models/chat.model';
import { ChatService } from '../../services/chat';

@Component({
  selector: 'app-attachment',
  templateUrl: './attachment.html'
})
export class ChatAttachment {
  file = input.required<Attachment>();
  url = signal('');
  error = signal(false);
  private chat = inject(ChatService);

  constructor() {
    effect(onCleanup => {
      const file = this.file();
      this.url.set('');
      this.error.set(false);
      if (!file.image) return;
      const request = this.chat.loadFile(file.id).subscribe({
        next: blob => this.url.set(URL.createObjectURL(blob)),
        error: () => this.error.set(true)
      });
      onCleanup(() => {
        request.unsubscribe();
        URL.revokeObjectURL(this.url());
      });
    });
  }

  private destroyRef = inject(DestroyRef);

  download() {
    const file = this.file();
    this.error.set(false);
    this.chat.loadFile(file.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      },
      error: () => this.error.set(true)
    });
  }
}
