import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import Vapi from '@vapi-ai/web';
import { diagramSchema, quizSchema } from './schemas';
import type { Diagram, Quiz, Status } from './types';

type View = 'ask' | 'history' | 'settings';
type Message = { role: 'user' | 'assistant'; text: string };

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactElement> = {
    chat: <><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="M8 10h8M8 14h5"/></>,
    quiz: <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></>,
    diagram: <><circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M12 12H5v5M12 12h7v5"/></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V20h-2.5v-.2a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 6 13.9H5.8v-2.5H6a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L9 6.5l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V5h2.5v.4A1.7 1.7 0 0 0 15.6 7a1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1.1h.2v2.5H20a1.7 1.7 0 0 0-.6.9z"/></>,
    mic: <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2"/>,
    send: <><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function ErrorNotice({ error, retry }: { error: string; retry?: () => void }) {
  if (!error) return null;
  return <div className="error-notice" role="alert"><span>{error}</span>{retry && <button onClick={retry}>Retry</button>}</div>;
}

export default function App() {
  const [view, setView] = useState<View>('ask');
  const [status, setStatus] = useState<Status | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { window.jarvis.status().then(setStatus).catch(() => setError('Could not read provider status.')); }, []);

  async function ask(text = prompt) {
    const clean = text.trim();
    if (!clean) return;
    setError('');
    setLoading(true);
    setMessages(prev => [...prev, { role: 'user', text: clean }]);
    setPrompt('');
    try {
      const result = await window.jarvis.ask(clean);
      setMessages(prev => [...prev, { role: 'assistant', text: result.text }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get a response.');
    } finally { setLoading(false); }
  }

  function recordQuizRequest(text: string) {
    setMessages(prev => [...prev, { role: 'user', text }]);
    setPrompt('');
    setError('');
  }

  function renderView() {
    if (view === 'history') return <HistoryView messages={messages} />;
    if (view === 'settings') return <SettingsView onSaved={() => window.jarvis.status().then(setStatus)} />;
    return (
      <AskView
        status={status}
        messages={messages}
        prompt={prompt}
        setPrompt={setPrompt}
        ask={ask}
        loading={loading}
        error={error}
        onQuizRequest={recordQuizRequest}
        onTranscript={(text) => { setPrompt(text); setView('ask'); }}
      />
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView('ask')} aria-label="JARVIS home">
          <span className="brand-mark"><span /></span><strong>JARVIS</strong>
        </button>
        <div className="topbar-actions">
          <button className={view === 'ask' ? 'current' : ''} onClick={() => setView('ask')}><Icon name="chat" size={17} />Chat</button>
          <button className={view === 'history' ? 'current' : ''} onClick={() => setView('history')}><Icon name="history" size={17} />Activity</button>
          <button className={view === 'settings' ? 'current' : ''} onClick={() => setView('settings')}><Icon name="settings" size={17} />Settings</button>
        </div>
      </header>
      <section className="workspace">{renderView()}</section>
    </main>
  );
}

function AskView({ status, messages, prompt, setPrompt, ask, loading, error, onQuizRequest, onTranscript }: {
  status: Status | null; messages: Message[]; prompt: string; setPrompt: (v: string) => void;
  ask: (v?: string) => void; loading: boolean; error: string; onQuizRequest: (v: string) => void; onTranscript: (v: string) => void;
}) {
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState<'idle' | 'recording' | 'review' | 'transcribing' | 'live' | 'error'>('idle');
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [activeTool, setActiveTool] = useState<'quiz' | 'diagram' | null>(null);
  const [quizSource, setQuizSource] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const vapiRef = useRef<Vapi | null>(null);

  async function startRecording() {
    setVoiceError('');
    setVoiceMode('idle');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setVoiceMode('transcribing');
        try {
          const reader = new FileReader();
          reader.onload = async () => {
            const base64 = String(reader.result).split(',')[1];
            try {
              const result = await window.jarvis.transcribe({ audioBase64: base64, mimeType: blob.type });
              if (!result.text.trim()) throw new Error('No clear speech was found. Try recording again.');
              setTranscript(result.text);
              setVoiceMode('review');
            } catch (e) { setVoiceError(e instanceof Error ? e.message : 'Transcription failed.'); setVoiceMode('error'); }
          };
          reader.onerror = () => { setVoiceError('The recording could not be read.'); setVoiceMode('error'); };
          reader.readAsDataURL(blob);
        } catch (e) { setVoiceError(e instanceof Error ? e.message : 'Transcription failed.'); setVoiceMode('error'); }
      };
      recorder.start();
      recorderRef.current = recorder;
      setVoiceMode('recording');
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError');
      setVoiceError(denied ? 'Microphone permission was denied. Allow microphone access in System Settings and retry.' : 'Microphone access is unavailable on this device.');
      setVoiceMode('error');
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  async function startLive() {
    if (!status?.vapiConfigured) {
      setVoiceError('Vapi is not configured. Groq recording is available in Settings.');
      setVoiceMode('error');
      return;
    }
    try {
      const config = await window.jarvis.settingsGet();
      const publicKey = String(config.vapiPublicKey || '');
      const assistantId = String(config.vapiAssistantId || '');
      const vapi = new Vapi(publicKey);
      vapiRef.current = vapi;
      vapi.on('call-start', () => setVoiceMode('live'));
      vapi.on('call-end', () => setVoiceMode('review'));
      vapi.on('message', (message: any) => {
        if (message?.type === 'transcript' && message?.role === 'user' && message?.transcript) setTranscript(String(message.transcript));
      });
      vapi.on('error', () => { setVoiceError('The live voice provider could not connect. Try Groq recording.'); setVoiceMode('error'); });
      await vapi.start(assistantId);
    } catch {
      setVoiceError('Vapi could not start a live conversation. Check its settings.');
      setVoiceMode('error');
    }
  }

  function stopLive() {
    vapiRef.current?.stop();
    vapiRef.current = null;
  }

  function openVoice() { setVoiceOpen(true); setVoiceError(''); setVoiceMode('idle'); setTranscript(''); }
  function submitPrompt(value = prompt) {
    const clean = value.trim();
    if (!clean) return;
    if (/\b(?:make|create|generate|give|prepare|build|start|need|want)\b.{0,50}\bquiz\b|\bquiz\s+(?:me|on|about|from)\b|\btest me\b/i.test(clean)) {
      const source = clean
        .replace(/^(?:hey\s+jarvis[, ]*)?(?:please\s+)?(?:can you\s+)?(?:i\s+)?(?:make|create|generate|give|prepare|build|start|need|want)\s+(?:me\s+)?(?:a\s+)?quiz\s*(?:on|about|from|using|based on)?\s*/i, '')
        .replace(/^quiz\s+me\s*(?:on|about|from)?\s*/i, '')
        .trim();
      const normalizedSource = source || clean;
      setQuizSource(normalizedSource);
      setActiveTool('quiz');
      setPrompt('');
      onQuizRequest(clean);
      return;
    }
    ask(clean);
  }
  function sendTranscript() {
    const text = transcript.trim();
    if (!text) return;
    onTranscript(text);
    submitPrompt(text);
  }
  function speak(text: string) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    setSpeaking(true);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    speechSynthesis.speak(utterance);
  }
  function stopSpeaking() { speechSynthesis.cancel(); setSpeaking(false); }

  return (
    <div className="ask-view">
      {activeTool ? (
        <div className="activity-stage">
          <div className="activity-stage-header">
            <span>{activeTool === 'quiz' ? 'Quiz builder' : 'Diagram builder'}</span>
            <button onClick={() => setActiveTool(null)}>Back to conversation</button>
          </div>
          {activeTool === 'quiz'
            ? <QuizView key={quizSource} initialText={quizSource} autoGenerate onClose={() => setActiveTool(null)} />
            : <DiagramView onClose={() => setActiveTool(null)} />}
        </div>
      ) : messages.length === 0 ? (
        <div className="welcome">
          <button className="voice-orb" onClick={openVoice} aria-label="Start voice input"><span className="voice-bars" /></button>
          <h1>Hey there! How can I assist you today?</h1>
        </div>
      ) : (
        <div className="conversation">
          {messages.map((message, index) => (
            <article className={`message ${message.role}`} key={index}>
              <div className="message-label">{message.role === 'user' ? 'You' : 'JARVIS'}</div>
              <p>{message.text}</p>
              {message.role === 'assistant' && <button className="speak-button" onClick={() => speaking ? stopSpeaking() : speak(message.text)}><Icon name={speaking ? 'stop' : 'mic'} size={16} />{speaking ? 'Stop voice' : 'Read aloud'}</button>}
            </article>
          ))}
          {loading && <div className="loading-line"><span />Thinking</div>}
        </div>
      )}
      <ErrorNotice error={error} retry={prompt ? () => ask(prompt) : undefined} />
      {!activeTool && <div className="chat-actions" aria-label="Create learning activity">
        <button onClick={() => setActiveTool('quiz')}><Icon name="quiz" size={17} />Create a quiz</button>
        <button onClick={() => setActiveTool('diagram')}><Icon name="diagram" size={17} />Create a diagram</button>
      </div>}
      <div className="composer">
        <button className="composer-add" onClick={openVoice} aria-label="Open voice input"><Icon name="plus" /></button>
        <input
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) submitPrompt(); }}
          placeholder="What topic needs to be explained today?"
          aria-label="Ask JARVIS"
        />
        <button className="composer-send" onClick={() => submitPrompt()} disabled={loading || !prompt.trim()} aria-label="Send question"><Icon name="send" size={18} /></button>
      </div>

      {voiceOpen && (
        <div className="voice-panel" role="dialog" aria-modal="true" aria-label="Voice input">
          <button className="panel-close" onClick={() => { stopRecording(); stopLive(); setVoiceOpen(false); }} aria-label="Close">×</button>
          <div className={`voice-state ${voiceMode}`}>
            <span className="voice-bars" />
          </div>
          {voiceMode === 'idle' && <><h2>Voice input</h2><p>Allow microphone access, then record or use live voice.</p></>}
          {voiceMode === 'recording' && <><h2>Listening...</h2><p>Speak clearly, then stop to review.</p></>}
          {voiceMode === 'transcribing' && <><h2>Transcribing</h2><p>Converting your recording to text...</p></>}
          {voiceMode === 'review' && <><h2>Review transcript</h2><textarea value={transcript} onChange={e => setTranscript(e.target.value)} aria-label="Transcript" /></>}
          {voiceMode === 'live' && <><h2>Live conversation</h2><p>{transcript ? `Heard: ${transcript}` : 'Listening through Vapi...'}</p></>}
          {voiceMode === 'error' && <><h2>Voice needs attention</h2><p className="inline-error">{voiceError}</p></>}
          <div className="voice-actions">
            {voiceMode === 'idle' && <><button className="primary" onClick={startRecording}><Icon name="mic" />Start recording</button><button onClick={startLive}>Live voice</button></>}
            {voiceMode === 'recording' && <button className="primary" onClick={stopRecording}><Icon name="stop" />Stop recording</button>}
            {voiceMode === 'transcribing' && <button onClick={() => setVoiceOpen(false)}>Cancel</button>}
            {voiceMode === 'review' && <><button onClick={startRecording}>Record again</button><button className="primary" onClick={sendTranscript} disabled={!transcript.trim()}><Icon name="send" size={16} />Send</button></>}
            {voiceMode === 'live' && <button className="primary" onClick={stopLive}><Icon name="stop" />End live voice</button>}
            {voiceMode === 'error' && <><button onClick={startRecording}>Retry recording</button><button onClick={() => setVoiceOpen(false)}>Close</button></>}
          </div>
        </div>
      )}
    </div>
  );
}

