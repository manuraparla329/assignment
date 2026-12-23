import { AlertTriangle, Calendar, FileCheck2, Mail, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApprovalRequest } from '../lib/types';

interface ApprovalModalProps {
  request: ApprovalRequest | null;
  onClose: () => void;
  onApprove: (req: ApprovalRequest, edits?: { recipientEmail?: string; emailSubject?: string; emailBody?: string }) => Promise<void>;
  onReject: (req: ApprovalRequest) => Promise<void>;
}

export function ApprovalModal({ request, onClose, onApprove, onReject }: ApprovalModalProps) {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (request) {
      setRecipientEmail(request.recipientEmail ?? '');
      setEmailSubject(request.emailSubject ?? '');
      setEmailBody(request.emailBody ?? '');
      setError(null);
      setBusy(false);
    }
  }, [request]);

  if (!request) return null;

  const isDestructive = request.actionType === 'delete_drive_file' || request.calendarOperation === 'delete';

  const headerMeta = (() => {
    switch (request.actionType) {
      case 'submit_assignment':
        return { label: 'Assignment submission', Icon: FileCheck2, confirmText: 'Approve & mark submitted' };
      case 'send_email':
        return { label: 'Send email via Gmail', Icon: Mail, confirmText: 'Confirm & send email' };
      case 'delete_drive_file':
        return { label: 'Delete Google Drive file', Icon: Trash2, confirmText: 'Permanently delete' };
      case 'update_calendar_event':
        return {
          label: `Google Calendar (${request.calendarOperation ?? 'create'})`,
          Icon: Calendar,
          confirmText:
            request.calendarOperation === 'delete'
              ? 'Delete calendar event'
              : request.calendarOperation === 'update'
              ? 'Save schedule change'
              : 'Add to Google Calendar',
        };
    }
  })();

  const Icon = headerMeta.Icon;

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onApprove(
        request,
        request.actionType === 'send_email'
          ? { recipientEmail: recipientEmail.trim(), emailSubject: emailSubject.trim(), emailBody }
          : undefined,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action could not be completed.');
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReject(request);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject request.');
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-[#e4e7ec] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e7ec] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon className={`w-4 h-4 shrink-0 ${isDestructive ? 'text-red-600' : 'text-[#1d4ed8]'}`} />
            <span className="text-xs font-medium text-slate-500 truncate">{headerMeta.label}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <h2 id="approval-modal-title" className="text-lg font-semibold text-slate-900">
              {request.title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{request.summary}</p>
          </div>

          {request.actionType === 'send_email' && (
            <div className="space-y-3 pt-2 border-t border-[#e4e7ec]">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Recipient email</label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
                  placeholder="lecturer@university.edu"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message body</label>
                <textarea
                  rows={5}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
                />
              </div>
            </div>
          )}

          {request.actionType === 'update_calendar_event' && (
            <dl className="pt-2 border-t border-[#e4e7ec] grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {request.eventStartIso && (
                <div>
                  <dt className="text-xs text-slate-500">Starts</dt>
                  <dd className="font-mono text-xs text-slate-900 tabular-nums mt-0.5">{request.eventStartIso}</dd>
                </div>
              )}
              {request.eventEndIso && (
                <div>
                  <dt className="text-xs text-slate-500">Ends</dt>
                  <dd className="font-mono text-xs text-slate-900 tabular-nums mt-0.5">{request.eventEndIso}</dd>
                </div>
              )}
              {request.eventLocation && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Location</dt>
                  <dd className="text-slate-900 mt-0.5">{request.eventLocation}</dd>
                </div>
              )}
            </dl>
          )}

          {isDestructive && (
            <div className="flex items-start gap-2.5 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>This action modifies or permanently removes live Google Workspace data and cannot be undone.</span>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#f8f9fb] border-t border-[#e4e7ec] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDecline}
            disabled={busy}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 border border-[#d0d5dd] bg-white rounded-md transition-colors whitespace-nowrap"
          >
            Reject
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={busy || (request.actionType === 'send_email' && !recipientEmail.trim())}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-md transition-colors disabled:opacity-50 whitespace-nowrap ${
                isDestructive ? 'bg-red-600 hover:bg-red-700' : 'bg-[#1d4ed8] hover:bg-[#1e40af]'
              }`}
            >
              {busy ? 'Working...' : headerMeta.confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
