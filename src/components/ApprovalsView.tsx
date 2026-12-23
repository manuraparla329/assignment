import { Bell, CheckCircle2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ApprovalRequest, Reminder, ReminderStatus } from '../lib/types';

interface ApprovalsViewProps {
  approvals: ApprovalRequest[];
  reminders: Reminder[];
  notificationPermission: NotificationPermission | 'unsupported';
  onOpenApproval: (req: ApprovalRequest) => void;
  onEnableNotifications: () => Promise<void>;
  onSendTestNotification: () => void;
  onAddReminder: (input: { title: string; message?: string; remindAt: string }) => Promise<void>;
  onUpdateReminderStatus: (id: string, status: ReminderStatus) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
}

export function ApprovalsView({
  approvals,
  reminders,
  notificationPermission,
  onOpenApproval,
  onEnableNotifications,
  onSendTestNotification,
  onAddReminder,
  onUpdateReminderStatus,
  onDeleteReminder,
}: ApprovalsViewProps) {
  const [remTitle, setRemTitle] = useState('');
  const [remMsg, setRemMsg] = useState('');
  const [remAt, setRemAt] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));

  const pending = approvals.filter((a) => a.status === 'pending');
  const resolved = approvals.filter((a) => a.status !== 'pending');

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    await onAddReminder({
      title: remTitle.trim(),
      message: remMsg.trim() || undefined,
      remindAt: remAt,
    });
    setRemTitle('');
    setRemMsg('');
  };

  return (
    <div className="space-y-8">
      {/* Human Approvals Queue */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="pb-4 border-b border-[#e4e7ec]">
          <h2 className="text-base font-semibold text-slate-900">Human approval queue</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Submitting assignments, sending emails to lecturers, deleting study materials, and modifying important schedules always require your approval here.
          </p>
        </div>

        {pending.length === 0 ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900">All clear — no pending approvals</p>
            <p className="text-xs text-slate-500 mt-1">Any sensitive action requested by the agent will appear here first.</p>
          </div>
        ) : (
          <ul className="divide-y divide-[#e4e7ec] mt-2">
            {pending.map((req) => (
              <li key={req.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-amber-600 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{req.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{req.summary}</p>
                    <p className="text-xs text-slate-500 mt-1 capitalize">
                      {req.actionType.replace(/_/g, ' ')}
                      {req.recipientEmail ? ` · To: ${req.recipientEmail}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenApproval(req)}
                  className="px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Review & approve
                </button>
              </li>
            ))}
          </ul>
        )}

        {resolved.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[#e4e7ec]">
            <h3 className="text-xs font-semibold text-slate-600 mb-2">History</h3>
            <ul className="divide-y divide-[#e4e7ec] text-xs">
              {resolved.slice(0, 12).map((req) => (
                <li key={req.id} className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-800 truncate">{req.title}</span>
                  <span
                    className={`font-medium capitalize shrink-0 ${
                      req.status === 'executed' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {req.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Notification Reminders */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <div className="pb-4 border-b border-[#e4e7ec] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Deadline reminders & notifications</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Browser alert status: <span className="font-medium text-slate-700">{notificationPermission}</span>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Enable browser alerts</span>
              </button>
            )}
            {notificationPermission === 'granted' && (
              <button
                type="button"
                onClick={onSendTestNotification}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md whitespace-nowrap"
              >
                Send test alert
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleCreateReminder} className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <input
            type="text"
            required
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder title"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="text"
            value={remMsg}
            onChange={(e) => setRemMsg(e.target.value)}
            placeholder="Details (optional)"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="datetime-local"
            required
            value={remAt}
            onChange={(e) => setRemAt(e.target.value)}
            className="px-2.5 py-2 text-xs font-mono border border-[#d0d5dd] rounded-md"
          />
          <button
            type="submit"
            className="h-[38px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add reminder</span>
          </button>
        </form>

        {reminders.length === 0 ? (
          <p className="mt-5 pt-5 border-t border-[#e4e7ec] text-xs text-slate-500">
            No deadline reminders saved yet.
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-[#e4e7ec] border-t border-[#e4e7ec]">
            {reminders
              .slice()
              .sort((a, b) => a.remindAt.localeCompare(b.remindAt))
              .map((rem) => (
                <li key={rem.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`text-sm font-medium ${rem.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {rem.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {rem.remindAt.replace('T', ' ')}
                      {rem.message ? ` · ${rem.message}` : ''}
                      {` · ${rem.status}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {rem.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onUpdateReminderStatus(rem.id, 'completed')}
                        className="font-medium text-emerald-700 hover:underline"
                      >
                        Mark done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
