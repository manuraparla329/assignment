import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import * as math from 'mathjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';

interface SourceCitation {
  url: string;
  title?: string;
}

interface PendingMutation {
  type: 'create_task' | 'create_reminder' | 'create_subject' | 'create_timetable_slot' | 'update_progress';
  data: Record<string, unknown>;
}

interface PendingApproval {
  actionType: 'submit_assignment' | 'send_email' | 'delete_drive_file' | 'update_calendar_event';
  title: string;
  summary: string;
  targetId?: string;
  recipientEmail?: string;
  emailSubject?: string;
  emailBody?: string;
  eventStartIso?: string;
  eventEndIso?: string;
  eventLocation?: string;
  calendarOperation?: 'create' | 'update' | 'delete';
}

interface CreatedDriveFile {
  id: string;
  name: string;
  webViewLink?: string;
}

// Safely evaluate math expressions via mathjs (never eval)
function runMathTool(expression: string, mode: 'evaluate' | 'derivative' | 'simplify' = 'evaluate', variable = 'x') {
  const cleaned = String(expression || '').trim();
  if (!cleaned || cleaned.length > 300) {
    return { error: 'Please provide a valid math expression under 300 characters.' };
  }
  try {
    if (mode === 'derivative') {
      const result = math.derivative(cleaned, variable || 'x').toString();
      return { expression: cleaned, mode: 'derivative', variable, result };
    }
    if (mode === 'simplify') {
      const result = math.simplify(cleaned).toString();
      return { expression: cleaned, mode: 'simplify', result };
    }
    const evaluated = math.evaluate(cleaned);
    const formatted = math.format(evaluated, { precision: 12 });
    return { expression: cleaned, mode: 'evaluate', result: formatted };
  } catch (err) {
    return {
      expression: cleaned,
      error: err instanceof Error ? err.message : 'Unable to evaluate expression.',
    };
  }
}

async function getOrCreateScholarDeskFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent("name = 'ScholarDesk' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
  const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!searchRes.ok) {
    throw new Error(`Drive search failed (${searchRes.status})`);
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'ScholarDesk',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Drive folder creation failed (${createRes.status})`);
  }
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

async function createDriveStudyNote(
  accessToken: string,
  title: string,
  content: string,
): Promise<CreatedDriveFile> {
  const folderId = await getOrCreateScholarDeskFolder(accessToken);
  const safeName = (title || 'Study Note').slice(0, 120).replace(/[\\/:*?"<>|]/g, '-');
  const boundary = 'scholardesk_boundary_' + Date.now();
  const metadata = {
    name: `${safeName}.txt`,
    mimeType: 'text/plain',
    parents: [folderId],
  };
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/plain; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as CreatedDriveFile;
}

function extractCitations(steps: Array<Record<string, unknown>> | undefined): SourceCitation[] {
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];
  for (const step of steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 10);
}

const AGENT_TOOLS = [
  { type: 'google_search' as const },
  { type: 'url_context' as const },
  {
    type: 'function' as const,
    name: 'calculate_math',
    description: 'Solve mathematical expressions, compute derivatives, or simplify algebra safely.',
    parameters: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'Math expression to evaluate, e.g. "x^3 + 4*x^2" or "(12 * 1.08^5)" or "det([[2,1],[3,4]])".',
        },
        mode: {
          type: 'string',
          enum: ['evaluate', 'derivative', 'simplify'],
          description: 'Operation mode.',
        },
        variable: {
          type: 'string',
          description: 'Variable for derivative mode, defaults to x.',
        },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'save_assignment_or_exam',
    description: 'Save a new assignment deadline or exam date to the student persistent memory.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short clear title, e.g. "Java Assignment".' },
        subjectName: { type: 'string', description: 'Subject or course name.' },
        kind: { type: 'string', enum: ['assignment', 'exam'] },
        dueDate: { type: 'string', description: 'ISO date/datetime string (YYYY-MM-DD or YYYY-MM-DDTHH:mm).' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
        notes: { type: 'string', description: 'Optional study outline or assignment details.' },
      },
      required: ['title', 'kind', 'dueDate'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_study_reminder',
    description: 'Create a persistent notification reminder for studying or an upcoming deadline.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Reminder title.' },
        message: { type: 'string', description: 'Helpful reminder detail.' },
        remindAt: { type: 'string', description: 'ISO datetime string (YYYY-MM-DDTHH:mm).' },
      },
      required: ['title', 'remindAt'],
    },
  },
  {
    type: 'function' as const,
    name: 'add_subject',
    description: 'Save a student subject or course with optional lecturer contact details.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        code: { type: 'string' },
        lecturerName: { type: 'string' },
        lecturerEmail: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'save_timetable_slot',
    description: 'Add a study or lecture block to the student weekly timetable.',
    parameters: {
      type: 'object',
      properties: {
        dayOfWeek: { type: 'string', enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
        startTime: { type: 'string', description: '24h HH:mm format.' },
        endTime: { type: 'string', description: '24h HH:mm format.' },
        subjectName: { type: 'string' },
        slotType: { type: 'string', enum: ['lecture', 'study', 'lab', 'exam_prep'] },
        location: { type: 'string' },
      },
      required: ['dayOfWeek', 'startTime', 'endTime', 'subjectName', 'slotType'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_learning_progress',
    description: 'Update the student learning progress percentage for an existing subject or task.',
    parameters: {
      type: 'object',
      properties: {
        targetType: { type: 'string', enum: ['subject', 'task'] },
        targetName: { type: 'string', description: 'Subject or task title to match.' },
        progressPercent: { type: 'integer', description: '0 to 100.' },
      },
      required: ['targetType', 'targetName', 'progressPercent'],
    },
  },
  {
    type: 'function' as const,
    name: 'save_note_to_drive',
    description: 'Create and organize a study note or assignment draft inside the student Google Drive ScholarDesk folder.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'File title.' },
        content: { type: 'string', description: 'Plain text or code note content.' },
      },
      required: ['title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_submit_assignment',
    description: 'Queue a human-approval request before submitting any assignment. NEVER claim the assignment is already submitted.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Approval title, e.g. "Submit Java Assignment".' },
        summary: { type: 'string', description: 'What will be submitted and when.' },
        targetId: { type: 'string', description: 'Task ID if known from memory.' },
      },
      required: ['title', 'summary'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_send_lecturer_email',
    description: 'Draft an email to a lecturer and queue a human-approval request before sending via Gmail. NEVER send emails without approval.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short approval title.' },
        summary: { type: 'string', description: 'Brief explanation of email purpose.' },
        recipientEmail: { type: 'string', description: 'Lecturer email address.' },
        emailSubject: { type: 'string' },
        emailBody: { type: 'string' },
      },
      required: ['title', 'summary', 'recipientEmail', 'emailSubject', 'emailBody'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_delete_study_material',
    description: 'Queue a human-approval request before deleting a Google Drive study file. NEVER delete directly.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        targetId: { type: 'string', description: 'Google Drive file ID.' },
      },
      required: ['title', 'summary', 'targetId'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_calendar_schedule_change',
    description: 'Queue a human-approval request before creating, updating, or deleting an important Google Calendar exam or schedule event.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Event title.' },
        summary: { type: 'string', description: 'Description of the calendar schedule change.' },
        calendarOperation: { type: 'string', enum: ['create', 'update', 'delete'] },
        targetId: { type: 'string', description: 'Existing Google Calendar event ID when updating or deleting.' },
        eventStartIso: { type: 'string', description: 'Start ISO datetime (e.g. 2026-12-23T09:00:00).' },
        eventEndIso: { type: 'string', description: 'End ISO datetime (e.g. 2026-12-23T11:00:00).' },
        eventLocation: { type: 'string' },
      },
      required: ['title', 'summary', 'calendarOperation'],
    },
  },
];

// Calculator endpoint
app.post('/api/calculator', (req: Request, res: Response) => {
  const { expression, mode, variable } = req.body ?? {};
  const result = runMathTool(String(expression ?? ''), mode, variable);
  if ('error' in result) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

// Web Study Material Search endpoint (Gemini Google Search grounding)
app.post('/api/search', async (req: Request, res: Response) => {
  const query = String(req.body?.query ?? '').trim();
  if (!query || query.length > 400) {
    res.status(400).json({ error: 'Please enter a study topic under 400 characters.' });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: `Search for high-quality study materials, tutorials, documentation, and concise explanations for a university student researching: ${query}. Provide clear bulleted key concepts and study tips.`,
      system_instruction: 'You are a university research assistant. Synthesize accurate, well-structured study notes grounded in real web sources.',
      tools: [{ type: 'google_search' }],
      store: false,
    });
    const sources = extractCitations(interaction.steps as unknown as Array<Record<string, unknown>>);
    res.json({
      answer: interaction.output_text || 'No study results were returned.',
      sources,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Search failed.';
    res.status(502).json({ error: message });
  }
});

// Website Data Collection endpoint (Gemini url_context + optional google_search)
app.post('/api/collect', async (req: Request, res: Response) => {
  const mode = req.body?.mode === 'discover' ? 'discover' : 'urls';
  const topic = String(req.body?.topic ?? '').trim().slice(0, 300);
  const rawUrls: string[] = Array.isArray(req.body?.urls)
    ? req.body.urls.map((u: unknown) => String(u ?? '').trim()).filter(Boolean).slice(0, 10)
    : [];

  const validUrls: string[] = [];
  for (const raw of rawUrls) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        validUrls.push(parsed.toString());
      }
    } catch {
      // skip invalid URL
    }
  }

  if (mode === 'urls' && validUrls.length === 0) {
    res.status(400).json({ error: 'Please paste at least one valid https:// or http:// website URL.' });
    return;
  }
  if (mode === 'discover' && !topic) {
    res.status(400).json({ error: 'Please enter a topic to discover and collect website data.' });
    return;
  }

  const prompt =
    mode === 'urls'
      ? `Read and extract structured study data from these website URL(s): ${validUrls.join(', ')}.${
          topic ? ` Focus specifically on: ${topic}.` : ''
        } Extract concise factual study summaries, up to 8 key points/definitions/data rows per site, any visible assignment or exam deadlines, and any course/subject metadata.`
      : `Search reputable educational websites and collect structured study data for: ${topic}. Return 2 to 5 distinct high-value sources with exact URLs, concise summaries, up to 6 key facts/definitions/data points per source, plus any notable dates or related subjects.`;

  const tools =
    mode === 'urls'
      ? [{ type: 'url_context' as const }]
      : [{ type: 'google_search' as const }, { type: 'url_context' as const }];

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction:
        'You are a structured academic data collector. Only extract facts and URLs grounded in the provided or retrieved web pages. Return accurate JSON matching the schema.',
      tools: tools as never,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  url: { type: 'string' },
                  category: { type: 'string', enum: ['study_notes', 'syllabus', 'reference', 'dataset'] },
                  summary: { type: 'string' },
                  keyPoints: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  extractedTasks: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        kind: { type: 'string', enum: ['assignment', 'exam'] },
                        dueDate: { type: 'string' },
                        subjectName: { type: 'string' },
                      },
                      required: ['title', 'kind', 'dueDate'],
                    },
                  },
                  extractedSubjects: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                        code: { type: 'string' },
                        lecturerName: { type: 'string' },
                        lecturerEmail: { type: 'string' },
                      },
                      required: ['name'],
                    },
                  },
                },
                required: ['title', 'url', 'category', 'summary', 'keyPoints'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const citations = extractCitations(interaction.steps as unknown as Array<Record<string, unknown>>);
    const rawText = interaction.output_text?.trim() || '{"items":[]}';
    let parsed: { items?: Array<Record<string, unknown>> };
    try {
      parsed = JSON.parse(rawText) as { items?: Array<Record<string, unknown>> };
    } catch {
      parsed = { items: [] };
    }

    const items = (parsed.items ?? []).slice(0, 10).map((it) => {
      const cat = it.category === 'syllabus' || it.category === 'reference' || it.category === 'dataset'
        ? it.category
        : 'study_notes';
      return {
        title: String(it.title ?? 'Web source').slice(0, 160),
        url: String(it.url ?? validUrls[0] ?? '').slice(0, 500),
        category: cat,
        summary: String(it.summary ?? '').slice(0, 1500),
        keyPoints: Array.isArray(it.keyPoints)
          ? it.keyPoints.slice(0, 10).map((p) => String(p).slice(0, 280))
          : [],
        extractedTasks: Array.isArray(it.extractedTasks) ? it.extractedTasks.slice(0, 8) : [],
        extractedSubjects: Array.isArray(it.extractedSubjects) ? it.extractedSubjects.slice(0, 6) : [],
      };
    });

    res.json({ items, citations });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Website collection failed.';
    res.status(502).json({ error: message });
  }
});

// Smart Student Assistant Agent endpoint
app.post('/api/agent/chat', async (req: Request, res: Response) => {
  const message = String(req.body?.message ?? '').trim();
  if (!message || message.length > 4000) {
    res.status(400).json({ error: 'Message must be between 1 and 4000 characters.' });
    return;
  }
  const authHeader = req.headers.authorization;
  const workspaceToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const memorySnapshot = req.body?.memorySnapshot ?? {};
  const recentHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  const todayIso = new Date().toISOString();

  const systemInstruction = `You are ScholarDesk, a calm, practical Smart Student Assistant Agent.
Current timestamp (UTC): ${todayIso}.

Your tools:
- Built-in Google Search: use for finding tutorials, study materials, documentation, and recent academic info.
- Built-in URL Context: when the student pastes website URLs, read and extract structured data, study facts, syllabus dates, or notes directly from those websites.
- calculate_math: always use this for mathematical calculations, derivatives, or simplifications instead of doing arithmetic in your head.
- save_assignment_or_exam: immediately save deadlines mentioned by the student (e.g., "I have a Java assignment due tomorrow").
- create_study_reminder: immediately create a helpful study reminder aligned with the student's preferred study hours.
- add_subject, save_timetable_slot, update_learning_progress: keep persistent student memory up to date.
- save_note_to_drive: save study guides/drafts directly to the student's Google Drive when requested.

Mandatory Human Approval Gates (NEVER bypass):
- Submitting assignments -> call request_submit_assignment (ask permission before submitting!).
- Sending emails to lecturers -> call request_send_lecturer_email (draft first, ask permission before sending!).
- Deleting study materials -> call request_delete_study_material (ask permission before deleting!).
- Modifying/creating/deleting important Google Calendar exam/schedule events -> call request_calendar_schedule_change (ask permission before changing schedule!).

Workflow example when a student says "I have a Java assignment due tomorrow":
1. Identify the assignment and call save_assignment_or_exam with tomorrow's date.
2. Call create_study_reminder for an appropriate session inside their preferred study hours.
3. Call request_submit_assignment so permission is queued before submission (never claim it is already submitted).
4. Provide concise, genuinely helpful Java study guidance or code structure in your response.

Student Persistent Memory Snapshot:
${JSON.stringify(memorySnapshot, null, 2)}

Keep replies well-structured, concise, clear, and practical. Use Markdown formatting with code blocks when helping with programming assignments. Always clearly list what you saved and what awaits the student's approval.`;

  const historyContext = recentHistory
    .filter((h: unknown) => typeof h === 'object' && h !== null && 'role' in h && 'content' in h)
    .map((h: { role: string; content: string }) => ({
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: `${h.role === 'assistant' ? '[Previous assistant reply]' : '[Previous student message]'}: ${String(h.content).slice(0, 1200)}` }],
    }));

  const conversationInput: Array<Record<string, unknown>> = [
    ...historyContext,
    { type: 'user_input', content: [{ type: 'text', text: message }] },
  ];

  const toolActions: string[] = [];
  const pendingMutations: PendingMutation[] = [];
  const pendingApprovals: PendingApproval[] = [];
  const createdDriveFiles: CreatedDriveFile[] = [];
  const collectedSources: SourceCitation[] = [];
  const seenUrls = new Set<string>();

  try {
    let finalOutput = '';
    const maxRounds = 4;

    for (let round = 0; round < maxRounds; round++) {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: conversationInput as never,
        system_instruction: systemInstruction,
        tools: AGENT_TOOLS as never,
        store: false,
      });

      const steps = (interaction.steps ?? []) as unknown as Array<Record<string, unknown>>;
      for (const cite of extractCitations(steps)) {
        if (!seenUrls.has(cite.url)) {
          seenUrls.add(cite.url);
          collectedSources.push(cite);
        }
      }

      const functionCalls = steps.filter(
        (step) => step.type === 'function_call' && typeof step.name === 'string' && typeof step.id === 'string',
      );

      if (functionCalls.length === 0) {
        finalOutput = interaction.output_text || '';
        break;
      }

      const resultSteps: Array<Record<string, unknown>> = [];

      for (const call of functionCalls) {
        const name = String(call.name);
        const callId = String(call.id);
        const args = (typeof call.arguments === 'object' && call.arguments !== null
          ? call.arguments
          : {}) as Record<string, unknown>;

        let output: Record<string, unknown> = { ok: true };

        if (name === 'calculate_math') {
          const calcRes = runMathTool(
            String(args.expression ?? ''),
            args.mode === 'derivative' || args.mode === 'simplify' ? args.mode : 'evaluate',
            String(args.variable ?? 'x'),
          );
          toolActions.push(`Calculator: ${String(args.expression ?? '').slice(0, 40)}`);
          output = calcRes;
        } else if (name === 'save_assignment_or_exam') {
          pendingMutations.push({
            type: 'create_task',
            data: {
              title: String(args.title ?? 'Untitled task').slice(0, 160),
              subjectName: String(args.subjectName ?? '').slice(0, 100),
              kind: args.kind === 'exam' ? 'exam' : 'assignment',
              dueDate: String(args.dueDate ?? new Date(Date.now() + 86400000).toISOString().slice(0, 10)).slice(0, 40),
              priority: args.priority === 'low' || args.priority === 'high' ? args.priority : 'medium',
              notes: String(args.notes ?? '').slice(0, 2000),
            },
          });
          toolActions.push(`Saved ${args.kind === 'exam' ? 'exam' : 'assignment'}: ${String(args.title ?? '')}`);
          output = { saved: true, title: args.title, dueDate: args.dueDate };
        } else if (name === 'create_study_reminder') {
          pendingMutations.push({
            type: 'create_reminder',
            data: {
              title: String(args.title ?? 'Study reminder').slice(0, 160),
              message: String(args.message ?? '').slice(0, 500),
              remindAt: String(args.remindAt ?? new Date(Date.now() + 3600000).toISOString().slice(0, 16)).slice(0, 40),
            },
          });
          toolActions.push(`Reminder created: ${String(args.title ?? '')}`);
          output = { created: true, title: args.title, remindAt: args.remindAt };
        } else if (name === 'add_subject') {
          pendingMutations.push({
            type: 'create_subject',
            data: {
              name: String(args.name ?? '').slice(0, 100),
              code: String(args.code ?? '').slice(0, 24),
              lecturerName: String(args.lecturerName ?? '').slice(0, 100),
              lecturerEmail: String(args.lecturerEmail ?? '').slice(0, 200),
            },
          });
          toolActions.push(`Saved subject: ${String(args.name ?? '')}`);
          output = { saved: true, name: args.name };
        } else if (name === 'save_timetable_slot') {
          const validDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
          const validTypes = ['lecture', 'study', 'lab', 'exam_prep'];
          pendingMutations.push({
            type: 'create_timetable_slot',
            data: {
              dayOfWeek: validDays.includes(String(args.dayOfWeek)) ? String(args.dayOfWeek) : 'Mon',
              startTime: /^\d{2}:\d{2}$/.test(String(args.startTime)) ? String(args.startTime) : '18:00',
              endTime: /^\d{2}:\d{2}$/.test(String(args.endTime)) ? String(args.endTime) : '19:30',
              subjectName: String(args.subjectName ?? 'Study').slice(0, 100),
              slotType: validTypes.includes(String(args.slotType)) ? String(args.slotType) : 'study',
              location: String(args.location ?? '').slice(0, 100),
            },
          });
          toolActions.push(`Timetable block: ${String(args.dayOfWeek)} ${String(args.startTime)}`);
          output = { saved: true };
        } else if (name === 'update_learning_progress') {
          const pct = Math.max(0, Math.min(100, Math.round(Number(args.progressPercent) || 0)));
          pendingMutations.push({
            type: 'update_progress',
            data: {
              targetType: args.targetType === 'subject' ? 'subject' : 'task',
              targetName: String(args.targetName ?? '').slice(0, 160),
              progressPercent: pct,
            },
          });
          toolActions.push(`Updated progress: ${String(args.targetName)} -> ${pct}%`);
          output = { updated: true, progressPercent: pct };
        } else if (name === 'save_note_to_drive') {
          if (!workspaceToken) {
            output = { saved: false, error: 'Google Drive access token is missing. Please sign in again to save directly to Drive.' };
            toolActions.push('Drive save skipped (sign in required)');
          } else {
            try {
              const file = await createDriveStudyNote(
                workspaceToken,
                String(args.title ?? 'Study Note'),
                String(args.content ?? ''),
              );
              createdDriveFiles.push(file);
              toolActions.push(`Saved to Google Drive: ${file.name}`);
              output = { saved: true, fileId: file.id, name: file.name, webViewLink: file.webViewLink };
            } catch (driveErr) {
              const errMsg = driveErr instanceof Error ? driveErr.message : 'Drive error';
              toolActions.push('Drive save failed');
              output = { saved: false, error: errMsg };
            }
          }
        } else if (name === 'request_submit_assignment') {
          pendingApprovals.push({
            actionType: 'submit_assignment',
            title: String(args.title ?? 'Submit assignment').slice(0, 160),
            summary: String(args.summary ?? 'Confirm before submitting this assignment.').slice(0, 1000),
            targetId: typeof args.targetId === 'string' ? args.targetId.slice(0, 200) : undefined,
          });
          toolActions.push(`Approval requested: ${String(args.title ?? 'Submit assignment')}`);
          output = { status: 'awaiting_human_approval', message: 'Queued for student approval before submitting.' };
        } else if (name === 'request_send_lecturer_email') {
          pendingApprovals.push({
            actionType: 'send_email',
            title: String(args.title ?? 'Send email to lecturer').slice(0, 160),
            summary: String(args.summary ?? 'Review and confirm before sending via Gmail.').slice(0, 1000),
            recipientEmail: String(args.recipientEmail ?? '').slice(0, 200),
            emailSubject: String(args.emailSubject ?? '').slice(0, 200),
            emailBody: String(args.emailBody ?? '').slice(0, 4000),
          });
          toolActions.push(`Approval requested: Email to ${String(args.recipientEmail ?? 'lecturer')}`);
          output = { status: 'awaiting_human_approval', message: 'Email draft queued for student review and confirmation.' };
        } else if (name === 'request_delete_study_material') {
          pendingApprovals.push({
            actionType: 'delete_drive_file',
            title: String(args.title ?? 'Delete study material').slice(0, 160),
            summary: String(args.summary ?? 'Confirm before permanently deleting this Drive file.').slice(0, 1000),
            targetId: String(args.targetId ?? '').slice(0, 200),
          });
          toolActions.push(`Approval requested: Delete ${String(args.title ?? 'file')}`);
          output = { status: 'awaiting_human_approval', message: 'Deletion queued for student approval.' };
        } else if (name === 'request_calendar_schedule_change') {
          const op = args.calendarOperation === 'update' || args.calendarOperation === 'delete'
            ? args.calendarOperation
            : 'create';
          pendingApprovals.push({
            actionType: 'update_calendar_event',
            title: String(args.title ?? 'Calendar schedule change').slice(0, 160),
            summary: String(args.summary ?? 'Confirm before modifying Google Calendar.').slice(0, 1000),
            calendarOperation: op,
            targetId: typeof args.targetId === 'string' ? args.targetId.slice(0, 200) : undefined,
            eventStartIso: typeof args.eventStartIso === 'string' ? args.eventStartIso.slice(0, 40) : undefined,
            eventEndIso: typeof args.eventEndIso === 'string' ? args.eventEndIso.slice(0, 40) : undefined,
            eventLocation: typeof args.eventLocation === 'string' ? args.eventLocation.slice(0, 200) : undefined,
          });
          toolActions.push(`Approval requested: Calendar ${op} — ${String(args.title ?? '')}`);
          output = { status: 'awaiting_human_approval', message: 'Calendar change queued for student approval.' };
        } else {
          output = { error: `Unknown tool: ${name}` };
        }

        resultSteps.push({
          type: 'function_result',
          call_id: callId,
          name,
          result: JSON.stringify(output),
        });
      }

      conversationInput.push(...steps, ...resultSteps);
    }

    if (collectedSources.length > 0 && !toolActions.some((a) => a.startsWith('Web search'))) {
      toolActions.push(`Web search: ${collectedSources.length} source${collectedSources.length === 1 ? '' : 's'} cited`);
    }

    res.json({
      reply: finalOutput || 'Task organized. Please review the saved updates and pending approval requests.',
      toolActions: toolActions.slice(0, 10),
      sources: collectedSources.slice(0, 10),
      pendingMutations,
      pendingApprovals,
      createdDriveFiles,
    });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'Assistant request failed.';
    res.status(502).json({ error: errMessage });
  }
});

// Serve Vite in dev or static build in production
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScholarDesk server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
