import React, { useEffect, useState } from 'react';
import {
  X,
  Key,
  Cpu,
  CheckCircle,
  WarningCircle,
  SpinnerGap,
  PlugsConnected,
  Eye,
  EyeSlash,
  Image as ImageIcon,
  CloudArrowDown,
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
        msg: `连接成功！模型 ${res.model}，延迟 ${res.latencyMs}ms`,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI 阅卷接口与 C 编译环境设置"
        className="ef-card w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <Key size={20} className="text-[var(--primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold m-0">AI 阅卷接口与 C 编译环境设置</h2>
              <p className="text-xs text-[var(--fg-muted)] m-0">
                预留 DeepSeek OpenAI 兼容接口，密钥仅保存在你本机服务端
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* DeepSeek API Section */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold m-0">AI 阅卷与变式命题 API（OpenAI 兼容）</h3>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  config?.hasApiKey
                    ? 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                    : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                }`}
              >
                {config?.hasApiKey ? '已配置密钥' : '未配置密钥（离线模式）'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[var(--fg-muted)]">一键填入预设：</span>
              <button
                type="button"
                onClick={() => applyPreset('bailian')}
                className="px-2.5 py-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)] font-medium hover:opacity-90 cursor-pointer"
              >
                阿里云百炼
              </button>
              <button
                type="button"
                onClick={() => applyPreset('deepseek')}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--fg)] font-medium cursor-pointer"
              >
                DeepSeek 官方
              </button>
              <button
                type="button"
                onClick={() => applyPreset('ollama')}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--fg)] font-medium cursor-pointer"
              >
                本地 Ollama
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                DeepSeek API Key
              </label>
              <div className="relative flex items-center">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="ef-input w-full rounded-lg px-3 py-2 pr-10 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                  className="absolute right-2.5 p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[11px] text-[var(--fg-subtle)] mt-1">
                支持 DeepSeek 官方 Key，或任意兼容 OpenAI Chat Completions 协议的中转/本地服务。
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  API Base URL
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.deepseek.com"
                  className="ef-input w-full rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  默认阅卷模型
                </label>
                <input
                  type="text"
                  list="deepseek-models"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="deepseek-chat"
                  className="ef-input w-full rounded-lg px-3 py-2 text-sm font-mono"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useReasonerForMath}
                  onChange={(e) => setUseReasonerForMath(e.target.checked)}
                  className="accent-[var(--primary)] w-4 h-4 rounded"
                />
                数学解答/证明题优先使用推理模型（{reasonerModel || 'deepseek-reasoner'}）
              </label>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[var(--fg-muted)] shrink-0">推理模型名</label>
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
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-50"
              >
                {testing ? (
                  <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <PlugsConnected size={14} aria-hidden="true" />
                )}
                测试 API 连通性
              </button>
              {testStatus && (
                <span
                  className={`inline-flex items-center gap-1 text-xs ${
                    testStatus.ok ? 'text-[var(--accent-run)]' : 'text-[var(--danger)]'
                  }`}
                >
                  {testStatus.ok ? (
                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                  ) : (
                    <WarningCircle size={15} weight="fill" aria-hidden="true" />
                  )}
                  {testStatus.msg}
                </span>
              )}
            </div>
          </section>

          <hr className="border-[var(--border)]" />

          {/* C Compiler Environment */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Cpu size={17} className="text-[var(--accent-run)]" aria-hidden="true" />
              <h3 className="text-sm font-semibold m-0">本地 C 语言编译与沙箱运行环境</h3>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--fg)]">
                  {compiler?.name || '正在检测...'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[11px] ${
                    compiler?.available
                      ? 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                      : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {compiler?.available ? 'READY' : 'UNAVAILABLE'}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[var(--fg-muted)] break-all">
                {compiler?.version}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  C 语言标准
                </label>
                <select
                  value={cStd}
                  onChange={(e) => setCStd(e.target.value)}
                  className="ef-input w-full rounded-lg px-3 py-1.5 text-sm font-mono"
                >
                  <option value="c99">C99 (-std=c99，默认)</option>
                  <option value="c11">C11 (-std=c11)</option>
                  <option value="c17">C17 (-std=c17)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  单测试点超时限制 (ms)
                </label>
                <input
                  type="number"
                  min={500}
                  max={15000}
                  step={500}
                  value={cTimeoutMs}
                  onChange={(e) => setCTimeoutMs(Number(e.target.value))}
                  className="ef-input w-full rounded-lg px-3 py-1.5 text-sm font-mono"
                />
              </div>
            </div>
          </section>

          <hr className="border-[var(--border)]" />

          {/* GitHub Exam Bank Sync Source */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <CloudArrowDown size={17} className="text-[var(--primary)]" aria-hidden="true" />
              <h3 className="text-sm font-semibold m-0">GitHub 云端题库同步源</h3>
            </div>
            <p className="text-[11px] text-[var(--fg-muted)] m-0">
              在试卷库点击「一键同步最新题库」时，将自动从该公开仓库拉取 <code className="font-mono">data/exams/</code> 与 <code className="font-mono">data/assets/</code>，无需安装 Git，也不会覆盖你的 API Key、作答记录与错题本。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  仓库地址（owner/repo 或完整 URL）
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
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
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
          </section>

          <hr className="border-[var(--border)]" />

          {/* Optional Vision API */}
          <section className="space-y-2.5">
            <button
              type="button"
              onClick={() => setShowVision((v) => !v)}
              className="flex items-center gap-2 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              <ImageIcon size={15} aria-hidden="true" />
              可选：配置网页端直接识图还原接口（Vision API，留空也可由 Antigravity 发图还原）
              <span>{showVision ? '▲' : '▼'}</span>
            </button>

            {showVision && (
              <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] space-y-3">
                <p className="text-[11px] text-[var(--fg-muted)] m-0">
                  DeepSeek 官方文本模型暂不支持直接传图片。如果你希望在网页内直接上传试卷拍照并一键自动 OCR 还原，可在此填入支持 Vision 的 OpenAI 兼容端点（例如 Gemini OpenAI 兼容地址或 Qwen-VL）。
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

        <div className="px-6 py-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-subtle)]">
          <span className="text-xs text-[var(--fg-muted)]">{saveMsg}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer disabled:opacity-50"
            >
              {saving && <SpinnerGap size={15} className="animate-spin" aria-hidden="true" />}
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
