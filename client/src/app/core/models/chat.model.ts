export interface ChatSummary {
  id: string;
  title: string;
}

export interface Attachment {
  id: string;
  name: string;
  image: boolean;
}

export interface TaskProposal {
  id: string;
  title: string;
  steps: string[];
  status: 'pending' | 'created' | 'cancelled';
}

export interface ChatMessage {
  proposal?: TaskProposal;
  role: 'user' | 'assistant';
  content: string;
  file?: Attachment;
  sources?: { title: string; url?: string }[];
}

export interface ChatRequest {
  chat_id: string;
  text: string;
  model: string;
  mode: string;
  file_id?: string;
}
