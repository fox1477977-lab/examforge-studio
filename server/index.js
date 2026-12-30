import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { nanoid } from 'nanoid';
import { ROOT_DIR, getPublicConfig, loadConfig, saveConfig } from './configStore.js';
import { compileAndRunC, detectCompiler, judgeCTestCases } from './cRunner.js';
import {
  ASSETS_DIR,
  deleteExam,
  deleteMistake,
  ensureStorageDirs,
  exportMistakesMarkdown,
  getAttempt,
  getExam,
  listAttempts,
  listExams,
  listMistakes,
  saveAttempt,
  saveExam,
  updateMistake,
  upsertMistake,
} from './dataStore.js';
import { getAntigravityRestorePrompt, sanitizeExamForTaking } from './examSchema.js';
import {
  generateExamSummaryWithDeepSeek,
  generateVariantExamWithDeepSeek,
  gradeQuestionWithDeepSeek,
  restoreExamFromImagesWithVision,
  testAiConnection,
} from './aiService.js';
import { syncFromGitHub } from './githubSync.js';
import { getUpdateStatus } from './updateCheck.js';
import { getUpdateJob, startSelfUpdate } from './selfUpdate.js';

ensureStorageDirs();

const app = express();
const PORT = Number(process.env.PORT || 3456);

