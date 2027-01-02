import React, { useMemo, useRef, useState } from 'react';
import {
  DownloadSimple,
  Sparkle,
  CheckCircle,
  Circle,
  Trash,
  FloppyDisk,
  SpinnerGap,
  CaretDown,
  CaretUp,
  MagnifyingGlass,
  NotePencil,
  Check,
  Copy,
  PencilSimple,
} from '@phosphor-icons/react';
import { api } from '../api';
import { ChoiceOptionsReview } from '../components/ChoiceOptionsReview';
import { MathText } from '../components/MathText';
import type { MistakeItem } from '../types';

interface MistakesPageProps {
  mistakes: MistakeItem[];
  onRefresh: () => void;
  onStartVariantExam: (examId: string) => void;
}

const hasNonEmptyNote = (m: MistakeItem) => Boolean(m.note && m.note.trim());

export const MistakesPage: React.FC<MistakesPageProps> = ({
  mistakes,
  onRefresh,
  onStartVariantExam,
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'notes'>('cards');
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'math' | 'c'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unmastered' | 'mastered'>('unmastered');
  const [onlyWithNotes, setOnlyWithNotes] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedSol, setExpandedSol] = useState<Record<string, boolean>>({});
  const [expandedStemInNotes, setExpandedStemInNotes] = useState<Record<string, boolean>>({});
  const [editingNoteInSummary, setEditingNoteInSummary] = useState<Record<string, boolean>>({});
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [copiedNotes, setCopiedNotes] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const savedTimerRef = useRef<number | null>(null);

  const stats = useMemo(
    () => ({
      unmastered: mistakes.filter((m) => !m.mastered).length,
      mastered: mistakes.filter((m) => m.mastered).length,
      noted: mistakes.filter(hasNonEmptyNote).length,
      total: mistakes.length,
    }),
    [mistakes]
  );

  const filtered = useMemo(() => {
    return mistakes.filter((m) => {
      if (subjectFilter !== 'all' && m.question?.subject !== subjectFilter) return false;
      if (statusFilter === 'unmastered' && m.mastered) return false;
      if (statusFilter === 'mastered' && !m.mastered) return false;
      if ((onlyWithNotes || viewMode === 'notes') && !hasNonEmptyNote(m)) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hit =
          (m.question?.stem || '').toLowerCase().includes(q) ||
          m.examTitle.toLowerCase().includes(q) ||
          (m.errorCategory || '').toLowerCase().includes(q) ||
          (m.note || '').toLowerCase().includes(q) ||
          (m.question?.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [mistakes, subjectFilter, statusFilter, onlyWithNotes, viewMode, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleMastered = async (m: MistakeItem) => {
    await api.updateMistake(m.id, { mastered: !m.mastered });
    onRefresh();
  };

  const saveNote = async (m: MistakeItem) => {
    const nextNote = notesDraft[m.id] ?? m.note ?? '';
    setSavingNoteId(m.id);
    setErrMsg('');
    try {
      await api.updateMistake(m.id, { note: nextNote });
      setNotesDraft((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      setEditingNoteInSummary((prev) => ({ ...prev, [m.id]: false }));
      setSavedNoteId(m.id);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => {
        setSavedNoteId((cur) => (cur === m.id ? null : cur));
      }, 2400);
      onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '保存笔记失败');
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleCopyAllNotes = async () => {
    const lines = filtered
      .filter(hasNonEmptyNote)
      .map((m, i) => {
        const subj = m.question?.subject === 'c' ? 'C 语言' : '数学';
        const tags = (m.question?.tags || []).join('、');
        return `${i + 1}. [${subj}] ${m.examTitle} · 第 ${m.question?.number ?? ''} 题${tags ? `（${tags}）` : ''}\n   ${m.note.trim()}`;
      });
    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setCopiedNotes(true);
      window.setTimeout(() => setCopiedNotes(false), 2000);
    } catch {
      setErrMsg('复制到剪贴板失败，请直接使用「导出笔记」按钮。');
    }
  };

  const handleDelete = async (m: MistakeItem) => {
    if (!window.confirm('确定从错题本移除这道题吗？')) return;
    await api.deleteMistake(m.id);
    setSelectedIds((prev) => prev.filter((id) => id !== m.id));
    onRefresh();
  };

  const handleGenerateVariant = async () => {
    const ids =
      selectedIds.length > 0
        ? selectedIds
        : filtered.filter((m) => !m.mastered).slice(0, 5).map((m) => m.id);
    if (ids.length === 0) {
      setErrMsg('请先勾选至少 1 道错题（或确保有待巩固错题）。');
      return;
    }
    setGenerating(true);
    setErrMsg('');
    try {
      const res = await api.generateVariants({
        mistakeIds: ids,
        title: `错题本定向变式巩固卷（${ids.length} 题）`,
      });
      onStartVariantExam(res.exam.id);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '生成变式卷失败');
    } finally {
      setGenerating(false);
    }
  };

  const exportUrl = (format: 'md' | 'json', notesOnly = false) => {
    const params = new URLSearchParams({ format });
    if (subjectFilter !== 'all') params.set('subject', subjectFilter);
    if (notesOnly || onlyWithNotes || viewMode === 'notes') params.set('notesOnly', '1');
    return `/api/mistakes/export?${params.toString()}`;
  };

  const switchToNotesView = () => {
    setViewMode('notes');
    if (
      statusFilter === 'unmastered' &&
      mistakes.filter((m) => !m.mastered && hasNonEmptyNote(m)).length === 0 &&
      stats.noted > 0
    ) {
      setStatusFilter('all');
    }
  };

  return (
    <div className="ef-paper-grid">
      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-14 space-y-8 ef-enter">
        {/* Editorial Masthead */}
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--fg-subtle)]">
              MISTAKE ARCHIVE · NOTES &amp; VARIANTS
            </span>
            <span className="w-2 h-2 rounded-full bg-[var(--seal-dot)]" aria-hidden="true" />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <h1 className="font-editorial text-3xl sm:text-[36px] font-medium leading-[1.12] m-0 text-[var(--fg)]">
                错题本
              </h1>
              <p className="text-[13px] text-[var(--fg-muted)] m-0">
                自动归档失分题 · 复盘笔记汇总与检索 · 定向命制变式巩固卷
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={exportUrl('md')}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium no-underline"
              >
                <DownloadSimple size={14} aria-hidden="true" />
                {viewMode === 'notes' || onlyWithNotes ? '导出笔记 MD' : '导出 MD'}
              </a>
              <a
                href={exportUrl('json')}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium no-underline"
              >
                <DownloadSimple size={14} aria-hidden="true" />
                导出 JSON
              </a>
              <button
                type="button"
                onClick={handleGenerateVariant}
                disabled={generating || mistakes.length === 0}
                className="ef-btn-orbit inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkle size={14} weight="fill" aria-hidden="true" />
                )}
                {selectedIds.length > 0
                  ? `基于已选 ${selectedIds.length} 题生成变式卷`
                  : '生成变式巩固卷'}
              </button>
            </div>
          </div>
        </div>

        {/* Hairline Metrics Strip */}
        <section
          aria-label="错题统计"
          className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--border)] py-4 sm:py-5"
        >
          <div className="pr-4">
            <div className="text-[11px] text-[var(--fg-subtle)]">待巩固</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {stats.unmastered}
            </div>
          </div>
          <div className="pl-4 sm:pl-6 border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">已掌握</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {stats.mastered}
            </div>
          </div>
          <div className="pt-4 sm:pt-0 sm:pl-6 sm:border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">复盘笔记</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {stats.noted}
            </div>
          </div>
          <div className="pt-4 pl-4 sm:pt-0 sm:pl-6 border-l border-[var(--border)]">
            <div className="text-[11px] text-[var(--fg-subtle)]">错题归档总数</div>
            <div className="font-editorial tabular-nums text-[28px] sm:text-[32px] font-medium leading-tight mt-1 text-[var(--fg)]">
              {stats.total}
            </div>
          </div>
        </section>

        {errMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)]">
            {errMsg}
          </div>
        )}

        {/* Underline View Tabs + Quiet Inline Filters & Search */}
        <div className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--border)]">
            <div
              className="flex items-center gap-6 flex-wrap -mb-px"
              role="tablist"
              aria-label="错题本视图"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-baseline gap-1.5 pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                  viewMode === 'cards'
                    ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                    : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                }`}
              >
                <span>错题卡片</span>
                <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                  {stats.total}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'notes'}
                onClick={switchToNotesView}
                className={`inline-flex items-baseline gap-1.5 pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                  viewMode === 'notes'
                    ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                    : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                }`}
              >
                <span>笔记汇总</span>
                <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                  {stats.noted}
                </span>
              </button>
            </div>

            <div className="relative w-full sm:w-68 pb-2">
              <MagnifyingGlass
                size={14}
                className="absolute left-3 top-[11px] text-[var(--fg-subtle)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索题干、考点、错因或笔记..."
                className="ef-input w-full pl-8 pr-3 py-1.5 rounded-lg text-[13px]"
              />
            </div>
          </div>

          {/* Secondary Quiet Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Subject Filter */}
              <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
                {(
                  [
                    { id: 'all', label: '全学科' },
                    { id: 'math', label: '数学' },
                    { id: 'c', label: 'C 语言' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSubjectFilter(s.id)}
                    className={`px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                      subjectFilter === s.id
                        ? 'bg-[var(--surface)] text-[var(--fg)] font-semibold shadow-xs'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
                {(
                  [
                    { id: 'unmastered', label: `待巩固 ${stats.unmastered}` },
                    { id: 'mastered', label: `已掌握 ${stats.mastered}` },
                    { id: 'all', label: `全部 ${stats.total}` },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-md text-xs tabular-nums cursor-pointer transition-colors ${
                      statusFilter === st.id
                        ? 'bg-[var(--surface)] text-[var(--fg)] font-semibold shadow-xs'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Only With Notes Toggle */}
              {viewMode === 'cards' && (
                <button
                  type="button"
                  onClick={() => setOnlyWithNotes((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    onlyWithNotes
                      ? 'border-[var(--fg)] bg-[var(--surface)] text-[var(--fg)]'
                      : 'border-[var(--border)] bg-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <NotePencil size={13} weight={onlyWithNotes ? 'fill' : 'regular'} aria-hidden="true" />
                  <span>只看有笔记</span>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                    {stats.noted}
                  </span>
                </button>
              )}
            </div>

            {viewMode === 'notes' && (
              <div className="flex items-center gap-2.5">
                {statusFilter !== 'all' && stats.noted > filtered.length && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
                  >
                    显示全部状态 ({stats.noted})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyAllNotes}
                  disabled={filtered.length === 0}
                  className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
                >
                  {copiedNotes ? (
                    <Check size={13} weight="bold" className="text-[var(--accent-run)]" aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  {copiedNotes ? '已复制全部笔记' : `复制全部 (${filtered.length})`}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Notes Summary View */}
        {viewMode === 'notes' ? (
          filtered.length === 0 ? (
            <div className="ef-card rounded-2xl p-12 text-center space-y-2 text-sm text-[var(--fg-muted)]">
              <div>当前筛选条件下暂无已保存的笔记</div>
              <div className="text-xs text-[var(--fg-subtle)]">
                切换到「错题卡片」在任意错题下方写一句复盘笔记并回车保存，这里会自动汇总呈现。
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((m) => {
                const q = m.question;
                const isEditing = Boolean(editingNoteInSummary[m.id]);
                const stemOpen = Boolean(expandedStemInNotes[m.id]);
                const noteVal = notesDraft[m.id] ?? m.note ?? '';
                const isSaved = savedNoteId === m.id;
                const isDirty = notesDraft[m.id] !== undefined && notesDraft[m.id] !== (m.note ?? '');

                return (
                  <article key={m.id} className="ef-card rounded-2xl p-5 sm:p-6 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            q.subject === 'c' ? 'bg-[var(--accent-run)]' : 'bg-[var(--primary)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-[var(--fg)]">
                          {q.subject === 'c' ? 'C 语言' : '数学'}
                        </span>
                        <span className="text-[var(--fg-subtle)]">·</span>
                        <span className="font-editorial text-[14px] font-semibold text-[var(--fg)]">
                          {m.examTitle}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--fg-muted)]">
                          第 {q.number} 题
                        </span>
                        {m.errorCategory && (
                          <>
                            <span className="text-[var(--fg-subtle)]">·</span>
                            <span className="text-[var(--danger)]">{m.errorCategory}</span>
                          </>
                        )}
                        {m.mastered && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-run)]">
                            · 已掌握
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isSaved && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-run)]">
                            <Check size={13} weight="bold" aria-hidden="true" />
                            已保存
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingNoteInSummary((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="ef-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          <PencilSimple size={12} aria-hidden="true" />
                          {isEditing ? '取消' : '编辑'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStemInNotes((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="ef-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          {stemOpen ? '收起原题' : '查看原题'}
                          {stemOpen ? <CaretUp size={12} /> : <CaretDown size={12} />}
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setNotesDraft((p) => ({ ...p, [m.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void saveNote(m);
                            }
                          }}
                          className="ef-input flex-1 rounded-lg px-3 py-1.5 text-sm"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => void saveNote(m)}
                          disabled={savingNoteId === m.id}
                          className={`inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
                            isDirty ? 'ef-btn-primary' : 'ef-btn-ghost'
                          }`}
                        >
                          <FloppyDisk size={13} aria-hidden="true" />
                          {savingNoteId === m.id ? '保存中...' : '保存'}
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[var(--surface-subtle)] border-l-2 border-[var(--fg-muted)] px-4 py-3 text-sm text-[var(--fg)]">
                        <MathText content={m.note} />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--fg-subtle)]">
                      <span className="truncate">
                        {(q.tags || []).length > 0 ? (q.tags || []).join('  ·  ') : '未分类考点'}
                      </span>
                      <span className="font-mono tabular-nums">
                        更新于 {new Date(m.updatedAt || m.createdAt).toLocaleString('zh-CN')}
                      </span>
                    </div>

                    {stemOpen && (
                      <div className="pt-4 border-t border-[var(--border)] space-y-3.5">
                        <MathText content={q.stem} />
                        {(q.type === 'single_choice' || q.type === 'multi_choice') &&
                          q.options &&
                          q.options.length > 0 && (
                            <ChoiceOptionsReview
                              options={q.options}
                              correctAnswer={q.answer}
                              userAnswer={m.userAnswer}
                            />
                          )}
                        {(m.detailedSolution || q.solution) && (
                          <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] p-4">
                            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--fg-subtle)] mb-2">
                              标准解答
                            </div>
                            <MathText content={m.detailedSolution || q.solution || ''} />
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="ef-card rounded-2xl p-12 text-center text-sm text-[var(--fg-muted)]">
            {onlyWithNotes
              ? '当前筛选条件下暂无带笔记的错题。可取消「只看有笔记」或切换状态筛选查看。'
              : '当前筛选条件下暂无错题。去试卷库完成一次考试，失分题会自动收纳到这里。'}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((m) => {
              const q = m.question;
              const checked = selectedIds.includes(m.id);
              const solOpen = Boolean(expandedSol[m.id]);
              const noteVal = notesDraft[m.id] ?? m.note ?? '';
              const isDirty = notesDraft[m.id] !== undefined && notesDraft[m.id] !== (m.note ?? '');
              const isSaved = savedNoteId === m.id;

              return (
                <article
                  key={m.id}
                  className={`ef-card group rounded-2xl overflow-hidden transition-colors ${
                    checked ? 'border-[var(--fg)] ring-1 ring-[var(--fg)]/20' : ''
                  }`}
                >
                  {/* Card Hairline Header */}
                  <div className="px-5 py-3 bg-[var(--surface-subtle)]/70 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(m.id)}
                        aria-label={`选择错题 ${m.examTitle} 第 ${q.number} 题`}
                        className="w-3.5 h-3.5 accent-[var(--fg)] cursor-pointer"
                      />
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          q.subject === 'c' ? 'bg-[var(--accent-run)]' : 'bg-[var(--primary)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-[var(--fg)]">
                        {q.subject === 'c' ? 'C 语言' : '数学'}
                      </span>
                      <span className="text-[var(--fg-subtle)]">·</span>
                      <span className="font-semibold text-[var(--fg)]">
                        {m.examTitle} · 第 {q.number} 题
                      </span>
                      <span className="font-mono tabular-nums text-[var(--danger)] font-semibold">
                        {m.earnedPoints}/{m.maxPoints} 分
                      </span>
                      {m.errorCategory && (
                        <>
                          <span className="text-[var(--fg-subtle)]">·</span>
                          <span className="text-[var(--fg-muted)]">{m.errorCategory}</span>
                        </>
                      )}
                      {hasNonEmptyNote(m) && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--fg-muted)]">
                          <NotePencil size={12} aria-hidden="true" />
                          有笔记
                        </span>
                      )}
                      {m.wrongCount > 1 && (
                        <span className="font-mono tabular-nums text-[11px] text-[var(--warning)]">
                          错 {m.wrongCount} 次
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleMastered(m)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                          m.mastered
                            ? 'border-[var(--accent-run)]/35 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {m.mastered ? (
                          <CheckCircle size={13} weight="fill" aria-hidden="true" />
                        ) : (
                          <Circle size={13} aria-hidden="true" />
                        )}
                        {m.mastered ? '已掌握' : '标为已掌握'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m)}
                        aria-label="删除错题"
                        className="p-1.5 rounded-lg text-[var(--fg-subtle)] opacity-60 group-hover:opacity-100 hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer transition-all"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4">
                    <MathText content={q.stem} />

                    {q.images && q.images.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {q.images.map((img, i) => (
                          <img
                            key={i}
                            src={img.url}
                            alt={img.caption || '错题配图'}
                            className="max-h-44 rounded-lg border border-[var(--border)] bg-white p-1"
                          />
                        ))}
                      </div>
                    )}

                    {(q.type === 'single_choice' || q.type === 'multi_choice') &&
                      q.options &&
                      q.options.length > 0 && (
                        <ChoiceOptionsReview
                          options={q.options}
                          correctAnswer={q.answer}
                          userAnswer={m.userAnswer}
                        />
                      )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                        <div className="text-[11px] font-medium text-[var(--fg-subtle)] mb-1.5">
                          上次作答
                        </div>
                        {q.type === 'c_code' ? (
                          <pre className="m-0 p-2.5 rounded-lg bg-[var(--code-bg)] border border-[var(--border)] font-mono overflow-x-auto max-h-40">
                            {m.userAnswer || '// 未作答'}
                          </pre>
                        ) : (
                          <MathText content={m.userAnswer || '（未作答）'} />
                        )}
                      </div>
                      <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                        <div className="text-[11px] font-medium text-[var(--fg-subtle)] mb-1.5">
                          评阅点评
                        </div>
                        <p className="m-0 text-sm text-[var(--fg)] leading-relaxed">
                          {m.feedback || '无'}
                        </p>
                      </div>
                    </div>

                    {/* Personal Note */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) => setNotesDraft((p) => ({ ...p, [m.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void saveNote(m);
                          }
                        }}
                        placeholder="写一句个人复盘笔记（回车即可保存，支持 $LaTeX$ 公式）..."
                        className="ef-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void saveNote(m)}
                        disabled={savingNoteId === m.id}
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 transition-colors ${
                          isSaved
                            ? 'border border-[var(--accent-run)]/35 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                            : isDirty
                              ? 'ef-btn-primary'
                              : 'ef-btn-ghost'
                        }`}
                      >
                        {savingNoteId === m.id ? (
                          <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
                        ) : isSaved ? (
                          <Check size={13} weight="bold" aria-hidden="true" />
                        ) : (
                          <FloppyDisk size={13} aria-hidden="true" />
                        )}
                        {savingNoteId === m.id
                          ? '保存中...'
                          : isSaved
                            ? '已保存'
                            : isDirty
                              ? '保存修改'
                              : '保存笔记'}
                      </button>
                    </div>

                    {/* Collapsible Standard Solution */}
                    <div className="pt-1 border-t border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() => setExpandedSol((p) => ({ ...p, [m.id]: !p[m.id] }))}
                        className="w-full py-2 flex items-center justify-between text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer bg-transparent border-0 transition-colors"
                      >
                        <span>标准解答与采分点</span>
                        {solOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
                      </button>
                      {solOpen && (
                        <div className="pt-3 pb-1">
                          <MathText content={m.detailedSolution || q.solution || '暂无解析'} />
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
