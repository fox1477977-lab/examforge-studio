import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Trash,
  Clock,
  ListChecks,
  Trophy,
  Sparkle,
  UploadSimple,
  Scan,
  Calculator,
  Code,
  ChartBar,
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

  const filtered = useMemo(() => {
    return exams.filter((e) => {
      if (filter === 'math' && e.subject !== 'math') return false;
      if (filter === 'c' && e.subject !== 'c') return false;
      if (filter === 'variant' && e.sourceType !== 'variant') return false;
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

  const subjectBadge = (subject: ExamSummaryItem['subject']) => {
    if (subject === 'c') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--accent-run-soft)] text-[var(--accent-run)]">
          <Code size={13} aria-hidden="true" />C 语言
        </span>
      );
    }
    if (subject === 'math') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--primary-soft)] text-[var(--primary)]">
          <Calculator size={13} aria-hidden="true" />
          数学
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
        综合卷
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header Banner */}
      <div className="ef-card rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight m-0">
            数学 &amp; C 语言原题交互考场
          </h1>
          <p className="text-sm text-[var(--fg-muted)] m-0 max-w-2xl">
            原题精准还原 · 内置真实 C99 本地编译评测 · 考前隐藏答案防剧透 · 交卷由 DeepSeek 严格按采分点 Rubric 批改并一键生成错题变式卷。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
            title={`从 ${syncRepo || 'fox1477977-lab/examforge-studio'} 拉取最新试卷与配图（不影响你的 API Key 与错题本）`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border border-[var(--accent-run)]/40 bg-[var(--accent-run-soft)] text-[var(--accent-run)] hover:opacity-90 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {syncing ? (
              <SpinnerGap size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <CloudArrowDown size={16} weight="bold" aria-hidden="true" />
            )}
            {syncing ? '正在同步题库...' : '一键同步最新题库'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
          >
            <UploadSimple size={16} aria-hidden="true" />
            导入试卷 JSON
          </button>
          <button
            type="button"
            onClick={onGoRestore}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer transition-colors"
          >
            <Scan size={16} aria-hidden="true" />
            新建 / 图片原题还原
          </button>
        </div>
      </div>

      {importError && (
        <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 text-sm text-[var(--danger)]">
          {importError}
        </div>
      )}

      {syncError && (
        <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 text-xs sm:text-sm text-[var(--danger)] flex items-start justify-between gap-3">
          <span>同步失败：{syncError}</span>
          <button
            type="button"
            onClick={() => setSyncError('')}
            aria-label="关闭错误提示"
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {syncResult && (
        <div className="p-4 rounded-xl bg-[var(--accent-run-soft)] border border-[var(--accent-run)]/30 text-xs sm:text-sm flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--accent-run)]">
              <CheckCircle size={16} weight="fill" aria-hidden="true" />
              <span>
                {syncResult.addedExams.length > 0 ||
                syncResult.updatedExams.length > 0 ||
                syncResult.addedAssets.length > 0 ||
                syncResult.updatedAssets.length > 0
                  ? `题库同步完成：新增 ${syncResult.addedExams.length} 套试卷、更新 ${syncResult.updatedExams.length} 套、同步配图 ${syncResult.addedAssets.length + syncResult.updatedAssets.length} 张`
                  : `当前题库已是最新（共核对远端 ${syncResult.remoteExamCount} 套试卷）`}
              </span>
            </div>
            <div className="text-xs text-[var(--fg-muted)]">
              来源：<span className="font-mono">{syncResult.repo}@{syncResult.branch}</span>（
              {syncResult.source === 'jsdelivr-cdn' ? '备用镜像加速' : 'GitHub 官方源'}
              ）· 已完整保留你的 API Key、作答记录与错题本。
            </div>
            {syncResult.addedExams.length > 0 && (
              <div className="text-xs text-[var(--fg)] pt-0.5">
                新增试卷：{syncResult.addedExams.map((e) => `《${e.title}》`).join('、')}
              </div>
            )}
            {syncResult.updatedExams.length > 0 && (
              <div className="text-xs text-[var(--fg)]">
                更新试卷：{syncResult.updatedExams.map((e) => `《${e.title}》`).join('、')}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSyncResult(null)}
            aria-label="关闭同步提示"
            className="p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="ef-card rounded-xl p-4">
          <div className="text-xs text-[var(--fg-muted)]">试卷总数</div>
          <div className="text-2xl font-bold font-mono mt-1">{exams.length}</div>
        </div>
        <div className="ef-card rounded-xl p-4">
          <div className="text-xs text-[var(--fg-muted)]">已交卷次数</div>
          <div className="text-2xl font-bold font-mono mt-1">
            {attempts.filter((a) => a.status === 'graded').length}
          </div>
        </div>
        <div className="ef-card rounded-xl p-4">
          <div className="text-xs text-[var(--fg-muted)]">错题本收录</div>
          <div className="text-2xl font-bold font-mono mt-1 text-[var(--danger)]">
            {mistakeCount}
          </div>
        </div>
        <div className="ef-card rounded-xl p-4">
          <div className="text-xs text-[var(--fg-muted)]">AI 变式巩固卷</div>
          <div className="text-2xl font-bold font-mono mt-1 text-[var(--primary)]">
            {exams.filter((e) => e.sourceType === 'variant').length}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: '全部试卷' },
              { id: 'math', label: '数学' },
              { id: 'c', label: 'C 语言' },
              { id: 'variant', label: 'AI 变式卷' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                filter === item.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <MagnifyingGlass
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索试卷标题或知识点..."
            className="ef-input w-full pl-8 pr-3 py-1.5 rounded-lg text-sm"
          />
        </div>
      </div>

      {/* Exam Cards */}
      {loading ? (
        <div className="text-center py-12 text-sm text-[var(--fg-muted)]">正在加载试卷库...</div>
      ) : filtered.length === 0 ? (
        <div className="ef-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-[var(--fg-muted)] m-0">当前筛选下还没有试卷。</p>
          <button
            type="button"
            onClick={onGoRestore}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--primary)] text-white cursor-pointer"
          >
            <Scan size={16} aria-hidden="true" />
            去导入或还原第一套真题
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((exam) => (
            <article
              key={exam.id}
              className="ef-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {subjectBadge(exam.subject)}
                    {exam.sourceType === 'variant' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
                        <Sparkle size={12} weight="fill" aria-hidden="true" />
                        变式巩固
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-xs bg-[var(--surface-subtle)] text-[var(--fg-muted)] border border-[var(--border)]">
                        原题还原
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(exam)}
                    aria-label={`删除 ${exam.title}`}
                    className="p-1.5 rounded-lg text-[var(--fg-subtle)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer transition-colors"
                  >
                    <Trash size={15} />
                  </button>
                </div>

                <div>
                  <h2 className="text-base font-bold m-0 leading-snug">{exam.title}</h2>
                  {exam.subtitle && (
                    <p className="text-xs text-[var(--fg-muted)] mt-1 mb-0 line-clamp-2">
                      {exam.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--fg-muted)] font-mono">
                  <span className="inline-flex items-center gap-1">
                    <ListChecks size={14} aria-hidden="true" />
                    {exam.questionCount} 题 · 满分 {exam.totalPoints} 分
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={14} aria-hidden="true" />
                    {exam.durationMinutes} 分钟
                  </span>
                  {exam.bestScore !== null && (
                    <span className="inline-flex items-center gap-1 text-[var(--accent-run)] font-semibold">
                      <Trophy size={14} weight="fill" aria-hidden="true" />
                      最高 {exam.bestScore}/{exam.totalPoints}
                    </span>
                  )}
                </div>

                {exam.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {exam.tags.slice(0, 6).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--surface-subtle)] text-[var(--fg-muted)] border border-[var(--border)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                <div className="flex items-center gap-2">
                  {exam.latestAttemptId && exam.latestAttemptStatus === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => onOpenAttempt(exam.latestAttemptId!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)] hover:opacity-90 cursor-pointer"
                    >
                      继续未完成考试
                    </button>
                  )}
                  {exam.latestAttemptId && exam.latestAttemptStatus === 'graded' && (
                    <button
                      type="button"
                      onClick={() => onOpenAttempt(exam.latestAttemptId!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <ChartBar size={14} aria-hidden="true" />
                      上次成绩单
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onStartExam(exam.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer transition-colors"
                >
                  <Play size={14} weight="fill" aria-hidden="true" />
                  开始正式考试
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Recent Graded Attempts */}
      {gradedAttempts.length > 0 && (
        <section className="ef-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold m-0">最近交卷记录</h3>
            <span className="text-xs text-[var(--fg-subtle)]">点击回看采分点与 AI 解析</span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {gradedAttempts.map((att) => {
              const pct = att.totalPoints > 0 ? Math.round((att.earnedPoints / att.totalPoints) * 100) : 0;
              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onOpenAttempt(att.id)}
                  className="w-full py-2.5 px-2 -mx-2 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{att.examTitle}</div>
                    <div className="text-xs text-[var(--fg-subtle)]">
                      交卷于 {att.submittedAt ? new Date(att.submittedAt).toLocaleString('zh-CN') : '—'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-sm font-bold ${
                        pct >= 80
                          ? 'text-[var(--accent-run)]'
                          : pct >= 60
                            ? 'text-[var(--warning)]'
                            : 'text-[var(--danger)]'
                      }`}
                    >
                      {att.earnedPoints} / {att.totalPoints} ({pct}%)
                    </span>
                    <ArrowRight size={15} className="text-[var(--fg-subtle)]" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