app.use(cors());
app.use(express.json({ limit: '30mb' }));
app.use('/assets', express.static(ASSETS_DIR));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ASSETS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
      cb(null, `img-${Date.now()}-${nanoid(6)}${ext}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// ---------- Health & Config ----------

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    compiler: detectCompiler(),
    config: getPublicConfig(),
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    config: getPublicConfig(),
    compiler: detectCompiler(true),
  });
});

app.put('/api/config', (req, res) => {
  try {
    const updated = saveConfig(req.body || {});
    res.json({ ok: true, config: updated });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/config/test-ai', async (req, res) => {
  try {
    const result = await testAiConnection(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---------- Assets (Original Exam Photos & Cropped Diagrams) ----------

app.post('/api/assets/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '未收到图片文件' });
  }
  res.json({
    url: `/assets/${req.file.filename}`,
    filename: req.file.filename,
    size: req.file.size,
  });
});

app.post('/api/assets/base64', (req, res) => {
  try {
    const { dataUrl, prefix = 'crop' } = req.body || {};
    const match = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: '无效的 Base64 图片格式' });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const safePrefix = String(prefix).replace(/[^a-zA-Z0-9_-]/g, '') || 'crop';
    const filename = `${safePrefix}-${Date.now()}-${nanoid(6)}.${ext}`;
    const buffer = Buffer.from(match[2], 'base64');
    fs.writeFileSync(path.join(ASSETS_DIR, filename), buffer);
    res.json({ url: `/assets/${filename}`, filename, size: buffer.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Program update status & one-click self-update ----------

app.get('/api/update/status', async (req, res) => {
  try {
    const cfg = loadConfig();
    const status = await getUpdateStatus({
      repo: cfg.syncRepo || 'fox1477977-lab/examforge-studio',
      branch: cfg.syncBranch || 'main',
      force: req.query.force === '1',
    });
    res.json(status);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/update/job', (_req, res) => {
  res.json({ ok: true, job: getUpdateJob() });
});

app.post('/api/update/apply', (req, res) => {
  try {
    const cfg = loadConfig();
    const repo = req.body?.repo || cfg.syncRepo || 'fox1477977-lab/examforge-studio';
    const branch = req.body?.branch || cfg.syncBranch || 'main';
    const result = startSelfUpdate({ repo, branch });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/update/restart', (_req, res) => {
  res.json({ ok: true, restarting: true });
  setTimeout(() => {
    try {
      server.close();
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
    } catch {
      // ignore close errors
    }
    if (process.env.EXAMFORGE_MANAGED_RESTART === '1') {
      setTimeout(() => process.exit(42), 120);
      return;
    }
    const entry = path.join(ROOT_DIR, 'server', 'index.js');
    try {
      const child = spawn(process.execPath, [entry], {
        cwd: ROOT_DIR,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          OPEN_BROWSER: '0',
          EXAMFORGE_RESTARTING: '1',
        },
      });
      child.unref();
    } catch (err) {
      console.error('[ExamForge Studio] Failed to respawn server:', err);
    }
    setTimeout(() => process.exit(0), 120);
  }, 150);
});

// ---------- Exams ----------

app.get('/api/exams', (_req, res) => {
  res.json({ exams: listExams() });
});

app.post('/api/exams/sync-github', async (req, res) => {
  try {
    const cfg = loadConfig();
    const repo = req.body?.repo || cfg.syncRepo || 'fox1477977-lab/examforge-studio';
    const branch = req.body?.branch || cfg.syncBranch || 'main';
    const result = await syncFromGitHub({ repo, branch });
    res.json({
      ...result,
      exams: listExams(),
    });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.get('/api/exams/:id', (req, res) => {
  const exam = getExam(req.params.id);
  if (!exam) return res.status(404).json({ error: '试卷不存在' });
  const mode = req.query.mode === 'full' ? 'full' : 'take';
  res.json({ exam: mode === 'full' ? exam : sanitizeExamForTaking(exam) });
});

app.post('/api/exams', (req, res) => {
  try {
    const body = req.body || {};
    if (!Array.isArray(body.questions) || body.questions.length === 0) {
      return res.status(400).json({ error: '试卷至少需要包含 1 道题目' });
    }
    const saved = saveExam(body);
    res.status(201).json({ exam: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/exams/:id', (req, res) => {
  try {
    const existing = getExam(req.params.id);
    if (!existing) return res.status(404).json({ error: '试卷不存在' });
    const saved = saveExam({ ...existing, ...req.body }, { id: existing.id });
    res.json({ exam: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/exams/:id', (req, res) => {
  const ok = deleteExam(req.params.id);
  if (!ok) return res.status(404).json({ error: '试卷不存在' });
  res.json({ ok: true });
});

// ---------- C Compiler & Runner ----------

app.post('/api/c/run', async (req, res) => {
  try {
    const { code, stdin = '' } = req.body || {};
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: '请输入 C 语言代码' });
    }
    const cfg = loadConfig();
    const result = await compileAndRunC(code, stdin, {
      std: cfg.cStd || 'c99',
      timeoutMs: cfg.cTimeoutMs || 3000,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/c/test', async (req, res) => {
  try {
    const { code, examId, questionId, includeHidden = false } = req.body || {};
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: '请输入 C 语言代码' });
    }
    const exam = getExam(examId);
    if (!exam) return res.status(404).json({ error: '试卷不存在' });
    const question = exam.questions.find((q) => q.id === questionId);
    if (!question) return res.status(404).json({ error: '题目不存在' });

    // During exam, only run visible sample test cases to prevent leaking hidden cases
    const cases = includeHidden
      ? question.testCases || []
      : (question.testCases || []).filter((tc) => !tc.hidden);

    const cfg = loadConfig();
    const result = await judgeCTestCases(code, cases, {
      std: cfg.cStd || 'c99',
      timeoutMs: cfg.cTimeoutMs || 3000,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Exam Attempts & Grading Pipeline ----------

function normalizeSimpleAnswer(val) {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .toLowerCase();
}

function gradeObjectiveLocally(question, rawAnswer) {
  const userStr = String(rawAnswer ?? '').trim();
  const empty = !userStr;

  if (question.type === 'single_choice') {
    const expected = String(question.answer || '').trim().toUpperCase();
    const actual = userStr.toUpperCase();
    const correct = !empty && actual === expected;
    return {
      earnedPoints: correct ? question.points : 0,
      isCorrect: correct,
      errorCategory: empty ? '未作答' : correct ? '无错误' : '概念混淆',
      feedback: empty
        ? '本题未作答。'
        : correct
          ? `回答正确！选项 ${expected} 准确无误。`
          : `你的选择是 ${actual}，正确答案应为 ${expected}。建议结合解析核对易错点。`,
      rubricBreakdown: (question.rubric || []).map((r) => ({
        id: r.id,
        criterion: r.criterion,
        maxPoints: r.points,
        earnedPoints: correct ? r.points : 0,
        comment: correct ? '已达成' : empty ? '未作答' : `选错（选了 ${actual}）`,
      })),
      detailedSolution: question.solution || '',
      improvementTips: correct ? '' : '对比正确选项与干扰项差异，巩固核心定义。',
      gradedBy: 'local-objective',
    };
  }

  if (question.type === 'multi_choice') {
    const toSorted = (s) =>
      [...new Set(String(s || '').toUpperCase().replace(/[^A-Z]/g, '').split(''))].sort().join('');
    const expected = toSorted(Array.isArray(question.answer) ? question.answer.join('') : question.answer);
    const actual = toSorted(Array.isArray(rawAnswer) ? rawAnswer.join('') : userStr);
    const correct = !empty && actual === expected;
    const isSubset =
      !empty &&
      actual.length > 0 &&
      actual.length < expected.length &&
      actual.split('').every((ch) => expected.includes(ch));
    const partial = isSubset ? Math.floor(question.points / 2) : 0;

    return {
      earnedPoints: correct ? question.points : partial,
      isCorrect: correct,
      errorCategory: empty ? '未作答' : correct ? '无错误' : isSubset ? '步骤缺失' : '概念混淆',
      feedback: empty
        ? '本题未作答。'
        : correct
          ? `全部选对（${expected}）！`
          : isSubset
            ? `少选得一半分（你选了 ${actual}，完整答案为 ${expected}）。`
            : `存在错选（你选了 ${actual}，正确答案为 ${expected}）。`,
      rubricBreakdown: (question.rubric || []).map((r, idx) => ({
        id: r.id,
        criterion: r.criterion,
        maxPoints: r.points,
        earnedPoints: correct ? r.points : idx === 0 ? Math.min(r.points, partial) : 0,
        comment: correct ? '全部正确' : isSubset ? '漏选给部分分' : '错选或未答',
      })),
      detailedSolution: question.solution || '',
      improvementTips: correct ? '' : '多选题逐项核查边界条件与反例，避免漏选/错选。',
      gradedBy: 'local-objective',
    };
  }

  if (question.type === 'fill_blank') {
    const acceptable = (question.acceptableAnswers || [question.answer])
      .filter((x) => x !== undefined && x !== '')
      .map(normalizeSimpleAnswer);
    const actualNorm = normalizeSimpleAnswer(userStr);
    const exactMatch = !empty && acceptable.includes(actualNorm);
    return {
      matched: exactMatch,
      empty,
      earnedPoints: exactMatch ? question.points : 0,
      isCorrect: exactMatch,
      errorCategory: empty ? '未作答' : exactMatch ? '无错误' : '计算失误',
      feedback: empty
        ? '本题未作答。'
        : exactMatch
          ? '填空答案完全匹配标准答案！'
          : `你的作答「${userStr}」与标准答案「${question.answer}」不完全一致。`,
      rubricBreakdown: (question.rubric || []).map((r) => ({
        id: r.id,
        criterion: r.criterion,
        maxPoints: r.points,
        earnedPoints: exactMatch ? r.points : 0,
        comment: exactMatch ? '答案正确' : empty ? '未作答' : '结果不匹配',
      })),
      detailedSolution: question.solution || '',
      improvementTips: exactMatch ? '' : '核对等价化简形式、符号与边界值。',
      gradedBy: 'local-objective',
    };
  }

  return null;
}

function gradeOfflineFallback(question, userAnswer, cJudgeResult, reason = '') {
  const empty = !String(userAnswer || '').trim();
  if (question.type === 'c_code' && cJudgeResult) {
    const ratio = cJudgeResult.totalCount > 0 ? cJudgeResult.passedCount / cJudgeResult.totalCount : 0;
    const earned = empty ? 0 : Math.round(question.points * ratio * 2) / 2;
    const statusDesc = !cJudgeResult.compiled
      ? '代码编译失败，未能通过测试点。'
      : `本地 C 编译器评测通过 ${cJudgeResult.passedCount}/${cJudgeResult.totalCount} 个测试点。`;
    return {
      earnedPoints: earned,
      rubricBreakdown: (question.rubric || []).map((r) => ({
        id: r.id,
        criterion: r.criterion,
        maxPoints: r.points,
        earnedPoints: Math.round(r.points * ratio * 2) / 2,
        comment: cJudgeResult.compiled ? `按测试点通过率折算（${Math.round(ratio * 100)}%）` : '编译未通过',
      })),
      feedback: `${statusDesc}${reason ? `（未启用 DeepSeek 深度评阅：${reason}）` : ''}`,
      errorCategory: empty
        ? '未作答'
        : !cJudgeResult.compiled
          ? '语法或编译错误'
          : cJudgeResult.allPassed
            ? '无错误'
            : '算法逻辑错误',
      detailedSolution:
        question.solution ||
        (question.referenceCode ? `\`\`\`c\n${question.referenceCode}\n\`\`\`` : ''),
      improvementTips: cJudgeResult.allPassed
        ? '已通过全部测试点！配置 DeepSeek API 后可获取复杂度与代码风格深度点评。'
        : '查看未通过测试点的输入/期望输出差异，并配置 DeepSeek API 获取逐行定位诊断。',
      gradedBy: 'local-c-judge',
    };
  }

  return {
    earnedPoints: 0,
    rubricBreakdown: (question.rubric || []).map((r) => ({
      id: r.id,
      criterion: r.criterion,
      maxPoints: r.points,
      earnedPoints: 0,
      comment: empty ? '未作答' : '等待 DeepSeek 批改（或参考细则自评）',
    })),
    feedback: empty
      ? '本题未作答。'
      : `已保存你的解答。${reason || '请配置 DeepSeek API Key 后点击「重新 AI 批改」自动按采分点打分。'}`,
    errorCategory: empty ? '未作答' : '待AI批改',
    detailedSolution: question.solution || '',
    improvementTips: '在右上角「设置」中填入 DeepSeek API Key 即可开启自动过程分评阅。',
    gradedBy: 'local-pending-ai',
  };
}

