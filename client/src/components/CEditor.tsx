import React, { useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  Play,
  CheckCircle,
  XCircle,
  WarningCircle,
  ArrowCounterClockwise,
  TerminalWindow,
  Flask,
  Clock,
  LockSimple,
  SpinnerGap,
} from '@phosphor-icons/react';
import { api } from '../api';
import type { CJudgeResult, CRunResult, CTestCase } from '../types';

interface CEditorProps {
  examId: string;
  questionId: string;
  code: string;
  starterCode?: string;
  testCases: CTestCase[];
  hiddenTestCount?: number;
  dark: boolean;
  readOnly?: boolean;
  onChange?: (nextCode: string) => void;
}

export const CEditor: React.FC<CEditorProps> = ({
  examId,
  questionId,
  code,
  starterCode,
  testCases,
  hiddenTestCount = 0,
  dark,
  readOnly = false,
  onChange,
}) => {
  const [activeTab, setActiveTab] = useState<'custom' | 'samples'>(
    testCases.length > 0 ? 'samples' : 'custom'
  );
  const [customStdin, setCustomStdin] = useState<string>(testCases[0]?.input || '');
  const [running, setRunning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [runResult, setRunResult] = useState<CRunResult | null>(null);
  const [judgeResult, setJudgeResult] = useState<CJudgeResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleRunCustom = async () => {
    setRunning(true);
    setErrorMsg('');
    setActiveTab('custom');
    try {
      const res = await api.runC(code, customStdin);
      setRunResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '运行失败');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSamples = async () => {
    setTesting(true);
    setErrorMsg('');
    setActiveTab('samples');
    try {
      const res = await api.testC(examId, questionId, code);
      setJudgeResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '评测失败');
    } finally {
      setTesting(false);
    }
  };

  const handleReset = () => {
    if (!starterCode || !onChange) return;
    if (window.confirm('确定恢复到题目初始代码模板吗？当前代码修改将被覆盖。')) {
      onChange(starterCode);
    }
  };

  const statusPill = (status: string) => {
    if (status === 'AC' || status === 'OK') {
      return 'bg-[var(--accent-run-soft)] text-[var(--accent-run)] border-[var(--accent-run)]/30';
    }
    if (status === 'TLE') {
      return 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/30';
    }
    return 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/30';
  };

  return (
    <div className="rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--surface)]">
      {/* Hairline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border)]">
        <div className="flex items-center gap-2 text-xs font-mono text-[var(--fg-muted)]">
          <span className="inline-flex items-center gap-1.5 text-[var(--fg)] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-run)]" aria-hidden="true" />
            main.c
          </span>
          <span className="text-[var(--fg-subtle)]">·</span>
          <span className="text-[var(--fg-subtle)]">C99</span>
          {hiddenTestCount > 0 && (
            <>
              <span className="text-[var(--fg-subtle)]">·</span>
              <span className="inline-flex items-center gap-1 text-[var(--fg-subtle)]">
                <LockSimple size={12} aria-hidden="true" />
                含 {hiddenTestCount} 组隐藏测例
              </span>
            </>
          )}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            {starterCode && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                title="重置为初始代码模板"
              >
                <ArrowCounterClockwise size={13} aria-hidden="true" />
                重置
              </button>
            )}
            <button
              type="button"
              onClick={handleRunCustom}
              disabled={running || testing}
              className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {running ? (
                <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Play size={13} weight="fill" aria-hidden="true" />
              )}
              编译运行
            </button>
            {testCases.length > 0 && (
              <button
                type="button"
                onClick={handleRunSamples}
                disabled={running || testing}
                className="ef-btn-primary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {testing ? (
                  <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Flask size={13} weight="fill" aria-hidden="true" />
                )}
                运行样例 ({testCases.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* CodeMirror Editor */}
      <div className="border-b border-[var(--border)]">
        <CodeMirror
          value={code}
          height="320px"
          extensions={[cpp()]}
          theme={dark ? oneDark : 'light'}
          editable={!readOnly}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            foldGutter: true,
            autocompletion: true,
            bracketMatching: true,
            indentOnInput: true,
            tabSize: 4,
          }}
          onChange={(val) => onChange?.(val)}
        />
      </div>

      {/* Console / Test Output Panel */}
      {!readOnly && (
        <div className="bg-[var(--surface-subtle)]/70">
          <div className="flex items-center justify-between px-3.5 border-b border-[var(--border)]">
            <div className="flex items-center gap-4 -mb-px">
              <button
                type="button"
                onClick={() => setActiveTab('samples')}
                className={`inline-flex items-center gap-1.5 py-2 text-xs border-b-2 cursor-pointer transition-colors bg-transparent ${
                  activeTab === 'samples'
                    ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                    : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                }`}
              >
                <Flask size={13} aria-hidden="true" />
                <span>可见样例</span>
                <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">
                  {testCases.length}
                </span>
                {judgeResult && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums ${
                      judgeResult.allPassed
                        ? 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                        : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    }`}
                  >
                    {judgeResult.passedCount}/{judgeResult.totalCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('custom')}
                className={`inline-flex items-center gap-1.5 py-2 text-xs border-b-2 cursor-pointer transition-colors bg-transparent ${
                  activeTab === 'custom'
                    ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                    : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
                }`}
              >
                <TerminalWindow size={13} aria-hidden="true" />
                <span>调试终端</span>
              </button>
            </div>
            {(runResult || judgeResult) && (
              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--fg-subtle)]">
                <Clock size={12} aria-hidden="true" />
                编译{' '}
                {activeTab === 'custom'
                  ? (runResult?.compileTimeMs ?? 0)
                  : (judgeResult?.compileTimeMs ?? 0)}
                ms
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="m-3 p-3 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)]">
              {errorMsg}
            </div>
          )}

          {activeTab === 'custom' ? (
            <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1.5">
                  标准输入 (stdin)
                </label>
                <textarea
                  value={customStdin}
                  onChange={(e) => setCustomStdin(e.target.value)}
                  rows={5}
                  placeholder="在此输入测试数据..."
                  className="ef-input w-full rounded-lg p-2.5 text-xs font-mono resize-y"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[var(--fg-subtle)]">运行输出</span>
                  {runResult && (
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums font-medium ${statusPill(
                        runResult.status
                      )}`}
                    >
                      {runResult.status} · {runResult.runtimeMs}ms (exit {runResult.exitCode})
                    </span>
                  )}
                </div>
                <div className="min-h-[112px] max-h-[200px] overflow-auto rounded-lg p-2.5 bg-[var(--code-bg)] border border-[var(--border)] text-xs font-mono whitespace-pre-wrap">
                  {!runResult ? (
                    <span className="text-[var(--fg-subtle)]">
                      点击「编译运行」查看本地 C 编译器实时输出
                    </span>
                  ) : !runResult.compiled ? (
                    <span className="text-[var(--danger)]">{runResult.compileError}</span>
                  ) : (
                    <>
                      {runResult.compileWarnings && (
                        <div className="mb-2 pb-2 border-b border-[var(--border)] text-[var(--warning)]">
                          [编译警告]
                          {'\n'}
                          {runResult.compileWarnings}
                        </div>
                      )}
                      <div>{runResult.stdout || '(无标准输出)'}</div>
                      {runResult.stderr && (
                        <div className="mt-2 pt-2 border-t border-[var(--border)] text-[var(--danger)]">
                          [stderr]
                          {'\n'}
                          {runResult.stderr}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 space-y-2.5">
              {judgeResult && !judgeResult.compiled && (
                <div className="p-3 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs font-mono whitespace-pre-wrap text-[var(--danger)]">
                  <div className="font-semibold mb-1">编译错误 (CE)：</div>
                  {judgeResult.compileError}
                </div>
              )}

              {judgeResult?.compileWarnings && (
                <div className="p-2.5 rounded-lg bg-[var(--warning-soft)] border border-[var(--warning)]/25 text-xs font-mono whitespace-pre-wrap text-[var(--warning)]">
                  <div className="font-semibold mb-0.5">编译警告：</div>
                  {judgeResult.compileWarnings}
                </div>
              )}

              {testCases.length === 0 ? (
                <p className="text-xs text-[var(--fg-subtle)] m-0">
                  本题未配置公开样例，请使用调试终端测试。
                </p>
              ) : (
                <div className="space-y-2">
                  {testCases.map((tc) => {
                    const res = judgeResult?.results.find((r) => r.id === tc.id);
                    return (
                      <div
                        key={tc.id}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-medium text-[var(--fg)]">{tc.name}</span>
                          {res ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono tabular-nums font-medium text-[11px] ${statusPill(
                                res.status
                              )}`}
                            >
                              {res.status === 'AC' ? (
                                <CheckCircle size={12} weight="fill" aria-hidden="true" />
                              ) : res.status === 'TLE' ? (
                                <WarningCircle size={12} weight="fill" aria-hidden="true" />
                              ) : (
                                <XCircle size={12} weight="fill" aria-hidden="true" />
                              )}
                              {res.status} · {res.runtimeMs}ms
                            </span>
                          ) : (
                            <span className="text-[11px] text-[var(--fg-subtle)]">未运行</span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono">
                          <div>
                            <div className="text-[11px] text-[var(--fg-subtle)] mb-1">输入</div>
                            <pre className="p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] m-0 overflow-x-auto whitespace-pre-wrap">
                              {tc.input || '(空)'}
                            </pre>
                          </div>
                          <div>
                            <div className="text-[11px] text-[var(--fg-subtle)] mb-1">期望输出</div>
                            <pre className="p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] m-0 overflow-x-auto whitespace-pre-wrap">
                              {tc.expectedOutput}
                            </pre>
                          </div>
                          <div>
                            <div className="text-[11px] text-[var(--fg-subtle)] mb-1">你的输出</div>
                            <pre className="p-2 rounded bg-[var(--code-bg)] border border-[var(--border)] m-0 overflow-x-auto whitespace-pre-wrap">
                              {res
                                ? res.actualOutput || (res.stderr ? `[stderr] ${res.stderr}` : '(空)')
                                : '—'}
                            </pre>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
