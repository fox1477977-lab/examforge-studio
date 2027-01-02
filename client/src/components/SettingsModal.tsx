import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle,
  WarningCircle,
  SpinnerGap,
  PlugsConnected,
  Eye,
  EyeSlash,
  CaretDown,
  CaretUp,
} from '@phosphor-icons/react';
import { api } from '../api';
import type { CompilerInfo, PublicConfig } from '../types';

interface SettingsModalProps {
  open: boolean;
  config: PublicConfig | null;
  compiler: CompilerInfo | null;
  onClose: () => void;
  onSaved: (cfg: PublicConfig) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  compiler,
  onClose,
  onSaved,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com');
  const [model, setModel] = useState('deepseek-chat');
  const [reasonerModel, setReasonerModel] = useState('deepseek-reasoner');
  const [useReasonerForMath, setUseReasonerForMath] = useState(false);
  const [temperature, setTemperature] = useState(0.2);
  const [cTimeoutMs, setCTimeoutMs] = useState(3000);
  const [cStd, setCStd] = useState('c99');
  const [syncRepo, setSyncRepo] = useState('fox1477977-lab/examforge-studio');
  const [syncBranch, setSyncBranch] = useState('main');

  // Optional vision endpoint
  const [showVision, setShowVision] = useState(false);
  const [visionApiKey, setVisionApiKey] = useState('');
  const [visionBaseUrl, setVisionBaseUrl] = useState('');
  const [visionModel, setVisionModel] = useState('');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    if (open && config) {
      setApiKey(config.hasApiKey ? config.apiKeyMasked : '');
      setBaseUrl(config.baseUrl || 'https://api.deepseek.com');
      setModel(config.model || 'deepseek-chat');
      setReasonerModel(config.reasonerModel || 'deepseek-reasoner');
      setUseReasonerForMath(Boolean(config.useReasonerForMath));
      setTemperature(config.temperature ?? 0.2);
      setCTimeoutMs(config.cTimeoutMs || 3000);
      setCStd(config.cStd || 'c99');
      setSyncRepo(config.syncRepo || 'fox1477977-lab/examforge-studio');
      setSyncBranch(config.syncBranch || 'main');
      setVisionApiKey(config.hasVisionApiKey ? config.visionApiKeyMasked : '');
      setVisionBaseUrl(config.visionBaseUrl || '');
      setVisionModel(config.visionModel || '');
      setTestStatus(null);
      setSaveMsg('');
    }
  }, [open, config]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg('');
    try {
      const patch: Record<string, unknown> = {
        provider: 'deepseek',
        baseUrl,
        model,
        reasonerModel,
        useReasonerForMath,
        temperature: Number(temperature),
        cTimeoutMs: Number(cTimeoutMs),
        cStd,
        syncRepo,
        syncBranch,
        visionBaseUrl,
        visionModel,
      };
      if (!apiKey.trim()) {
        patch.clearApiKey = true;
      } else if (!apiKey.includes('****')) {
        patch.apiKey = apiKey.trim();
      }
      if (!visionApiKey.trim()) {
        patch.clearVisionApiKey = true;
      } else if (!visionApiKey.includes('****')) {
        patch.visionApiKey = visionApiKey.trim();
      }

      const res = await api.updateConfig(patch);
      onSaved(res.config);
      setSaveMsg('配置已保存到本地 data/config.json');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const res = await api.testAi({
        apiKey: apiKey.includes('****') ? undefined : apiKey.trim(),
        baseUrl,
        model,
      });
      setTestStatus({
        ok: true,
        msg: `连接成功 · ${res.model} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setTestStatus({
        ok: false,
        msg: err instanceof Error ? err.message : '连接失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (preset: 'deepseek' | 'bailian' | 'ollama') => {
    setTestStatus(null);
    if (preset === 'deepseek') {
      setBaseUrl('https://api.deepseek.com');
      setModel('deepseek-chat');
      setReasonerModel('deepseek-reasoner');
    } else if (preset === 'bailian') {
      setBaseUrl('https://dashscope.aliyuncs.com/compatible-mode/v1');
      setModel('deepseek-v3');
      setReasonerModel('deepseek-r1');
    } else if (preset === 'ollama') {
      setBaseUrl('http://localhost:11434/v1');
      setModel('deepseek-r1:8b');
      setReasonerModel('deepseek-r1:8b');
      if (!apiKey.trim()) setApiKey('ollama');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="设置"
        className="ef-card w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div>
            <h2 className="font-editorial text-lg font-semibold m-0 text-[var(--fg)]">设置</h2>
            <p className="text-xs text-[var(--fg-muted)] m-0 mt-0.5">
              AI 阅卷接口、本地 C99 编译环境与云端题库同步源（密钥仅存本机）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Preference Groups */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Group 1: AI Grading API */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-subtle)] m-0">
                AI 阅卷与变式命题接口
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    config?.hasApiKey ? 'bg-[var(--accent-run)]' : 'bg-[var(--warning)]'
                  }`}
                  aria-hidden="true"
                />
                {config?.hasApiKey ? '已配置密钥' : '未配置密钥（离线模式）'}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--fg-subtle)] mr-1">快捷预设</span>
                <button
                  type="button"
                  onClick={() => applyPreset('bailian')}
                  className="ef-btn-ghost px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                >
                  阿里云百炼
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('deepseek')}
                  className="ef-btn-ghost px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                >
                  DeepSeek 官方
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('ollama')}
                  className="ef-btn-ghost px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                >
                  本地 Ollama
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                  API Key
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                    className="ef-input w-full rounded-lg px-3 py-2 pr-10 text-xs sm:text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                    className="absolute right-2.5 p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer bg-transparent border-0"
                  >
                    {showKey ? <EyeSlash size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--fg-subtle)] mt-1 mb-0">
                  支持 DeepSeek 官方 Key 或任意兼容 OpenAI Chat Completions 协议的服务。
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    API Base URL
                  </label>
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://api.deepseek.com"
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    默认阅卷模型
                  </label>
                  <input
                    type="text"
                    list="deepseek-models"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="deepseek-chat"
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono"
                  />
                  <datalist id="deepseek-models">
                    <option value="deepseek-v3" />
                    <option value="deepseek-r1" />
                    <option value="qwen-plus" />
                    <option value="qwen-max" />
                    <option value="deepseek-chat" />
                    <option value="deepseek-reasoner" />
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1 border-t border-[var(--border)]">
                <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useReasonerForMath}
                    onChange={(e) => setUseReasonerForMath(e.target.checked)}
                    className="accent-[var(--fg)] w-3.5 h-3.5 rounded"
                  />
                  数学解答题优先使用推理模型
                </label>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-[var(--fg-subtle)] shrink-0">推理模型名</label>
                  <input
                    type="text"
                    value={reasonerModel}
                    onChange={(e) => setReasonerModel(e.target.value)}
                    className="ef-input w-full rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {testing ? (
                    <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <PlugsConnected size={13} aria-hidden="true" />
                  )}
                  测试连通性
                </button>
                {testStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs ${
                      testStatus.ok ? 'text-[var(--accent-run)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {testStatus.ok ? (
                      <CheckCircle size={14} weight="fill" aria-hidden="true" />
                    ) : (
                      <WarningCircle size={14} weight="fill" aria-hidden="true" />
                    )}
                    {testStatus.msg}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Group 2: Local C Compiler */}
          <section className="space-y-3">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-subtle)] m-0">
              本地 C 语言编译与沙箱环境
            </h3>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)] text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="font-medium text-[var(--fg)]">
                    {compiler?.name || '正在检测...'}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--fg-subtle)] break-all">
                    {compiler?.version || '—'}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] shrink-0 text-[var(--fg-muted)]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      compiler?.available ? 'bg-[var(--accent-run)]' : 'bg-[var(--danger)]'
                    }`}
                    aria-hidden="true"
                  />
                  {compiler?.available ? 'READY' : 'UNAVAILABLE'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    C 语言标准
                  </label>
                  <select
                    value={cStd}
                    onChange={(e) => setCStd(e.target.value)}
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono"
                  >
                    <option value="c99">C99 (-std=c99，默认)</option>
                    <option value="c11">C11 (-std=c11)</option>
                    <option value="c17">C17 (-std=c17)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    单测试点超时限制 (ms)
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={15000}
                    step={500}
                    value={cTimeoutMs}
                    onChange={(e) => setCTimeoutMs(Number(e.target.value))}
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs sm:text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Group 3: GitHub Exam Bank Sync */}
          <section className="space-y-3">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-subtle)] m-0">
              GitHub 云端题库同步源
            </h3>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 p-4 space-y-3">
              <p className="text-[11px] text-[var(--fg-muted)] m-0 leading-relaxed">
                同步题库时将从该公开仓库拉取 <code className="font-mono">data/exams/</code> 与{' '}
                <code className="font-mono">data/assets/</code>，自动保护本机 API Key、作答记录与错题本。
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    仓库地址（owner/repo）
                  </label>
                  <input
                    type="text"
                    value={syncRepo}
                    onChange={(e) => setSyncRepo(e.target.value)}
                    placeholder="fox1477977-lab/examforge-studio"
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                    分支名
                  </label>
                  <input
                    type="text"
                    value={syncBranch}
                    onChange={(e) => setSyncBranch(e.target.value)}
                    placeholder="main"
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Group 4: Optional Vision API */}
          <section className="pt-1 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => setShowVision((v) => !v)}
              className="w-full py-2 flex items-center justify-between text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer bg-transparent border-0 transition-colors"
            >
              <span>可选：网页端识图还原接口（Vision API）</span>
              {showVision ? <CaretUp size={13} /> : <CaretDown size={13} />}
            </button>

            {showVision && (
              <div className="mt-2 p-4 rounded-xl bg-[var(--surface-subtle)]/55 border border-[var(--border)] space-y-3">
                <p className="text-[11px] text-[var(--fg-muted)] m-0 leading-relaxed">
                  如需在网页端直接上传试卷照片并一键 OCR 还原，可填入支持 Vision 的 OpenAI 兼容端点（如 Gemini 或 Qwen-VL）。
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={visionApiKey}
                    onChange={(e) => setVisionApiKey(e.target.value)}
                    placeholder="Vision API Key"
                    className="ef-input rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={visionBaseUrl}
                    onChange={(e) => setVisionBaseUrl(e.target.value)}
                    placeholder="Vision Base URL"
                    className="ef-input rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={visionModel}
                    onChange={(e) => setVisionModel(e.target.value)}
                    placeholder="如 gemini-2.5-flash"
                    className="ef-input rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-subtle)]/70">
          <span className="text-xs text-[var(--fg-muted)]">{saveMsg}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="ef-btn-ghost px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {saving && <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />}
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