function buildLocalSummary(exam, gradedQuestions) {
  const totalEarned = gradedQuestions.reduce((s, q) => s + q.earnedPoints, 0);
  const ratio = exam.totalPoints > 0 ? Math.round((totalEarned / exam.totalPoints) * 100) : 0;
  const missed = gradedQuestions.filter((q) => q.earnedPoints < q.maxPoints);
  const full = gradedQuestions.filter((q) => q.earnedPoints >= q.maxPoints);

  const tagMisses = new Map();
  for (const q of missed) {
    const lost = q.maxPoints - q.earnedPoints;
    const primaryTags = (q.tags && q.tags.length > 0 ? q.tags.slice(0, 2) : ['综合']);
    for (const tag of primaryTags) {
      tagMisses.set(tag, (tagMisses.get(tag) || 0) + lost);
    }
  }

  const weakPoints = [...tagMisses.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([topic, lost]) => ({
      topic,
      severity: lost >= 10 ? 'high' : lost >= 5 ? 'medium' : 'low',
      reason: `该考点累计失分 ${lost} 分`,
      suggestion: `复盘对应错题解析，并针对「${topic}」做变式巩固练习`,
    }));

  const weakSet = new Set(missed.flatMap((q) => q.tags || []));
  const strengths = [...new Set(full.flatMap((q) => q.tags || []))]
    .filter((t) => !weakSet.has(t))
    .slice(0, 4);

  return {
    summary: `本次得分 ${totalEarned} / ${exam.totalPoints}（得分率 ${ratio}%），满分题 ${full.length} 道，存在失分题 ${missed.length} 道。`,
    strengths,
    weakPoints,
    nextStepAdvice:
      missed.length > 0
        ? '建议先逐题查看采分点扣分原因，再将错题一键生成变式巩固卷进行二次检验。'
        : '本卷全部满分！可以挑战更高难度的真题或变式卷。',
    generatedBy: 'local-summary',
  };
}

