import React, { useMemo, useRef, useState } from 'react';
import {
  Trash,
  UploadSimple,
  Plus,
  MagnifyingGlass,
  ArrowRight,
  CloudArrowDown,
  SpinnerGap,
  CheckCircle,
  X,
} from '@phosphor-icons/react';
import { api } from '../api';
import type { Attempt, ExamSummaryItem, GitHubSyncResult } from '../types';

interface LibraryPageProps {
  exams: ExamSummaryItem[];
  attempts: Attempt[];
  mistakeCount: number;
  loading: boolean;
  syncRepo?: string;
  onStartExam: (examId: string) => void;
  onOpenAttempt: (attemptId: string) => void;
  onGoRestore: () => void;
  onRefresh: () => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  exams,
  attempts,
  mistakeCount,
  loading,
  syncRepo,
  onStartExam,
  onOpenAttempt,
  onGoRestore,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<'all' | 'math' | 'c' | 'variant'>('all');
  const [query, setQuery] = useState('');
  const [importError, setImportError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<GitHubSyncResult | null>(null);
  const [syncError, setSyncError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(
    () => ({
      all: exams.length,
      math: exams.filter((e) => e.subject === 'math').length,
      c: exams.filter((e) => e.subject === 'c').length,
      variant: exams.filter((e) => e.sourceType === 'variant').length,
    }),
    [exams]
  );

  const filtered = useMemo(() => {
    return exams.filter((e) => {
      if (filter === 'math' && e.subject !== 'math') return false;
      if (filter === 'c' && e.subject !== 'c') return false;
      if (filter === 'variant' && e.sourceType === 'variant') {
        // pass
      } else if (filter === 'variant') {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hit =
          e.title.toLowerCase().includes(q) ||
          e.subtitle.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [exams, filter, query]);

  const gradedTotal = useMemo(
    () => attempts.filter((a) => a.status === 'graded').length,
    [attempts]
  );

  const gradedAttempts = useMemo(
    () => attempts.filter((a) => a.status === 'graded').slice(0, 5),
    [attempts]
  );

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.createExam(parsed);
      onRefresh();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '导入 JSON 失败，请检查格式');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDelete = async (exam: ExamSummaryItem) => {
    if (!window.confirm(`确定删除试卷《${exam.title}》吗？`)) return;
    await api.deleteExam(exam.id);
    onRefresh();
  };

  const handleSyncGitHub = async () => {
    setSyncing(true);
    setSyncError('');
    setSyncResult(null);
    try {
      const res = await api.syncExamsFromGitHub();
      setSyncResult(res);
      onRefresh();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : '从 GitHub 同步题库失败');
    } finally {
      setSyncing(false);
    }
  };

  const subjectMeta = (subject: ExamSummaryItem['subject']) => {
    if (subject === 'c') {
      return { label: 'C 语言', dot: 'bg-[var(--accent-run)]' };
    }
    if (subject === 'math') {
      return { label: '数学', dot: 'bg-[var(--primary)]' };
    }
    return { label: '综合卷', dot: 'bg-[var(--warning)]' };
  };

  return (
    <div className="ef-paper-grid">
      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-14 space-y-8 ef-enter">
        {/* Sharkode-inspired Editorial Masthead Line */}
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--fg-subtle)]">
              LOCAL EDITION · MATH &amp; C99
            </span>
            <span
              className="w-2 h-2 rounded-full bg-[var(--seal-dot)]"
              title="ExamForge Local Studio"
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <h1 className="font-editorial text-3xl sm:text-[36px] font-medium leading-[1.12] m-0 text-[var(--fg)]">
                试卷库
              </h1>
              <p className="text-[13px] text-[var(--fg-muted)] m-0">
                沉浸原题考场 · 本地 C99 真实编译评测 · 采分点复盘
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleSyncGitHub}
                disabled={syncing}
                title={`从 ${syncRepo || 'fox1477977-lab/examforge-studio'} 同步最新试卷与配图`}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer disabled:opacity-50"
              >
                {syncing ? (
                  <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <CloudArrowDown size={15} aria-hidden="true" />
                )}
                {syncing ? '同步中...' : '同步题库'}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer"
              >
                <UploadSimple size={14} aria-hidden="true" />
                导入 JSON
              </button>
              <button
                type="button"
                onClick={onGoRestore}
                className="ef-btn-orbit inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer"
              >
                <Plus size={14} weight="bold" aria-hidden="true" />
                新建试卷
              </button>
            </div>
          </div>
        </div>

        {/* Sharkode-style Hairline Metrics Strip (no boxy stat cards) */}
        <section
          aria-label="学习概览"
          className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--border)] py-4 sm:py-5"
        >
          <div className="pr-4">
            <div className="text-[11px] text-[var(--fg-subtle)]">试卷收录</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {exams.length}
            </div>
          </div>
          <div className="pl-4 sm:pl-6 border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">已交卷</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {gradedTotal}
            </div>
          </div>
          <div className="pt-4 sm:pt-0 sm:pl-6 sm:border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">待巩固错题</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {mistakeCount}
            </div>
          </div>
          <div className="pt-4 pl-4 sm:pt-0 sm:pl-6 border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">变式巩固卷</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {counts.variant}
            </div>
          </div>
        </section>

