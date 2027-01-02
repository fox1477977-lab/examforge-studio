import React, { useEffect, useState } from 'react';
import {
  UploadSimple,
  Copy,
  Check,
  Crop,
  Plus,
  Trash,
  Sparkle,
  FloppyDisk,
  Play,
  SpinnerGap,
  Code,
} from '@phosphor-icons/react';
import { api } from '../api';
import { ImageCropperModal } from '../components/ImageCropperModal';
import { MathText } from '../components/MathText';
import type { Exam, Question, QuestionType } from '../types';

interface RestorePageProps {
  onExamSaved: (examId: string, startImmediately: boolean) => void;
}

const EMPTY_QUESTION = (num: number): Question => ({
  id: `q-${Date.now()}-${num}`,
  number: num,
  section: '一、解答题',
  type: 'math_subjective',
  subject: 'math',
  points: 10,
  difficulty: 'medium',
  tags: ['原题还原'],
  stem: '',
  images: [],
  options: [
    { key: 'A', text: '' },
    { key: 'B', text: '' },
    { key: 'C', text: '' },
    { key: 'D', text: '' },
  ],
  starterCode: '#include <stdio.h>\n\nint main(void) {\n    \n    return 0;\n}\n',
  referenceCode: '',
  testCases: [{ id: 'tc1', name: '样例 1', input: '', expectedOutput: '', hidden: false }],
  answer: '',
  rubric: [{ id: 'r1', criterion: '解题步骤规范且最终答案正确', points: 10 }],
  solution: '',
});

