import type {
  Attempt,
  CJudgeResult,
  CompilerInfo,
  CRunResult,
  Exam,
  ExamSummaryItem,
  GitHubSyncResult,
  GradedQuestion,
  MistakeItem,
  PublicConfig,
} from './types';
import type { UpdateJob, UpdateStatus } from './updateTypes';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  getConfig: () => request<{ config: PublicConfig; compiler: CompilerInfo }>('/api/config'),

  updateConfig: (patch: Record<string, unknown>) =>
    request<{ ok: boolean; config: PublicConfig }>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  testAi: (override: Record<string, unknown> = {}) =>
    request<{ ok: boolean; model: string; latencyMs: number; reply: string }>(
      '/api/config/test-ai',
      {
        method: 'POST',
        body: JSON.stringify(override),
      }
    ),

  getUpdateStatus: (force = false) =>
    request<UpdateStatus>(`/api/update/status${force ? '?force=1' : ''}`),

  getUpdateJob: () => request<{ ok: boolean; job: UpdateJob | null }>('/api/update/job'),

  applyUpdate: (payload: { repo?: string; branch?: string } = {}) =>
    request<{ ok: boolean; alreadyRunning: boolean; job: UpdateJob }>('/api/update/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  restartServer: () =>
    request<{ ok: boolean; restarting: boolean }>('/api/update/restart', {
      method: 'POST',
    }),

  checkHealth: () => request<{ ok: boolean }>('/api/health'),

  listExams: () => request<{ exams: ExamSummaryItem[] }>('/api/exams'),

  syncExamsFromGitHub: (payload: { repo?: string; branch?: string } = {}) =>
    request<GitHubSyncResult>('/api/exams/sync-github', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExam: (id: string, mode: 'take' | 'full' = 'take') =>
    request<{ exam: Exam }>(`/api/exams/${encodeURIComponent(id)}?mode=${mode}`),

  createExam: (exam: Partial<Exam>) =>
    request<{ exam: Exam }>('/api/exams', {
      method: 'POST',
      body: JSON.stringify(exam),
    }),

  updateExam: (id: string, exam: Partial<Exam>) =>
    request<{ exam: Exam }>(`/api/exams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(exam),
    }),

  deleteExam: (id: string) =>
    request<{ ok: boolean }>(`/api/exams/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  uploadAssetBase64: (dataUrl: string, prefix = 'crop') =>
    request<{ url: string; filename: string; size: number }>('/api/assets/base64', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, prefix }),
    }),

  runC: (code: string, stdin = '') =>
    request<CRunResult>('/api/c/run', {
      method: 'POST',
      body: JSON.stringify({ code, stdin }),
    }),

  testC: (examId: string, questionId: string, code: string) =>
    request<CJudgeResult>('/api/c/test', {
      method: 'POST',
      body: JSON.stringify({ examId, questionId, code, includeHidden: false }),
    }),

  startAttempt: (examId: string) =>
    request<{ attempt: Attempt; exam: Exam }>(`/api/exams/${encodeURIComponent(examId)}/attempts`, {
      method: 'POST',
    }),

  getAttempt: (attemptId: string) =>
    request<{ attempt: Attempt; exam: Exam }>(`/api/attempts/${encodeURIComponent(attemptId)}`),

  listAttempts: () => request<{ attempts: Attempt[] }>('/api/attempts'),

  saveDraft: (
    attemptId: string,
    payload: { answers: Record<string, string>; flagged: string[]; remainingSeconds: number }
  ) =>
    request<{ ok: boolean }>(`/api/attempts/${encodeURIComponent(attemptId)}/draft`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  submitAttempt: (
    attemptId: string,
    payload: { answers: Record<string, string>; flagged: string[]; elapsedSeconds: number }
  ) =>
    request<{ attempt: Attempt; exam: Exam }>(
      `/api/attempts/${encodeURIComponent(attemptId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  regradeQuestion: (attemptId: string, questionId: string) =>
    request<{ attempt: Attempt; gradedQuestion: GradedQuestion }>(
      `/api/attempts/${encodeURIComponent(attemptId)}/regrade/${encodeURIComponent(questionId)}`,
      { method: 'POST' }
    ),

  listMistakes: () => request<{ mistakes: MistakeItem[] }>('/api/mistakes'),

  updateMistake: (id: string, patch: { note?: string; mastered?: boolean; errorCategory?: string }) =>
    request<{ mistake: MistakeItem }>(`/api/mistakes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteMistake: (id: string) =>
    request<{ ok: boolean }>(`/api/mistakes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  generateVariants: (payload: {
    attemptId?: string;
    mistakeIds?: string[];
    title?: string;
    durationMinutes?: number;
  }) =>
    request<{ exam: Exam }>('/api/ai/generate-variants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRestorePrompt: () => request<{ prompt: string }>('/api/restore-prompt'),

  restoreImagesWithVision: (payload: {
    images: string[];
    subjectHint: string;
    titleHint: string;
  }) =>
    request<{ exam: Exam }>('/api/ai/restore-images', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
