import { Calculator, ExternalLink, FolderPlus, Globe, Loader2 } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { WebCollectorPanel } from './WebCollectorPanel';
import type { CollectedSource, SourceCategory, SourceCitation, TaskKind } from '../lib/types';
import { safeUrl } from '../lib/validation';

interface ToolsViewProps {
  savedSources: CollectedSource[];
  onSaveSource: (input: {
    title: string;
    url: string;
    category: SourceCategory;
    summary?: string;
    keyPoints?: string[];
  }) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
  onSaveSearchToDrive: (title: string, content: string) => Promise<void>;
  onAddExtractedTask: (input: {
    title: string;
    kind: TaskKind;
    dueDate: string;
    subjectName?: string;
  }) => Promise<void>;
  onAddExtractedSubject: (input: {
    name: string;
    code?: string;
    lecturerName?: string;
    lecturerEmail?: string;
  }) => Promise<void>;
}

interface CalcEntry {
  expression: string;
  mode: string;
  result: string;
}

export function ToolsView({
  savedSources,
  onSaveSource,
  onDeleteSource,
  onSaveSearchToDrive,
  onAddExtractedTask,
  onAddExtractedSubject,
}: ToolsViewProps) {
  const [section, setSection] = useState<'collector' | 'search_calc'>('collector');
  const [expression, setExpression] = useState('x^3 + 4*x^2 - 7*x');
  const [calcMode, setCalcMode] = useState<'evaluate' | 'derivative' | 'simplify'>('derivative');
  const [calcResult, setCalcResult] = useState<string | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);
  const [history, setHistory] = useState<CalcEntry[]>([]);

  const [query, setQuery] = useState('');
  const [searchAnswer, setSearchAnswer] = useState<string | null>(null);
  const [searchSources, setSearchSources] = useState<SourceCitation[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const runCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expression.trim()) return;
    setCalcBusy(true);
    setCalcError(null);
    setCalcResult(null);
    try {
      const res = await fetch('/api/calculator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expression, mode: calcMode, variable: 'x' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Calculation failed.');
      }
      setCalcResult(String(data.result));
      setHistory((prev) => [{ expression, mode: calcMode, result: String(data.result) }, ...prev.slice(0, 7)]);
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : 'Unable to evaluate.');
    } finally {
      setCalcBusy(false);
    }
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchBusy(true);
    setSearchError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Study search failed.');
      }
      setSearchAnswer(data.answer);
      setSearchSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchBusy(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!searchAnswer) return;
    const sourcesBlock = searchSources.map((s) => `- ${s.title || s.url}: ${s.url}`).join('\n');
    const body = `${searchAnswer}\n\nSources:\n${sourcesBlock}`;
    try {
      await onSaveSearchToDrive(`Study Notes - ${query.trim() || 'Research'}`, body);
      setSavedNotice('Saved research notes to your Google Drive ScholarDesk folder.');
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : 'Could not save to Drive.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
        <button
          type="button"
          onClick={() => setSection('collector')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            section === 'collector' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Website collector
        </button>
        <button
          type="button"
          onClick={() => setSection('search_calc')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            section === 'search_calc' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Calculator & web search
        </button>
      </div>

      {section === 'collector' ? (
        <WebCollectorPanel
          savedSources={savedSources}
          onSaveSource={onSaveSource}
          onDeleteSource={onDeleteSource}
          onSaveToDrive={onSaveSearchToDrive}
          onAddExtractedTask={onAddExtractedTask}
          onAddExtractedSubject={onAddExtractedSubject}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Calculator */}
      <section className="xl:col-span-5 bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-[#e4e7ec]">
          <Calculator className="w-4 h-4 text-[#1d4ed8]" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Math calculator</h2>
            <p className="text-xs text-slate-500">Arithmetic, matrices, algebra simplification, and derivatives.</p>
          </div>
        </div>

        <form onSubmit={runCalc} className="mt-5 space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['evaluate', 'derivative', 'simplify'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setCalcMode(m)}
                className={`flex-1 py-1.5 text-xs font-medium rounded capitalize transition-colors ${
                  calcMode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Expression</label>
            <input
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              placeholder="e.g. (12 * 1.08^5) or det([[2,1],[3,4]])"
              className="w-full px-3 py-2.5 text-sm font-mono border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
            />
          </div>

          <button
            type="submit"
            disabled={calcBusy}
            className="w-full h-10 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 rounded-md transition-colors"
          >
            {calcBusy ? 'Solving...' : 'Solve'}
          </button>

          {calcResult !== null && (
            <div className="p-4 rounded-md bg-[#f8f9fb] border border-[#e4e7ec]">
              <div className="text-xs text-slate-500">Result</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums break-all">
                {calcResult}
              </div>
            </div>
          )}

          {calcError && (
            <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {calcError}
            </div>
          )}
        </form>

        {history.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[#e4e7ec]">
            <h3 className="text-xs font-semibold text-slate-700 mb-2.5">Recent calculations</h3>
            <ul className="divide-y divide-[#e4e7ec] text-xs">
              {history.map((item, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between gap-3">
                  <span className="font-mono text-slate-600 truncate">
                    {item.mode}: {item.expression}
                  </span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                    = {item.result}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Web Study Material Browser */}
      <section className="xl:col-span-7 bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-[#e4e7ec]">
          <Globe className="w-4 h-4 text-[#1d4ed8]" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Web study browser</h2>
            <p className="text-xs text-slate-500">Search tutorials, documentation, and exam guides with real web citations.</p>
          </div>
        </div>

        <form onSubmit={runSearch} className="mt-5 flex items-center gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Java Collections HashMap vs TreeMap tutorial"
            className="flex-1 px-3.5 py-2.5 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
          />
          <button
            type="submit"
            disabled={searchBusy || !query.trim()}
            className="h-10 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {searchBusy ? 'Searching...' : 'Search'}
          </button>
        </form>

        {searchBusy && (
          <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" />
            <span>Searching study resources...</span>
          </div>
        )}

        {searchError && (
          <div role="alert" className="mt-5 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
            {searchError}
          </div>
        )}

        {searchAnswer && !searchBusy && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#e4e7ec]">
              <h3 className="text-sm font-semibold text-slate-900">Study summary</h3>
              <button
                type="button"
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d4ed8] hover:underline whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Save to Drive</span>
              </button>
            </div>
            {savedNotice && (
              <p className="text-xs text-slate-700 bg-[#f8f9fb] border border-[#e4e7ec] rounded-md px-3 py-2">
                {savedNotice}
              </p>
            )}
            <div className="scholar-prose text-sm text-slate-800">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{searchAnswer}</ReactMarkdown>
            </div>

            {searchSources.length > 0 && (
              <div className="pt-4 border-t border-[#e4e7ec]">
                <h4 className="text-xs font-semibold text-slate-700 mb-2">Sources</h4>
                <ul className="space-y-1.5">
                  {searchSources.map((src, idx) => {
                    const href = safeUrl(src.url);
                    if (!href) return null;
                    return (
                      <li key={idx}>
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#1d4ed8] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-md">{src.title || src.url}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
      )}
    </div>
  );
}
