const { app, BrowserWindow, ipcMain, session, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
require('dotenv').config({ path: path.join(app?.getAppPath?.() || process.cwd(), '.env') });

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
let win;
let settings = {};

function settingsPath() {
  return path.join(app.getPath('userData'), 'jarvis-settings.enc');
}

function loadSettings() {
  const envDefaults = {
    groqApiKey: process.env.GROQ_API_KEY || '',
    chatModel: process.env.GROQ_CHAT_MODEL || 'llama-3.3-70b-versatile',
    whisperModel: process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo',
    vapiPublicKey: process.env.VAPI_PUBLIC_KEY || '',
    vapiAssistantId: process.env.VAPI_ASSISTANT_ID || '',
  };
  try {
    if (fs.existsSync(settingsPath())) {
      const encrypted = fs.readFileSync(settingsPath());
      const raw = safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(encrypted)
        : encrypted.toString('utf8');
      settings = { ...envDefaults, ...JSON.parse(raw) };
    } else {
      settings = envDefaults;
    }
  } catch {
    settings = envDefaults;
  }
  if (!settings.groqApiKey) settings.groqApiKey = process.env.GROQ_API_KEY || '';
}

function saveSettings(next) {
  const allowedModels = (next.chatModel || '').slice(0, 120);
  const allowedWhisper = (next.whisperModel || '').slice(0, 120);
  const merged = {
    groqApiKey: typeof next.groqApiKey === 'string' ? next.groqApiKey.slice(0, 512) : '',
    chatModel: allowedModels,
    whisperModel: allowedWhisper,
    vapiPublicKey: typeof next.vapiPublicKey === 'string' ? next.vapiPublicKey.slice(0, 512) : '',
    vapiAssistantId: typeof next.vapiAssistantId === 'string' ? next.vapiAssistantId.slice(0, 512) : '',
  };
  settings = merged;
  const raw = Buffer.from(JSON.stringify(merged), 'utf8');
  const saved = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(raw.toString('utf8')) : raw;
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), saved, { mode: 0o600 });
}

function validateText(value, max = 20000) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function friendlyError(error) {
  const status = error?.status;
  if (status === 401) return 'The provider rejected the API key. Check your settings and try again.';
  if (status === 429) return 'The provider is busy or its usage limit was reached. Wait a moment and retry.';
  if (status === 400) return 'The provider rejected the request. Check the configured model ID in Settings.';
  if (status === 404) return 'The configured model or provider endpoint was not found. Update the model ID in Settings.';
  if (status >= 500) return 'The provider is temporarily unavailable. Please retry.';
  if (error?.name === 'TypeError' || error?.code === 'ENETUNREACH' || error?.code === 'ECONNRESET') {
    return 'Could not reach Groq. Check your internet connection and retry.';
  }
  return 'The request could not be completed. Check the provider settings and connection, then retry.';
}

async function groqChat(messages, jsonSchema) {
  if (!settings.groqApiKey) throw new Error('CONFIG_MISSING:GROQ_API_KEY');
  const originalModel = settings.chatModel || 'llama-3.3-70b-versatile';
  const makeRequest = async (model) => {
    const body = {
    model,
    messages,
    temperature: 0.2,
    max_completion_tokens: 4000,
    };
    if (jsonSchema) {
      body.response_format = { type: 'json_schema', json_schema: { name: jsonSchema.name, strict: true, schema: jsonSchema.schema } };
    }
    return fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${settings.groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  };
  const fallbacks = ['llama-3.1-8b-instant', 'openai/gpt-oss-20b'];
  let response = await makeRequest(originalModel);
  if (response.status === 404) {
    for (const model of fallbacks) {
      if (model === originalModel) continue;
      response = await makeRequest(model);
      if (response.ok) break;
    }
  }
  if (!response.ok) {
    const err = new Error('PROVIDER_ERROR');
    err.status = response.status;
    throw err;
  }
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') throw new Error('EMPTY_RESPONSE');
  return content;
}

function quizSchema() {
  return {
    type: 'object',
    properties: {
      title: { type: 'string' },
      enoughInformation: { type: 'boolean' },
      questions: {
        type: 'array',
        maxItems: 20,
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['multiple-choice', 'true-false', 'short-answer'] },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' }
          },
          required: ['type', 'difficulty', 'question', 'options', 'answer', 'explanation'],
          additionalProperties: false
        }
      }
    },
    required: ['title', 'enoughInformation', 'questions'],
    additionalProperties: false
  };
}