export const RestorePage: React.FC<RestorePageProps> = ({ onExamSaved }) => {
  const [mode, setMode] = useState<'visual' | 'json'>('visual');
  const [uploadedPhotos, setUploadedPhotos] = useState<{ name: string; dataUrl: string }[]>([]);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);

  const [title, setTitle] = useState('原题还原模拟卷');
  const [subtitle, setSubtitle] = useState('根据上传试卷图片严格原题还原');
  const [subject, setSubject] = useState<'math' | 'c' | 'mixed'>('math');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [questions, setQuestions] = useState<Question[]>([EMPTY_QUESTION(1)]);

  const [jsonText, setJsonText] = useState('');
  const [promptText, setPromptText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [cropTargetQId, setCropTargetQId] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    api
      .getRestorePrompt()
      .then((res) => setPromptText(res.prompt))
      .catch(() => {});
  }, []);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const loaded: { name: string; dataUrl: string }[] = [];
    for (const f of files) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(f);
      });
      loaded.push({ name: f.name, dataUrl });
    }
    setUploadedPhotos((prev) => [...prev, ...loaded]);
    setSelectedPhotoIdx(uploadedPhotos.length);
  };

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(promptText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleVisionRestore = async () => {
    if (uploadedPhotos.length === 0) {
      setErrMsg('请先上传至少 1 张试卷图片。');
      return;
    }
    setVisionLoading(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const res = await api.restoreImagesWithVision({
        images: uploadedPhotos.map((p) => p.dataUrl),
        subjectHint: subject,
        titleHint: title,
      });
      applyExamToEditor(res.exam);
      setStatusMsg('已完成识图原题还原！请检查公式与配图后保存入库。');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '识图还原失败');
    } finally {
      setVisionLoading(false);
    }
  };

  const applyExamToEditor = (exam: Exam) => {
    setTitle(exam.title || '原题还原试卷');
    setSubtitle(exam.subtitle || '');
    setSubject(exam.subject || 'mixed');
    setDurationMinutes(exam.durationMinutes || 60);
    setQuestions(exam.questions?.length ? exam.questions : [EMPTY_QUESTION(1)]);
    setJsonText(JSON.stringify(exam, null, 2));
    setMode('visual');
  };

  const handleParseJson = () => {
    setErrMsg('');
    setStatusMsg('');
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        throw new Error('JSON 中缺少非空的 questions 数组');
      }
      applyExamToEditor(parsed);
      setStatusMsg(`已解析 ${parsed.questions.length} 道题目，可直接核对预览或裁图插入！`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'JSON 解析失败');
    }
  };

  const updateQuestion = (qId: string, patch: Partial<Question>) => {
    setQuestions((prev) => prev.map((q) => (q.id === qId ? { ...q, ...patch } : q)));
  };

  const addQuestion = (type: QuestionType) => {
    const nextNum = questions.length + 1;
    const base = EMPTY_QUESTION(nextNum);
    base.type = type;
    base.subject = type === 'c_code' ? 'c' : subject === 'c' ? 'c' : 'math';
    base.points = type === 'c_code' || type === 'math_subjective' ? 15 : 5;
    base.rubric = [
      {
        id: 'r1',
        criterion:
          type === 'c_code' ? '代码编译通过且满足所有测试点与边界条件' : '解题规范且答案正确',
        points: base.points,
      },
    ];
    setQuestions((prev) => [...prev, base]);
  };

  const removeQuestion = (qId: string) => {
    setQuestions((prev) =>
      prev.filter((q) => q.id !== qId).map((q, idx) => ({ ...q, number: idx + 1 }))
    );
  };

  const handleSave = async (startImmediately: boolean) => {
    setSaving(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      let payload: Partial<Exam>;
      if (mode === 'json' && jsonText.trim()) {
        payload = JSON.parse(jsonText);
      } else {
        const validQs = questions.filter((q) => q.stem.trim());
        if (validQs.length === 0) {
          throw new Error('请至少填写 1 道题目的题干后再保存。');
        }
        payload = {
          title,
          subtitle,
          subject,
          sourceType: 'restored',
          sourceNote: '原题还原工作台创建',
          durationMinutes,
          questions: validQs,
        };
      }
      const res = await api.createExam(payload);
      onExamSaved(res.exam.id, startImmediately);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '保存试卷失败');
    } finally {
      setSaving(false);
    }
  };

  const activePhoto = uploadedPhotos[selectedPhotoIdx];

  return (
    <div className="ef-paper-grid">
      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-14 space-y-7 ef-enter">
        {/* Editorial Masthead */}
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--fg-subtle)]">
              PAPER RESTORATION · IMAGE TO EXAM
            </span>
            <span className="w-2 h-2 rounded-full bg-[var(--seal-dot)]" aria-hidden="true" />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <h1 className="font-editorial text-3xl sm:text-[36px] font-medium leading-[1.12] m-0 text-[var(--fg)]">
                原题还原
              </h1>
              <p className="text-[13px] text-[var(--fg-muted)] m-0">
                上传试卷照片裁剪配图或粘贴还原 JSON · 实时 KaTeX 渲染预览 · 一键入库开考
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer"
              >
                {copiedPrompt ? (
                  <Check size={14} className="text-[var(--accent-run)]" aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copiedPrompt ? '已复制还原指令' : '复制原题还原指令'}
              </button>
            </div>
          </div>
        </div>

        {/* Hairline 3-Step Guide Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[var(--border)] py-4 text-xs">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">01</span>
            <span className="text-[var(--fg-muted)]">
              <strong className="font-medium text-[var(--fg)]">导入原题</strong> · 上传试卷图或粘贴还原 JSON
            </span>
          </div>
          <div className="flex items-baseline gap-2.5 sm:pl-4 sm:border-l border-[var(--border)]">
            <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">02</span>
            <span className="text-[var(--fg-muted)]">
              <strong className="font-medium text-[var(--fg)]">核对与裁图</strong> · 实时核验公式并框选几何图
            </span>
          </div>
          <div className="flex items-baseline gap-2.5 sm:pl-4 sm:border-l border-[var(--border)]">
            <span className="font-mono tabular-nums text-[11px] text-[var(--fg-subtle)]">03</span>
            <span className="text-[var(--fg-muted)]">
              <strong className="font-medium text-[var(--fg)]">入库开考</strong> · 自动隐藏答案进入专注考场
            </span>
          </div>
        </div>

        {/* Underline Mode Switcher */}
        <div className="border-b border-[var(--border)]">
          <div
            className="flex items-center gap-6 flex-wrap -mb-px"
            role="tablist"
            aria-label="编辑模式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'visual'}
              onClick={() => setMode('visual')}
              className={`pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                mode === 'visual'
                  ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                  : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
              }`}
            >
              可视化编辑 + 裁图
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'json'}
              onClick={() => {
                if (!jsonText.trim()) {
                  setJsonText(
                    JSON.stringify(
                      { title, subtitle, subject, durationMinutes, questions },
                      null,
                      2
                    )
                  );
                }
                setMode('json');
              }}
              className={`pb-2.5 text-[13px] border-b-2 cursor-pointer transition-colors whitespace-nowrap bg-transparent ${
                mode === 'json'
                  ? 'border-[var(--fg)] text-[var(--fg)] font-semibold'
                  : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'
              }`}
            >
              粘贴 JSON 导入
            </button>
          </div>
        </div>

        {errMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/25 text-xs text-[var(--danger)]">
            {errMsg}
          </div>
        )}
        {statusMsg && (
          <div className="px-4 py-3 rounded-xl bg-[var(--accent-run-soft)] border border-[var(--accent-run)]/25 text-xs text-[var(--accent-run)]">
            {statusMsg}
          </div>
        )}

        {mode === 'json' ? (
          <div className="ef-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-base font-semibold m-0 text-[var(--fg)]">
                  直接粘贴试卷 JSON
                </h2>
                <p className="text-xs text-[var(--fg-muted)] m-0 mt-1">
                  粘贴按规范生成的试卷 JSON，可解析到可视化编辑器继续裁图与校对公式，或直接保存开考。
                </p>
              </div>
              <button
                type="button"
                onClick={handleParseJson}
                className="ef-btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                解析到可视化编辑器
              </button>
            </div>

            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={18}
              placeholder='{"title": "2026高等数学真题卷", "subject": "math", "durationMinutes": 60, "questions": [...]}'
              className="ef-input w-full rounded-xl p-4 text-xs font-mono leading-relaxed"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSave(false)}
                disabled={saving}
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                <FloppyDisk size={15} aria-hidden="true" />
                保存到试卷库
              </button>
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={saving}
                className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                <Play size={14} weight="fill" aria-hidden="true" />
                保存并立即开考
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6 items-start">
            {/* Left: Uploaded Original Exam Photos Panel */}
            <aside className="ef-card rounded-2xl p-5 space-y-4 xl:sticky xl:top-[76px]">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)]">
                <h2 className="font-editorial text-[15px] font-semibold m-0 text-[var(--fg)]">
                  原卷照片参考区
                </h2>
                <label className="ef-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer">
                  <UploadSimple size={13} aria-hidden="true" />
                  上传图片
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadedPhotos.length === 0 ? (
                <label className="block border border-dashed border-[var(--border-strong)] rounded-xl p-8 text-center cursor-pointer hover:border-[var(--fg-muted)] hover:bg-[var(--surface-subtle)]/50 transition-colors">
                  <UploadSimple size={24} className="mx-auto text-[var(--fg-subtle)] mb-2" />
                  <div className="text-xs font-medium text-[var(--fg)]">
                    点击上传试卷拍照或截图
                  </div>
                  <div className="text-[11px] text-[var(--fg-subtle)] mt-1 leading-relaxed">
                    支持多页上传，可框选裁剪几何图或电路图插入题干
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  {uploadedPhotos.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {uploadedPhotos.map((p, idx) => (
                        <button
                          key={`${p.name}-${idx}`}
                          type="button"
                          onClick={() => setSelectedPhotoIdx(idx)}
                          className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                            idx === selectedPhotoIdx
                              ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)] font-medium'
                              : 'bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                          }`}
                        >
                          图 {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}

                  {activePhoto && (
                    <img
                      src={activePhoto.dataUrl}
                      alt={activePhoto.name}
                      className="w-full max-h-[420px] object-contain rounded-xl border border-[var(--border)] bg-white"
                    />
                  )}

                  <button
                    type="button"
                    onClick={handleVisionRestore}
                    disabled={visionLoading}
                    className="ef-btn-primary w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {visionLoading ? (
                      <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkle size={14} weight="fill" aria-hidden="true" />
                    )}
                    {visionLoading ? '正在识图还原整卷...' : '使用 Vision API 自动识图还原'}
                  </button>
                </div>
              )}
            </aside>

            {/* Right: Exam Metadata + Questions Editor */}
            <div className="space-y-4">
              <section className="ef-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                    试卷标题
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                    学科分类
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value as 'math' | 'c' | 'mixed')}
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-sm"
                  >
                    <option value="math">数学</option>
                    <option value="c">C 语言</option>
                    <option value="mixed">数学 + C 综合</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                    考试时长（分钟）
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="ef-input w-full rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums"
                  />
                </div>
              </section>

              {/* Question Editors */}
              {questions.map((q) => (
                <section key={q.id} className="ef-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-editorial tabular-nums text-base font-semibold text-[var(--fg)] mr-1">
                        第 {q.number} 题
                      </span>
                      <select
                        value={q.type}
                        onChange={(e) => {
                          const nextType = e.target.value as QuestionType;
                          updateQuestion(q.id, {
                            type: nextType,
                            subject: nextType === 'c_code' ? 'c' : q.subject,
                          });
                        }}
                        className="ef-input rounded-lg px-2 py-1 text-xs"
                      >
                        <option value="single_choice">单选题</option>
                        <option value="multi_choice">多选题</option>
                        <option value="fill_blank">填空题</option>
                        <option value="math_subjective">数学解答/证明题</option>
                        <option value="c_code">C 语言编程题</option>
                      </select>
                      <select
                        value={q.subject}
                        onChange={(e) =>
                          updateQuestion(q.id, { subject: e.target.value as 'math' | 'c' })
                        }
                        className="ef-input rounded-lg px-2 py-1 text-xs"
                      >
                        <option value="math">数学</option>
                        <option value="c">C 语言</option>
                      </select>
                      <label className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)]">
                        分值
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={q.points}
                          onChange={(e) => updateQuestion(q.id, { points: Number(e.target.value) })}
                          className="ef-input w-16 rounded-lg px-2 py-1 text-xs font-mono tabular-nums"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {activePhoto && (
                        <button
                          type="button"
                          onClick={() => setCropTargetQId(q.id)}
                          className="ef-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          <Crop size={13} aria-hidden="true" />
                          从原图裁剪配图
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeQuestion(q.id)}
                        aria-label="删除题目"
                        className="p-1.5 rounded-lg text-[var(--fg-subtle)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer transition-colors"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Stem + Live KaTeX Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                        题干（支持 Markdown 与 $LaTeX$）
                      </label>
                      <textarea
                        value={q.stem}
                        onChange={(e) => updateQuestion(q.id, { stem: e.target.value })}
                        rows={4}
                        placeholder="输入或粘贴原题题干..."
                        className="ef-input w-full rounded-xl p-3 text-xs font-mono leading-relaxed"
                      />
                    </div>
                    <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] p-3.5 overflow-auto max-h-40">
                      <div className="text-[11px] text-[var(--fg-subtle)] mb-1.5">实时渲染预览</div>
                      <MathText content={q.stem || '（题干预览）'} />
                    </div>
                  </div>

                  {/* Attached Images */}
                  {q.images.length > 0 && (
                    <div className="flex flex-wrap gap-2.5">
                      {q.images.map((img, i) => (
                        <div
                          key={`${img.url}-${i}`}
                          className="relative rounded-lg border border-[var(--border)] p-1.5 bg-[var(--surface-subtle)]"
                        >
                          <img src={img.url} alt={img.caption || ''} className="h-24 rounded bg-white" />
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.id, {
                                images: q.images.filter((_, idx) => idx !== i),
                              })
                            }
                            className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[var(--danger)] text-white text-xs flex items-center justify-center cursor-pointer border-0"
                            aria-label="移除图片"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Answer & Tags */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                        {q.type === 'c_code' ? '参考代码 / 答案要点' : '标准答案（考前隐藏）'}
                      </label>
                      <input
                        type="text"
                        value={q.answer || ''}
                        onChange={(e) => updateQuestion(q.id, { answer: e.target.value })}
                        placeholder={
                          q.type === 'single_choice'
                            ? '如 B'
                            : q.type === 'multi_choice'
                              ? '如 AC'
                              : '参考答案...'
                        }
                        className="ef-input w-full rounded-lg px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fg-subtle)] mb-1">
                        知识点标签（逗号分隔）
                      </label>
                      <input
                        type="text"
                        value={(q.tags || []).join(', ')}
                        onChange={(e) =>
                          updateQuestion(q.id, {
                            tags: e.target.value
                              .split(/[,，]/)
                              .map((t) => t.trim())
                              .filter(Boolean),
                          })
                        }
                        className="ef-input w-full rounded-lg px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </section>
              ))}

              {/* Add Question & Save Bar */}
              <div className="ef-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addQuestion('single_choice')}
                    className="ef-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <Plus size={13} aria-hidden="true" />
                    加选择题
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion('math_subjective')}
                    className="ef-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <Plus size={13} aria-hidden="true" />
                    加数学解答题
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion('c_code')}
                    className="ef-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <Code size={13} className="text-[var(--accent-run)]" aria-hidden="true" />
                    加 C 编程题
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSave(false)}
                    disabled={saving}
                    className="ef-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    <FloppyDisk size={14} aria-hidden="true" />
                    存入试卷库
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    disabled={saving}
                    className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Play size={14} weight="fill" aria-hidden="true" />
                    保存并立即开考
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Visual Cropper Modal */}
        <ImageCropperModal
          open={Boolean(cropTargetQId && activePhoto)}
          imageSrc={activePhoto?.dataUrl || ''}
          onClose={() => setCropTargetQId(null)}
          onCropped={(url, caption) => {
            if (!cropTargetQId) return;
            const target = questions.find((q) => q.id === cropTargetQId);
            if (!target) return;
            updateQuestion(cropTargetQId, {
              images: [...target.images, { url, caption }],
            });
          }}
        />
      </div>
    </div>
  );
};
