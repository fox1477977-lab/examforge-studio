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
} from '@phosphor-icons/react';
import { api } from '../api';
import { CEditor } from '../components/CEditor';
import { MathText } from '../components/MathText';
import type { Attempt, Exam, Question } from '../types';

interface ExamRoomPageProps {
  attempt: Attempt;
  exam: Exam;
  dark: boolean;
  onExit: () => void;
  onSubmitted: (gradedAttempt: Attempt, fullExam: Exam) => void;
}

const MATH_SNIPPETS: { label: string; tex: string }[] = [
  { label: '分数', tex: '$\\frac{a}{b}$' },
  { label: '根号', tex: '$\\sqrt{x}$' },
  { label: '定积分', tex: '$\\int_{a}^{b} f(x)\\,dx$' },
  { label: '极限', tex: '$\\lim_{x \\to 0}$' },
  { label: '求和', tex: '$\\sum_{k=1}^{n}$' },
  { label: '导数', tex: '$f\'(x)$' },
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

  // Auto-save draft every 12 seconds and on unmount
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
      ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/40'
      : remainingSec <= 300
        ? 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/40'
        : 'bg-[var(--surface-subtle)] text-[var(--fg)] border-[var(--border)]';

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
      <div className="max-w-4xl mx-auto p-8 text-center">
        <p className="text-sm text-[var(--fg-muted)]">试卷没有题目。</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-sm cursor-pointer"
        >
          返回试卷库
        </button>
      </div>
    );
  }

  const isFlagged = flagged.includes(currentQ.id);

  return (
    <div className="min-h-[calc(100vh-60px)] flex flex-col">
      {/* Sticky Exam Status Strip */}
      <div className="sticky top-[60px] z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={async () => {
                await saveDraftNow();
                onExit();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
            >
              <CaretLeft size={14} aria-hidden="true" />
              暂存退出
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{exam.title}</div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--fg-subtle)]">
                <span className="inline-flex items-center gap-1 text-[var(--primary)]">
                  <LockSimple size={12} aria-hidden="true" />
                  防剧透考试模式（答案与采分点已锁定）
                </span>
                {lastSavedAt && <span className="hidden sm:inline">· 草稿保存于 {lastSavedAt}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-sm font-bold ${timerTone}`}
            >
              <Timer size={16} aria-hidden="true" />
              <span>{formatClock(remainingSec)}</span>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? '继续计时' : '暂停计时'}
                className="ml-1 p-0.5 rounded hover:bg-black/10 cursor-pointer"
                title={paused ? '继续计时' : '暂停计时'}
              >
                {paused ? <Play size={13} weight="fill" /> : <Pause size={13} weight="fill" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void saveDraftNow()}
              disabled={savingDraft}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <FloppyDisk size={14} aria-hidden="true" />
              {savingDraft ? '保存中...' : '存草稿'}
            </button>

            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer transition-colors"
            >
              <PaperPlaneTilt size={15} weight="fill" aria-hidden="true" />
              交卷并批改
            </button>
          </div>
        </div>
      </div>

      {submitError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 text-sm text-[var(--danger)] flex items-center justify-between gap-3">
            <span>{submitError}</span>
            <button
              type="button"
              onClick={() => setSubmitError('')}
              className="p-1 cursor-pointer"
              aria-label="关闭提示"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-5 flex-1 grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-5 items-start">
        {/* Question Canvas */}
        <section className="ef-card rounded-2xl p-5 sm:p-6 space-y-5 min-w-0">
          {/* Question Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--primary)] text-white font-mono font-bold text-sm">
                {currentQ.number}
              </span>
              <span className="text-xs font-medium text-[var(--fg-muted)]">{currentQ.section}</span>
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[var(--primary-soft)] text-[var(--primary)]">
                {typeLabel(currentQ)}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-mono bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--fg)]">
                {currentQ.points} 分
              </span>
            </div>

            <button
              type="button"
              onClick={() => toggleFlag(currentQ.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                isFlagged
                  ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                  : 'border-[var(--border-strong)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Flag size={14} weight={isFlagged ? 'fill' : 'regular'} aria-hidden="true" />
              {isFlagged ? '已标记不确定' : '标记不确定'}
            </button>
          </div>

          {/* Stem */}
          <div className="space-y-4">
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
                      className="block cursor-zoom-in"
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
              <div className="space-y-2.5">
                {currentQ.options.map((opt) => {
                  const selected = String(answers[currentQ.id] || '').toUpperCase() === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateAnswer(currentQ.id, opt.key)}
                      className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--fg-muted)]'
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
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--fg-muted)] m-0">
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
                      className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--fg-muted)]'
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
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--fg-muted)]">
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
                  <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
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
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--fg-muted)]">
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
                  <span className="text-xs font-semibold text-[var(--fg-muted)]">
                    请写出完整推导/证明过程（支持 Markdown 与 LaTeX 公式，交卷后 DeepSeek 按步骤给采分点分）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMathPreview((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    <Eye size={14} aria-hidden="true" />
                    {showMathPreview ? '隐藏公式预览' : '显示公式预览'}
                  </button>
                </div>

                {/* Quick LaTeX Symbol Bar */}
                <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                  {MATH_SNIPPETS.map((sn) => (
                    <button
                      key={sn.label}
                      type="button"
                      onClick={() => insertSnippet(sn.tex)}
                      className="px-2 py-1 rounded-md text-xs font-mono bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer transition-colors"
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
                    placeholder="解：\n1. ...\n可直接使用 $...$ 写行内公式，$$...$$ 写独立公式..."
                    className="ef-input w-full rounded-xl p-3.5 text-sm font-mono resize-y leading-relaxed"
                  />
                  {showMathPreview && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 min-h-[250px] overflow-auto">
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

          {/* Bottom Prev / Next Bar */}
          <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40"
            >
              <CaretLeft size={16} aria-hidden="true" />
              上一题
            </button>

            <span className="text-xs font-mono text-[var(--fg-subtle)]">
              第 {currentIdx + 1} / {questions.length} 题（Alt + ←/→ 切题）
            </span>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                下一题
                <CaretRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--accent-run)] hover:bg-[var(--accent-run-hover)] text-white cursor-pointer"
              >
                <PaperPlaneTilt size={15} weight="fill" aria-hidden="true" />
                完成并交卷
              </button>
            )}
          </div>
        </section>

        {/* Right Sticky Answer Sheet (答题卡) */}
        <aside className="ef-card rounded-2xl p-4 lg:sticky lg:top-[132px] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold m-0">答题卡</h2>
            <span className="text-xs font-mono text-[var(--fg-muted)]">
              {answeredCount} / {questions.length} 已答
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden border border-[var(--border)]">
            <div
              className="h-full bg-[var(--primary)] transition-all duration-300"
              style={{
                width: `${questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0}%`,
              }}
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 text-[11px]">
            {(
              [
                { id: 'all', label: `全部 (${questions.length})` },
                { id: 'unanswered', label: `未答 (${unansweredQuestions.length})` },
                { id: 'flagged', label: `标记 (${flagged.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSheetFilter(f.id)}
                className={`px-2 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  sheetFilter === f.id
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'text-[var(--fg-muted)] hover:bg-[var(--surface-hover)]'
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
                  className={`relative h-10 rounded-xl font-mono text-xs font-semibold border cursor-pointer transition-all ${
                    active
                      ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30 bg-[var(--primary)] text-white'
                      : answered
                        ? 'border-[var(--accent-run)]/40 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]'
                  }`}
                  title={`第 ${q.number} 题（${q.points}分）`}
                >
                  {q.number}
                  {isFl && (
                    <span
                      className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[var(--warning)] border-2 border-[var(--surface)]"
                      aria-label="已标记不确定"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--fg-subtle)] pt-1 border-t border-[var(--border)]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent-run-soft)] border border-[var(--accent-run)]/50" />
              已作答
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--surface-subtle)] border border-[var(--border)]" />
              未作答
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--warning)]" />
              不确定
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer transition-colors"
          >
            提前交卷并评分
          </button>
        </aside>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 cursor-zoom-out"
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="ef-card w-full max-w-md rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              {unansweredQuestions.length > 0 ? (
                <WarningCircle size={24} weight="fill" className="text-[var(--warning)] shrink-0" />
              ) : (
                <CheckCircle size={24} weight="fill" className="text-[var(--accent-run)] shrink-0" />
              )}
              <div>
                <h3 className="text-base font-bold m-0">确认交卷并开始自动批改？</h3>
                <p className="text-xs text-[var(--fg-muted)] mt-1 mb-0">
                  交卷后将运行全部 C 语言隐藏测试点，并调用 DeepSeek 按预置采分点 Rubric 逐题打分与生成解析。
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1.5">
              <div>
                已作答：<strong>{answeredCount}</strong> / {questions.length} 题
              </div>
              {unansweredQuestions.length > 0 && (
                <div className="text-[var(--warning)]">
                  未作答题号：{unansweredQuestions.map((q) => `第${q.number}题`).join('、')}
                </div>
              )}
              {flagged.length > 0 && (
                <div className="text-[var(--warning)]">
                  标记不确定题号：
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
                className="px-4 py-2 rounded-xl text-sm font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                继续检查
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grading Overlay */}
      {submitting && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="ef-card max-w-md w-full rounded-2xl p-6 text-center space-y-3">
            <SpinnerGap size={36} className="animate-spin text-[var(--primary)] mx-auto" />
            <h3 className="text-base font-bold m-0">正在评阅试卷...</h3>
            <p className="text-xs text-[var(--fg-muted)] m-0">
              正在执行本地 C 语言隐藏测试用例评测，并调用 DeepSeek 依据采分点 Rubric 逐题打分与生成考后诊断，请稍候。
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
