import type { CalendarEvent, DriveFile } from './types';

export class WorkspaceAuthError extends Error {
  constructor(message = 'Your Google Workspace session expired. Please sign in again.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function workspaceFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError();
  }
  return res;
}

// ---------- Google Calendar ----------

export async function listCalendarEvents(accessToken: string, maxResults = 30): Promise<CalendarEvent[]> {
  const timeMin = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(timeMin)}&maxResults=${maxResults}`;
  const res = await workspaceFetch(url, accessToken);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar error (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = (await res.json()) as { items?: CalendarEvent[] };
  return data.items ?? [];
}

export async function createCalendarEvent(
  accessToken: string,
  input: { summary: string; description?: string; location?: string; startIso: string; endIso: string },
): Promise<CalendarEvent> {
  const startDate = new Date(input.startIso);
  const endDate = new Date(input.endIso);
  const validStart = Number.isNaN(startDate.getTime()) ? new Date(Date.now() + 86400000) : startDate;
  const validEnd =
    Number.isNaN(endDate.getTime()) || endDate <= validStart
      ? new Date(validStart.getTime() + 60 * 60 * 1000)
      : endDate;

  const res = await workspaceFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: input.summary,
      description: input.description ?? '',
      location: input.location ?? '',
      start: { dateTime: validStart.toISOString() },
      end: { dateTime: validEnd.toISOString() },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create calendar event (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as CalendarEvent;
}

export async function updateCalendarEvent(
  accessToken: string,
  eventId: string,
  input: { summary?: string; description?: string; location?: string; startIso?: string; endIso?: string },
): Promise<CalendarEvent> {
  const body: Record<string, unknown> = {};
  if (input.summary) body.summary = input.summary;
  if (input.description !== undefined) body.description = input.description;
  if (input.location !== undefined) body.location = input.location;
  if (input.startIso && !Number.isNaN(new Date(input.startIso).getTime())) {
    body.start = { dateTime: new Date(input.startIso).toISOString() };
  }
  if (input.endIso && !Number.isNaN(new Date(input.endIso).getTime())) {
    body.end = { dateTime: new Date(input.endIso).toISOString() };
  }
  const res = await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update calendar event (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as CalendarEvent;
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const res = await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 204) {
    const errText = await res.text();
    throw new Error(`Failed to delete calendar event (${res.status}): ${errText.slice(0, 180)}`);
  }
}

// ---------- Google Drive ----------

export async function listDriveFiles(accessToken: string): Promise<DriveFile[]> {
  const q = encodeURIComponent('trashed = false');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=40&fields=files(id,name,mimeType,modifiedTime,webViewLink,parents,size)`;
  const res = await workspaceFetch(url, accessToken);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive error (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = (await res.json()) as { files?: DriveFile[] };
  return data.files ?? [];
}

export async function ensureFolder(accessToken: string, name: string, parentId?: string): Promise<string> {
  const safe = name.replace(/'/g, "\\'");
  const parentFilter = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(
    `name = '${safe}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentFilter}`,
  );
  const searchRes = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`,
    accessToken,
  );
  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }
  }
  const createRes = await workspaceFetch('https://www.googleapis.com/drive/v3/files', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Folder creation failed (${createRes.status}): ${errText.slice(0, 180)}`);
  }
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

export async function createDriveNote(
  accessToken: string,
  input: { title: string; content: string; subjectFolder?: string },
): Promise<DriveFile> {
  const rootId = await ensureFolder(accessToken, 'ScholarDesk');
  const parentId = input.subjectFolder?.trim()
    ? await ensureFolder(accessToken, input.subjectFolder.trim(), rootId)
    : rootId;

  const cleanName = input.title.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) || 'Study Note';
  const fileName = cleanName.endsWith('.txt') || cleanName.endsWith('.md') || cleanName.endsWith('.java')
    ? cleanName
    : `${cleanName}.txt`;

  const boundary = `scholardesk_${Date.now()}`;
  const metadata = { name: fileName, mimeType: 'text/plain', parents: [parentId] };
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/plain; charset=UTF-8\r\n\r\n` +
    `${input.content}\r\n` +
    `--${boundary}--`;

  const res = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink,parents,size',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive upload failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as DriveFile;
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 204) {
    const errText = await res.text();
    throw new Error(`Failed to delete Drive file (${res.status}): ${errText.slice(0, 180)}`);
  }
}

// ---------- Gmail ----------

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string },
): Promise<{ id: string }> {
  const rawMessage = [
    `To: ${input.to.replace(/[\r\n]/g, '')}`,
    `Subject: ${input.subject.replace(/[\r\n]/g, '')}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    input.body,
  ].join('\r\n');

  const res = await workspaceFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: toBase64Url(rawMessage) }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send email (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as { id: string };
}