function diagramSchema() {
  return {
    type: 'object',
    properties: {
      title: { type: 'string' },
      nodes: {
        type: 'array',
        maxItems: 20,
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', maxLength: 40 },
            label: { type: 'string', maxLength: 80 },
            x: { type: 'number', minimum: 40, maximum: 760 },
            y: { type: 'number', minimum: 40, maximum: 460 },
            explanation: { type: 'string', maxLength: 500 }
          },
          required: ['id', 'label', 'x', 'y', 'explanation'],
          additionalProperties: false
        }
      },
      edges: {
        type: 'array',
        maxItems: 30,
        items: {
          type: 'object',
          properties: { from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string', maxLength: 80 } },
          required: ['from', 'to', 'label'],
          additionalProperties: false
        }
      }
    },
    required: ['title', 'nodes', 'edges'],
    additionalProperties: false
  };
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { throw new Error('INVALID_AI_RESPONSE'); }
}

function validateQuiz(data, requestedCount) {
  if (!data || typeof data !== 'object' || typeof data.enoughInformation !== 'boolean') throw new Error('INVALID_AI_RESPONSE');
  if (!data.enoughInformation) return { title: typeof data.title === 'string' ? data.title : 'More information needed', enoughInformation: false, questions: [] };
  if (!Array.isArray(data.questions) || data.questions.length !== requestedCount) throw new Error('INVALID_AI_RESPONSE');
  const types = new Set(['multiple-choice', 'true-false', 'short-answer']);
  const difficulties = new Set(['easy', 'medium', 'hard']);
  for (const q of data.questions) {
    if (!q || !types.has(q.type) || !difficulties.has(q.difficulty) ||
        typeof q.question !== 'string' || typeof q.answer !== 'string' ||
        typeof q.explanation !== 'string' || !Array.isArray(q.options) ||
        q.options.length > 6 || q.options.some(v => typeof v !== 'string')) throw new Error('INVALID_AI_RESPONSE');
  }
  return data;
}

