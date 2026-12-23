import { ArrowUp, ExternalLink, Loader2, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { AcademicTask, ApprovalRequest, ChatMessage } from '../lib/types';
import { safeUrl } from '../lib/validation';

interface AssistantViewProps {
  messages: ChatMessage[];
  pendingApprovals: ApprovalRequest[];
  upcomingTasks: AcademicTask[];
  isSending: boolean;
  error: string | null;
  onSend: (text: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onOpenApproval: (req: ApprovalRequest) => void;
  onJumpToTab: (tab: 'schedule' | 'memory' | 'approvals') => void;
}

const QUICK_PROMPTS = [
  'I have a Java assignment due tomorrow. Help me organize it, set a reminder, and prepare an outline.',
  'Search the web for concise study materials on Big-O notation and time complexity.',
  'Calculate the derivative of x^3 + 4*x^2 - 7*x and explain each step.',
  'Draft an email to my lecturer requesting a 2-day extension for my assignment.',
];

export function AssistantView({
  messages,
  pendingApprovals,
  upcomingTasks,
  isSending,
  error,
  onSend,
  onClearHistory,
  onOpenApproval,
  onJumpToTab,
}: AssistantViewProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    setDraft('');
    await onSend(text);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 h-[calc(100vh-7.5rem)] min-h-[540px]">
      {/* Chat Pane */}
      <section className="xl:col-span-8 bg-white border border-[#e4e7ec] rounded-lg flex flex-col overflow-hidden">
        <div className="px-6 py-3.5 border-b border-[#e4e7ec] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Student Assistant Agent</h2>
            <p className="text-xs text-slate-500">
              Gemini answers · Web search · Calculator · Google Drive · Persistent memory
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear chat</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {messages.length === 0 && (
            <div className="py-8 max-w-2xl">
              <h3 className="text-xl font-semibold text-slate-900">How can I organize your studies today?</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Tell me about an assignment, exam, math problem, or topic to research. I save deadlines and study reminders automatically and always queue sensitive actions for your approval.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSend(prompt)}
                    disabled={isSending}
                    className="text-left p-3.5 rounded-md border border-[#e4e7ec] hover:border-[#1d4ed8]/50 hover:bg-[#f8f9fb] text-xs leading-relaxed text-slate-700 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="text-[11px] font-medium text-slate-500 mb-1">
                {msg.role === 'user' ? 'You' : 'ScholarDesk Agent'}
              </div>
              <div
                className={`max-w-[92%] rounded-lg px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#0f172a] text-white'
                    : 'bg-[#f8f9fb] border border-[#e4e7ec] text-slate-800'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                ) : (
                  <div className="scholar-prose">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>

              {msg.role === 'assistant' && msg.toolActions && msg.toolActions.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  {msg.toolActions.map((act, idx) => (
                    <span key={`${msg.id}-t-${idx}`} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{act}</span>
                    </span>
                  ))}
                </div>
              )}

              {msg.role === 'assistant' && msg.sourceUrls && msg.sourceUrls.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {msg.sourceUrls.map((rawUrl, idx) => {
                    const href = safeUrl(rawUrl);
                    if (!href) return null;
                    let host = rawUrl;
                    try {
                      host = new URL(href).hostname.replace(/^www\./, '');
                    } catch {
                      host = rawUrl;
                    }
                    return (
                      <a
                        key={`${msg.id}-s-${idx}`}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{host}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {isSending && (
            <div className="flex items-center gap-2.5 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" />
              <span>Working with your tools and study memory...</span>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-[#e4e7ec] bg-white">
          <div className="flex items-end gap-3">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(e);
                }
              }}
              placeholder="Ask a study question, log a deadline, solve math, or draft a lecturer email..."
              className="flex-1 resize-none px-3.5 py-2.5 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
            />
            <button
              type="submit"
              disabled={isSending || !draft.trim()}
              className="h-10 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowUp className="w-4 h-4" />
              <span>Send</span>
            </button>
          </div>
        </form>
      </section>

      {/* Right Context Rail */}
      <aside className="xl:col-span-4 flex flex-col gap-6 overflow-y-auto">
        <section className="bg-white border border-[#e4e7ec] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e4e7ec]">
            <h3 className="text-sm font-semibold text-slate-900">Awaiting your approval</h3>
            <button
              type="button"
              onClick={() => onJumpToTab('approvals')}
              className="text-xs font-medium text-[#1d4ed8] hover:underline whitespace-nowrap"
            >
              View all
            </button>
          </div>
          {pendingApprovals.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500 leading-relaxed">
              No actions waiting. Submissions, lecturer emails, deletions, and calendar changes will pause here for your confirmation.
            </p>
          ) : (
            <ul className="divide-y divide-[#e4e7ec] mt-1">
              {pendingApprovals.slice(0, 4).map((req) => (
                <li key={req.id} className="py-3 flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{req.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{req.summary}</p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenApproval(req)}
                      className="px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors whitespace-nowrap"
                    >
                      Review & approve
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-[#e4e7ec] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e4e7ec]">
            <h3 className="text-sm font-semibold text-slate-900">Upcoming deadlines</h3>
            <button
              type="button"
              onClick={() => onJumpToTab('memory')}
              className="text-xs font-medium text-[#1d4ed8] hover:underline whitespace-nowrap"
            >
              Manage
            </button>
          </div>
          {upcomingTasks.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500 leading-relaxed">
              No active assignments or exams saved yet. Try saying: &ldquo;I have a Java assignment due tomorrow.&rdquo;
            </p>
          ) : (
            <ul className="divide-y divide-[#e4e7ec] mt-1">
              {upcomingTasks.slice(0, 6).map((task) => (
                <li key={task.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">{task.title}</p>
                    <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                      {task.dueDate.slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {task.kind === 'exam' ? 'Exam' : 'Assignment'}
                    {task.subjectName ? ` · ${task.subjectName}` : ''}
                    {` · ${task.status.replace(/_/g, ' ')}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
