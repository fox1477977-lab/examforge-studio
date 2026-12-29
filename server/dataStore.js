import fs from 'node:fs';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { DATA_DIR } from './configStore.js';
import { normalizeExam } from './examSchema.js';

export const EXAMS_DIR = path.join(DATA_DIR, 'exams');
export const ATTEMPTS_DIR = path.join(DATA_DIR, 'attempts');
export const ASSETS_DIR = path.join(DATA_DIR, 'assets');
const MISTAKES_PATH = path.join(DATA_DIR, 'mistakes.json');

export function ensureStorageDirs() {
  fs.mkdirSync(EXAMS_DIR, { recursive: true });
  fs.mkdirSync(ATTEMPTS_DIR, { recursive: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  if (!fs.existsSync(MISTAKES_PATH)) {
    fs.writeFileSync(MISTAKES_PATH, '[]', 'utf8');
  }
}

function safeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

// ---------- Exams ----------

export function listExams() {
  ensureStorageDirs();
  const files = fs.readdirSync(EXAMS_DIR).filter((f) => f.endsWith('.json'));
  const attempts = listAttempts();
  const attemptsByExam = new Map();
  for (const att of attempts) {
    const arr = attemptsByExam.get(att.examId) || [];
    arr.push(att);
    attemptsByExam.set(att.examId, arr);
  }

  const exams = [];
  for (const file of files) {
    try {
      const exam = JSON.parse(fs.readFileSync(path.join(EXAMS_DIR, file), 'utf8'));
      const examAttempts = (attemptsByExam.get(exam.id) || []).sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      const graded = examAttempts.filter((a) => a.status === 'graded');
      const bestScore = graded.length > 0 ? Math.max(...graded.map((a) => a.earnedPoints || 0)) : null;

      exams.push({
        id: exam.id,
        title: exam.title,
        subtitle: exam.subtitle || '',
        subject: exam.subject,
        sourceType: exam.sourceType || 'restored',
        sourceNote: exam.sourceNote || '',
        durationMinutes: exam.durationMinutes,
        totalPoints: exam.totalPoints,
        questionCount: Array.isArray(exam.questions) ? exam.questions.length : 0,
        tags: exam.tags || [],
        createdAt: exam.createdAt,
        updatedAt: exam.updatedAt || exam.createdAt,
        attemptCount: examAttempts.length,
        latestAttemptId: examAttempts[0]?.id || null,
        latestAttemptStatus: examAttempts[0]?.status || null,
        bestScore,
      });
    } catch {
      // skip malformed file
    }
  }

  return exams.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function getExam(examId) {
  ensureStorageDirs();
  const id = safeId(examId);
  const filePath = path.join(EXAMS_DIR, `${id}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function saveExam(rawExam, overrides = {}) {
  ensureStorageDirs();
  const exam = normalizeExam(rawExam, overrides);
  const filePath = path.join(EXAMS_DIR, `${safeId(exam.id)}.json`);
  fs.writeFileSync(filePath, JSON.stringify(exam, null, 2), 'utf8');
  return exam;
}

export function deleteExam(examId) {
  ensureStorageDirs();
  const id = safeId(examId);
  const filePath = path.join(EXAMS_DIR, `${id}.json`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}

// ---------- Attempts ----------

export function listAttempts() {
  ensureStorageDirs();
  const files = fs.readdirSync(ATTEMPTS_DIR).filter((f) => f.endsWith('.json'));
  const results = [];
  for (const file of files) {
    try {
      results.push(JSON.parse(fs.readFileSync(path.join(ATTEMPTS_DIR, file), 'utf8')));
    } catch {
      // ignore
    }
  }
  return results.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
}

export function getAttempt(attemptId) {
  ensureStorageDirs();
  const id = safeId(attemptId);
  const filePath = path.join(ATTEMPTS_DIR, `${id}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function saveAttempt(attempt) {
  ensureStorageDirs();
  const id = safeId(attempt.id || `att-${nanoid(8)}`);
  const payload = { ...attempt, id };
  const filePath = path.join(ATTEMPTS_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

// ---------- Mistakes (错题本) ----------

export function listMistakes() {
  ensureStorageDirs();
  try {
    const items = JSON.parse(fs.readFileSync(MISTAKES_PATH, 'utf8'));
    return Array.isArray(items)
      ? items.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
      : [];
  } catch {
    return [];
  }
}

export function saveMistakes(items) {
  ensureStorageDirs();
  fs.writeFileSync(MISTAKES_PATH, JSON.stringify(items, null, 2), 'utf8');
}

export function upsertMistake(entry) {
  const list = listMistakes();
  const now = new Date().toISOString();
  const existingIdx = list.findIndex(
    (m) => m.examId === entry.examId && m.questionId === entry.questionId
  );

  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    list[existingIdx] = {
      ...prev,
      ...entry,
      id: prev.id,
      wrongCount: (prev.wrongCount || 1) + (entry.incrementCount ? 1 : 0),
      note: entry.note !== undefined ? entry.note : prev.note || '',
      mastered: entry.mastered !== undefined ? entry.mastered : false,
      updatedAt: now,
    };
    saveMistakes(list);
    return list[existingIdx];
  }

  const created = {
    id: `mis-${nanoid(8)}`,
    examId: entry.examId,
    examTitle: entry.examTitle || '',
    attemptId: entry.attemptId || '',
    questionId: entry.questionId,
    question: entry.question,
    userAnswer: entry.userAnswer ?? '',
    earnedPoints: Number(entry.earnedPoints || 0),
    maxPoints: Number(entry.maxPoints || entry.question?.points || 0),
    errorCategory: entry.errorCategory || '待复盘',
    feedback: entry.feedback || '',
    detailedSolution: entry.detailedSolution || entry.question?.solution || '',
    rubricBreakdown: entry.rubricBreakdown || [],
    cJudgeResult: entry.cJudgeResult || null,
    note: entry.note || '',
    mastered: false,
    wrongCount: 1,
    createdAt: now,
    updatedAt: now,
  };

  list.unshift(created);
  saveMistakes(list);
  return created;
}

export function updateMistake(mistakeId, patch = {}) {
  const list = listMistakes();
  const idx = list.findIndex((m) => m.id === mistakeId);
  if (idx < 0) return null;
  list[idx] = {
    ...list[idx],
    ...(typeof patch.note === 'string' ? { note: patch.note } : {}),
    ...(typeof patch.mastered === 'boolean' ? { mastered: patch.mastered } : {}),
    ...(typeof patch.errorCategory === 'string' ? { errorCategory: patch.errorCategory } : {}),
    updatedAt: new Date().toISOString(),
  };
  saveMistakes(list);
  return list[idx];
}

export function deleteMistake(mistakeId) {
  const list = listMistakes();
  const next = list.filter((m) => m.id !== mistakeId);
  if (next.length === list.length) return false;
  saveMistakes(next);
  return true;
}

export function exportMistakesMarkdown(mistakes) {
  const lines = [
    `# ExamForge 错题本导出`,
    ``,
    `> 导出时间：${new Date().toLocaleString('zh-CN')} | 共 ${mistakes.length} 题`,
    ``,
  ];

  mistakes.forEach((m, index) => {
    const q = m.question || {};
    lines.push(`---`);
    lines.push(
      `## ${index + 1}. [${q.subject === 'c' ? 'C 语言' : '数学'}] ${m.examTitle} · 第 ${q.number || ''} 题（${m.earnedPoints}/${m.maxPoints} 分）`
    );
    lines.push(
      `- **知识点**：${(q.tags || []).join('、') || '综合'}  |  **错因**：${m.errorCategory || '未分类'}  |  **状态**：${m.mastered ? '已掌握' : '待巩固'}`
    );
    lines.push(``);
    lines.push(`### 题干`);
    lines.push(q.stem || '');
    if (Array.isArray(q.options) && q.options.length > 0) {
      lines.push(``);
      for (const opt of q.options) {
        lines.push(`- **${opt.key}.** ${opt.text}`);
      }
    }
    lines.push(``);
    lines.push(`### 我的作答`);
    if (q.type === 'c_code') {
      lines.push('```c');
      lines.push(String(m.userAnswer || '// 未作答'));
      lines.push('```');
    } else {
      lines.push(String(m.userAnswer || '（未作答）'));
    }
    if (m.feedback) {
      lines.push(``);
      lines.push(`### 批改点评`);
      lines.push(m.feedback);
    }
    if (m.detailedSolution || q.solution) {
      lines.push(``);
      lines.push(`### 标准解答`);
      lines.push(m.detailedSolution || q.solution);
    }
    if (m.note) {
      lines.push(``);
      lines.push(`### 个人复盘笔记`);
      lines.push(m.note);
    }
    lines.push(``);
  });

  return lines.join('\n');
}
