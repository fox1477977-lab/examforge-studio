import React, { useState } from 'react';
import {
  Sparkle,
  ArrowCounterClockwise,
  Notebook,
  SpinnerGap,
  GearSix,
  CaretDown,
  CaretUp,
  ArrowsClockwise,
  ListChecks,
  TerminalWindow,
  CaretLeft,
} from '@phosphor-icons/react';
import { api } from '../api';
import { ChoiceOptionsReview } from '../components/ChoiceOptionsReview';
import { MathText } from '../components/MathText';
import type { Attempt, Exam, GradedQuestion } from '../types';

interface ReportPageProps {
  attempt: Attempt;
  exam: Exam;
  onBackLibrary: () => void;
  onGoMistakes: () => void;
  onRetake: (examId: string) => void;
  onOpenSettings: () => void;
  onStartVariantExam: (examId: string) => void;
  onAttemptUpdated: (next: Attempt) => void;
}

export const ReportPage: React.FC<ReportPageProps> = ({
  attempt,
  exam,
  onBackLibrary,
  onGoMistakes,
  onRetake,
  onOpenSettings,
  onStartVariantExam,
  onAttemptUpdated,
}) => {
  const [filter, setFilter] = useState<'all' | 'missed' | 'full'>('all');
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const [regradingId, setRegradingId] = useState<string | null>(null);
  const [generatingVariant, setGeneratingVariant] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const pct =
    attempt.totalPoints > 0 ? Math.round((attempt.earnedPoints / attempt.totalPoints) * 100) : 0;
  const graded = attempt.gradedQuestions || [];
  const missedCount = graded.filter((g) => g.earnedPoints < g.maxPoints).length;
  const fullCount = graded.length - missedCount;

  const filteredQuestions = graded.filter((g) => {
    if (filter === 'missed') return g.earnedPoints < g.maxPoints;
    if (filter === 'full') return g.earnedPoints >= g.maxPoints;
    return true;
  });

  const handleRegrade = async (qId: string) => {
    setRegradingId(qId);
    setActionErr('');
    setActionMsg('');
    try {
      const res = await api.regradeQuestion(attempt.id, qId);
      onAttemptUpdated(res.attempt);
      setActionMsg('已使用 DeepSeek 重新按采分点完成批改！');
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'AI 重新批改失败');
    } finally {
      setRegradingId(null);
    }
  };

  const handleGenerateVariant = async () => {
    setGeneratingVariant(true);
    setActionErr('');
    setActionMsg('');
    try {
      const res = await api.generateVariants({
        attemptId: attempt.id,
        title: `【变式巩固】${exam.title.replace(/（示例）|【变式巩固】/g, '')}`,
      });
      onStartVariantExam(res.exam.id);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : '生成变式卷失败');
    } finally {
      setGeneratingVariant(false);
    }
  };

  const toggleSol = (qId: string) => {
    setExpandedSolutions((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const scoreTone =
    pct >= 85
      ? 'text-[var(--accent-run)]'
      : pct >= 60
        ? 'text-[var(--warning)]'
        : 'text-[var(--danger)]';

  const statusMeta = (g: GradedQuestion) => {
    if (g.earnedPoints >= g.maxPoints) {
      return { label: '满分', dot: 'bg-[var(--accent-run)]', text: 'text-[var(--accent-run)]' };
    }
    if (g.earnedPoints > 0) {
      return { label: '部分得分', dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]' };
    }
    return { label: '失分', dot: 'bg-[var(--danger)]', text: 'text-[var(--danger)]' };
  };

  return (
    <div className="ef-paper-grid">
      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-14 space-y-8 ef-enter">
        {/* Masthead Line + Back Navigation */}
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <button
              type="button"
              onClick={onBackLibrary}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer bg-transparent border-0 p-0 transition-colors"
            >
              <CaretLeft size={13} aria-hidden="true" />
              返回试卷库
            </button>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--fg-subtle)]">
                EXAMINATION REPORT · RUBRIC REVIEW
              </span>
              <span className="w-2 h-2 rounded-full bg-[var(--seal-dot)]" aria-hidden="true" />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <h1 className="font-editorial text-2xl sm:text-[32px] font-medium leading-[1.18] m-0 text-[var(--fg)]">
                {exam.title}
              </h1>
              <p className="text-[13px] text-[var(--fg-muted)] m-0 font-mono tabular-nums">
                {attempt.submittedAt
                  ? `交卷于 ${new Date(attempt.submittedAt).toLocaleString('zh-CN')}`
                  : '成绩单与逐题采分点复盘'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onRetake(exam.id)}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer"
              >
                <ArrowCounterClockwise size={14} aria-hidden="true" />
                重新挑战
              </button>
              <button
                type="button"
                onClick={onGoMistakes}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer"
              >
                <Notebook size={14} aria-hidden="true" />
                错题本 ({missedCount})
              </button>
              <button
                type="button"
                onClick={handleGenerateVariant}
                disabled={generatingVariant}
                className="ef-btn-orbit inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer disabled:opacity-45"
              >
                {generatingVariant ? (
                  <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkle size={14} weight="fill" aria-hidden="true" />
                )}
                {generatingVariant ? '正在命制变式卷...' : '生成变式巩固卷'}
              </button>
            </div>
          </div>
        </div>

        {/* Hairline Score Overview Strip */}
        <section
          aria-label="本次成绩概览"
          className="border-y border-[var(--border)] py-5 space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4">
            <div className="pr-4">
              <div className="text-[11px] text-[var(--fg-subtle)]">总分</div>
              <div
                className={`font-editorial tabular-nums text-[30px] sm:text-[36px] font-medium leading-tight mt-1 ${scoreTone}`}
              >
                {attempt.earnedPoints}
                <span className="text-base font-normal text-[var(--fg-subtle)]">
                  {' '}
                  / {attempt.totalPoints}
                </span>
              </div>
            </div>
            <div className="pl-4 sm:pl-6 border-l border-[var(--border)]">
              <div className="text-[11px] text-[var(--fg-subtle)]">得分率</div>
              <div className="font-editorial tabular-nums text-[30px] sm:text-[36px] font-medium leading-tight mt-1 text-[var(--fg)]">
                {pct}%
              </div>
            </div>
            <div className="pt-4 sm:pt-0 sm:pl-6 sm:border-l border-[var(--border)]">
              <div className="text-[11px] text-[var(--fg-subtle)]">满分题</div>
              <div className="font-editorial tabular-nums text-[30px] sm:text-[36px] font-medium leading-tight mt-1 text-[var(--accent-run)]">
                {fullCount}
              </div>
            </div>
            <div className="pt-4 pl-4 sm:pt-0 sm:pl-6 border-l border-[var(--border)]">
              <div className="text-[11px] text-[var(--fg-subtle)]">失分题</div>
              <div className="font-editorial tabular-nums text-[30px] sm:text-[36px] font-medium leading-tight mt-1 text-[var(--danger)]">
                {missedCount}
              </div>
            </div>
          </div>

          <div className="w-full h-[3px] rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--fg)] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </section>

        {/* Warnings / Feedback */}
        {attempt.aiWarnings && attempt.aiWarnings.length > 0 && (
          <div className="px-4 py-3.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs space-y-1 text-[var(--fg)]">
              <div className="font-medium text-[var(--warning)]">
                部分主观题或代码题当前为本地降级评阅（尚未连通 DeepSeek API）
              </div>
              <div className="text-[var(--fg-muted)]">{attempt.aiWarnings[0]}</div>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
            >
              <GearSix size={13} aria-hidden="true" />
              配置 Key 后重评
            </button>
          </div>
        )}

        {actionMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--accent-run-soft)] border border-[var(--accent-run)]/25 text-xs text-[var(--accent-run)]">
            {actionMsg}
          </div>
        )}
        {actionErr && (
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)]">
            {actionErr}
          </div>
        )}

        {/* Restrained Knowledge Diagnosis */}
        {attempt.summary && (
          <section className="ef-card rounded-2xl p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <h2 className="font-editorial text-lg font-medium m-0 text-[var(--fg)]">
                考后知识点诊断
              </h2>
              {attempt.summary.generatedBy && (
                <span className="text-[11px] font-mono text-[var(--fg-subtle)]">
                  {attempt.summary.generatedBy}
                </span>
              )}
            </div>

            <p className="text-sm text-[var(--fg)] m-0 leading-relaxed">
              {attempt.summary.summary}
            </p>

            {attempt.summary.strengths.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-run)] shrink-0" aria-hidden="true" />
                <span className="text-[var(--fg-subtle)]">掌握稳固：</span>
                <span className="text-[var(--fg)] font-medium">
                  {attempt.summary.strengths.join('  ·  ')}
                </span>
              </div>
            )}

            {attempt.summary.weakPoints.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {attempt.summary.weakPoints.map((w, idx) => (
                  <div
                    key={`${w.topic}-${idx}`}
                    className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--fg)]">{w.topic}</span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            w.severity === 'high'
                              ? 'bg-[var(--danger)]'
                              : w.severity === 'medium'
                                ? 'bg-[var(--warning)]'
                                : 'bg-[var(--primary)]'
                          }`}
                          aria-hidden="true"
                        />
                        {w.severity === 'high'
                          ? '重点攻克'
                          : w.severity === 'medium'
                            ? '需巩固'
                            : '轻度失分'}
                      </span>
                    </div>
                    <div className="text-[var(--fg-muted)] leading-relaxed">{w.reason}</div>
                    <div className="text-[var(--fg)] pt-0.5">{w.suggestion}</div>
                  </div>
                ))}
              </div>
            )}

            {attempt.summary.nextStepAdvice && (
              <div className="pt-3 border-t border-[var(--border)] text-xs text-[var(--fg-muted)]">
                <span className="font-medium text-[var(--fg)]">下一步建议：</span>
                {attempt.summary.nextStepAdvice}
              </div>
            )}
          </section>
        )}

        {/* Underline Filter Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--border)]">
          <div
            className="flex items-center gap-6 flex-wrap -mb-px"
            role="tablist"
            aria-label="题目筛选"
          >
            {(
              [
                { id: 'all', label: '全部题目', count: graded.length },
                { id: 'missed', label: '仅看失分题', count: missedCount },
                { id: 'full', label: '仅看满分题', count: fullCount },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`inline-flex items-baseline gap-1.5 pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                    active
                      ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                      : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-[var(--fg-subtle)] pb-2.5">
            失分题已自动归档至「错题本」
          </span>
        </div>

        {/* Per-Question Detailed Review */}
        <div className="space-y-4">
          {filteredQuestions.map((g) => {
            const fullQ = exam.questions.find((q) => q.id === g.questionId);
            if (!fullQ) return null;
            const solOpen = expandedSolutions[g.questionId] ?? g.earnedPoints < g.maxPoints;
            const st = statusMeta(g);

            return (
              <article key={g.questionId} className="ef-card rounded-2xl overflow-hidden">
                {/* Hairline Card Header */}
                <div className="px-5 py-3.5 bg-[var(--surface-subtle)]/70 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="font-editorial tabular-nums text-base font-semibold text-[var(--fg)]">
                      第 {g.number} 题
                    </span>
                    <span className={`inline-flex items-center gap-1.5 font-medium ${st.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                      {st.label}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--fg)]">
                      {g.earnedPoints} / {g.maxPoints} 分
                    </span>
                    {g.errorCategory && g.errorCategory !== '无错误' && (
                      <>
                        <span className="text-[var(--fg-subtle)]">·</span>
                        <span className="text-[var(--danger)]">{g.errorCategory}</span>
                      </>
                    )}
                    <span className="text-[11px] font-mono text-[var(--fg-subtle)]">
                      {g.aiModel ? `DeepSeek (${g.aiModel})` : g.gradedBy}
                    </span>
                  </div>

                  {(fullQ.type === 'math_subjective' ||
                    fullQ.type === 'c_code' ||
                    fullQ.type === 'fill_blank') && (
                    <button
                      type="button"
                      onClick={() => handleRegrade(g.questionId)}
                      disabled={regradingId === g.questionId}
                      className="ef-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      {regradingId === g.questionId ? (
                        <SpinnerGap size={12} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowsClockwise size={12} aria-hidden="true" />
                      )}
                      AI 重新批改
                    </button>
                  )}
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  {/* Question Stem */}
                  <MathText content={fullQ.stem} />

                  {fullQ.images && fullQ.images.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {fullQ.images.map((img, i) => (
                        <img
                          key={i}
                          src={img.url}
                          alt={img.caption || '题目配图'}
                          className="max-h-48 rounded-lg border border-[var(--border)] bg-white p-1.5"
                        />
                      ))}
                    </div>
                  )}

                  {/* Choice Options Review */}
                  {(fullQ.type === 'single_choice' || fullQ.type === 'multi_choice') &&
                    fullQ.options &&
                    fullQ.options.length > 0 && (
                      <ChoiceOptionsReview
                        options={fullQ.options}
                        correctAnswer={fullQ.answer}
                        userAnswer={g.userAnswer}
                      />
                    )}

                  {/* User Answer vs Feedback */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                      <div className="text-[11px] font-medium text-[var(--fg-subtle)] mb-1.5">
                        你的作答
                      </div>
                      {fullQ.type === 'c_code' ? (
                        <pre className="m-0 p-2.5 rounded-lg bg-[var(--code-bg)] border border-[var(--border)] text-xs font-mono overflow-x-auto max-h-60">
                          {g.userAnswer || '// 未作答'}
                        </pre>
                      ) : (
                        <MathText content={g.userAnswer || '（未作答）'} />
                      )}
                    </div>
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                      <div className="text-[11px] font-medium text-[var(--fg-subtle)] mb-1.5">
                        批改点评 &amp; 改进建议
                      </div>
                      <p className="text-sm text-[var(--fg)] m-0 leading-relaxed">{g.feedback}</p>
                      {g.improvementTips && (
                        <p className="text-xs text-[var(--fg-muted)] mt-2 mb-0 leading-relaxed">
                          提分建议：{g.improvementTips}
                        </p>
                      )}
                      {fullQ.answer && fullQ.type !== 'c_code' && (
                        <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] text-xs">
                          <span className="text-[var(--fg-subtle)]">参考答案：</span>
                          <span className="font-mono font-semibold text-[var(--accent-run)]">
                            {fullQ.answer}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rubric Point-by-Point Hairline Table */}
                  {g.rubricBreakdown && g.rubricBreakdown.length > 0 && (
                    <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                      <div className="px-4 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5">
                        <ListChecks size={14} className="text-[var(--fg-muted)]" aria-hidden="true" />
                        评分细则（Rubric）采分明细
                      </div>
                      <div className="divide-y divide-[var(--border)] text-xs">
                        {g.rubricBreakdown.map((item) => (
                          <div
                            key={item.id}
                            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="font-medium text-[var(--fg)]">{item.criterion}</div>
                              {item.comment && (
                                <div className="text-[var(--fg-muted)]">{item.comment}</div>
                              )}
                            </div>
                            <span
                              className={`font-mono tabular-nums font-semibold shrink-0 ${
                                item.earnedPoints >= item.maxPoints
                                  ? 'text-[var(--accent-run)]'
                                  : item.earnedPoints > 0
                                    ? 'text-[var(--warning)]'
                                    : 'text-[var(--danger)]'
                              }`}
                            >
                              {item.earnedPoints} / {item.maxPoints} 分
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* C Compiler Full Test Case Report */}
                  {g.cJudgeResult && (
                    <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                      <div className="px-4 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-medium flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[var(--fg)]">
                          <TerminalWindow
                            size={14}
                            className="text-[var(--accent-run)]"
                            aria-hidden="true"
                          />
                          C99 本地编译与全量测试点（含隐藏测例）
                        </span>
                        <span className="font-mono tabular-nums text-[var(--fg-muted)]">
                          通过 {g.cJudgeResult.passedCount} / {g.cJudgeResult.totalCount}
                        </span>
                      </div>
                      {!g.cJudgeResult.compiled ? (
                        <pre className="m-0 p-3.5 text-xs font-mono text-[var(--danger)] bg-[var(--danger-soft)] whitespace-pre-wrap">
                          {g.cJudgeResult.compileError}
                        </pre>
                      ) : (
                        <div className="divide-y divide-[var(--border)] text-xs">
                          {g.cJudgeResult.results.map((r) => (
                            <div key={r.id} className="p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-[var(--fg)]">
                                  {r.name}
                                  {r.hidden && (
                                    <span className="ml-2 text-[11px] text-[var(--fg-subtle)]">
                                      (隐藏测例)
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`font-mono tabular-nums font-semibold ${
                                    r.status === 'AC'
                                      ? 'text-[var(--accent-run)]'
                                      : 'text-[var(--danger)]'
                                  }`}
                                >
                                  {r.status} · {r.runtimeMs}ms
                                </span>
                              </div>
                              {r.status !== 'AC' && (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px]">
                                  <pre className="m-0 p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] overflow-x-auto">
                                    输入：{r.input || '(空)'}
                                  </pre>
                                  <pre className="m-0 p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] overflow-x-auto">
                                    期望：{r.expectedOutput}
                                  </pre>
                                  <pre className="m-0 p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] overflow-x-auto">
                                    实际：{r.actualOutput || r.stderr || '(空)'}
                                  </pre>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Collapsible Standard Solution */}
                  <div className="pt-1 border-t border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => toggleSol(g.questionId)}
                      className="w-full py-2 flex items-center justify-between text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer bg-transparent border-0 transition-colors"
                    >
                      <span>标准解答与深度解析</span>
                      {solOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
                    </button>
                    {solOpen && (
                      <div className="pt-3 pb-1">
                        <MathText content={g.detailedSolution || fullQ.solution || '暂无解析'} />
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