app.get('/api/attempts', (_req, res) => {
  res.json({ attempts: listAttempts() });
});

app.post('/api/exams/:id/attempts', (req, res) => {
  const exam = getExam(req.params.id);
  if (!exam) return res.status(404).json({ error: '试卷不存在' });

  const initialAnswers = {};
  for (const q of exam.questions) {
    if (q.type === 'c_code') {
      initialAnswers[q.id] = q.starterCode || '';
    } else {
      initialAnswers[q.id] = '';
    }
  }

  const attempt = saveAttempt({
    id: `att-${nanoid(8)}`,
    examId: exam.id,
    examTitle: exam.title,
    subject: exam.subject,
    status: 'in_progress',
    startedAt: new Date().toISOString(),
    submittedAt: null,
    durationSeconds: exam.durationMinutes * 60,
    remainingSeconds: exam.durationMinutes * 60,
    answers: initialAnswers,
    flagged: [],
    totalPoints: exam.totalPoints,
    earnedPoints: 0,
    gradedQuestions: [],
    summary: null,
  });

  res.status(201).json({
    attempt,
    exam: sanitizeExamForTaking(exam),
  });
});

app.get('/api/attempts/:attemptId', (req, res) => {
  const attempt = getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: '考试记录不存在' });
  const exam = getExam(attempt.examId);
  if (!exam) return res.status(404).json({ error: '关联试卷已删除' });

  res.json({
    attempt,
    exam: attempt.status === 'graded' ? exam : sanitizeExamForTaking(exam),
  });
});

