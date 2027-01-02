import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timer,
  Flag,
  LockSimple,
  CaretLeft,
  CaretRight,
  PaperPlaneTilt,
  Pause,
  Play,
  FloppyDisk,
  SpinnerGap,
  WarningCircle,
  CheckCircle,
  Eye,
  X,
  Sun,
  Moon,
} from '@phosphor-icons/react';
import { api } from '../api';
import { CEditor } from '../components/CEditor';
import { MathText } from '../components/MathText';
import type { Attempt, Exam, Question } from '../types';

interface ExamRoomPageProps {
  attempt: Attempt;
  exam: Exam;
  dark: boolean;
  onToggleTheme?: () => void;
  onExit: () => void;
  onSubmitted: (gradedAttempt: Attempt, fullExam: Exam) => void;
}

const MATH_SNIPPETS: { label: string; tex: string }[] = [
  { label: '分数', tex: '$\\frac{a}{b}$' },
  { label: '根号', tex: '$\\sqrt{x}$' },
  { label: '定积分', tex: '$\\int_{a}^{b} f(x)\\,dx$' },
  { label: '极限', tex: '$\\lim_{x \\to 0}$' },
  { label: '求和', tex: '$\\sum_{k=1}^{n}$' },
  { label: '导数', tex: "$f'(x)$" },
  { label: '推出', tex: '$\\implies$' },
  { label: '≤', tex: '$\\le$' },
  { label: '≥', tex: '$\\ge$' },
  { label: '≠', tex: '$\\neq$' },
  { label: 'π', tex: '$\\pi$' },
  { label: '∞', tex: '$\\infty$' },
  { label: '块级公式', tex: '\n$$\n\n$$\n' },
];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function isQuestionAnswered(q: Question, ans: string | undefined): boolean {
  const val = String(ans ?? '').trim();
  if (!val) return false;
  if (q.type === 'c_code') {
    return val !== String(q.starterCode || '').trim();
  }
  return true;
}

