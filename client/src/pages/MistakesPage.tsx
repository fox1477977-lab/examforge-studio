import React, { useMemo, useState } from 'react';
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

export const MistakesPage: React.FC<MistakesPageProps> = ({
  mistakes,
  onRefresh,
  onStartVariantExam,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'math' | 'c'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unmastered' | 'mastered'>('unmastered');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedSol, setExpandedSol] = useState<Record<string, boolean>>({});
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const filtered = useMemo(() => {
    return mistakes.filter((m) => {
      if (subjectFilter !== 'all' && m.question?.subject !== subjectFilter) return false;
      if (statusFilter === 'unmastered' && m.mastered) return false;
      if (statusFilter === 'mastered' && !m.mastered) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hit =
          (m.question?.stem || '').toLowerCase().includes(q) ||
          m.examTitle.toLowerCase().includes(q) ||
          (m.errorCategory || '').toLowerCase().includes(q) ||
          (m.question?.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [mistakes, subjectFilter, statusFilter, query]);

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
    try {
      await api.updateMistake(m.id, { note: nextNote });
      onRefresh();
    } finally {
      setSavingNoteId(null);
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

  const exportUrl = (format: 'md' | 'json') => {
    const params = new URLSearchParams({ format });
    if (subjectFilter !== 'all') params.set('subject', subjectFilter);
    return `/api/mistakes/export?${params.toString()}`;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="ef-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold m-0">智能错题本与变式巩固</h1>
          <p className="text-xs sm:text-sm text-[var(--fg-muted)] mt-1 mb-0">
            交卷失分题自动归档；支持记录复盘笔记、导出 Markdown/JSON，以及勾选错题让 DeepSeek 一键命制同源变式重测卷。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={exportUrl('md')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--fg)] no-underline"
          >
            <DownloadSimple size={15} aria-hidden="true" />
            导出 Markdown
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
            placeholder="搜索错题题干、考点或错因..."
            className="ef-input w-full pl-8 pr-3 py-1.5 rounded-lg text-sm"
          />
        </div>
      </div>

      {/* Mistake List */}
      {filtered.length === 0 ? (
        <div className="ef-card rounded-2xl p-10 text-center text-sm text-[var(--fg-muted)]">
          当前筛选条件下暂无错题。去试卷库完成一次考试，失分题会自动收纳到这里。
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((m) => {
            const q = m.question;
            const checked = selectedIds.includes(m.id);
            const solOpen = Boolean(expandedSol[m.id]);
            const noteVal = notesDraft[m.id] ?? m.note ?? '';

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
                      placeholder="写一句个人复盘笔记（例如：绕x轴体积是平方差不是差的平方）..."
                      className="ef-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => saveNote(m)}
                      disabled={savingNoteId === m.id}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                    >
                      <FloppyDisk size={14} aria-hidden="true" />
                      {savingNoteId === m.id ? '保存中...' : '保存笔记'}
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
