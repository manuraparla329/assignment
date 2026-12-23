import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AcademicTask,
  ApprovalRequest,
  ApprovalStatus,
  ChatMessage,
  CollectedSource,
  Reminder,
  ReminderStatus,
  SourceCategory,
  StudentProfile,
  Subject,
  TimetableSlot,
} from './types';
import { clampInt, clampStr, LIMITS, makeId, sanitizeTimeHHMM } from './validation';

function userPath(uid: string, sub?: string, id?: string): string {
  if (!sub) return `users/${uid}`;
  if (!id) return `users/${uid}/${sub}`;
  return `users/${uid}/${sub}/${id}`;
}

export async function ensureStudentProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<StudentProfile> {
  const path = userPath(uid);
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StudentProfile;
    }
    const payload = {
      ownerId: uid,
      displayName: clampStr(displayName || 'Student', LIMITS.DISPLAY_NAME_MAX) || 'Student',
      email: clampStr(email || 'student@example.com', LIMITS.EMAIL_MAX),
      preferredStudyStart: '18:00',
      preferredStudyEnd: '21:00',
      dailyStudyHours: 3,
      notificationLeadMinutes: 60,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload as unknown as StudentProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateStudentProfile(
  uid: string,
  updates: Pick<
    StudentProfile,
    'displayName' | 'email' | 'preferredStudyStart' | 'preferredStudyEnd' | 'dailyStudyHours' | 'notificationLeadMinutes'
  >,
): Promise<void> {
  const path = userPath(uid);
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Student',
      email: clampStr(updates.email, LIMITS.EMAIL_MAX),
      preferredStudyStart: sanitizeTimeHHMM(updates.preferredStudyStart, '18:00'),
      preferredStudyEnd: sanitizeTimeHHMM(updates.preferredStudyEnd, '21:00'),
      dailyStudyHours: Math.max(0.5, Math.min(16, Number(updates.dailyStudyHours) || 3)),
      notificationLeadMinutes: clampInt(updates.notificationLeadMinutes, 5, 10080, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllMemory(uid: string) {
  const sub = async <T>(name: string, maxDocs = 50): Promise<T[]> => {
    const path = userPath(uid, name);
    try {
      const q = query(collection(db, 'users', uid, name), where('ownerId', '==', uid), limit(maxDocs));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [subjects, tasks, timetable, reminders, approvals, messages, sources] = await Promise.all([
    sub<Subject>('subjects', 50),
    sub<AcademicTask>('tasks', 80),
    sub<TimetableSlot>('timetable', 60),
    sub<Reminder>('reminders', 50),
    sub<ApprovalRequest>('approvals', 50),
    sub<ChatMessage>('messages', 50),
    sub<CollectedSource>('sources', 60),
  ]);

  return { subjects, tasks, timetable, reminders, approvals, messages, sources };
}

export async function createSubject(
  uid: string,
  input: { name: string; code?: string; lecturerName?: string; lecturerEmail?: string; progressPercent?: number; notes?: string },
): Promise<Subject> {
  const id = makeId('sub');
  const path = userPath(uid, 'subjects', id);
  const data = {
    ownerId: uid,
    name: clampStr(input.name, LIMITS.SUBJECT_NAME_MAX) || 'Subject',
    ...(input.code ? { code: clampStr(input.code, LIMITS.SUBJECT_CODE_MAX) } : {}),
    ...(input.lecturerName ? { lecturerName: clampStr(input.lecturerName, LIMITS.SUBJECT_NAME_MAX) } : {}),
    ...(input.lecturerEmail ? { lecturerEmail: clampStr(input.lecturerEmail, LIMITS.EMAIL_MAX) } : {}),
    progressPercent: clampInt(input.progressPercent ?? 0, 0, 100, 0),
    ...(input.notes ? { notes: clampStr(input.notes, LIMITS.NOTES_MAX) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'subjects', id), data);
    return { id, ...data } as unknown as Subject;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSubjectProgress(uid: string, subjectId: string, progressPercent: number): Promise<void> {
  const path = userPath(uid, 'subjects', subjectId);
  try {
    await updateDoc(doc(db, 'users', uid, 'subjects', subjectId), {
      progressPercent: clampInt(progressPercent, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeSubject(uid: string, subjectId: string): Promise<void> {
  const path = userPath(uid, 'subjects', subjectId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'subjects', subjectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createTask(
  uid: string,
  input: {
    title: string;
    subjectName?: string;
    kind: 'assignment' | 'exam';
    dueDate: string;
    priority?: 'low' | 'medium' | 'high';
    progressPercent?: number;
    notes?: string;
    calendarEventId?: string;
    driveFileId?: string;
  },
): Promise<AcademicTask> {
  const id = makeId('tsk');
  const path = userPath(uid, 'tasks', id);
  const data = {
    ownerId: uid,
    title: clampStr(input.title, LIMITS.TASK_TITLE_MAX) || 'Task',
    ...(input.subjectName ? { subjectName: clampStr(input.subjectName, LIMITS.SUBJECT_NAME_MAX) } : {}),
    kind: input.kind === 'exam' ? 'exam' : 'assignment',
    dueDate: clampStr(input.dueDate, LIMITS.DUE_DATE_MAX) || new Date().toISOString().slice(0, 10),
    status: 'todo' as const,
    priority: input.priority === 'low' || input.priority === 'high' ? input.priority : 'medium',
    progressPercent: clampInt(input.progressPercent ?? 0, 0, 100, 0),
    ...(input.notes ? { notes: clampStr(input.notes, LIMITS.TASK_NOTES_MAX) } : {}),
    ...(input.calendarEventId ? { calendarEventId: clampStr(input.calendarEventId, LIMITS.EMAIL_MAX) } : {}),
    ...(input.driveFileId ? { driveFileId: clampStr(input.driveFileId, LIMITS.EMAIL_MAX) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', id), data);
    return { id, ...data } as unknown as AcademicTask;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTaskFields(
  uid: string,
  taskId: string,
  updates: Partial<Pick<AcademicTask, 'status' | 'progressPercent' | 'notes' | 'driveFileId' | 'calendarEventId'>>,
): Promise<void> {
  const path = userPath(uid, 'tasks', taskId);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status) payload.status = updates.status;
  if (updates.progressPercent !== undefined) payload.progressPercent = clampInt(updates.progressPercent, 0, 100, 0);
  if (updates.notes !== undefined) payload.notes = clampStr(updates.notes, LIMITS.TASK_NOTES_MAX);
  if (updates.driveFileId !== undefined) payload.driveFileId = clampStr(updates.driveFileId, LIMITS.EMAIL_MAX);
  if (updates.calendarEventId !== undefined) payload.calendarEventId = clampStr(updates.calendarEventId, LIMITS.EMAIL_MAX);

  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeTask(uid: string, taskId: string): Promise<void> {
  const path = userPath(uid, 'tasks', taskId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createTimetableSlot(
  uid: string,
  input: Omit<TimetableSlot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<TimetableSlot> {
  const id = makeId('slot');
  const path = userPath(uid, 'timetable', id);
  const data = {
    ownerId: uid,
    dayOfWeek: input.dayOfWeek,
    startTime: sanitizeTimeHHMM(input.startTime, '18:00'),
    endTime: sanitizeTimeHHMM(input.endTime, '19:30'),
    subjectName: clampStr(input.subjectName, LIMITS.SUBJECT_NAME_MAX) || 'Study',
    slotType: input.slotType,
    ...(input.location ? { location: clampStr(input.location, LIMITS.LOCATION_MAX) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'timetable', id), data);
    return { id, ...data } as unknown as TimetableSlot;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeTimetableSlot(uid: string, slotId: string): Promise<void> {
  const path = userPath(uid, 'timetable', slotId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'timetable', slotId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createReminder(
  uid: string,
  input: { title: string; message?: string; remindAt: string; taskId?: string },
): Promise<Reminder> {
  const id = makeId('rem');
  const path = userPath(uid, 'reminders', id);
  const data = {
    ownerId: uid,
    title: clampStr(input.title, LIMITS.TASK_TITLE_MAX) || 'Reminder',
    ...(input.message ? { message: clampStr(input.message, LIMITS.REMINDER_MSG_MAX) } : {}),
    remindAt: clampStr(input.remindAt, LIMITS.DUE_DATE_MAX) || new Date().toISOString().slice(0, 16),
    ...(input.taskId ? { taskId: clampStr(input.taskId, LIMITS.ID_MAX) } : {}),
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), data);
    return { id, ...data } as unknown as Reminder;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateReminderStatus(uid: string, reminderId: string, status: ReminderStatus): Promise<void> {
  const path = userPath(uid, 'reminders', reminderId);
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeReminder(uid: string, reminderId: string): Promise<void> {
  const path = userPath(uid, 'reminders', reminderId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createApprovalRequest(
  uid: string,
  input: Omit<ApprovalRequest, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<ApprovalRequest> {
  const id = makeId('apr');
  const path = userPath(uid, 'approvals', id);
  const data: Record<string, unknown> = {
    ownerId: uid,
    actionType: input.actionType,
    title: clampStr(input.title, LIMITS.APPROVAL_TITLE_MAX) || 'Approval required',
    summary: clampStr(input.summary, LIMITS.APPROVAL_SUMMARY_MAX) || 'Review before executing.',
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.targetId) data.targetId = clampStr(input.targetId, LIMITS.EMAIL_MAX);
  if (input.recipientEmail) data.recipientEmail = clampStr(input.recipientEmail, LIMITS.EMAIL_MAX);
  if (input.emailSubject) data.emailSubject = clampStr(input.emailSubject, LIMITS.EMAIL_SUBJECT_MAX);
  if (input.emailBody) data.emailBody = clampStr(input.emailBody, LIMITS.EMAIL_BODY_MAX);
  if (input.eventStartIso) data.eventStartIso = clampStr(input.eventStartIso, LIMITS.DUE_DATE_MAX);
  if (input.eventEndIso) data.eventEndIso = clampStr(input.eventEndIso, LIMITS.DUE_DATE_MAX);
  if (input.eventLocation) data.eventLocation = clampStr(input.eventLocation, LIMITS.EMAIL_MAX);
  if (input.calendarOperation) data.calendarOperation = input.calendarOperation;

  try {
    await setDoc(doc(db, 'users', uid, 'approvals', id), data);
    return { id, ...data } as unknown as ApprovalRequest;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateApprovalStatus(
  uid: string,
  approvalId: string,
  status: Exclude<ApprovalStatus, 'pending'>,
  edits?: Partial<Pick<ApprovalRequest, 'recipientEmail' | 'emailSubject' | 'emailBody' | 'title' | 'summary'>>,
): Promise<void> {
  const path = userPath(uid, 'approvals', approvalId);
  const payload: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
  if (edits?.recipientEmail) payload.recipientEmail = clampStr(edits.recipientEmail, LIMITS.EMAIL_MAX);
  if (edits?.emailSubject) payload.emailSubject = clampStr(edits.emailSubject, LIMITS.EMAIL_SUBJECT_MAX);
  if (edits?.emailBody) payload.emailBody = clampStr(edits.emailBody, LIMITS.EMAIL_BODY_MAX);
  if (edits?.title) payload.title = clampStr(edits.title, LIMITS.APPROVAL_TITLE_MAX);
  if (edits?.summary) payload.summary = clampStr(edits.summary, LIMITS.APPROVAL_SUMMARY_MAX);
  try {
    await updateDoc(doc(db, 'users', uid, 'approvals', approvalId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveChatMessage(
  uid: string,
  input: { role: 'user' | 'assistant'; content: string; toolActions?: string[]; sourceUrls?: string[] },
): Promise<ChatMessage> {
  const id = makeId('msg');
  const path = userPath(uid, 'messages', id);
  const data: Record<string, unknown> = {
    ownerId: uid,
    role: input.role,
    content: clampStr(input.content, LIMITS.CHAT_CONTENT_MAX) || '...',
    createdAt: serverTimestamp(),
  };
  if (input.toolActions && input.toolActions.length > 0) {
    data.toolActions = input.toolActions.slice(0, LIMITS.ARRAY_MAX).map((a) => clampStr(a, 140));
  }
  if (input.sourceUrls && input.sourceUrls.length > 0) {
    data.sourceUrls = input.sourceUrls.slice(0, LIMITS.ARRAY_MAX).map((u) => clampStr(u, 500));
  }
  try {
    await setDoc(doc(db, 'users', uid, 'messages', id), data);
    return { id, ...data, createdAt: new Date().toISOString() } as unknown as ChatMessage;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeChatMessage(uid: string, messageId: string): Promise<void> {
  const path = userPath(uid, 'messages', messageId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createCollectedSource(
  uid: string,
  input: {
    title: string;
    url: string;
    category: SourceCategory;
    summary?: string;
    keyPoints?: string[];
    notes?: string;
  },
): Promise<CollectedSource> {
  const id = makeId('src');
  const path = userPath(uid, 'sources', id);
  const validCategories: SourceCategory[] = ['study_notes', 'syllabus', 'reference', 'dataset'];
  const data: Record<string, unknown> = {
    ownerId: uid,
    title: clampStr(input.title, LIMITS.TASK_TITLE_MAX) || 'Web source',
    url: clampStr(input.url, LIMITS.URL_MAX),
    category: validCategories.includes(input.category) ? input.category : 'study_notes',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.summary) data.summary = clampStr(input.summary, LIMITS.SOURCE_SUMMARY_MAX);
  if (input.keyPoints && input.keyPoints.length > 0) {
    data.keyPoints = input.keyPoints.slice(0, LIMITS.ARRAY_MAX).map((p) => clampStr(p, 280));
  }
  if (input.notes) data.notes = clampStr(input.notes, LIMITS.TASK_NOTES_MAX);

  try {
    await setDoc(doc(db, 'users', uid, 'sources', id), data);
    return { id, ...data, createdAt: new Date().toISOString() } as unknown as CollectedSource;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeCollectedSource(uid: string, sourceId: string): Promise<void> {
  const path = userPath(uid, 'sources', sourceId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'sources', sourceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