function QuizView({ initialText = '', autoGenerate = false, onClose }: { initialText?: string; autoGenerate?: boolean; onClose: () => void }) {
  const [text, setText] = useState(initialText);
  const [grade, setGrade] = useState('Grade 8');
  const [difficulty, setDifficulty] = useState('medium');
  const [count, setCount] = useState(5);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (autoGenerate && initialText.trim()) void generate();
  }, []);

  async function generate() {
    setError('');
    setLoading(true);
    setSubmitted(false);
    setAnswers({});
    setQuiz(null);
    try {
      const raw = await window.jarvis.quiz({ text, grade, difficulty, count });
      const result = quizSchema.parse(raw);
      setQuiz(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Quiz creation failed.');
    } finally { setLoading(false); }
  }

  function resetAnswers() { setSubmitted(false); setAnswers({}); }

  const score = quiz?.questions.reduce((total, question, index) => {
    const actual = String(answers[index] || '').trim().toLowerCase();
    const expected = question.answer.trim().toLowerCase();
    return total + (actual === expected ? 1 : 0);
  }, 0) || 0;

  if (!quiz) return (
    <div className="page-view">
      <header className="page-header"><div><span className="eyebrow">Learning activity</span><h1>Create a quiz</h1></div><button onClick={onClose}>Close</button></header>
      <div className="form-card">
        <label>Topic or lesson text<textarea value={text} onChange={e => setText(e.target.value)} placeholder="Paste the lesson text here. The quiz will use only this text." /></label>
        <div className="form-grid">
          <label>Age / grade<select value={grade} onChange={e => setGrade(e.target.value)}>{['Grade 5','Grade 6','Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Difficulty<select value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <label>Questions<input type="number" min="3" max="20" value={count} onChange={e => setCount(Number(e.target.value))} /></label>
        </div>
        <ErrorNotice error={error} retry={text.trim() ? generate : undefined} />
        {loading ? <div className="loading-line"><span />Creating grounded quiz</div> : <button className="primary wide" onClick={generate} disabled={!text.trim()}>Generate quiz</button>}
      </div>
    </div>
  );

  if (!quiz.enoughInformation) return (
    <div className="page-view">
      <header className="page-header"><div><span className="eyebrow">Learning activity</span><h1>{quiz.title}</h1></div><button onClick={onClose}>Close</button></header>
      <div className="empty-state"><h2>More lesson text is needed</h2><p>The supplied text does not contain enough information to create reliable questions.</p><button className="primary" onClick={() => setQuiz(null)}>Add more text</button></div>
    </div>
  );

  return (
    <div className="page-view quiz-view">
      <header className="page-header"><div><span className="eyebrow">Quiz</span><h1>{quiz.title}</h1></div><div className="activity-header-actions"><button onClick={onClose}>Close</button><button onClick={() => setQuiz(null)}>New quiz</button></div></header>
      {submitted && <div className="score-card"><strong>{score} / {quiz.questions.length}</strong><span>Correct answers</span></div>}
      <div className="questions">
        {quiz.questions.map((question, index) => (
          <article className="question-card" key={index}>
            <div className="question-meta"><span>{index + 1}</span><em>{question.type.replace('-', ' ')}</em><em>{question.difficulty}</em></div>
            <h2>{question.question}</h2>
            {question.type === 'short-answer' ? (
              <input className="short-answer" value={answers[index] || ''} onChange={e => setAnswers(prev => ({ ...prev, [index]: e.target.value }))} disabled={submitted} placeholder="Type your answer" />
            ) : (
              <div className="options">
                {question.options.map((option) => {
                  const selected = answers[index] === option;
                  const correct = submitted && option.trim().toLowerCase() === question.answer.trim().toLowerCase();
                  const incorrect = submitted && selected && !correct;
                  return <button key={option} className={`${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${incorrect ? 'incorrect' : ''}`} onClick={() => !submitted && setAnswers(prev => ({ ...prev, [index]: option }))}>{option}</button>;
                })}
              </div>
            )}
            {submitted && <div className="explanation"><strong>Answer: {question.answer}</strong><p>{question.explanation}</p></div>}
          </article>
        ))}
      </div>
      <div className="quiz-actions">
        {!submitted ? <button className="primary" onClick={() => setSubmitted(true)}>Submit quiz</button> : <><button onClick={resetAnswers}>Retry quiz</button><button className="primary" onClick={() => setQuiz(null)}>Create another quiz</button></>}
      </div>
    </div>
  );
}

function DiagramView({ onClose }: { onClose: () => void }) {
  const [topic, setTopic] = useState('');
  const [diagram, setDiagram] = useState<Diagram | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    setError('');
    setLoading(true);
    setDiagram(null);
    setSelected(null);
    try {
      const raw = await window.jarvis.diagram(topic);
      setDiagram(diagramSchema.parse(raw));
    } catch (e) { setError(e instanceof Error ? e.message : 'Diagram creation failed.'); }
    finally { setLoading(false); }
  }

  const selectedNode = diagram?.nodes.find(node => node.id === selected);

  return (
    <div className="page-view">
      <header className="page-header"><div><span className="eyebrow">Visual learning</span><h1>Interactive diagram</h1></div><button onClick={onClose}>Close</button></header>
      {!diagram ? (
        <div className="form-card diagram-form">
          <label>Topic or lesson text<textarea value={topic} onChange={e => setTopic(e.target.value)} placeholder="Describe a topic or paste lesson text to map." /></label>
          <ErrorNotice error={error} retry={topic.trim() ? generate : undefined} />
          {loading ? <div className="loading-line"><span />Building diagram</div> : <button className="primary wide" onClick={generate} disabled={!topic.trim()}>Create diagram</button>}
        </div>
      ) : (
        <div className="diagram-layout">
          <div className="diagram-toolbar"><strong>{diagram.title}</strong><div><button onClick={() => setZoom(v => Math.max(.7, v - .15))}>−</button><span>{Math.round(zoom * 100)}%</span><button onClick={() => setZoom(v => Math.min(1.8, v + .15))}>+</button><button onClick={() => { setZoom(1); setSelected(null); }}>Reset</button></div></div>
          <div className="diagram-canvas" onWheel={e => { e.preventDefault(); setZoom(v => Math.min(1.8, Math.max(.7, v + (e.deltaY < 0 ? .1 : -.1)))); }}>
            <svg viewBox="0 0 800 500" style={{ transform: `scale(${zoom})` }} role="img" aria-label={diagram.title}>
              <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#6676a4" /></marker></defs>
              {diagram.edges.map((edge, index) => {
                const from = diagram.nodes.find(n => n.id === edge.from);
                const to = diagram.nodes.find(n => n.id === edge.to);
                if (!from || !to) return null;
                const mx = (from.x + to.x) / 2;
                const my = (from.y + to.y) / 2;
                return <g key={index}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#6676a4" strokeWidth="2" markerEnd="url(#arrow)" /><text x={mx} y={my - 8} textAnchor="middle" className="edge-label">{edge.label}</text></g>;
              })}
              {diagram.nodes.map(node => (
                <g key={node.id} className={`diagram-node ${selected === node.id ? 'selected' : ''}`} role="button" tabIndex={0} onClick={() => setSelected(node.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setSelected(node.id); }}>
                  <rect x={node.x - 70} y={node.y - 32} width="140" height="64" rx="18" />
                  <text x={node.x} y={node.y + 5} textAnchor="middle">{node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}</text>
                </g>
              ))}
            </svg>
          </div>
          {selectedNode && <aside className="node-detail"><button onClick={() => setSelected(null)} aria-label="Close node details">×</button><span>Selected concept</span><h2>{selectedNode.label}</h2><p>{selectedNode.explanation}</p></aside>}
          <div className="diagram-footer"><button onClick={onClose}>Back to conversation</button><button className="diagram-new" onClick={() => setDiagram(null)}>Create another diagram</button></div>
        </div>
      )}
    </div>
  );
}

function HistoryView({ messages }: { messages: Message[] }) {
  if (messages.length === 0) return <div className="page-view"><header className="page-header"><div><span className="eyebrow">Current session</span><h1>Conversation</h1></div></header><div className="empty-state"><h2>No conversation yet</h2><p>Questions and JARVIS responses from this session will appear here.</p></div></div>;
  return <div className="page-view"><header className="page-header"><div><span className="eyebrow">Current session</span><h1>Conversation</h1></div></header><div className="history-list">{messages.map((message, index) => <article className={`message ${message.role}`} key={index}><div className="message-label">{message.role === 'user' ? 'You' : 'JARVIS'}</div><p>{message.text}</p></article>)}</div></div>;
}

function SettingsView({ onSaved }: { onSaved: () => void }) {
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [groqApiKey, setGroqApiKey] = useState('');
  const [chatModel, setChatModel] = useState('');
  const [whisperModel, setWhisperModel] = useState('');
  const [vapiPublicKey, setVapiPublicKey] = useState('');
  const [vapiAssistantId, setVapiAssistantId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    window.jarvis.settingsGet().then(value => {
      setConfig(value);
      setChatModel(String(value.chatModel || 'llama-3.3-70b-versatile'));
      setWhisperModel(String(value.whisperModel || 'whisper-large-v3-turbo'));
      setVapiPublicKey(String(value.vapiPublicKey || ''));
      setVapiAssistantId(String(value.vapiAssistantId || ''));
    });
  }, []);

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      await window.jarvis.settingsSave({ groqApiKey: groqApiKey || undefined, chatModel, whisperModel, vapiPublicKey, vapiAssistantId });
      setGroqApiKey('');
      setSaved(true);
      onSaved();
    } finally { setSaving(false); }
  }

  return (
    <div className="page-view">
      <header className="page-header"><div><span className="eyebrow">Provider setup</span><h1>Settings</h1></div></header>
      <div className="settings-layout">
        <section className="settings-card">
          <div className="settings-title"><span className="status-dot" /><div><h2>Groq</h2><p>{config.groqConfigured ? 'Configured' : 'Not configured'}</p></div></div>
          <label>API key<div className="secret-input"><input type="password" value={groqApiKey} onChange={e => setGroqApiKey(e.target.value)} placeholder={config.groqConfigured ? 'Key stored securely ••••••••' : 'gsk_...'} autoComplete="off" /></div></label>
          <label>Text model<input value={chatModel} onChange={e => setChatModel(e.target.value)} placeholder="llama-3.3-70b-versatile" /></label>
          <label>Audio model<input value={whisperModel} onChange={e => setWhisperModel(e.target.value)} placeholder="whisper-large-v3-turbo" /></label>
        </section>
        <section className="settings-card">
          <div className="settings-title"><span className="status-dot optional" /><div><h2>Vapi live voice</h2><p>{config.vapiConfigured ? 'Configured' : 'Optional'}</p></div></div>
          <label>Public key<input type="password" value={vapiPublicKey} onChange={e => setVapiPublicKey(e.target.value)} autoComplete="off" /></label>
          <label>Assistant ID<input value={vapiAssistantId} onChange={e => setVapiAssistantId(e.target.value)} /></label>
          <p className="field-help">The private Vapi API key is not required for live web voice. Groq transcription still works without Vapi.</p>
        </section>
      </div>
      <section className="privacy-note"><strong>Privacy</strong><p>Prompt text, lesson text and recorded audio are sent to the providers configured above. JARVIS does not collect names or analytics. Provider secrets remain in the Electron main process.</p></section>
      <div className="settings-save">{saved && <span className="saved">Settings saved</span>}<button className="primary" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save settings'}</button></div>
    </div>
  );
}
