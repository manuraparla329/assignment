import {
  Bell,
  BookOpen,
  CalendarDays,
  FolderOpen,
  LogOut,
  Menu,
  MessageSquare,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ApprovalModal } from './components/ApprovalModal';
import { ApprovalsView } from './components/ApprovalsView';
import { AssistantView } from './components/AssistantView';
import { DriveView } from './components/DriveView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MemoryView } from './components/MemoryView';
import { ScheduleView } from './components/ScheduleView';
import { SignedOutLanding } from './components/SignedOutLanding';
import { ToolsView } from './components/ToolsView';
import { googleSignIn, initAuth, logout, testConnection } from './lib/firebase';
import {
  createApprovalRequest,
  createCollectedSource,
  createReminder,
  createSubject,
  createTask,
  createTimetableSlot,
  ensureStudentProfile,
  fetchAllMemory,
  removeChatMessage,
  removeCollectedSource,
  removeReminder,
  removeSubject,
  removeTask,
  removeTimetableSlot,
  saveChatMessage,
  updateApprovalStatus,
  updateReminderStatus,
  updateStudentProfile,
  updateSubjectProgress,
  updateTaskFields,
} from './lib/firestoreStore';
import type {
  AcademicTask,
  ActiveTab,
  AgentResponse,
  ApprovalRequest,
  CalendarEvent,
  ChatMessage,
  CollectedSource,
  DriveFile,
  Reminder,
  StudentProfile,
  Subject,
  TimetableSlot,
} from './lib/types';
import {
  createCalendarEvent,
  createDriveNote,
  deleteCalendarEvent,
  deleteDriveFile,
  listCalendarEvents,
  listDriveFiles,
  sendGmailMessage,
  updateCalendarEvent,
  WorkspaceAuthError,
} from './lib/workspaceApi';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('assistant');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Persistent Firestore memory
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sources, setSources] = useState<CollectedSource[]>([]);
  const [memoryLoaded, setMemoryLoaded] = useState(false);

  // Live Google Workspace data
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Agent & Approval Modal
  const [isSendingAgent, setIsSendingAgent] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [modalRequest, setModalRequest] = useState<ApprovalRequest | null>(null);

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const refreshMemory = useCallback(async (uid: string, displayName: string, email: string) => {
    const prof = await ensureStudentProfile(uid, displayName, email);
    setProfile(prof);
    const data = await fetchAllMemory(uid);
    setSubjects(data.subjects);
    setTasks(data.tasks);
    setTimetable(data.timetable);
    setReminders(data.reminders);
    setApprovals(
      data.approvals.sort((a, b) => (a.status === 'pending' ? -1 : b.status === 'pending' ? 1 : 0)),
    );
    setMessages(
      data.messages.sort((a, b) => {
        const at = typeof a.createdAt === 'string' ? a.createdAt : (a.createdAt as { seconds?: number })?.seconds?.toString() ?? a.id;
        const bt = typeof b.createdAt === 'string' ? b.createdAt : (b.createdAt as { seconds?: number })?.seconds?.toString() ?? b.id;
        return at.localeCompare(bt);
      }),
    );
    setSources(data.sources);
    setMemoryLoaded(true);
  }, []);

  const refreshCalendar = useCallback(async (accessToken: string) => {
    setLoadingCalendar(true);
    setCalendarError(null);
    try {
      const items = await listCalendarEvents(accessToken);
      setCalendarEvents(items);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setCalendarError(err.message);
        setNeedsAuth(true);
      } else {
        setCalendarError(err instanceof Error ? err.message : 'Unable to load Google Calendar.');
      }
    } finally {
      setLoadingCalendar(false);
    }
  }, []);

  const refreshDrive = useCallback(async (accessToken: string) => {
    setLoadingDrive(true);
    setDriveError(null);
    try {
      const files = await listDriveFiles(accessToken);
      setDriveFiles(files);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setDriveError(err.message);
        setNeedsAuth(true);
      } else {
        setDriveError(err instanceof Error ? err.message : 'Unable to load Google Drive.');
      }
    } finally {
      setLoadingDrive(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth && user && token && !memoryLoaded) {
      void refreshMemory(user.uid, user.displayName || 'Student', user.email || '');
      void refreshCalendar(token);
      void refreshDrive(token);
    }
  }, [needsAuth, user, token, memoryLoaded, refreshMemory, refreshCalendar, refreshDrive]);

  // Lightweight browser reminder check every 30s
  useEffect(() => {
    if (needsAuth || notifPerm !== 'granted') return;
    const checkDue = () => {
      const now = Date.now();
      for (const rem of reminders) {
        if (rem.status !== 'active' || notifiedIdsRef.current.has(rem.id)) continue;
        const ts = new Date(rem.remindAt).getTime();
        if (!Number.isNaN(ts) && ts <= now + 60_000) {
          notifiedIdsRef.current.add(rem.id);
          try {
            new Notification(rem.title, {
              body: rem.message || `Due reminder: ${rem.remindAt.replace('T', ' ')}`,
            });
          } catch {
            // Browser blocked notification
          }
        }
      }
    };
    checkDue();
    const timer = window.setInterval(checkDue, 30_000);
    return () => window.clearInterval(timer);
  }, [needsAuth, notifPerm, reminders]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setToken(res.accessToken);
      setNeedsAuth(false);
      setMemoryLoaded(false);
    } catch (err) {
      setAuthNotice(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setProfile(null);
    setSubjects([]);
    setTasks([]);
    setTimetable([]);
    setReminders([]);
    setApprovals([]);
    setMessages([]);
    setSources([]);
    setCalendarEvents([]);
    setDriveFiles([]);
    setMemoryLoaded(false);
    setNeedsAuth(true);
  };

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'pending'),
    [approvals],
  );
  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'submitted' && t.status !== 'completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [tasks],
  );

  // Agent chat handler
  const handleSendAgent = async (text: string) => {
    if (!user || !token) return;
    setIsSendingAgent(true);
    setAgentError(null);
    try {
      const userMsg = await saveChatMessage(user.uid, { role: 'user', content: text });
      setMessages((prev) => [...prev, userMsg]);

      const memorySnapshot = {
        preferredStudyHours: profile
          ? `${profile.preferredStudyStart}–${profile.preferredStudyEnd} (${profile.dailyStudyHours}h/day)`
          : '18:00–21:00',
        subjects: subjects.map((s) => ({
          name: s.name,
          code: s.code,
          lecturerName: s.lecturerName,
          lecturerEmail: s.lecturerEmail,
          progressPercent: s.progressPercent,
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          title: t.title,
          kind: t.kind,
          subjectName: t.subjectName,
          dueDate: t.dueDate,
          status: t.status,
          progressPercent: t.progressPercent,
        })),
        timetable: timetable.map((s) => `${s.dayOfWeek} ${s.startTime}-${s.endTime} ${s.subjectName} (${s.slotType})`),
        upcomingCalendarEvents: calendarEvents.slice(0, 8).map((e) => ({
          id: e.id,
          title: e.summary,
          start: e.start?.dateTime ?? e.start?.date,
        })),
        driveFiles: driveFiles.slice(0, 12).map((f) => ({ id: f.id, name: f.name })),
        collectedWebSources: sources.slice(0, 10).map((s) => ({ title: s.title, url: s.url, category: s.category })),
      };

      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          memorySnapshot,
        }),
      });
      const data = (await res.json()) as AgentResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }

      // Persist memory mutations returned by safe agent tools
      for (const mut of data.pendingMutations ?? []) {
        if (mut.type === 'create_task') {
          const created = await createTask(user.uid, {
            title: String(mut.data.title ?? 'Assignment'),
            subjectName: mut.data.subjectName ? String(mut.data.subjectName) : undefined,
            kind: mut.data.kind === 'exam' ? 'exam' : 'assignment',
            dueDate: String(mut.data.dueDate ?? new Date().toISOString().slice(0, 10)),
            priority:
              mut.data.priority === 'low' || mut.data.priority === 'high' ? mut.data.priority : 'medium',
            notes: mut.data.notes ? String(mut.data.notes) : undefined,
          });
          setTasks((prev) => [...prev, created]);
        } else if (mut.type === 'create_reminder') {
          const created = await createReminder(user.uid, {
            title: String(mut.data.title ?? 'Study reminder'),
            message: mut.data.message ? String(mut.data.message) : undefined,
            remindAt: String(mut.data.remindAt ?? new Date().toISOString().slice(0, 16)),
          });
          setReminders((prev) => [...prev, created]);
        } else if (mut.type === 'create_subject') {
          const created = await createSubject(user.uid, {
            name: String(mut.data.name ?? 'Subject'),
            code: mut.data.code ? String(mut.data.code) : undefined,
            lecturerName: mut.data.lecturerName ? String(mut.data.lecturerName) : undefined,
            lecturerEmail: mut.data.lecturerEmail ? String(mut.data.lecturerEmail) : undefined,
          });
          setSubjects((prev) => [...prev, created]);
        } else if (mut.type === 'create_timetable_slot') {
          const created = await createTimetableSlot(user.uid, {
            dayOfWeek: mut.data.dayOfWeek as TimetableSlot['dayOfWeek'],
            startTime: String(mut.data.startTime ?? '18:00'),
            endTime: String(mut.data.endTime ?? '19:30'),
            subjectName: String(mut.data.subjectName ?? 'Study'),
            slotType: mut.data.slotType as TimetableSlot['slotType'],
            location: mut.data.location ? String(mut.data.location) : undefined,
          });
          setTimetable((prev) => [...prev, created]);
        } else if (mut.type === 'update_progress') {
          const targetName = String(mut.data.targetName ?? '').toLowerCase();
          const pct = Number(mut.data.progressPercent) || 0;
          if (mut.data.targetType === 'subject') {
            const match = subjects.find((s) => s.name.toLowerCase().includes(targetName));
            if (match) {
              await updateSubjectProgress(user.uid, match.id, pct);
              setSubjects((prev) => prev.map((s) => (s.id === match.id ? { ...s, progressPercent: pct } : s)));
            }
          } else {
            const match = tasks.find((t) => t.title.toLowerCase().includes(targetName));
            if (match) {
              await updateTaskFields(user.uid, match.id, { progressPercent: pct });
              setTasks((prev) => prev.map((t) => (t.id === match.id ? { ...t, progressPercent: pct } : t)));
            }
          }
        }
      }

      // Queue approval-gated actions in Firestore (NEVER executed silently!)
      for (const apr of data.pendingApprovals ?? []) {
        const created = await createApprovalRequest(user.uid, apr);
        setApprovals((prev) => [created, ...prev]);
      }

      if ((data.createdDriveFiles ?? []).length > 0) {
        void refreshDrive(token);
      }

      const assistantMsg = await saveChatMessage(user.uid, {
        role: 'assistant',
        content: data.reply,
        toolActions: data.toolActions,
        sourceUrls: data.sources.map((s) => s.url),
      });
      setMessages((prev) => [...prev, assistantMsg]);

      if ((data.pendingApprovals ?? []).length > 0) {
        showToast(`${data.pendingApprovals.length} action(s) awaiting your approval.`);
      }
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsSendingAgent(false);
    }
  };

  // Execute approved action ONLY after explicit modal confirmation
  const handleApproveRequest = async (
    req: ApprovalRequest,
    edits?: { recipientEmail?: string; emailSubject?: string; emailBody?: string },
  ) => {
    if (!user || !token) throw new Error('Please sign in again.');

    try {
      if (req.actionType === 'submit_assignment') {
        const match =
          tasks.find((t) => t.id === req.targetId) ||
          tasks.find((t) => req.title.toLowerCase().includes(t.title.toLowerCase()));
        if (match) {
          await updateTaskFields(user.uid, match.id, { status: 'submitted', progressPercent: 100 });
          setTasks((prev) =>
            prev.map((t) => (t.id === match.id ? { ...t, status: 'submitted', progressPercent: 100 } : t)),
          );
        }
        showToast(`Approved & marked "${req.title}" as submitted.`);
      } else if (req.actionType === 'send_email') {
        const to = edits?.recipientEmail || req.recipientEmail || '';
        const subject = edits?.emailSubject || req.emailSubject || 'Question regarding course';
        const body = edits?.emailBody ?? req.emailBody ?? '';
        if (!to) throw new Error('Recipient email address is required.');
        await sendGmailMessage(token, { to, subject, body });
        showToast(`Email sent to ${to}.`);
      } else if (req.actionType === 'delete_drive_file') {
        if (!req.targetId) throw new Error('Missing Google Drive file ID.');
        await deleteDriveFile(token, req.targetId);
        setDriveFiles((prev) => prev.filter((f) => f.id !== req.targetId));
        showToast('File permanently deleted from Google Drive.');
      } else if (req.actionType === 'update_calendar_event') {
        if (req.calendarOperation === 'delete') {
          if (!req.targetId) throw new Error('Missing calendar event ID.');
          await deleteCalendarEvent(token, req.targetId);
          setCalendarEvents((prev) => prev.filter((e) => e.id !== req.targetId));
          showToast('Calendar event removed.');
        } else if (req.calendarOperation === 'update' && req.targetId) {
          await updateCalendarEvent(token, req.targetId, {
            summary: req.title,
            description: req.summary,
            location: req.eventLocation,
            startIso: req.eventStartIso,
            endIso: req.eventEndIso,
          });
          await refreshCalendar(token);
          showToast('Google Calendar event updated.');
        } else {
          await createCalendarEvent(token, {
            summary: req.title,
            description: req.summary,
            location: req.eventLocation,
            startIso: req.eventStartIso || new Date(Date.now() + 86400000).toISOString(),
            endIso: req.eventEndIso || new Date(Date.now() + 90000000).toISOString(),
          });
          await refreshCalendar(token);
          showToast('Event added to Google Calendar.');
        }
      }

      await updateApprovalStatus(user.uid, req.id, 'executed', edits);
      setApprovals((prev) =>
        prev.map((a) => (a.id === req.id ? { ...a, ...edits, status: 'executed' } : a)),
      );
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
      }
      throw err;
    }
  };

  const handleRejectRequest = async (req: ApprovalRequest) => {
    if (!user) return;
    await updateApprovalStatus(user.uid, req.id, 'rejected');
    setApprovals((prev) => prev.map((a) => (a.id === req.id ? { ...a, status: 'rejected' } : a)));
    showToast(`Rejected: ${req.title}`);
  };

  const navItems: Array<{ id: ActiveTab; label: string; Icon: typeof MessageSquare; count?: number }> = [
    { id: 'assistant', label: 'Assistant', Icon: MessageSquare },
    { id: 'schedule', label: 'Calendar', Icon: CalendarDays },
    { id: 'drive', label: 'Drive notes', Icon: FolderOpen },
    { id: 'memory', label: 'Subjects', Icon: BookOpen },
    { id: 'tools', label: 'Tools', Icon: Wrench },
    {
      id: 'approvals',
      label: 'Approvals',
      Icon: ShieldCheck,
      count: pendingApprovals.length > 0 ? pendingApprovals.length : undefined,
    },
  ];

  const pageHeading: Record<ActiveTab, string> = {
    assistant: 'Assistant',
    schedule: 'Calendar & timetable',
    drive: 'Drive notes',
    memory: 'Subjects & memory',
    tools: 'Web collector & tools',
    approvals: 'Approvals & reminders',
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#f8f9fb] flex items-center justify-center">
        <p className="text-sm text-slate-600">Loading ScholarDesk...</p>
      </div>
    );
  }

  if (needsAuth || !user || !token) {
    return (
      <ErrorBoundary>
        <SignedOutLanding onSignIn={handleLogin} isSigningIn={isLoggingIn} notice={authNotice} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#f8f9fb] flex text-slate-900">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex w-[240px] shrink-0 flex-col bg-white border-r border-[#e4e7ec]">
          <div className="h-16 px-6 flex items-center border-b border-[#e4e7ec]">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              ScholarDesk
            </span>
          </div>
          <nav className="flex-1 p-3 space-y-0.5">
            {navItems.map(({ id, label, Icon, count }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#eff4ff] text-[#1d4ed8]'
                      : 'text-slate-600 hover:bg-[#f8f9fb] hover:text-slate-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {count !== undefined && (
                    <span className="font-mono text-xs font-semibold text-amber-800 tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="p-4 border-t border-[#e4e7ec] space-y-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{user.displayName || 'Student'}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 md:hidden bg-slate-900/40" onClick={() => setMobileMenuOpen(false)}>
            <div
              className="w-64 h-full bg-white border-r border-[#e4e7ec] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-14 px-5 flex items-center justify-between border-b border-[#e4e7ec]">
                <span className="font-display text-base font-bold text-slate-900">ScholarDesk</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation">
                  <X className="w-4 h-4 text-slate-600" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {navItems.map(({ id, label, Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium ${
                      activeTab === id ? 'bg-[#eff4ff] text-[#1d4ed8]' : 'text-slate-600'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </span>
                    {count !== undefined && (
                      <span className="font-mono text-xs font-semibold text-amber-800 tabular-nums">{count}</span>
                    )}
                  </button>
                ))}
              </nav>
              <div className="p-4 border-t border-[#e4e7ec]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 border border-[#d0d5dd] rounded-md"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="h-16 px-4 md:px-8 bg-white border-b border-[#e4e7ec] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="md:hidden p-2 text-slate-600 hover:text-slate-900"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-semibold text-slate-900 truncate">{pageHeading[activeTab]}</h1>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              {pendingApprovals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('approvals')}
                  className="text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap tabular-nums"
                >
                  {pendingApprovals.length} pending approval{pendingApprovals.length === 1 ? '' : 's'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('approvals')}
                aria-label="Reminders"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <Bell className="w-4 h-4" />
                <span className="tabular-nums hidden sm:inline">
                  {reminders.filter((r) => r.status === 'active').length} reminders
                </span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 md:p-8 max-w-[1400px] w-full mx-auto">
            {toast && (
              <div
                role="status"
                className="mb-5 px-4 py-2.5 rounded-md bg-[#0f172a] text-white text-xs font-medium flex items-center justify-between"
              >
                <span>{toast}</span>
                <button type="button" onClick={() => setToast(null)} className="text-slate-300 hover:text-white ml-4">
                  Dismiss
                </button>
              </div>
            )}

            {activeTab === 'assistant' && (
              <AssistantView
                messages={messages}
                pendingApprovals={pendingApprovals}
                upcomingTasks={upcomingTasks}
                isSending={isSendingAgent}
                error={agentError}
                onSend={handleSendAgent}
                onClearHistory={async () => {
                  await Promise.all(messages.map((m) => removeChatMessage(user.uid, m.id)));
                  setMessages([]);
                }}
                onOpenApproval={(req) => setModalRequest(req)}
                onJumpToTab={(t) => setActiveTab(t)}
              />
            )}

            {activeTab === 'schedule' && (
              <ScheduleView
                events={calendarEvents}
                loadingEvents={loadingCalendar}
                calendarError={calendarError}
                timetable={timetable}
                preferredStart={profile?.preferredStudyStart ?? '18:00'}
                preferredEnd={profile?.preferredStudyEnd ?? '21:00'}
                onRefreshCalendar={() => refreshCalendar(token)}
                onQueueCalendarEvent={async (input) => {
                  const created = await createApprovalRequest(user.uid, {
                    actionType: 'update_calendar_event',
                    ...input,
                  });
                  setApprovals((prev) => [created, ...prev]);
                  setModalRequest(created);
                }}
                onAddSlot={async (input) => {
                  const created = await createTimetableSlot(user.uid, input);
                  setTimetable((prev) => [...prev, created]);
                  showToast('Study timetable block saved.');
                }}
                onDeleteSlot={async (slotId) => {
                  await removeTimetableSlot(user.uid, slotId);
                  setTimetable((prev) => prev.filter((s) => s.id !== slotId));
                }}
                onReauth={handleLogin}
              />
            )}

            {activeTab === 'drive' && (
              <DriveView
                files={driveFiles}
                subjects={subjects}
                loading={loadingDrive}
                error={driveError}
                onRefresh={() => refreshDrive(token)}
                onCreateNote={async (input) => {
                  const file = await createDriveNote(token, input);
                  setDriveFiles((prev) => [file, ...prev]);
                }}
                onQueueDeleteFile={async (file) => {
                  const created = await createApprovalRequest(user.uid, {
                    actionType: 'delete_drive_file',
                    title: `Delete "${file.name}"`,
                    summary: `Permanently delete "${file.name}" from Google Drive.`,
                    targetId: file.id,
                  });
                  setApprovals((prev) => [created, ...prev]);
                  setModalRequest(created);
                }}
                onReauth={handleLogin}
              />
            )}

            {activeTab === 'memory' && (
              <MemoryView
                profile={profile}
                subjects={subjects}
                tasks={tasks}
                onSaveProfile={async (updates) => {
                  await updateStudentProfile(user.uid, updates);
                  setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
                }}
                onAddSubject={async (input) => {
                  const created = await createSubject(user.uid, input);
                  setSubjects((prev) => [...prev, created]);
                  showToast(`Saved subject: ${created.name}`);
                }}
                onUpdateSubjectProgress={async (subjectId, pct) => {
                  await updateSubjectProgress(user.uid, subjectId, pct);
                  setSubjects((prev) =>
                    prev.map((s) => (s.id === subjectId ? { ...s, progressPercent: pct } : s)),
                  );
                }}
                onDeleteSubject={async (subjectId) => {
                  await removeSubject(user.uid, subjectId);
                  setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
                }}
                onAddTask={async (input) => {
                  const created = await createTask(user.uid, input);
                  setTasks((prev) => [...prev, created]);
                  showToast(`Saved ${created.kind}: ${created.title}`);
                }}
                onUpdateTaskProgress={async (taskId, pct) => {
                  await updateTaskFields(user.uid, taskId, {
                    progressPercent: pct,
                    status: pct >= 100 ? 'ready_to_submit' : pct > 0 ? 'in_progress' : 'todo',
                  });
                  setTasks((prev) =>
                    prev.map((t) =>
                      t.id === taskId
                        ? {
                            ...t,
                            progressPercent: pct,
                            status: pct >= 100 ? 'ready_to_submit' : pct > 0 ? 'in_progress' : 'todo',
                          }
                        : t,
                    ),
                  );
                }}
                onDeleteTask={async (taskId) => {
                  await removeTask(user.uid, taskId);
                  setTasks((prev) => prev.filter((t) => t.id !== taskId));
                }}
                onQueueSubmitAssignment={async (task) => {
                  const created = await createApprovalRequest(user.uid, {
                    actionType: 'submit_assignment',
                    title: `Submit ${task.title}`,
                    summary: `Confirm that you are ready to submit "${task.title}" (due ${task.dueDate.slice(0, 10)}).`,
                    targetId: task.id,
                  });
                  setApprovals((prev) => [created, ...prev]);
                  setModalRequest(created);
                }}
                onQueueLecturerEmail={async (subject) => {
                  const created = await createApprovalRequest(user.uid, {
                    actionType: 'send_email',
                    title: `Email lecturer for ${subject.name}`,
                    summary: `Review recipient, subject, and body before sending via Gmail.`,
                    recipientEmail: subject.lecturerEmail ?? '',
                    emailSubject: `Question regarding ${subject.code ? `${subject.code} ` : ''}${subject.name}`,
                    emailBody: `Dear ${subject.lecturerName || 'Professor'},\n\nI am writing regarding ${subject.name}.\n\nBest regards,\n${user.displayName || 'Student'}`,
                  });
                  setApprovals((prev) => [created, ...prev]);
                  setModalRequest(created);
                }}
              />
            )}

            {activeTab === 'tools' && (
              <ToolsView
                savedSources={sources}
                onSaveSource={async (input) => {
                  const created = await createCollectedSource(user.uid, input);
                  setSources((prev) => [created, ...prev]);
                  showToast(`Saved web source: ${created.title}`);
                }}
                onDeleteSource={async (sourceId) => {
                  await removeCollectedSource(user.uid, sourceId);
                  setSources((prev) => prev.filter((s) => s.id !== sourceId));
                }}
                onSaveSearchToDrive={async (title, content) => {
                  const file = await createDriveNote(token, { title, content });
                  setDriveFiles((prev) => [file, ...prev]);
                }}
                onAddExtractedTask={async (input) => {
                  const created = await createTask(user.uid, {
                    title: input.title,
                    kind: input.kind,
                    dueDate: input.dueDate,
                    subjectName: input.subjectName,
                    priority: 'medium',
                  });
                  setTasks((prev) => [...prev, created]);
                  showToast(`Added deadline: ${created.title}`);
                }}
                onAddExtractedSubject={async (input) => {
                  const created = await createSubject(user.uid, input);
                  setSubjects((prev) => [...prev, created]);
                  showToast(`Added subject: ${created.name}`);
                }}
              />
            )}

            {activeTab === 'approvals' && (
              <ApprovalsView
                approvals={approvals}
                reminders={reminders}
                notificationPermission={notifPerm}
                onOpenApproval={(req) => setModalRequest(req)}
                onEnableNotifications={async () => {
                  if (typeof window !== 'undefined' && 'Notification' in window) {
                    const perm = await Notification.requestPermission();
                    setNotifPerm(perm);
                  }
                }}
                onSendTestNotification={() => {
                  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                    new Notification('ScholarDesk reminder', {
                      body: 'Your deadline notifications are enabled.',
                    });
                  }
                }}
                onAddReminder={async (input) => {
                  const created = await createReminder(user.uid, input);
                  setReminders((prev) => [...prev, created]);
                  showToast('Reminder saved.');
                }}
                onUpdateReminderStatus={async (id, status) => {
                  await updateReminderStatus(user.uid, id, status);
                  setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
                }}
                onDeleteReminder={async (id) => {
                  await removeReminder(user.uid, id);
                  setReminders((prev) => prev.filter((r) => r.id !== id));
                }}
              />
            )}
          </main>
        </div>

        <ApprovalModal
          request={modalRequest}
          onClose={() => setModalRequest(null)}
          onApprove={handleApproveRequest}
          onReject={handleRejectRequest}
        />
      </div>
    </ErrorBoundary>
  );
}
