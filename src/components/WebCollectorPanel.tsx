import {
  BookmarkPlus,
  Download,
  ExternalLink,
  FolderPlus,
  Globe,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CollectedSource,
  SourceCategory,
  TaskKind,
  WebExtractionResult,
} from '../lib/types';
import { safeUrl } from '../lib/validation';

interface WebCollectorPanelProps {
  savedSources: CollectedSource[];
  onSaveSource: (input: {
    title: string;
    url: string;
    category: SourceCategory;
    summary?: string;
    keyPoints?: string[];
  }) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
  onSaveToDrive: (title: string, content: string) => Promise<void>;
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

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function WebCollectorPanel({
  savedSources,
  onSaveSource,
  onDeleteSource,
  onSaveToDrive,
  onAddExtractedTask,
  onAddExtractedSubject,
}: WebCollectorPanelProps) {
  const [mode, setMode] = useState<'urls' | 'discover'>('urls');
  const [urlsText, setUrlsText] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<WebExtractionResult | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [savedIndexes, setSavedIndexes] = useState<Set<number>>(new Set());

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavedIndexes(new Set());

    const urls = urlsText
      .split(/[\n,\s]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    if (mode === 'urls' && urls.length === 0) {
      setError('Paste at least one website URL (https://...) to collect data from.');
      return;
    }
    if (mode === 'discover' && !topic.trim()) {
      setError('Enter a study topic to discover and collect data from websites.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          urls: mode === 'urls' ? urls : [],
          topic: topic.trim(),
        }),
      });
      const data = (await res.json()) as WebExtractionResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not collect website data.');
      }
      setExtracted(data);
      if (!data.items || data.items.length === 0) {
        setNotice('No structured items were extracted. Try another URL or more specific focus.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Website collection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveItem = async (item: WebExtractionResult['items'][number], idx: number) => {
    await onSaveSource({
      title: item.title,
      url: item.url,
      category: item.category,
      summary: item.summary,
      keyPoints: item.keyPoints,
    });
    setSavedIndexes((prev) => new Set(prev).add(idx));
    setNotice(`Saved "${item.title}" to your collected website data.`);
  };

  const handleSaveItemToDrive = async (item: WebExtractionResult['items'][number]) => {
    const content = [
      item.title,
      `Source: ${item.url}`,
      `Category: ${item.category.replace('_', ' ')}`,
      '',
      'Summary:',
      item.summary,
      '',
      'Key Points:',
      ...item.keyPoints.map((kp) => `- ${kp}`),
    ].join('\n');
    await onSaveToDrive(`Web Data - ${item.title}`, content);
    setNotice(`Saved "${item.title}" to Google Drive ScholarDesk folder.`);
  };

  const filteredSaved = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return savedSources;
    return savedSources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q) ||
        (s.summary ?? '').toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q),
    );
  }, [savedSources, filterQuery]);

  const handleExportJson = () => {
    const exportRows = filteredSaved.map((s) => ({
      title: s.title,
      url: s.url,
      category: s.category,
      summary: s.summary ?? '',
      keyPoints: s.keyPoints ?? [],
    }));
    downloadFile(
      'scholardesk-web-data.json',
      JSON.stringify(exportRows, null, 2),
      'application/json',
    );
  };

  const handleExportCsv = () => {
    const header = ['Title', 'URL', 'Category', 'Summary', 'Key Points'].join(',');
    const rows = filteredSaved.map((s) =>
      [
        csvCell(s.title),
        csvCell(s.url),
        csvCell(s.category),
        csvCell(s.summary ?? ''),
        csvCell((s.keyPoints ?? []).join(' | ')),
      ].join(','),
    );
    downloadFile('scholardesk-web-data.csv', [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* Extraction Form */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#e4e7ec]">
          <div className="flex items-start gap-2.5">
            <Globe className="w-4 h-4 text-[#1d4ed8] mt-1 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Website data collector</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Extract structured study notes, facts, subjects, and assignment or exam dates directly from websites.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setMode('urls')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'urls' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              From URLs
            </button>
            <button
              type="button"
              onClick={() => setMode('discover')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'discover' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Discover sites
            </button>
          </div>
        </div>

        <form onSubmit={handleCollect} className="mt-5 space-y-4">
          {mode === 'urls' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Website URLs (one per line, up to 10)
              </label>
              <textarea
                rows={3}
                value={urlsText}
                onChange={(e) => setUrlsText(e.target.value)}
                placeholder={'https://docs.oracle.com/javase/tutorial/java/concepts/\nhttps://en.wikipedia.org/wiki/Big_O_notation'}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {mode === 'urls' ? 'What data should be extracted? (optional)' : 'Topic or websites to collect data for'}
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                mode === 'urls'
                  ? 'e.g. Extract key definitions, syllabus dates, and code examples'
                  : 'e.g. Computer networks OSI model notes and exam definitions'
              }
              className="w-full px-3.5 py-2.5 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Collecting from websites...' : 'Collect website data'}</span>
            </button>
            {notice && <span className="text-xs text-emerald-700">{notice}</span>}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
        </form>

        {/* Extracted Preview Results */}
        {extracted && extracted.items.length > 0 && (
          <div className="mt-6 pt-6 border-t border-[#e4e7ec] space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Extracted results ({extracted.items.length})
              </h3>
              <span className="text-xs text-slate-500">Review before saving to your collection or memory</span>
            </div>

            {extracted.items.map((item, idx) => {
              const href = safeUrl(item.url);
              const isSaved = savedIndexes.has(idx);
              return (
                <article key={`${item.url}-${idx}`} className="pt-5 first:pt-0 border-t first:border-t-0 border-[#e4e7ec] space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="capitalize">{item.category.replace('_', ' ')}</span>
                        {href && (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline truncate max-w-sm"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{item.url}</span>
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => void handleSaveItem(item, idx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md whitespace-nowrap"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>{isSaved ? 'Saved' : 'Save data'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveItemToDrive(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md whitespace-nowrap"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Drive</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{item.summary}</p>

                  {item.keyPoints.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 leading-relaxed">
                      {item.keyPoints.map((kp, pIdx) => (
                        <li key={pIdx}>{kp}</li>
                      ))}
                    </ul>
                  )}

                  {item.extractedTasks && item.extractedTasks.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <p className="text-xs font-medium text-slate-600">Detected deadlines</p>
                      <div className="divide-y divide-[#e4e7ec] border-t border-b border-[#e4e7ec]">
                        {item.extractedTasks.map((t, tIdx) => (
                          <div key={tIdx} className="py-2 flex items-center justify-between gap-3 text-xs">
                            <span className="text-slate-800">
                              <span className="font-medium">{t.title}</span> · {t.kind} ·{' '}
                              <span className="font-mono tabular-nums">{t.dueDate}</span>
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await onAddExtractedTask(t);
                                setNotice(`Added deadline "${t.title}" to your memory.`);
                              }}
                              className="inline-flex items-center gap-1 font-medium text-[#1d4ed8] hover:underline whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add deadline</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.extractedSubjects && item.extractedSubjects.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <p className="text-xs font-medium text-slate-600">Detected subjects</p>
                      <div className="divide-y divide-[#e4e7ec] border-t border-b border-[#e4e7ec]">
                        {item.extractedSubjects.map((s, sIdx) => (
                          <div key={sIdx} className="py-2 flex items-center justify-between gap-3 text-xs">
                            <span className="text-slate-800">
                              <span className="font-medium">{s.name}</span>
                              {s.code ? ` · ${s.code}` : ''}
                              {s.lecturerName ? ` · ${s.lecturerName}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await onAddExtractedSubject(s);
                                setNotice(`Added subject "${s.name}" to your memory.`);
                              }}
                              className="inline-flex items-center gap-1 font-medium text-[#1d4ed8] hover:underline whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add subject</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Persistent Saved Collection Table */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e4e7ec]">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Saved web data collection <span className="font-mono text-xs text-slate-500 tabular-nums ml-1">({savedSources.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Stored permanently in your account and exportable as CSV or JSON.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter saved sites..."
              className="px-3 py-1.5 text-xs border border-[#d0d5dd] rounded-md w-44"
            />
            {filteredSaved.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </>
            )}
          </div>
        </div>

        {filteredSaved.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            {savedSources.length === 0
              ? 'No website data collected yet. Paste a URL or discover study websites above.'
              : 'No saved records match your filter.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Title & source</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Summary</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e7ec]">
                {filteredSaved.map((src) => {
                  const href = safeUrl(src.url);
                  return (
                    <tr key={src.id} className="hover:bg-[#f8f9fb] align-top">
                      <td className="py-3 pr-4 max-w-[240px]">
                        <div className="font-medium text-slate-900 truncate">{src.title}</div>
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            referrerPolicy="no-referrer"
                            className="inline-flex items-center gap-1 text-xs text-[#1d4ed8] hover:underline truncate max-w-[220px] mt-0.5"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.url}</span>
                          </a>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 capitalize whitespace-nowrap">
                        {src.category.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 leading-relaxed max-w-md">
                        {src.summary || '—'}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={async () => {
                            const content = [
                              src.title,
                              `Source: ${src.url}`,
                              '',
                              src.summary ?? '',
                              '',
                              ...(src.keyPoints ?? []).map((p) => `- ${p}`),
                            ].join('\n');
                            await onSaveToDrive(`Web Data - ${src.title}`, content);
                            setNotice(`Saved "${src.title}" to Google Drive.`);
                          }}
                          className="text-xs text-[#1d4ed8] hover:underline"
                        >
                          Drive
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSource(src.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
