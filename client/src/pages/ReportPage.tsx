import React, { useState } from 'react';
import {
  Sparkle,
  ArrowCounterClockwise,
  CheckCircle,
  XCircle,
  WarningCircle,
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

  const statusTag = (g: GradedQuestion) => {
    if (g.earnedPoints >= g.maxPoints) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-run-soft)] text-[var(--accent-run)]">
          <CheckCircle size={14} weight="fill" aria-hidden="true" />
          满分
        </span>
      );
    }
    if (g.earnedPoints > 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--warning-soft)] text-[var(--warning)]">
          <WarningCircle size={14} weight="fill" aria-hidden="true" />
          部分得分
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--danger-soft)] text-[var(--danger)]">
        <XCircle size={14} weight="fill" aria-hidden="true" />
        失分
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackLibrary}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <CaretLeft size={14} aria-hidden="true" />
          返回试卷库
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRetake(exam.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <ArrowCounterClockwise size={14} aria-hidden="true" />
            重新挑战本卷
          </button>
          <button
            type="button"
            onClick={onGoMistakes}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Notebook size={14} aria-hidden="true" />
            查看错题本 ({missedCount})
          </button>
          <button
            type="button"
            onClick={handleGenerateVariant}
            disabled={generatingVariant}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer disabled:opacity-50 transition-colors"
          >
            {generatingVariant ? (
              <SpinnerGap size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkle size={15} weight="fill" aria-hidden="true" />
            )}
            {generatingVariant ? 'DeepSeek 正在命制变式卷...' : '一键针对错题生成变式巩固卷'}
          </button>
        </div>
      </div>

      {/* Warnings / Feedback */}
      {attempt.aiWarnings && attempt.aiWarnings.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--warning-soft)] border border-[var(--warning)]/35 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs space-y-1 text-[var(--fg)]">
            <div className="font-semibold text-[var(--warning)]">
              部分主观题/代码题当前为本地降级评阅（尚未连通 DeepSeek API）
            </div>
            <div className="text-[var(--fg-muted)]">{attempt.aiWarnings[0]}</div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface)] border border-[var(--warning)]/40 text-[var(--warning)] hover:opacity-90 cursor-pointer"
          >
            <GearSix size={14} aria-hidden="true" />
            配置 DeepSeek Key 后重评
          </button>
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-xl bg-[var(--accent-run-soft)] border border-[var(--accent-run)]/30 text-xs text-[var(--accent-run)]">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="p-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 text-xs text-[var(--danger)]">
          {actionErr}
        </div>
      )}

      {/* Score + AI Diagnosis Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
        <div className="ef-card rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[var(--fg-muted)]">本次成绩单</div>
            <h1 className="text-base font-bold mt-1 mb-0 leading-snug">{exam.title}</h1>
          </div>

          <div className="py-2">
            <div className={`text-4xl font-bold font-mono tracking-tight ${scoreTone}`}>
              {attempt.earnedPoints}
              <span className="text-lg font-normal text-[var(--fg-subtle)]">
                {' '}
                / {attempt.totalPoints}
              </span>
            </div>
            <div className="mt-2 w-full h-2.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] overflow-hidden">
              <div
                className="h-full bg-[var(--primary)] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs pt-2 border-t border-[var(--border)]">
            <div className="p-2 rounded-lg bg-[var(--surface-subtle)]">
              <div className="text-[var(--fg-subtle)]">得分率</div>
              <div className="font-mono font-bold mt-0.5">{pct}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--surface-subtle)]">
              <div className="text-[var(--fg-subtle)]">满分题</div>
              <div className="font-mono font-bold text-[var(--accent-run)] mt-0.5">{fullCount}</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--surface-subtle)]">
              <div className="text-[var(--fg-subtle)]">失分题</div>
              <div className="font-mono font-bold text-[var(--danger)] mt-0.5">{missedCount}</div>
            </div>
          </div>
        </div>

        <div className="ef-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold m-0 flex items-center gap-2">
              <Sparkle size={18} weight="fill" className="text-[var(--primary)]" aria-hidden="true" />
              考后薄弱知识点诊断
            </h2>
            {attempt.summary?.generatedBy && (
              <span className="text-[11px] font-mono text-[var(--fg-subtle)]">
                {attempt.summary.generatedBy}
              </span>
            )}
          </div>

          {attempt.summary && (
            <>
              <p className="text-sm text-[var(--fg)] m-0 leading-relaxed">
                {attempt.summary.summary}
              </p>

              {attempt.summary.strengths.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-[var(--fg-muted)] font-medium">掌握稳固：</span>
                  {attempt.summary.strengths.map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 rounded-md bg-[var(--accent-run-soft)] text-[var(--accent-run)] font-medium"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}

              {attempt.summary.weakPoints.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {attempt.summary.weakPoints.map((w, idx) => (
                    <div
                      key={`${w.topic}-${idx}`}
                      className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--fg)]">{w.topic}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            w.severity === 'high'
                              ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              : w.severity === 'medium'
                                ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                : 'bg-[var(--primary-soft)] text-[var(--primary)]'
                          }`}
                        >
                          {w.severity === 'high' ? '重点攻克' : w.severity === 'medium' ? '需巩固' : '轻度失分'}
                        </span>
                      </div>
                      <div className="text-[var(--fg-muted)]">{w.reason}</div>
                      <div className="text-[var(--primary)]">{w.suggestion}</div>
                    </div>
                  ))}
                </div>
              )}

              {attempt.summary.nextStepAdvice && (
                <div className="p-3 rounded-xl bg-[var(--primary-soft)] text-xs text-[var(--primary)] font-medium">
                  下一步建议：{attempt.summary.nextStepAdvice}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: `全部题目 (${graded.length})` },
              { id: 'missed', label: `仅看失分题 (${missedCount})` },
              { id: 'full', label: `仅看满分题 (${fullCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--fg-subtle)]">
          所有失分题已自动归档至「错题本」
        </span>
      </div>

      {/* Per-Question Detailed Review */}
      <div className="space-y-4">
        {filteredQuestions.map((g) => {
          const fullQ = exam.questions.find((q) => q.id === g.questionId);
          if (!fullQ) return null;
          const solOpen = expandedSolutions[g.questionId] ?? g.earnedPoints < g.maxPoints;

          return (
            <article key={g.questionId} className="ef-card rounded-2xl overflow-hidden">
              {/* Header */}
              <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-sm">第 {g.number} 题</span>
                  {statusTag(g)}
                  <span className="font-mono text-sm font-bold">
                    {g.earnedPoints} / {g.maxPoints} 分
                  </span>
                  {g.errorCategory && g.errorCategory !== '无错误' && (
                    <span className="px-2 py-0.5 rounded-md text-xs bg-[var(--danger-soft)] text-[var(--danger)] font-medium">
                      错因：{g.errorCategory}
                    </span>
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-50"
                  >
                    {regradingId === g.questionId ? (
                      <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowsClockwise size={13} aria-hidden="true" />
                    )}
                    DeepSeek 重新批改
                  </button>
                )}
              </div>

              <div className="p-5 space-y-4">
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

                {/* Choice Options for Single/Multi Choice Review */}
                {(fullQ.type === 'single_choice' || fullQ.type === 'multi_choice') &&
                  fullQ.options &&
                  fullQ.options.length > 0 && (
                    <ChoiceOptionsReview
                      options={fullQ.options}
                      correctAnswer={fullQ.answer}
                      userAnswer={g.userAnswer}
                    />
                  )}

                {/* User Answer vs Standard Answer */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                    <div className="text-xs font-semibold text-[var(--fg-muted)] mb-1.5">你的作答</div>
                    {fullQ.type === 'c_code' ? (
                      <pre className="m-0 p-2.5 rounded-lg bg-[var(--code-bg)] border border-[var(--border)] text-xs font-mono overflow-x-auto max-h-60">
                        {g.userAnswer || '// 未作答'}
                      </pre>
                    ) : (
                      <MathText content={g.userAnswer || '（未作答）'} />
                    )}
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                    <div className="text-xs font-semibold text-[var(--fg-muted)] mb-1.5">
                      批改点评 &amp; 改进建议
                    </div>
                    <p className="text-sm m-0">{g.feedback}</p>
                    {g.improvementTips && (
                      <p className="text-xs text-[var(--primary)] mt-2 mb-0">
                        提分建议：{g.improvementTips}
                      </p>
                    )}
                    {fullQ.answer && fullQ.type !== 'c_code' && (
                      <div className="mt-2 pt-2 border-t border-[var(--border)] text-xs">
                        <span className="text-[var(--fg-subtle)]">参考答案：</span>
                        <span className="font-mono font-semibold text-[var(--accent-run)]">
                          {fullQ.answer}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rubric Point-by-Point Table */}
                {g.rubricBreakdown && g.rubricBreakdown.length > 0 && (
                  <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                    <div className="px-3.5 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-semibold flex items-center gap-1.5">
                      <ListChecks size={15} className="text-[var(--primary)]" aria-hidden="true" />
                      评分细则（Rubric）逐项采分明细
                    </div>
                    <div className="divide-y divide-[var(--border)] text-xs">
                      {g.rubricBreakdown.map((item) => (
                        <div
                          key={item.id}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="font-medium text-[var(--fg)]">{item.criterion}</div>
                            {item.comment && (
                              <div className="text-[var(--fg-muted)]">{item.comment}</div>
                            )}
                          </div>
                          <span
                            className={`font-mono font-bold shrink-0 px-2 py-0.5 rounded ${
                              item.earnedPoints >= item.maxPoints
                                ? 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                                : item.earnedPoints > 0
                                  ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                  : 'bg-[var(--danger-soft)] text-[var(--danger)]'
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
                    <div className="px-3.5 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-semibold flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <TerminalWindow size={15} className="text-[var(--accent-run)]" aria-hidden="true" />
                        C99 本地编译与全量测试点评测（含隐藏边界测例）
                      </span>
                      <span className="font-mono">
                        通过 {g.cJudgeResult.passedCount} / {g.cJudgeResult.totalCount}
                      </span>
                    </div>
                    {!g.cJudgeResult.compiled ? (
                      <pre className="m-0 p-3 text-xs font-mono text-[var(--danger)] bg-[var(--danger-soft)] whitespace-pre-wrap">
                        {g.cJudgeResult.compileError}
                      </pre>
                    ) : (
                      <div className="divide-y divide-[var(--border)] text-xs">
                        {g.cJudgeResult.results.map((r) => (
                          <div key={r.id} className="p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium">
                                {r.name}
                                {r.hidden && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)] text-[10px] text-[var(--fg-muted)]">
                                    隐藏测例
                                  </span>
                                )}
                              </span>
                              <span
                                className={`font-mono font-bold px-2 py-0.5 rounded ${
                                  r.status === 'AC'
                                    ? 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                                    : 'bg-[var(--danger-soft)] text-[var(--danger)]'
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

                {/* Collapsible Detailed Solution */}
                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSol(g.questionId)}
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] flex items-center justify-between text-xs font-semibold cursor-pointer hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <span>标准解答与深度解析</span>
                    {solOpen ? <CaretUp size={15} /> : <CaretDown size={15} />}
                  </button>
                  {solOpen && (
                    <div className="p-4 border-t border-[var(--border)]">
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
  );
};
