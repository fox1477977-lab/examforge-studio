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
  Calculator,
  Code,
  MagnifyingGlass,
  NotePencil,
  Check,
  Cards,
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

  const totalNotedCount = useMemo(() => mistakes.filter(hasNonEmptyNote).length, [mistakes]);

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
    // When entering notes summary, default to 'all' status if current filter hides noted mastered items
    if (statusFilter === 'unmastered' && mistakes.filter((m) => !m.mastered && hasNonEmptyNote(m)).length === 0 && totalNotedCount > 0) {
      setStatusFilter('all');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="ef-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold m-0">智能错题本与变式巩固</h1>
          <p className="text-xs sm:text-sm text-[var(--fg-muted)] mt-1 mb-0">
            交卷失分题自动归档；支持记录复盘笔记、按笔记筛选与汇总复盘、导出 Markdown/JSON，以及勾选错题一键命制变式卷。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={exportUrl('md')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--fg)] no-underline"
          >
            <DownloadSimple size={15} aria-hidden="true" />
            {viewMode === 'notes' || onlyWithNotes ? '导出笔记 Markdown' : '导出 Markdown'}
          </a>
          <a
            href={exportUrl('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--fg)] no-underline"
          >
            <DownloadSimple size={15} aria-hidden="true" />
            导出 JSON
          </a>
          <button
            type="button"
            onClick={handleGenerateVariant}
            disabled={generating || mistakes.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer disabled:opacity-50"
          >
            {generating ? (
              <SpinnerGap size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkle size={15} weight="fill" aria-hidden="true" />
            )}
            {selectedIds.length > 0
              ? `基于已选 ${selectedIds.length} 题生成变式卷`
              : '一键生成待巩固变式卷'}
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 text-xs text-[var(--danger)]">
          {errMsg}
        </div>
      )}

      {/* View Mode Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode */}
          <div className="inline-flex items-center p-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Cards size={14} aria-hidden="true" />
              错题卡片
            </button>
            <button
              type="button"
              onClick={switchToNotesView}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'notes'
                  ? 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <NotePencil size={14} aria-hidden="true" />
              笔记汇总 ({totalNotedCount})
            </button>
          </div>

          {/* Subject Filter */}
          <div className="flex items-center gap-1">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  subjectFilter === s.id
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'unmastered', label: `待巩固 (${mistakes.filter((m) => !m.mastered).length})` },
                { id: 'mastered', label: `已掌握 (${mistakes.filter((m) => m.mastered).length})` },
                { id: 'all', label: `全部 (${mistakes.length})` },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-[var(--surface-hover)] border border-[var(--primary)] text-[var(--primary)]'
                    : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Only With Notes Filter (in Cards view) */}
          {viewMode === 'cards' && (
            <button
              type="button"
              onClick={() => setOnlyWithNotes((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                onlyWithNotes
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <NotePencil size={13} weight={onlyWithNotes ? 'fill' : 'regular'} aria-hidden="true" />
              只看有笔记 ({totalNotedCount})
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-68">
          <MagnifyingGlass
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索题干、考点、错因或笔记..."
            className="ef-input w-full pl-8 pr-3 py-1.5 rounded-lg text-sm"
          />
        </div>
      </div>

      {/* Notes Summary View */}
      {viewMode === 'notes' ? (
        <div className="space-y-4">
          <div className="ef-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-subtle)]">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--fg-muted)]">
              <NotePencil size={16} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
              <span>
                共汇总 <strong className="text-[var(--fg)] font-mono">{filtered.length}</strong> 条复盘笔记
                {statusFilter !== 'all' && totalNotedCount > filtered.length && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="ml-2 text-xs text-[var(--primary)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                  >
                    显示全部状态 ({totalNotedCount})
                  </button>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAllNotes}
                disabled={filtered.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-50"
              >
                {copiedNotes ? (
                  <Check size={14} weight="bold" className="text-[var(--accent-run)]" aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copiedNotes ? '已复制全部笔记' : '复制全部笔记'}
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="ef-card rounded-2xl p-10 text-center space-y-2 text-sm text-[var(--fg-muted)]">
              <div>当前筛选条件下暂无已保存的笔记。</div>
              <div className="text-xs text-[var(--fg-subtle)]">
                切换到「错题卡片」在任意错题下方写一句复盘笔记并点击保存，这里会自动汇总呈现。
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5">
              {filtered.map((m) => {
                const q = m.question;
                const isEditing = Boolean(editingNoteInSummary[m.id]);
                const stemOpen = Boolean(expandedStemInNotes[m.id]);
                const noteVal = notesDraft[m.id] ?? m.note ?? '';
                const isSaved = savedNoteId === m.id;
                const isDirty = notesDraft[m.id] !== undefined && notesDraft[m.id] !== (m.note ?? '');

                return (
                  <article key={m.id} className="ef-card rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {q.subject === 'c' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[var(--accent-run-soft)] text-[var(--accent-run)]">
                            <Code size={12} aria-hidden="true" />C 语言
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[var(--primary-soft)] text-[var(--primary)]">
                            <Calculator size={12} aria-hidden="true" />
                            数学
                          </span>
                        )}
                        <span className="text-xs font-semibold">
                          {m.examTitle} · 第 {q.number} 题
                        </span>
                        <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--danger-soft)] text-[var(--danger)]">
                          {m.errorCategory}
                        </span>
                        {m.mastered && (
                          <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--accent-run-soft)] text-[var(--accent-run)]">
                            已掌握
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] cursor-pointer"
                        >
                          <PencilSimple size={13} aria-hidden="true" />
                          {isEditing ? '取消编辑' : '编辑笔记'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStemInNotes((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] cursor-pointer"
                        >
                          {stemOpen ? '收起原题' : '查看原题'}
                          {stemOpen ? <CaretUp size={12} /> : <CaretDown size={12} />}
                        </button>
                      </div>
                    </div>

                    {/* Note content or inline editor */}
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
                          className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
                            isDirty
                              ? 'bg-[var(--primary)] text-white'
                              : 'border border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          <FloppyDisk size={14} aria-hidden="true" />
                          {savingNoteId === m.id ? '保存中...' : '保存'}
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[var(--primary-soft)]/55 border border-[var(--primary)]/20 px-4 py-3 text-sm text-[var(--fg)]">
                        <MathText content={m.note} />
                      </div>
                    )}

                    {/* Tags & timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--fg-subtle)]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(q.tags || []).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono">
                        更新于 {new Date(m.updatedAt || m.createdAt).toLocaleString('zh-CN')}
                      </span>
                    </div>

                    {stemOpen && (
                      <div className="pt-3 border-t border-[var(--border)] space-y-3">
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
                          <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] p-3.5">
                            <div className="text-xs font-semibold text-[var(--fg-muted)] mb-1.5">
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
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ef-card rounded-2xl p-10 text-center text-sm text-[var(--fg-muted)]">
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
                className={`ef-card rounded-2xl overflow-hidden transition-colors ${
                  checked ? 'ring-2 ring-[var(--primary)]/40 border-[var(--primary)]' : ''
                }`}
              >
                <div className="px-5 py-3 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(m.id)}
                      aria-label={`选择错题 ${m.examTitle} 第 ${q.number} 题`}
                      className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
                    />
                    {q.subject === 'c' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[var(--accent-run-soft)] text-[var(--accent-run)]">
                        <Code size={12} aria-hidden="true" />C 语言
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Calculator size={12} aria-hidden="true" />
                        数学
                      </span>
                    )}
                    <span className="text-xs font-semibold">
                      {m.examTitle} · 第 {q.number} 题
                    </span>
                    <span className="font-mono text-xs text-[var(--danger)] font-bold">
                      {m.earnedPoints}/{m.maxPoints} 分
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--danger-soft)] text-[var(--danger)]">
                      {m.errorCategory}
                    </span>
                    {hasNonEmptyNote(m) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[var(--primary-soft)] text-[var(--primary)]">
                        <NotePencil size={11} weight="fill" aria-hidden="true" />
                        有笔记
                      </span>
                    )}
                    {m.wrongCount > 1 && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-[var(--warning-soft)] text-[var(--warning)]">
                        累计错 {m.wrongCount} 次
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleMastered(m)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                        m.mastered
                          ? 'border-[var(--accent-run)]/40 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                          : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {m.mastered ? (
                        <CheckCircle size={14} weight="fill" aria-hidden="true" />
                      ) : (
                        <Circle size={14} aria-hidden="true" />
                      )}
                      {m.mastered ? '已掌握' : '标为已掌握'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      aria-label="删除错题"
                      className="p-1.5 rounded-lg text-[var(--fg-subtle)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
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
                    <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                      <div className="font-semibold text-[var(--fg-muted)] mb-1">上次作答</div>
                      {q.type === 'c_code' ? (
                        <pre className="m-0 p-2 rounded bg-[var(--code-bg)] font-mono overflow-x-auto max-h-40">
                          {m.userAnswer || '// 未作答'}
                        </pre>
                      ) : (
                        <MathText content={m.userAnswer || '（未作答）'} />
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                      <div className="font-semibold text-[var(--fg-muted)] mb-1">评阅点评</div>
                      <p className="m-0 text-sm">{m.feedback || '无'}</p>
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
                      className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer shrink-0 transition-colors ${
                        isSaved
                          ? 'border-[var(--accent-run)]/40 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                          : isDirty
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]'
                            : 'border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {savingNoteId === m.id ? (
                        <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                      ) : isSaved ? (
                        <Check size={14} weight="bold" aria-hidden="true" />
                      ) : (
                        <FloppyDisk size={14} aria-hidden="true" />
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

                  {/* Collapsible Solution */}
                  <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedSol((p) => ({ ...p, [m.id]: !p[m.id] }))}
                      className="w-full px-3.5 py-2 bg-[var(--surface-subtle)] flex items-center justify-between text-xs font-semibold cursor-pointer hover:bg-[var(--surface-hover)]"
                    >
                      <span>查看标准解答与采分点</span>
                      {solOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
                    </button>
                    {solOpen && (
                      <div className="p-4 border-t border-[var(--border)]">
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
  );
};