export const ExamRoomPage: React.FC<ExamRoomPageProps> = ({
  attempt,
  exam,
  dark,
  onToggleTheme,
  onExit,
  onSubmitted,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(attempt.answers || {});
  const [flagged, setFlagged] = useState<string[]>(attempt.flagged || []);
  const [remainingSec, setRemainingSec] = useState<number>(
    attempt.remainingSeconds ?? exam.durationMinutes * 60
  );
  const [paused, setPaused] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [showMathPreview, setShowMathPreview] = useState(true);
  const [sheetFilter, setSheetFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');

  const mathTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const startedWallRef = useRef<number>(Date.now());
  const questions = exam.questions || [];
  const currentQ = questions[currentIdx];

  // Countdown timer
  useEffect(() => {
    if (paused || submitting) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, submitting]);

  // Auto-save draft every 15 seconds
  const saveDraftNow = useCallback(async () => {
    if (submitting) return;
    setSavingDraft(true);
    try {
      await api.saveDraft(attempt.id, {
        answers,
        flagged,
        remainingSeconds: remainingSec,
      });
      setLastSavedAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }));
    } catch {
      // ignore transient draft error
    } finally {
      setSavingDraft(false);
    }
  }, [attempt.id, answers, flagged, remainingSec, submitting]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void saveDraftNow();
    }, 15000);
    return () => window.clearInterval(id);
  }, [saveDraftNow]);

  // Keyboard shortcuts Alt+Left / Alt+Right
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [questions.length]);

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q, answers[q.id])).length,
    [questions, answers]
  );

  const unansweredQuestions = useMemo(
    () => questions.filter((q) => !isQuestionAnswered(q, answers[q.id])),
    [questions, answers]
  );

  const progressPct =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const updateAnswer = (qId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: value }));
  };

  const toggleMultiOption = (qId: string, optKey: string) => {
    const current = String(answers[qId] || '').toUpperCase().split('').filter(Boolean);
    const set = new Set(current);
    if (set.has(optKey)) set.delete(optKey);
    else set.add(optKey);
    updateAnswer(qId, [...set].sort().join(''));
  };

  const toggleFlag = (qId: string) => {
    setFlagged((prev) => (prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]));
  };

  const insertSnippet = (tex: string) => {
    if (!currentQ) return;
    const el = mathTextareaRef.current;
    const prev = answers[currentQ.id] || '';
    if (!el) {
      updateAnswer(currentQ.id, `${prev}${tex}`);
      return;
    }
    const start = el.selectionStart ?? prev.length;
    const end = el.selectionEnd ?? prev.length;
    const next = prev.slice(0, start) + tex + prev.slice(end);
    updateAnswer(currentQ.id, next);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + tex.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const handleSubmit = async () => {
    setShowConfirm(false);
    setSubmitting(true);
    setSubmitError('');
    try {
      const elapsedSeconds = Math.max(
        1,
        exam.durationMinutes * 60 - remainingSec ||
          Math.round((Date.now() - startedWallRef.current) / 1000)
      );
      const res = await api.submitAttempt(attempt.id, {
        answers,
        flagged,
        elapsedSeconds,
      });
      onSubmitted(res.attempt, res.exam);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '交卷批改失败');
      setSubmitting(false);
    }
  };

  const timerTone =
    remainingSec <= 60
      ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
      : remainingSec <= 300
        ? 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/35'
        : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]';

  const typeLabel = (q: Question) => {
    switch (q.type) {
      case 'single_choice':
        return '单选题';
      case 'multi_choice':
        return '多选题';
      case 'fill_blank':
        return '填空题';
      case 'math_subjective':
        return q.subject === 'c' ? '程序阅读 / 简答题' : '数学解答/证明题';
      case 'c_code':
        return 'C 语言编程题';
    }
  };

  if (!currentQ) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center space-y-4">
        <p className="text-sm text-[var(--fg-muted)] m-0">试卷没有题目。</p>
        <button
          type="button"
          onClick={onExit}
          className="ef-btn-primary px-4 py-2 rounded-lg text-sm font-medium cursor-pointer"
        >
          返回试卷库
        </button>
      </div>
    );
  }

  const isFlagged = flagged.includes(currentQ.id);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      {/* Zero-Distraction Focus Top Bar + 2px Hairline Progress */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/92 backdrop-blur-xl border-b border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Left: Exit + Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={async () => {
                await saveDraftNow();
                onExit();
              }}
              className="ef-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0"
            >
              <CaretLeft size={13} aria-hidden="true" />
              暂存退出
            </button>

            <div className="w-px h-4 bg-[var(--border)] hidden sm:block shrink-0" aria-hidden="true" />

            <div className="min-w-0">
              <div className="font-editorial text-[14px] sm:text-[15px] font-semibold text-[var(--fg)] truncate leading-snug">
                {exam.title}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--fg-subtle)] leading-none mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <LockSimple size={11} aria-hidden="true" />
                  专注防剧透模式
                </span>
                <span className="hidden md:inline font-mono tabular-nums">
                  · 已答 {answeredCount}/{questions.length}
                </span>
                {lastSavedAt && (
                  <span className="hidden lg:inline font-mono tabular-nums">
                    · 草稿 {lastSavedAt}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Clock + Draft + Theme + Submit */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono tabular-nums text-xs sm:text-[13px] font-semibold ${timerTone}`}
            >
              <Timer size={14} aria-hidden="true" />
              <span>{formatClock(remainingSec)}</span>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? '继续计时' : '暂停计时'}
                title={paused ? '继续计时' : '暂停计时'}
                className="ml-0.5 p-0.5 rounded hover:bg-[var(--surface-hover)] cursor-pointer text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                {paused ? <Play size={11} weight="fill" /> : <Pause size={11} weight="fill" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void saveDraftNow()}
              disabled={savingDraft}
              className="ef-btn-ghost hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              <FloppyDisk size={13} aria-hidden="true" />
              {savingDraft ? '保存中...' : '存草稿'}
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={dark ? '切换到纸墨浅色模式' : '切换到幽墨深色模式'}
                title={dark ? '切换到纸墨浅色模式' : '切换到幽墨深色模式'}
                className="w-8 h-8 hidden sm:inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                {dark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              disabled={submitting}
              className="ef-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              <PaperPlaneTilt size={13} weight="fill" aria-hidden="true" />
              交卷
            </button>
          </div>
        </div>

        {/* 2px Hairline Progress Bar */}
        <div
          className="h-[2px] w-full bg-transparent overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="作答进度"
        >
          <div
            className="h-full bg-[var(--fg)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {submitError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)] flex items-center justify-between gap-3">
            <span>{submitError}</span>
            <button
              type="button"
              onClick={() => setSubmitError('')}
              className="p-0.5 cursor-pointer"
              aria-label="关闭提示"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Focus Workspace */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 flex-1 grid grid-cols-1 lg:grid-cols-[1fr_272px] gap-6 items-start ef-enter">
        {/* Archival Paper Question Canvas */}
        <section className="ef-card rounded-2xl p-6 sm:p-8 space-y-6 min-w-0">
          {/* Question Hairline Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-editorial tabular-nums text-xl font-semibold text-[var(--fg)] leading-none">
                第 {currentQ.number} 题
              </span>
              <span className="text-[var(--fg-subtle)]">·</span>
              {currentQ.section && (
                <>
                  <span className="text-[var(--fg-muted)]">{currentQ.section}</span>
                  <span className="text-[var(--fg-subtle)]">·</span>
                </>
              )}
              <span className="text-[var(--fg-muted)] font-medium">{typeLabel(currentQ)}</span>
              <span className="px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--fg)]">
                {currentQ.points} 分
              </span>
            </div>

            <button
              type="button"
              onClick={() => toggleFlag(currentQ.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                isFlagged
                  ? 'border-[var(--warning)]/45 bg-[var(--warning-soft)] text-[var(--warning)]'
                  : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] bg-[var(--surface)]'
              }`}
            >
              <Flag size={13} weight={isFlagged ? 'fill' : 'regular'} aria-hidden="true" />
              {isFlagged ? '已标记不确定' : '标记不确定'}
            </button>
          </div>

          {/* Stem (Comfortable Reading Line-Length) */}
          <div className="space-y-4 max-w-3xl">
            <MathText content={currentQ.stem} />

            {currentQ.images && currentQ.images.length > 0 && (
              <div className="flex flex-wrap gap-4 pt-1">
                {currentQ.images.map((img, idx) => (
                  <figure
                    key={`${img.url}-${idx}`}
                    className="m-0 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 max-w-md"
                  >
                    <button
                      type="button"
                      onClick={() => setZoomImage(img.url)}
                      className="block cursor-zoom-in bg-transparent border-0 p-0"
                      title="点击放大查看原图"
                    >
                      <img
                        src={img.url}
                        alt={img.caption || `第 ${currentQ.number} 题配图`}
                        className="max-h-64 rounded-lg object-contain bg-white"
                      />
                    </button>
                    {img.caption && (
                      <figcaption className="mt-1.5 text-xs text-center text-[var(--fg-muted)]">
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}
          </div>

          {/* Answer Input Area */}
          <div className="pt-2 space-y-3">
            {currentQ.type === 'single_choice' && (
              <div className="space-y-2.5 max-w-3xl">
                {currentQ.options.map((opt) => {
                  const selected = String(answers[currentQ.id] || '').toUpperCase() === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateAnswer(currentQ.id, opt.key)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--fg)] bg-[var(--surface-subtle)]'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/50'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-semibold shrink-0 mt-0.5 transition-colors ${
                          selected
                            ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                            : 'bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--fg-muted)]'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <MathText content={opt.text} className="flex-1 min-w-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {currentQ.type === 'multi_choice' && (
              <div className="space-y-2.5 max-w-3xl">
                <p className="text-xs text-[var(--fg-subtle)] m-0">
                  多项选择题（可多选，少选得一半分，错选不得分）
                </p>
                {currentQ.options.map((opt) => {
                  const selected = String(answers[currentQ.id] || '')
                    .toUpperCase()
                    .includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => toggleMultiOption(currentQ.id, opt.key)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--fg)] bg-[var(--surface-subtle)]'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/50'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0 mt-0.5 transition-colors ${
                          selected
                            ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                            : 'bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--fg-muted)]'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <MathText content={opt.text} className="flex-1 min-w-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {currentQ.type === 'fill_blank' && (
              <div className="space-y-2.5 max-w-3xl">
                <label className="block text-xs font-medium text-[var(--fg-muted)]">
                  你的填空答案（支持纯文本或 LaTeX 表达，如 -1/e 或 -\frac&#123;1&#125;&#123;e&#125;）
                </label>
                <input
                  type="text"
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => updateAnswer(currentQ.id, e.target.value)}
                  placeholder="请输入最终答案..."
                  className="ef-input w-full rounded-xl px-4 py-3 text-sm font-mono"
                />
                {answers[currentQ.id]?.includes('$') || answers[currentQ.id]?.includes('\\') ? (
                  <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                    <div className="text-[11px] text-[var(--fg-subtle)] mb-1">公式预览</div>
                    <MathText
                      content={
                        answers[currentQ.id].includes('$')
                          ? answers[currentQ.id]
                          : `$${answers[currentQ.id]}$`
                      }
                    />
                  </div>
                ) : null}
              </div>
            )}

            {currentQ.type === 'math_subjective' && currentQ.subject === 'c' && (
              <div className="space-y-2.5 max-w-3xl">
                <label className="block text-xs font-medium text-[var(--fg-muted)]">
                  请写出你的解答（程序输出、代码填空或原理解析，交卷后由 DeepSeek 按采分点批改）
                </label>
                <textarea
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => updateAnswer(currentQ.id, e.target.value)}
                  rows={7}
                  placeholder="请按题目小问依次作答，支持多行输出或代码片段..."
                  className="ef-input w-full rounded-xl p-3.5 text-sm font-mono resize-y leading-relaxed"
                />
              </div>
            )}

            {currentQ.type === 'math_subjective' && currentQ.subject !== 'c' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--fg-muted)]">
                    写出完整推导或证明过程（支持 Markdown 与 LaTeX 公式，交卷后按采分点批改）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMathPreview((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
                  >
                    <Eye size={13} aria-hidden="true" />
                    {showMathPreview ? '隐藏公式预览' : '显示公式预览'}
                  </button>
                </div>

                {/* Quiet LaTeX Symbol Bar */}
                <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                  {MATH_SNIPPETS.map((sn) => (
                    <button
                      key={sn.label}
                      type="button"
                      onClick={() => insertSnippet(sn.tex)}
                      className="px-2 py-1 rounded-md text-xs font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] cursor-pointer transition-colors"
                      title={`插入 ${sn.tex}`}
                    >
                      {sn.label}
                    </button>
                  ))}
                </div>

                <div
                  className={`grid gap-3 ${
                    showMathPreview ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  <textarea
                    ref={mathTextareaRef}
                    value={answers[currentQ.id] || ''}
                    onChange={(e) => updateAnswer(currentQ.id, e.target.value)}
                    rows={11}
                    placeholder={'解：\n1. ...\n可直接使用 $...$ 写行内公式，$$...$$ 写独立公式...'}
                    className="ef-input w-full rounded-xl p-3.5 text-sm font-mono resize-y leading-relaxed"
                  />
                  {showMathPreview && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-4 min-h-[250px] overflow-auto">
                      <div className="text-[11px] font-medium text-[var(--fg-subtle)] mb-2 pb-1.5 border-b border-[var(--border)]">
                        实时公式渲染预览
                      </div>
                      {answers[currentQ.id]?.trim() ? (
                        <MathText content={answers[currentQ.id]} />
                      ) : (
                        <p className="text-xs text-[var(--fg-subtle)] m-0">
                          在左侧输入解答过程，此处将实时渲染 KaTeX 数学公式。
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {currentQ.type === 'c_code' && (
              <CEditor
                examId={exam.id}
                questionId={currentQ.id}
                code={answers[currentQ.id] ?? currentQ.starterCode ?? ''}
                starterCode={currentQ.starterCode}
                testCases={currentQ.testCases || []}
                hiddenTestCount={currentQ.hiddenTestCount || 0}
                dark={dark}
                onChange={(next) => updateAnswer(currentQ.id, next)}
              />
            )}
          </div>

          {/* Bottom Prev / Next Hairline Bar */}
          <div className="pt-5 border-t border-[var(--border)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="ef-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-40"
            >
              <CaretLeft size={15} aria-hidden="true" />
              上一题
            </button>

            <span className="text-xs font-mono tabular-nums text-[var(--fg-subtle)]">
              {currentIdx + 1} / {questions.length}
              <span className="hidden sm:inline"> · Alt + ←/→ 切题</span>
            </span>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
              >
                下一题
                <CaretRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
              >
                <PaperPlaneTilt size={14} weight="fill" aria-hidden="true" />
                完成并交卷
              </button>
            )}
          </div>
        </section>

        {/* Right Sticky Answer Sheet (答题卡) */}
        <aside className="ef-card rounded-2xl p-4 sm:p-5 lg:sticky lg:top-[76px] space-y-4">
          <div className="flex items-baseline justify-between pb-2.5 border-b border-[var(--border)]">
            <h2 className="font-editorial text-[15px] font-semibold m-0 text-[var(--fg)]">
              答题卡
            </h2>
            <span className="text-xs font-mono tabular-nums text-[var(--fg-subtle)]">
              {answeredCount} / {questions.length}
            </span>
          </div>

          {/* Quiet Filter Row */}
          <div className="inline-flex w-full p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[11px]">
            {(
              [
                { id: 'all', label: `全部 ${questions.length}` },
                { id: 'unanswered', label: `未答 ${unansweredQuestions.length}` },
                { id: 'flagged', label: `标记 ${flagged.length}` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSheetFilter(f.id)}
                className={`flex-1 py-1 rounded-md font-medium tabular-nums cursor-pointer transition-colors ${
                  sheetFilter === f.id
                    ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Question Grid */}
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const answered = isQuestionAnswered(q, answers[q.id]);
              const isFl = flagged.includes(q.id);
              if (sheetFilter === 'unanswered' && answered) return null;
              if (sheetFilter === 'flagged' && !isFl) return null;

              const active = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`relative h-9 rounded-lg font-mono tabular-nums text-xs font-semibold border cursor-pointer transition-all ${
                    active
                      ? 'border-transparent bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                      : answered
                        ? 'border-[var(--accent-run)]/35 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]'
                  }`}
                  title={`第 ${q.number} 题（${q.points}分）`}
                >
                  {q.number}
                  {isFl && (
                    <span
                      className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--warning)] border-2 border-[var(--surface)]"
                      aria-label="已标记不确定"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quiet Legend */}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--fg-subtle)] pt-2 border-t border-[var(--border)]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-[var(--accent-run)]" />
              已答
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-[var(--surface-subtle)] border border-[var(--border-strong)]" />
              未答
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--warning)]" />
              不确定
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="ef-btn-primary w-full py-2 rounded-lg text-xs font-medium cursor-pointer"
          >
            交卷并自动批改
          </button>
        </aside>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomImage(null)}
        >
          <img
            src={zoomImage}
            alt="放大图"
            className="max-w-[92vw] max-h-[88vh] rounded-xl bg-white p-2 shadow-2xl"
          />
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="确认交卷"
            className="ef-card w-full max-w-md rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              {unansweredQuestions.length > 0 ? (
                <WarningCircle size={22} weight="fill" className="text-[var(--warning)] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle size={22} weight="fill" className="text-[var(--accent-run)] shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="font-editorial text-base font-semibold m-0 text-[var(--fg)]">
                  确认交卷并开始自动批改？
                </h3>
                <p className="text-xs text-[var(--fg-muted)] mt-1 mb-0 leading-relaxed">
                  交卷后将运行全部 C 语言隐藏测试点，并调用 DeepSeek 按预置采分点 Rubric 逐题打分与生成解析。
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1.5">
              <div className="font-mono tabular-nums">
                已作答：<strong className="text-[var(--fg)]">{answeredCount}</strong> / {questions.length} 题
              </div>
              {unansweredQuestions.length > 0 && (
                <div className="text-[var(--warning)]">
                  未作答题号：{unansweredQuestions.map((q) => `第${q.number}题`).join('、')}
                </div>
              )}
              {flagged.length > 0 && (
                <div className="text-[var(--warning)]">
                  标记不确定：
                  {questions
                    .filter((q) => flagged.includes(q.id))
                    .map((q) => `第${q.number}题`)
                    .join('、')}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="ef-btn-ghost px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
              >
                继续检查
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className="ef-btn-primary px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
              >
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grading Overlay */}
      {submitting && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ef-card max-w-md w-full rounded-2xl p-6 text-center space-y-3">
            <SpinnerGap size={32} className="animate-spin text-[var(--fg)] mx-auto" />
            <h3 className="font-editorial text-base font-semibold m-0 text-[var(--fg)]">
              正在评阅试卷...
            </h3>
            <p className="text-xs text-[var(--fg-muted)] m-0 leading-relaxed">
              正在执行本地 C 语言隐藏测试用例评测，并调用 DeepSeek 依据采分点 Rubric 逐题打分与生成考后诊断，请稍候。
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
