import { Mail, Plus, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AcademicTask, StudentProfile, Subject, TaskKind, TaskPriority } from '../lib/types';

interface MemoryViewProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  tasks: AcademicTask[];
  onSaveProfile: (updates: Pick<
    StudentProfile,
    'displayName' | 'email' | 'preferredStudyStart' | 'preferredStudyEnd' | 'dailyStudyHours' | 'notificationLeadMinutes'
  >) => Promise<void>;
  onAddSubject: (input: { name: string; code?: string; lecturerName?: string; lecturerEmail?: string }) => Promise<void>;
  onUpdateSubjectProgress: (subjectId: string, progress: number) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onAddTask: (input: { title: string; subjectName?: string; kind: TaskKind; dueDate: string; priority: TaskPriority }) => Promise<void>;
  onUpdateTaskProgress: (taskId: string, progress: number) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onQueueSubmitAssignment: (task: AcademicTask) => Promise<void>;
  onQueueLecturerEmail: (subject: Subject) => Promise<void>;
}

export function MemoryView({
  profile,
  subjects,
  tasks,
  onSaveProfile,
  onAddSubject,
  onUpdateSubjectProgress,
  onDeleteSubject,
  onAddTask,
  onUpdateTaskProgress,
  onDeleteTask,
  onQueueSubmitAssignment,
  onQueueLecturerEmail,
}: MemoryViewProps) {
  const [prefStart, setPrefStart] = useState(profile?.preferredStudyStart ?? '18:00');
  const [prefEnd, setPrefEnd] = useState(profile?.preferredStudyEnd ?? '21:00');
  const [dailyHours, setDailyHours] = useState(String(profile?.dailyStudyHours ?? 3));
  const [leadMins, setLeadMins] = useState(String(profile?.notificationLeadMinutes ?? 60));
  const [savedPrefsMsg, setSavedPrefsMsg] = useState<string | null>(null);

  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [lecName, setLecName] = useState('');
  const [lecEmail, setLecEmail] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('');
  const [taskKind, setTaskKind] = useState<TaskKind>('assignment');
  const [taskDue, setTaskDue] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');

  // Local draft progress values so slider drags never write per-frame to Firestore
  const [subjectDrafts, setSubjectDrafts] = useState<Record<string, number>>({});
  const [taskDrafts, setTaskDrafts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (profile) {
      setPrefStart(profile.preferredStudyStart);
      setPrefEnd(profile.preferredStudyEnd);
      setDailyHours(String(profile.dailyStudyHours));
      setLeadMins(String(profile.notificationLeadMinutes));
    }
  }, [profile]);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await onSaveProfile({
      displayName: profile.displayName,
      email: profile.email,
      preferredStudyStart: prefStart,
      preferredStudyEnd: prefEnd,
      dailyStudyHours: Number(dailyHours) || 3,
      notificationLeadMinutes: Number(leadMins) || 60,
    });
    setSavedPrefsMsg('Preferred study hours saved.');
    setTimeout(() => setSavedPrefsMsg(null), 3000);
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    await onAddSubject({
      name: subName.trim(),
      code: subCode.trim() || undefined,
      lecturerName: lecName.trim() || undefined,
      lecturerEmail: lecEmail.trim() || undefined,
    });
    setSubName('');
    setSubCode('');
    setLecName('');
    setLecEmail('');
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await onAddTask({
      title: taskTitle.trim(),
      subjectName: taskSubject.trim() || undefined,
      kind: taskKind,
      dueDate: taskDue,
      priority: taskPriority,
    });
    setTaskTitle('');
    setTaskSubject('');
  };

  return (
    <div className="space-y-8">
      {/* Preferred study hours */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900">Preferred study hours & reminders</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ScholarDesk remembers these preferences across sessions when planning reminders and timetables.
        </p>
        <form onSubmit={handleSavePrefs} className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Start time</label>
            <input
              type="time"
              value={prefStart}
              onChange={(e) => setPrefStart(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#d0d5dd] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">End time</label>
            <input
              type="time"
              value={prefEnd}
              onChange={(e) => setPrefEnd(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#d0d5dd] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Daily goal (hours)</label>
            <input
              type="number"
              min="0.5"
              max="16"
              step="0.5"
              value={dailyHours}
              onChange={(e) => setDailyHours(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#d0d5dd] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notify lead (min)</label>
            <input
              type="number"
              min="5"
              max="10080"
              step="5"
              value={leadMins}
              onChange={(e) => setLeadMins(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#d0d5dd] rounded-md"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="h-[38px] px-4 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors whitespace-nowrap"
            >
              Save preferences
            </button>
          </div>
        </form>
        {savedPrefsMsg && <p className="mt-3 text-xs text-emerald-700">{savedPrefsMsg}</p>}
      </section>

      {/* Subjects & Progress */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900">Subjects & learning progress</h2>
        <form onSubmit={handleAddSubject} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <input
            type="text"
            required
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            placeholder="Subject name (e.g. Java OOP)"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="text"
            value={subCode}
            onChange={(e) => setSubCode(e.target.value)}
            placeholder="Code (e.g. CS201)"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="text"
            value={lecName}
            onChange={(e) => setLecName(e.target.value)}
            placeholder="Lecturer name"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="email"
            value={lecEmail}
            onChange={(e) => setLecEmail(e.target.value)}
            placeholder="Lecturer email"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <button
            type="submit"
            className="h-[38px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add subject</span>
          </button>
        </form>

        {subjects.length === 0 ? (
          <p className="mt-5 pt-5 border-t border-[#e4e7ec] text-xs text-slate-500">
            No subjects saved yet. Add courses above or ask the assistant to remember your subjects.
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto border-t border-[#e4e7ec]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Subject</th>
                  <th className="py-2.5 pr-4">Lecturer</th>
                  <th className="py-2.5 pr-4">Learning progress</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e7ec]">
                {subjects.map((sub) => {
                  const pct = subjectDrafts[sub.id] ?? sub.progressPercent;
                  return (
                    <tr key={sub.id} className="hover:bg-[#f8f9fb]">
                      <td className="py-3 pr-4">
                        <span className="font-medium text-slate-900">{sub.name}</span>
                        {sub.code && <span className="ml-2 font-mono text-xs text-slate-500">{sub.code}</span>}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {sub.lecturerName || '—'}
                        {sub.lecturerEmail ? ` · ${sub.lecturerEmail}` : ''}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={pct}
                            onChange={(e) => setSubjectDrafts((d) => ({ ...d, [sub.id]: Number(e.target.value) }))}
                            onMouseUp={() => void onUpdateSubjectProgress(sub.id, pct)}
                            onTouchEnd={() => void onUpdateSubjectProgress(sub.id, pct)}
                            onKeyUp={() => void onUpdateSubjectProgress(sub.id, pct)}
                            aria-label={`Progress for ${sub.name}`}
                            className="w-28 accent-[#1d4ed8]"
                          />
                          <span className="font-mono text-xs text-slate-700 tabular-nums w-9 text-right">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => onQueueLecturerEmail(sub)}
                          className="inline-flex items-center gap-1 text-xs text-[#1d4ed8] hover:underline"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSubject(sub.id)}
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

      {/* Assignments & Exams */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900">Assignments & exam deadlines</h2>
        <form onSubmit={handleAddTask} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Title (e.g. Java Assignment 3)"
            className="lg:col-span-2 px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <input
            type="text"
            value={taskSubject}
            onChange={(e) => setTaskSubject(e.target.value)}
            placeholder="Subject"
            className="px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
          />
          <select
            value={taskKind}
            onChange={(e) => setTaskKind(e.target.value as TaskKind)}
            className="px-2.5 py-2 text-sm border border-[#d0d5dd] rounded-md bg-white"
          >
            <option value="assignment">Assignment</option>
            <option value="exam">Exam</option>
          </select>
          <input
            type="date"
            required
            value={taskDue}
            onChange={(e) => setTaskDue(e.target.value)}
            className="px-2.5 py-2 text-xs font-mono border border-[#d0d5dd] rounded-md"
          />
          <button
            type="submit"
            className="h-[38px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add deadline</span>
          </button>
        </form>

        <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
          <span>Priority:</span>
          {(['low', 'medium', 'high'] as TaskPriority[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setTaskPriority(p)}
              className={`px-2.5 py-1 rounded capitalize transition-colors ${
                taskPriority === p
                  ? 'bg-slate-900 text-white font-medium'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {tasks.length === 0 ? (
          <p className="mt-5 pt-5 border-t border-[#e4e7ec] text-xs text-slate-500">
            No assignments or exams recorded yet.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto border-t border-[#e4e7ec]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Item</th>
                  <th className="py-2.5 pr-4">Due</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Progress</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e7ec]">
                {tasks
                  .slice()
                  .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                  .map((task) => {
                    const locked = task.status === 'submitted' || task.status === 'completed';
                    const pct = taskDrafts[task.id] ?? task.progressPercent;
                    return (
                      <tr key={task.id} className="hover:bg-[#f8f9fb]">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{task.title}</div>
                          <div className="text-xs text-slate-500">
                            {task.kind === 'exam' ? 'Exam' : 'Assignment'}
                            {task.subjectName ? ` · ${task.subjectName}` : ''}
                            {` · ${task.priority} priority`}
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {task.dueDate.slice(0, 10)}
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium capitalize text-slate-700 whitespace-nowrap">
                          {task.status.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              disabled={locked}
                              value={pct}
                              onChange={(e) => setTaskDrafts((d) => ({ ...d, [task.id]: Number(e.target.value) }))}
                              onMouseUp={() => void onUpdateTaskProgress(task.id, pct)}
                              onTouchEnd={() => void onUpdateTaskProgress(task.id, pct)}
                              onKeyUp={() => void onUpdateTaskProgress(task.id, pct)}
                              aria-label={`Progress for ${task.title}`}
                              className="w-24 accent-[#1d4ed8] disabled:opacity-40"
                            />
                            <span className="font-mono text-xs text-slate-600 tabular-nums w-9 text-right">
                              {pct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap space-x-3">
                          {!locked && task.kind === 'assignment' && (
                            <button
                              type="button"
                              onClick={() => onQueueSubmitAssignment(task)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8] hover:underline"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Submit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700"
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
      </section>
    </div>
  );
}