        {/* Action Feedback Banners */}
        {importError && (
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)]">
            {importError}
          </div>
        )}

        {syncError && (
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)] flex items-start justify-between gap-3">
            <span>同步失败：{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError('')}
              aria-label="关闭错误提示"
              className="p-0.5 cursor-pointer shrink-0 opacity-80 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {syncResult && (
          <div className="ef-card px-4 py-3 rounded-xl text-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[var(--fg)]">
                <CheckCircle
                  size={15}
                  weight="fill"
                  className="text-[var(--accent-run)] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {syncResult.addedExams.length > 0 ||
                  syncResult.updatedExams.length > 0 ||
                  syncResult.addedAssets.length > 0 ||
                  syncResult.updatedAssets.length > 0
                    ? `题库已同步：新增 ${syncResult.addedExams.length} 套、更新 ${syncResult.updatedExams.length} 套、配图 ${syncResult.addedAssets.length + syncResult.updatedAssets.length} 张`
                    : `题库已是最新（共 ${syncResult.remoteExamCount} 套试卷）`}
                </span>
              </div>
              <div className="text-[11px] text-[var(--fg-subtle)] font-mono">
                {syncResult.repo}@{syncResult.branch} ·{' '}
                {syncResult.source === 'jsdelivr-cdn' ? 'jsDelivr 镜像' : 'GitHub'} · 个人数据已保留
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSyncResult(null)}
              aria-label="关闭同步提示"
              className="p-0.5 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Sharkode Underline Filter Tabs + Minimal Search */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--border)]">
          <div
            className="flex items-center gap-6 flex-wrap -mb-px"
            role="tablist"
            aria-label="试卷分类"
          >
            {(
              [
                { id: 'all', label: '全部', count: counts.all },
                { id: 'math', label: '数学', count: counts.math },
                { id: 'c', label: 'C 语言', count: counts.c },
                { id: 'variant', label: '变式卷', count: counts.variant },
              ] as const
            ).map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={`inline-flex items-baseline gap-1.5 pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                    active
                      ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                      : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64 pb-2">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-[11px] text-[var(--fg-subtle)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索试卷标题或知识点..."
              className="ef-input w-full pl-8 pr-3 py-1.5 rounded-lg text-[13px]"
            />
          </div>
        </div>

        {/* Exam Cards */}
        {loading ? (
          <div className="py-16 text-center text-xs text-[var(--fg-subtle)]">正在加载试卷库...</div>
        ) : filtered.length === 0 ? (
          <div className="ef-card rounded-2xl p-12 text-center space-y-3">
            <p className="text-sm text-[var(--fg-muted)] m-0">当前分类下还没有试卷</p>
            <button
              type="button"
              onClick={onGoRestore}
              className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
            >
              <Plus size={14} weight="bold" aria-hidden="true" />
              导入或还原第一套试卷
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((exam) => {
              const subj = subjectMeta(exam.subject);
              return (
                <article
                  key={exam.id}
                  className="ef-card-interactive group rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    {/* Quiet meta line */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px]">
                        <span className={`w-1.5 h-1.5 rounded-full ${subj.dot}`} aria-hidden="true" />
                        <span className="font-medium text-[var(--fg)]">{subj.label}</span>
                        <span className="text-[var(--fg-subtle)]">·</span>
                        <span className="text-[var(--fg-subtle)]">
                          {exam.sourceType === 'variant' ? 'AI 变式巩固' : '原题还原'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(exam)}
                        aria-label={`删除 ${exam.title}`}
                        className="p-1.5 -mr-1.5 rounded-lg text-[var(--fg-subtle)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer transition-all"
                      >
                        <Trash size={14} />
                      </button>
                    </div>

                    {/* Editorial serif title */}
                    <div className="space-y-1.5">
                      <h2 className="font-editorial text-[17px] sm:text-[18px] font-semibold m-0 leading-snug text-[var(--fg)]">
                        {exam.title}
                      </h2>
                      {exam.subtitle && (
                        <p className="text-xs text-[var(--fg-muted)] m-0 line-clamp-1">
                          {exam.subtitle}
                        </p>
                      )}
                    </div>

                    {/* Clean Monospaced Metrics */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-[var(--fg-subtle)]">
                      <span>{exam.questionCount} 题</span>
                      <span>·</span>
                      <span>{exam.totalPoints} 分</span>
                      <span>·</span>
                      <span>{exam.durationMinutes} 分钟</span>
                      {exam.bestScore !== null && (
                        <>
                          <span>·</span>
                          <span className="text-[var(--accent-run)] font-medium">
                            最高 {exam.bestScore}/{exam.totalPoints}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Whisper-quiet inline tags */}
                    {exam.tags.length > 0 && (
                      <p className="text-[11px] text-[var(--fg-subtle)] m-0 truncate">
                        {exam.tags.slice(0, 5).join('  ·  ')}
                      </p>
                    )}
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
                    <div className="flex items-center gap-3">
                      {exam.latestAttemptId && exam.latestAttemptStatus === 'in_progress' && (
                        <button
                          type="button"
                          onClick={() => onOpenAttempt(exam.latestAttemptId!)}
                          className="text-xs font-medium text-[var(--warning)] underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
                        >
                          继续上次作答
                        </button>
                      )}
                      {exam.latestAttemptId && exam.latestAttemptStatus === 'graded' && (
                        <button
                          type="button"
                          onClick={() => onOpenAttempt(exam.latestAttemptId!)}
                          className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] hover:underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0 transition-colors"
                        >
                          查看成绩单
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartExam(exam.id)}
                      className="ef-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer group/btn"
                    >
                      <span>开始考试</span>
                      <ArrowRight
                        size={13}
                        className="transition-transform duration-150 group-hover/btn:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Recent Graded Attempts (Sharkode Clean Hairline Ledger) */}
        {gradedAttempts.length > 0 && (
          <section className="space-y-2 pt-3">
            <div className="flex items-baseline justify-between pb-2">
              <h3 className="font-editorial text-lg font-medium text-[var(--fg)] m-0">
                最近交卷
              </h3>
              <span className="text-[11px] text-[var(--fg-subtle)]">点击回看采分点与解析</span>
            </div>

            <div className="border-y border-[var(--border)] divide-y divide-[var(--border)]">
              {gradedAttempts.map((att) => {
                const pct =
                  att.totalPoints > 0 ? Math.round((att.earnedPoints / att.totalPoints) * 100) : 0;
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onOpenAttempt(att.id)}
                    className="w-full py-3.5 px-2 -mx-2 rounded-lg hover:bg-[var(--surface-subtle)] flex items-center justify-between gap-4 text-left cursor-pointer transition-colors group"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          pct >= 80
                            ? 'bg-[var(--accent-run)]'
                            : pct >= 60
                              ? 'bg-[var(--warning)]'
                              : 'bg-[var(--danger)]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--fg)] truncate">
                          {att.examTitle}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--fg-subtle)]">
                          {att.submittedAt ? new Date(att.submittedAt).toLocaleString('zh-CN') : '—'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[var(--fg)]">
                        {att.earnedPoints}
                        <span className="text-[var(--fg-subtle)] font-normal">
                          /{att.totalPoints}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)] w-9 text-right">
                        {pct}%
                      </span>
                      <ArrowRight
                        size={14}
                        className="text-[var(--fg-subtle)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--fg)]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
