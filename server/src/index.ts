import express, { Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { changeTasks, listTasks, Task } from './database';

const app = express();
const python = 'http://127.0.0.1:8016';

// Чат, файлы и авторизацию передаём FastAPI вместе с телом запроса.
app.use(createProxyMiddleware({
  target: python,
  changeOrigin: true,
  pathFilter: ['/v1/auth', '/v1/models', '/v1/chat', '/v1/upload', '/v1/files'],
}));

// Для задач Express сам разбирает JSON и проверяет владельца через FastAPI.
app.use('/v1/tasks', express.json(), async (req, res, next) => {
  const response = await fetch(python + '/v1/auth/me', {
    headers: { Authorization: req.get('Authorization') || '' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) return res.sendStatus(response.status);
  const user = await response.json() as { username: string };
  res.locals.owner = user.username;
  next();
});

function title(req: Request): string {
  return typeof req.body?.title === 'string' ? req.body.title.trim() : '';
}

function findTask(tasks: Task[], req: Request, res: Response) {
  return tasks.find(t => t.id === Number(req.params.id) && t.owner === res.locals.owner);
}

app.get('/v1/tasks', async (req, res) => {
  res.json(await listTasks(res.locals.owner));
});

app.post('/v1/tasks', async (req, res) => {
  const proposalId = req.body?.proposalId;
  if (proposalId === undefined && !title(req)) return res.sendStatus(400);
  const created = await changeTasks(db => {
    // Проверяем владельца и состояние под той же блокировкой, что и запись.
    let taskTitle = title(req);
    let steps: string[] = [];
    if (proposalId !== undefined) {
      const proposal = db.messages.find(m =>
        m.username === res.locals.owner && m.proposal?.id === proposalId
      )?.proposal;
      if (!proposal || proposal.status !== 'pending') return;
      if (req.body.cancel === true) {
        proposal.status = 'cancelled';
        return null;
      }
      proposal.status = 'created';
      taskTitle = proposal.title;
      steps = proposal.steps;
    }
    const task: Task = {
      id: db.nextId++, owner: res.locals.owner, title: taskTitle,
      steps: steps.map(title => ({ id: db.nextId++, title, completed: false })),
      status: steps.length ? 'in_progress' : 'todo'
    };
    db.tasks.push(task);
    return task;
  });
  if (created === undefined) return res.sendStatus(409);
  if (created === null) return res.sendStatus(204);
  res.status(201).json(created);
});

app.put('/v1/tasks/:id', async (req, res) => {
  if (!title(req)) return res.sendStatus(400);
  const result = await changeTasks(db => {
    const task = findTask(db.tasks, req, res);
    if (!task) return;
    task.title = title(req);
    return task;
  });
  if (!result) return res.sendStatus(404);
  res.json(result);
});

app.delete('/v1/tasks/:id', async (req, res) => {
  const result = await changeTasks(db => {
    const task = findTask(db.tasks, req, res);
    if (!task) return;
    db.tasks = db.tasks.filter(t => t.id !== task.id);
    return null;
  });
  res.sendStatus(result === undefined ? 404 : 204);
});

app.post('/v1/tasks/:id/steps', async (req, res) => {
  if (!title(req)) return res.sendStatus(400);
  const result = await changeTasks(db => {
    const task = findTask(db.tasks, req, res);
    if (!task) return;
    task.steps.push({ id: db.nextId++, title: title(req), completed: false });
    task.status = 'in_progress';
    return task;
  });
  if (!result) return res.sendStatus(404);
  res.status(201).json(result);
});

app.patch('/v1/tasks/:id/steps/:stepId', async (req, res) => {
  const result = await changeTasks(db => {
    const task = findTask(db.tasks, req, res);
    const step = task?.steps.find(s => s.id === Number(req.params.stepId));
    if (!task || !step) return;
    step.completed = !step.completed;
    task.status = task.steps.every(s => s.completed) ? 'done' : 'in_progress';
    return task;
  });
  if (!result) return res.sendStatus(404);
  res.json(result);
});

app.listen(3016, '127.0.0.1', () => console.log('Express готов на порту 3016'));
