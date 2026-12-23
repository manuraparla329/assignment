import { ExternalLink, FileText, FolderOpen, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DriveFile, Subject } from '../lib/types';
import { safeUrl } from '../lib/validation';

interface DriveViewProps {
  files: DriveFile[];
  subjects: Subject[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onCreateNote: (input: { title: string; content: string; subjectFolder?: string }) => Promise<void>;
  onQueueDeleteFile: (file: DriveFile) => Promise<void>;
  onReauth: () => void;
}

export function DriveView({
  files,
  subjects,
  loading,
  error,
  onRefresh,
  onCreateNote,
  onQueueDeleteFile,
  onReauth,
}: DriveViewProps) {
  const [title, setTitle] = useState('');
  const [subjectFolder, setSubjectFolder] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      await onCreateNote({
        title: title.trim(),
        content,
        subjectFolder: subjectFolder.trim() || undefined,
      });
      setTitle('');
      setContent('');
      setNotice('Study note saved to your Google Drive ScholarDesk folder.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save note to Drive.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e7ec] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Google Drive · Notes & assignments</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deleting any study material pauses for confirmation before removal.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div role="alert" className="mb-4 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3">
              <span>{error}</span>
              {error.toLowerCase().includes('expired') && (
                <button type="button" onClick={onReauth} className="font-semibold underline whitespace-nowrap">
                  Sign in again
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-md animate-pulse" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#d0d5dd] rounded-md">
              <FolderOpen className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">No ScholarDesk files in Drive yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Create a study note or assignment outline on the right to organize it in Google Drive.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Modified</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e7ec]">
                  {files.map((file) => {
                    const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                    const link = file.webViewLink ? safeUrl(file.webViewLink) : null;
                    return (
                      <tr key={file.id} className="hover:bg-[#f8f9fb]">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            {isFolder ? (
                              <FolderOpen className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span className="font-medium text-slate-900 truncate max-w-[260px]">
                              {file.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap space-x-3">
                          {link && (
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              className="inline-flex items-center gap-1 text-xs text-[#1d4ed8] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onQueueDeleteFile(file)}
                            className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="lg:col-span-5 bg-white border border-[#e4e7ec] rounded-lg p-6 h-fit">
        <h3 className="text-sm font-semibold text-slate-900">Create & organize study note</h3>
        <p className="text-xs text-slate-500 mt-1">
          Files are saved automatically inside your Google Drive <span className="font-medium text-slate-700">ScholarDesk</span> folder.
        </p>

        <form onSubmit={handleSave} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">File title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Java Inheritance Notes"
              className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject folder (optional)</label>
            <input
              type="text"
              list="subject-folder-list"
              value={subjectFolder}
              onChange={(e) => setSubjectFolder(e.target.value)}
              placeholder="e.g. CS201 Java"
              className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
            />
            <datalist id="subject-folder-list">
              {subjects.map((s) => (
                <option key={s.id} value={s.code ? `${s.code} ${s.name}` : s.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes or code draft</label>
            <textarea
              rows={8}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write lecture notes, assignment outline, or Java draft..."
              className="w-full px-3 py-2 text-sm font-mono border border-[#d0d5dd] rounded-md"
            />
          </div>

          {notice && (
            <p className="text-xs text-slate-700 bg-[#f8f9fb] border border-[#e4e7ec] rounded-md px-3 py-2">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving to Drive...' : 'Save to Google Drive'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
