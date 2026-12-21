export interface Step {
  id: number;
  title: string;
  completed: boolean;
}

export interface Task {
  id: number;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
  steps: Step[];
}
