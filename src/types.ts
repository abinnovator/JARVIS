export interface QuizQuestion {
  type: 'multiple-choice' | 'true-false' | 'short-answer';
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface Quiz {
  title: string;
  enoughInformation: boolean;
  questions: QuizQuestion[];
}

export interface DiagramNode {
  id: string;
  label: string;
  x: number;
  y: number;
  explanation: string;
}

export interface Diagram {
  title: string;
  nodes: DiagramNode[];
  edges: Array<{ from: string; to: string; label: string }>;
}

export interface Status {
  groqConfigured: boolean;
  chatModel: string;
  whisperModel: string;
  vapiConfigured: boolean;
}

export interface JarvisAPI {
  status: () => Promise<Status>;
  settingsGet: () => Promise<Record<string, unknown>>;
  settingsSave: (payload: Record<string, unknown>) => Promise<{ ok: boolean }>;
  ask: (prompt: string) => Promise<{ text: string }>;
  quiz: (payload: { text: string; grade: string; difficulty: string; count: number }) => Promise<Quiz>;
  diagram: (topic: string) => Promise<Diagram>;
  transcribe: (payload: { audioBase64: string; mimeType: string }) => Promise<{ text: string }>;
}

declare global {
  interface Window {
    jarvis: JarvisAPI;
  }
}