function validateDiagram(data) {
  if (!data || typeof data.title !== 'string' || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error('INVALID_AI_RESPONSE');
  if (data.nodes.length < 1 || data.nodes.length > 20 || data.edges.length > 30) throw new Error('INVALID_AI_RESPONSE');
  const ids = new Set();
  for (const n of data.nodes) {
    if (!n || typeof n.id !== 'string' || typeof n.label !== 'string' || typeof n.explanation !== 'string' ||
        typeof n.x !== 'number' || typeof n.y !== 'number' || ids.has(n.id)) throw new Error('INVALID_AI_RESPONSE');
    ids.add(n.id);
  }
  for (const e of data.edges) {
    if (!e || typeof e.from !== 'string' || typeof e.to !== 'string' || typeof e.label !== 'string' ||
        !ids.has(e.from) || !ids.has(e.to)) throw new Error('INVALID_AI_RESPONSE');
  }
  return data;
}

ipcMain.handle('jarvis:status', () => ({
  groqConfigured: Boolean(settings.groqApiKey),
  chatModel: settings.chatModel,
  whisperModel: settings.whisperModel,
  vapiConfigured: Boolean(settings.vapiPublicKey && settings.vapiAssistantId),
}));

ipcMain.handle('jarvis:settings-get', () => ({
  chatModel: settings.chatModel,
  whisperModel: settings.whisperModel,
  groqConfigured: Boolean(settings.groqApiKey),
  vapiConfigured: Boolean(settings.vapiPublicKey && settings.vapiAssistantId),
  vapiPublicKey: settings.vapiPublicKey,
  vapiAssistantId: settings.vapiAssistantId,
}));

ipcMain.handle('jarvis:settings-save', (_event, input) => {
  if (!input || typeof input !== 'object') throw new Error('INVALID_SETTINGS');
  saveSettings({
    groqApiKey: typeof input.groqApiKey === 'string' ? input.groqApiKey : settings.groqApiKey,
    chatModel: typeof input.chatModel === 'string' ? input.chatModel : settings.chatModel,
    whisperModel: typeof input.whisperModel === 'string' ? input.whisperModel : settings.whisperModel,
    vapiPublicKey: typeof input.vapiPublicKey === 'string' ? input.vapiPublicKey : settings.vapiPublicKey,
    vapiAssistantId: typeof input.vapiAssistantId === 'string' ? input.vapiAssistantId : settings.vapiAssistantId,
  });
  return { ok: true };
});

ipcMain.handle('jarvis:text', async (_event, input) => {
  if (!input || !validateText(input.prompt, 20000)) throw new Error('Please enter a question or topic.');
  try {
    const content = await groqChat([
      { role: 'system', content: 'You are JARVIS, a clear, calm school teaching assistant. Use plain language and concise structured explanations. Do not claim knowledge beyond supplied lesson text when the user provides it.' },
      { role: 'user', content: input.prompt.trim() }
    ]);
    return { text: content };
  } catch (error) {
    if (error.message === 'CONFIG_MISSING:GROQ_API_KEY') throw new Error('Groq is not configured. Open Settings and add a Groq API key.');
    if (error.message === 'EMPTY_RESPONSE') throw new Error('The provider returned an empty response. Please retry.');
    throw new Error(friendlyError(error));
  }
});

ipcMain.handle('jarvis:quiz', async (_event, input) => {
  if (!input || !validateText(input.text, 30000)) throw new Error('Please add the topic or lesson text before creating a quiz.');
  const count = Number(input.count);
  if (!Number.isInteger(count) || count < 3 || count > 20) throw new Error('Choose between 3 and 20 questions.');
  const grade = String(input.grade || 'Grade 8').slice(0, 40);
  const difficulty = String(input.difficulty || 'medium').slice(0, 20);
  try {
    const content = await groqChat([
      { role: 'system', content: `Create a quiz only from the supplied lesson text. Never invent facts. If the text does not contain enough information, set enoughInformation false and return an empty questions array. Use ${grade} age/grade and ${difficulty} difficulty. Exactly ${count} questions. Include multiple-choice, true-false, and short-answer where appropriate. Options must include plausible choices for multiple-choice; true-false options should be ["True","False"].` },
      { role: 'user', content: `LESSON TEXT:\n${input.text.trim()}` }
    ], { name: 'jarvis_quiz', schema: quizSchema() });
    return validateQuiz(parseJson(content), count);
  } catch (error) {
    if (error.message === 'CONFIG_MISSING:GROQ_API_KEY') throw new Error('Groq is not configured. Open Settings and add a Groq API key.');
    if (error.message === 'EMPTY_RESPONSE') throw new Error('The provider returned an empty response. Please retry.');
    if (error.message === 'INVALID_AI_RESPONSE') throw new Error('The quiz response could not be validated. Please retry.');
    throw new Error(friendlyError(error));
  }
});

ipcMain.handle('jarvis:diagram', async (_event, input) => {
  if (!input || !validateText(input.topic, 30000)) throw new Error('Please enter a topic or lesson text.');
  try {
    const content = await groqChat([
      { role: 'system', content: 'Create a small interactive concept diagram only from the supplied text. Never add unsupported facts. Return 4 to 12 nodes with labels and short explanations, plus directed edges. Position nodes between x=40..760 and y=40..460. Keep labels readable.' },
      { role: 'user', content: `LESSON TEXT:\n${input.topic.trim()}` }
    ], { name: 'jarvis_diagram', schema: diagramSchema() });
    return validateDiagram(parseJson(content));
  } catch (error) {
    if (error.message === 'CONFIG_MISSING:GROQ_API_KEY') throw new Error('Groq is not configured. Open Settings and add a Groq API key.');
    if (error.message === 'EMPTY_RESPONSE') throw new Error('The provider returned an empty response. Please retry.');
    if (error.message === 'INVALID_AI_RESPONSE') throw new Error('The diagram response could not be validated. Please retry.');
    throw new Error(friendlyError(error));
  }
});

ipcMain.handle('jarvis:transcribe', async (_event, input) => {
  if (!input || typeof input.audioBase64 !== 'string' || input.audioBase64.length > 25 * 1024 * 1024) throw new Error('The recording is missing or too large.');
  if (!settings.groqApiKey) throw new Error('Groq is not configured. Open Settings and add a Groq API key.');
  try {
    const buffer = Buffer.from(input.audioBase64, 'base64');
    if (!buffer.length) throw new Error('The recording was unreadable.');
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: input.mimeType || 'audio/webm' }), 'recording.webm');
    form.append('model', settings.whisperModel || 'whisper-large-v3-turbo');
    form.append('response_format', 'json');
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${settings.groqApiKey}` },
      body: form,
    });
    if (!response.ok) {
      const err = new Error('PROVIDER_ERROR');
      err.status = response.status;
      throw err;
    }
    const payload = await response.json();
    if (!payload?.text || typeof payload.text !== 'string') throw new Error('UNREADABLE_TRANSCRIPT');
    return { text: payload.text.trim() };
  } catch (error) {
    if (error.message === 'UNREADABLE_TRANSCRIPT') throw new Error('No clear speech was found. Try recording again.');
    throw new Error(friendlyError(error));
  }
});

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 820,
    minHeight: 600,
    title: 'JARVIS',
    backgroundColor: '#090c11',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
    },
  });
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  loadSettings();
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => permission === 'media');
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
