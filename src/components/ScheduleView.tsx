import { Calendar, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { CalendarEvent, DayOfWeek, SlotType, TimetableSlot } from '../lib/types';

interface ScheduleViewProps {
  events: CalendarEvent[];
  loadingEvents: boolean;
  calendarError: string | null;
  timetable: TimetableSlot[];
  preferredStart: string;
  preferredEnd: string;
  onRefreshCalendar: () => Promise<void>;
  onQueueCalendarEvent: (input: {
    calendarOperation: 'create' | 'delete';
    title: string;
    summary: string;
    targetId?: string;
    eventStartIso?: string;
    eventEndIso?: string;
    eventLocation?: string;
  }) => Promise<void>;
  onAddSlot: (input: Omit<TimetableSlot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onReauth: () => void;
}

const DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ScheduleView({
  events,
  loadingEvents,
  calendarError,
  timetable,
  preferredStart,
  preferredEnd,
  onRefreshCalendar,
  onQueueCalendarEvent,
  onAddSlot,
  onDeleteSlot,
  onReauth,
}: ScheduleViewProps) {
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('11:00');
  const [evLocation, setEvLocation] = useState('');

  const [slotDay, setSlotDay] = useState<DayOfWeek>('Mon');
  const [slotStart, setSlotStart] = useState(preferredStart || '18:00');
  const [slotEnd, setSlotEnd] = useState(preferredEnd || '19:30');
  const [slotSubject, setSlotSubject] = useState('');
  const [slotType, setSlotType] = useState<SlotType>('study');
  const [slotLocation, setSlotLocation] = useState('');

  const handleQueueCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await onQueueCalendarEvent({
      calendarOperation: 'create',
      title: evTitle.trim(),
      summary: `Add "${evTitle.trim()}" to Google Calendar on ${evDate} from ${evStart} to ${evEnd}.`,
      eventStartIso: `${evDate}T${evStart}:00`,
      eventEndIso: `${evDate}T${evEnd}:00`,
      eventLocation: evLocation.trim() || undefined,
    });
    setEvTitle('');
    setEvLocation('');
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotSubject.trim()) return;
    await onAddSlot({
      dayOfWeek: slotDay,
      startTime: slotStart,
      endTime: slotEnd,
      subjectName: slotSubject.trim(),
      slotType,
      location: slotLocation.trim() || undefined,
    });
    setSlotSubject('');
    setSlotLocation('');
  };

  return (
    <div className="space-y-8">
      {/* Google Calendar Section */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e7ec] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Google Calendar · Exams & events</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes always wait for your confirmation modal before modifying your live calendar.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshCalendar}
            disabled={loadingEvents}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#d0d5dd] hover:bg-[#f8f9fb] rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            {calendarError && (
              <div role="alert" className="mb-4 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3">
                <span>{calendarError}</span>
                {calendarError.toLowerCase().includes('expired') && (
                  <button type="button" onClick={onReauth} className="font-semibold underline whitespace-nowrap">
                    Sign in again
                  </button>
                )}
              </div>
            )}

            {loadingEvents ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-md animate-pulse" />
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[#d0d5dd] rounded-md">
                <Calendar className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-800">No upcoming calendar events</p>
                <p className="text-xs text-slate-500 mt-1">
                  Add an exam date or study session using the form on the right.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                      <th className="py-2.5 pr-4">Event</th>
                      <th className="py-2.5 pr-4">Start</th>
                      <th className="py-2.5 pr-4">Location</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e7ec]">
                    {events.map((ev) => {
                      const startStr = ev.start?.dateTime
                        ? new Date(ev.start.dateTime).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ev.start?.date ?? '—';
                      return (
                        <tr key={ev.id} className="hover:bg-[#f8f9fb]">
                          <td className="py-3 pr-4 font-medium text-slate-900">
                            {ev.summary || '(Untitled event)'}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {startStr}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600">{ev.location || '—'}</td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onQueueCalendarEvent({
                                  calendarOperation: 'delete',
                                  targetId: ev.id,
                                  title: `Delete: ${ev.summary || 'Calendar event'}`,
                                  summary: `Remove "${ev.summary || 'Untitled event'}" (${startStr}) from Google Calendar.`,
                                })
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline whitespace-nowrap"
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
          </div>

          <form onSubmit={handleQueueCreateEvent} className="lg:col-span-5 space-y-3.5 pt-2 lg:pt-0 lg:border-l lg:border-[#e4e7ec] lg:pl-8">
            <h3 className="text-sm font-semibold text-slate-900">Schedule exam or event</h3>
            <p className="text-xs text-slate-500">Opens an approval modal before saving to Google Calendar.</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="e.g. Data Structures Final Exam"
                className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/20 focus:border-[#1d4ed8]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-3 sm:col-span-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-[#d0d5dd] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
                <input
                  type="time"
                  required
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-[#d0d5dd] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
                <input
                  type="time"
                  required
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-[#d0d5dd] rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location (optional)</label>
              <input
                type="text"
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="Hall B / Online"
                className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Request calendar event</span>
            </button>
          </form>
        </div>
      </section>

      {/* Weekly Study Timetable Section */}
      <section className="bg-white border border-[#e4e7ec] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e7ec] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Weekly study timetable</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Saved across sessions · Preferred study hours {preferredStart} – {preferredEnd}
            </p>
          </div>
        </div>
        <div className="p-6 space-y-6">
          <form onSubmit={handleAddTimetableSlot} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Day</label>
              <select
                value={slotDay}
                onChange={(e) => setSlotDay(e.target.value as DayOfWeek)}
                className="w-full px-2.5 py-2 text-sm border border-[#d0d5dd] rounded-md bg-white"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
              <input
                type="time"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono border border-[#d0d5dd] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
              <input
                type="time"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono border border-[#d0d5dd] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                required
                value={slotSubject}
                onChange={(e) => setSlotSubject(e.target.value)}
                placeholder="Java Programming"
                className="w-full px-3 py-2 text-sm border border-[#d0d5dd] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={slotType}
                onChange={(e) => setSlotType(e.target.value as SlotType)}
                className="w-full px-2.5 py-2 text-sm border border-[#d0d5dd] rounded-md bg-white"
              >
                <option value="study">Study</option>
                <option value="lecture">Lecture</option>
                <option value="lab">Lab</option>
                <option value="exam_prep">Exam prep</option>
              </select>
            </div>
            <button
              type="submit"
              className="h-[38px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              Add block
            </button>
          </form>

          {timetable.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 border-t border-[#e4e7ec]">
              No timetable blocks saved yet. Add your recurring lectures or evening study sessions above.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-[#e4e7ec]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#e4e7ec] text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Day</th>
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5 pr-4">Subject</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e7ec]">
                  {DAYS.flatMap((day) =>
                    timetable
                      .filter((s) => s.dayOfWeek === day)
                      .sort((a, b) => a.startTime.localeCompare(b.startTime))
                      .map((slot) => (
                        <tr key={slot.id} className="hover:bg-[#f8f9fb]">
                          <td className="py-2.5 pr-4 font-medium text-slate-900">{slot.dayOfWeek}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {slot.startTime} – {slot.endTime}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-800">{slot.subjectName}</td>
                          <td className="py-2.5 pr-4 text-xs text-slate-600 capitalize">
                            {slot.slotType.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slot.id)}
                              className="text-xs text-slate-500 hover:text-red-700"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      )),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