app.put('/api/attempts/:attemptId/draft', (req, res) => {
  const attempt = getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: '考试记录不存在' });
  if (attempt.status === 'graded') {
    return res.status(400).json({ error: '已交卷记录不可修改' });
  }
  const { answers, flagged, remainingSeconds } = req.body || {};
  const updated = saveAttempt({
    ...attempt,
    ...(answers && typeof answers === 'object' ? { answers } : {}),
    ...(Array.isArray(flagged) ? { flagged } : {}),
    ...(typeof remainingSeconds === 'number' ? { remainingSeconds: Math.max(0, remainingSeconds) } : {}),
  });
  res.json({ ok: true, attempt: updated });
});

app.post('/api/attempts/:attemptId/submit', async (req, res) => {
  try {
    const attempt = getAttempt(req.params.attemptId);
    if (!attempt) return res.status(404).json({ error: '考试记录不存在' });
    const exam = getExam(attempt.examId);
    if (!exam) return res.status(404).json({ error: '试卷不存在' });

    const { answers = attempt.answers, flagged = attempt.flagged, elapsedSeconds = 0 } = req.body || {};
    const cfg = loadConfig();
    const hasAi = Boolean(cfg.apiKey && cfg.apiKey.trim());

    const gradedQuestions = [];
    let aiWarnings = [];

    for (const q of exam.questions) {
      const userAnswer = answers[q.id] ?? '';
      let cJudgeResult = null;
      let gradeResult = null;

      if (q.type === 'c_code') {
        const trimmedCode = String(userAnswer || '').trim();
        const isUnchangedStarter = trimmedCode === String(q.starterCode || '').trim();
        if (trimmedCode) {
          cJudgeResult = await judgeCTestCases(trimmedCode, q.testCases || [], {
            std: cfg.cStd || 'c99',
            timeoutMs: cfg.cTimeoutMs || 3000,
          });
        }

        if (!trimmedCode || isUnchangedStarter) {
          gradeResult = {
            earnedPoints: 0,
            rubricBreakdown: (q.rubric || []).map((r) => ({
              id: r.id,
              criterion: r.criterion,
              maxPoints: r.points,
              earnedPoints: 0,
              comment: '未完成代码编写',
            })),
            feedback: '本题未在初始模板基础上完成有效代码编写。',
            errorCategory: '未作答',
            detailedSolution:
              q.solution || (q.referenceCode ? `\`\`\`c\n${q.referenceCode}\n\`\`\`` : ''),
            improvementTips: '先梳理输入输出格式与边界条件，再逐步实现核心逻辑并运行样例测试。',
            gradedBy: 'local-c-judge',
          };
        } else if (hasAi) {
          try {
            gradeResult = await gradeQuestionWithDeepSeek({
              question: q,
              userAnswer: trimmedCode,
              cJudgeResult,
            });
          } catch (err) {
            aiWarnings.push(`第 ${q.number} 题 AI 评阅降级：${err.message}`);
            gradeResult = gradeOfflineFallback(q, trimmedCode, cJudgeResult, err.message);
          }
        } else {
          gradeResult = gradeOfflineFallback(q, trimmedCode, cJudgeResult, '未配置 DeepSeek API Key');
        }
      } else if (q.type === 'single_choice' || q.type === 'multi_choice') {
        gradeResult = gradeObjectiveLocally(q, userAnswer);
      } else if (q.type === 'fill_blank') {
        const local = gradeObjectiveLocally(q, userAnswer);
        if (local.matched || local.empty || !hasAi) {
          gradeResult = local;
        } else {
          // Use DeepSeek to check mathematical equivalence for fill-in-the-blank (e.g. \frac{1}{2} vs 0.5)
          try {
            gradeResult = await gradeQuestionWithDeepSeek({ question: q, userAnswer });
          } catch (err) {
            aiWarnings.push(`第 ${q.number} 题填空等价判定降级：${err.message}`);
            gradeResult = local;
          }
        }
      } else {
        // math_subjective
        const trimmed = String(userAnswer || '').trim();
        if (!trimmed) {
          gradeResult = gradeOfflineFallback(q, '', null);
        } else if (hasAi) {
          try {
            gradeResult = await gradeQuestionWithDeepSeek({ question: q, userAnswer: trimmed });
          } catch (err) {
            aiWarnings.push(`第 ${q.number} 题 AI 评阅降级：${err.message}`);
            gradeResult = gradeOfflineFallback(q, trimmed, null, err.message);
          }
        } else {
          gradeResult = gradeOfflineFallback(q, trimmed, null, '未配置 DeepSeek API Key');
        }
      }

      gradedQuestions.push({
        questionId: q.id,
        number: q.number,
        section: q.section,
        type: q.type,
        subject: q.subject,
        tags: q.tags,
        maxPoints: q.points,
        userAnswer,
        cJudgeResult,
        ...gradeResult,
      });
    }

    const earnedPoints =
      Math.round(gradedQuestions.reduce((s, g) => s + Number(g.earnedPoints || 0), 0) * 2) / 2;

    let summary = buildLocalSummary(exam, gradedQuestions);
    if (hasAi) {
      try {
        summary = await generateExamSummaryWithDeepSeek({ exam, gradedQuestions });
      } catch (err) {
        aiWarnings.push(`整卷诊断降级：${err.message}`);
      }
    }

    // Auto-sync missed questions to Mistakes Notebook
    const addedMistakeIds = [];
    for (const g of gradedQuestions) {
      if (g.earnedPoints < g.maxPoints) {
        const fullQ = exam.questions.find((q) => q.id === g.questionId);
        if (fullQ) {
          const m = upsertMistake({
            examId: exam.id,
            examTitle: exam.title,
            attemptId: attempt.id,
            questionId: fullQ.id,
            question: fullQ,
            userAnswer: g.userAnswer,
            earnedPoints: g.earnedPoints,
            maxPoints: g.maxPoints,
            errorCategory: g.errorCategory,
            feedback: g.feedback,
            detailedSolution: g.detailedSolution || fullQ.solution,
            rubricBreakdown: g.rubricBreakdown,
            cJudgeResult: g.cJudgeResult,
            incrementCount: true,
          });
          addedMistakeIds.push(m.id);
        }
      }
    }

    const finalAttempt = saveAttempt({
      ...attempt,
      status: 'graded',
      submittedAt: new Date().toISOString(),
      elapsedSeconds: Number(elapsedSeconds || 0),
      answers,
      flagged,
      earnedPoints,
      totalPoints: exam.totalPoints,
      gradedQuestions,
      summary,
      aiWarnings,
      addedMistakeIds,
    });

    res.json({ attempt: finalAttempt, exam });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/attempts/:attemptId/regrade/:questionId', async (req, res) => {
  try {
    const attempt = getAttempt(req.params.attemptId);
    if (!attempt) return res.status(404).json({ error: '考试记录不存在' });
    const exam = getExam(attempt.examId);
    if (!exam) return res.status(404).json({ error: '试卷不存在' });

    const q = exam.questions.find((item) => item.id === req.params.questionId);
    if (!q) return res.status(404).json({ error: '题目不存在' });
    const idx = (attempt.gradedQuestions || []).findIndex((g) => g.questionId === q.id);
    if (idx < 0) return res.status(404).json({ error: '批改记录不存在' });

    const prev = attempt.gradedQuestions[idx];
    const cfg = loadConfig();
    let cJudgeResult = prev.cJudgeResult;
    if (q.type === 'c_code' && String(prev.userAnswer || '').trim()) {
      cJudgeResult = await judgeCTestCases(String(prev.userAnswer), q.testCases || [], {
        std: cfg.cStd || 'c99',
        timeoutMs: cfg.cTimeoutMs || 3000,
      });
    }

    const freshGrade = await gradeQuestionWithDeepSeek({
      question: q,
      userAnswer: prev.userAnswer,
      cJudgeResult,
    });

    const nextGraded = [...attempt.gradedQuestions];
    nextGraded[idx] = {
      ...prev,
      cJudgeResult,
      ...freshGrade,
    };

    const earnedPoints =
      Math.round(nextGraded.reduce((s, g) => s + Number(g.earnedPoints || 0), 0) * 2) / 2;

    const updated = saveAttempt({
      ...attempt,
      earnedPoints,
      gradedQuestions: nextGraded,
    });

    if (freshGrade.earnedPoints < q.points) {
      upsertMistake({
        examId: exam.id,
        examTitle: exam.title,
        attemptId: attempt.id,
        questionId: q.id,
        question: q,
        userAnswer: prev.userAnswer,
        earnedPoints: freshGrade.earnedPoints,
        maxPoints: q.points,
        errorCategory: freshGrade.errorCategory,
        feedback: freshGrade.feedback,
        detailedSolution: freshGrade.detailedSolution,
        rubricBreakdown: freshGrade.rubricBreakdown,
        cJudgeResult,
        incrementCount: false,
      });
    }

    res.json({ attempt: updated, gradedQuestion: nextGraded[idx] });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- Mistakes Notebook ----------

app.get('/api/mistakes', (_req, res) => {
  res.json({ mistakes: listMistakes() });
});

app.post('/api/mistakes', (req, res) => {
  try {
    const saved = upsertMistake(req.body || {});
    res.status(201).json({ mistake: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/mistakes/:id', (req, res) => {
  const updated = updateMistake(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: '错题记录不存在' });
  res.json({ mistake: updated });
});

app.delete('/api/mistakes/:id', (req, res) => {
  const ok = deleteMistake(req.params.id);
  if (!ok) return res.status(404).json({ error: '错题记录不存在' });
  res.json({ ok: true });
});

app.get('/api/mistakes/export', (req, res) => {
  const format = req.query.format === 'json' ? 'json' : 'md';
  const subject = req.query.subject;
  const notesOnly = req.query.notesOnly === '1';
  let list = listMistakes();
  if (subject === 'math' || subject === 'c') {
    list = list.filter((m) => m.question?.subject === subject);
  }
  if (notesOnly) {
    list = list.filter((m) => m.note && String(m.note).trim());
  }
  const baseName = notesOnly ? 'examforge-notes' : 'examforge-mistakes';
  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.json"`);
    return res.send(JSON.stringify(list, null, 2));
  }
  const md = exportMistakesMarkdown(list);
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${baseName}.md"`);
  return res.send(md);
});

// ---------- AI Variant Generation & Image Restoration ----------

app.post('/api/ai/generate-variants', async (req, res) => {
  try {
    const { attemptId, mistakeIds, title, durationMinutes } = req.body || {};
    let sourceItems = [];

    if (Array.isArray(mistakeIds) && mistakeIds.length > 0) {
      const all = listMistakes();
      sourceItems = all.filter((m) => mistakeIds.includes(m.id));
    } else if (attemptId) {
      const attempt = getAttempt(attemptId);
      if (!attempt) return res.status(404).json({ error: '考试记录不存在' });
      const exam = getExam(attempt.examId);
      if (!exam) return res.status(404).json({ error: '原试卷不存在' });

      const missed = (attempt.gradedQuestions || []).filter((g) => g.earnedPoints < g.maxPoints);
      const targets = missed.length > 0 ? missed : (attempt.gradedQuestions || []).slice(0, 3);
      sourceItems = targets
        .map((g) => ({
          question: exam.questions.find((q) => q.id === g.questionId),
          userAnswer: g.userAnswer,
          errorCategory: g.errorCategory,
          feedback: g.feedback,
        }))
        .filter((x) => x.question);
    }

    if (sourceItems.length === 0) {
      return res.status(400).json({ error: '请至少选择 1 道错题用于生成变式卷' });
    }

    const generated = await generateVariantExamWithDeepSeek({
      sourceItems: sourceItems.slice(0, 8),
      title,
      durationMinutes,
    });
    const saved = saveExam(generated);
    res.status(201).json({ exam: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/restore-prompt', (_req, res) => {
  res.json({ prompt: getAntigravityRestorePrompt() });
});

app.post('/api/ai/restore-images', async (req, res) => {
  try {
    const { images = [], subjectHint = 'mixed', titleHint = '' } = req.body || {};
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: '请至少上传 1 张试卷图片' });
    }
    const exam = await restoreExamFromImagesWithVision({
      imagesDataUrls: images,
      subjectHint,
      titleHint,
    });
    res.json({ exam });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- Serve Frontend Static Build ----------

const CLIENT_DIST = path.join(ROOT_DIR, 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

function openInBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // ignore browser launch failure
  }
}

let listenRetries = 0;
const MAX_RESTART_LISTEN_RETRIES = 25;

const server = app.listen(PORT, () => {
  const compiler = detectCompiler();
  const url = `http://localhost:${PORT}`;
  console.log(`[ExamForge Studio] Server running at ${url}`);
  console.log(`[ExamForge Studio] C Compiler: ${compiler.name} (${compiler.version})`);
  console.log(`[ExamForge Studio] Open in browser: ${url}`);
  if (process.env.OPEN_BROWSER === '1') {
    openInBrowser(url);
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    if (process.env.EXAMFORGE_RESTARTING === '1' && listenRetries < MAX_RESTART_LISTEN_RETRIES) {
      listenRetries += 1;
      setTimeout(() => server.listen(PORT), 250);
      return;
    }
    const url = `http://localhost:${PORT}`;
    console.log(`[ExamForge Studio] Port ${PORT} is already active, opening ${url} ...`);
    if (process.env.OPEN_BROWSER === '1') {
      openInBrowser(url);
    }
    process.exit(0);
  }
  console.error('[ExamForge Studio] Server error:', err);
  process.exit(1);
});
