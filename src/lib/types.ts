export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export type TaskKind = 'assignment' | 'exam';
export type TaskStatus = 'todo' | 'in_progress' | 'ready_to_submit' | 'submitted' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type SlotType = 'lecture' | 'study' | 'lab' | 'exam_prep';
export type ReminderStatus = 'active' | 'dismissed' | 'completed';
export type ApprovalActionType =
  | 'submit_assignment'
  | 'send_email'
  | 'delete_drive_file'
  | 'update_calendar_event';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'executed';
export type CalendarOperation = 'create' | 'update' | 'delete';

export interface StudentProfile {
  ownerId: string;
  displayName: string;
  email: string;
  preferredStudyStart: string;
  preferredStudyEnd: string;
  dailyStudyHours: number;
  notificationLeadMinutes: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  ownerId: string;
  name: string;
  code?: string;
  lecturerName?: string;
  lecturerEmail?: string;
  progressPercent: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicTask {
  id: string;
  ownerId: string;
  title: string;
  subjectName?: string;
  kind: TaskKind;
  dueDate: string;
  status: TaskStatus;
  priority: TaskPriority;
  progressPercent: number;
  notes?: string;
  calendarEventId?: string;
  driveFileId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  id: string;
  ownerId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  subjectName: string;
  slotType: SlotType;
  location?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Reminder {
  id: string;
  ownerId: string;
  title: string;
  message?: string;
  remindAt: string;
  taskId?: string;
  status: ReminderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApprovalRequest {
  id: string;
  ownerId: string;
  actionType: ApprovalActionType;
  title: string;
  summary: string;
  status: ApprovalStatus;
  targetId?: string;
  recipientEmail?: string;
  emailSubject?: string;
  emailBody?: string;
  eventStartIso?: string;
  eventEndIso?: string;
  eventLocation?: string;
  calendarOperation?: CalendarOperation;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  toolActions?: string[];
  sourceUrls?: string[];
  createdAt?: unknown;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface CalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
  size?: string;
}

export interface AgentResponse {
  reply: string;
  toolActions: string[];
  sources: SourceCitation[];
  pendingMutations: Array<{
    type: 'create_task' | 'create_reminder' | 'create_subject' | 'create_timetable_slot' | 'update_progress';
    data: Record<string, unknown>;
  }>;
  pendingApprovals: Array<Omit<ApprovalRequest, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>>;
  createdDriveFiles: Array<{ id: string; name: string; webViewLink?: string }>;
}

export type SourceCategory = 'study_notes' | 'syllabus' | 'reference' | 'dataset';

export interface CollectedSource {
  id: string;
  ownerId: string;
  title: string;
  url: string;
  category: SourceCategory;
  summary?: string;
  keyPoints?: string[];
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebExtractionResult {
  items: Array<{
    title: string;
    url: string;
    category: SourceCategory;
    summary: string;
    keyPoints: string[];
    extractedTasks?: Array<{
      title: string;
      kind: TaskKind;
      dueDate: string;
      subjectName?: string;
    }>;
    extractedSubjects?: Array<{
      name: string;
      code?: string;
      lecturerName?: string;
      lecturerEmail?: string;
    }>;
  }>;
  citations: SourceCitation[];
}

export type ActiveTab = 'assistant' | 'schedule' | 'drive' | 'memory' | 'tools' | 'approvals';
