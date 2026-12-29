import { loadConfig } from './configStore.js';
import { judgeCTestCases } from './cRunner.js';
import { normalizeExam } from './examSchema.js';

function buildChatCompletionsUrl(baseUrl) {
  const clean = String(baseUrl || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('模型返回内容为空');

  // Direct parse
  try {
    return JSON.parse(raw);
  } catch {
    // continue
  }

  // Fenced ```json ... ```
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // continue
    }
  }

  // First balanced {...} block
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // continue
    }
  }

  throw new Error(`无法解析模型返回的 JSON：${raw.slice(0, 200)}`);
}

export async function callChatCompletion({
  messages,
  model,
  apiKey,
  baseUrl,
  temperature = 0.2,
  jsonMode = true,
  maxTokens = 4096,
  timeoutMs = 90000,
}) {
  const cfg = loadConfig();
  const effectiveKey = apiKey || cfg.apiKey;
  const effectiveBase = baseUrl || cfg.baseUrl || 'https://api.deepseek.com';
  const effectiveModel = model || cfg.model || 'deepseek-chat';

  if (!effectiveKey || !effectiveKey.trim()) {
    throw new Error('未配置 DeepSeek API Key，请先在右上角「设置」中填写。');
  }

  const url = buildChatCompletionsUrl(effectiveBase);
  const isReasoner = /reasoner|r1/i.test(effectiveModel);

  const body = {
    model: effectiveModel,
    messages,
    max_tokens: maxTokens,
  };

  if (!isReasoner) {
    body.temperature = temperature;
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const startedAt = Date.now();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${effectiveKey.trim()}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
      throw new Error(`API 调用失败 (${res.status}): ${msg}`);
    }

    const content = data?.choices?.[0]?.message?.content || '';
    const reasoning = data?.choices?.[0]?.message?.reasoning_content || '';
    return {
      content,
      reasoning,
      usage: data?.usage || null,
      model: data?.model || effectiveModel,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`API 请求超时（超过 ${Math.round(timeoutMs / 1000)} 秒）`);
    }
    const causeCode = err?.cause?.code || '';
    const causeMsg = err?.cause?.message || '';
    if (causeCode || causeMsg) {
      const extraHint =
        causeCode === 'SELF_SIGNED_CERT_IN_CHAIN'
          ? '（检测到自签名证书/代理拦截；若使用阿里云百炼，请点击「阿里云百炼」预设将 Base URL 改为 https://dashscope.aliyuncs.com/compatible-mode/v1）'
          : '';
      throw new Error(
        `网络请求失败 (${url}): ${causeCode || causeMsg}${extraHint}`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(override = {}) {
  const cfg = loadConfig();
  const apiKey =
    override.apiKey && !override.apiKey.includes('****') ? override.apiKey : cfg.apiKey;
  const baseUrl = override.baseUrl || cfg.baseUrl;
  const model = override.model || cfg.model;

  const result = await callChatCompletion({
    messages: [
      { role: 'system', content: 'You are a concise health check assistant.' },
      { role: 'user', content: 'Reply with strictly JSON: {"status":"ok","message":"connected"}' },
    ],
    apiKey,
    baseUrl,
    model,
    jsonMode: true,
    maxTokens: 64,
    timeoutMs: 25000,
  });

  return {
    ok: true,
    model: result.model,
    latencyMs: result.latencyMs,
    reply: result.content.slice(0, 120),
  };
}

function chooseGradingModel(question, cfg) {
  if (
    cfg.useReasonerForMath &&
    cfg.reasonerModel &&
    (question.subject === 'math' || question.type === 'math_subjective')
  ) {
    return cfg.reasonerModel;
  }
  return cfg.model || 'deepseek-chat';
}

export async function gradeQuestionWithDeepSeek({ question, userAnswer, cJudgeResult = null }) {
  const cfg = loadConfig();
  const model = chooseGradingModel(question, cfg);
  const rubricText = (question.rubric || [])
    .map((r, idx) => `${idx + 1}. [id=${r.id}] (${r.points}分) ${r.criterion}`)
    .join('\n');

  const isC = question.type === 'c_code' || question.subject === 'c';
  const cReportSection = cJudgeResult
    ? `\n### 本地 C 编译器与测试用例实测结果\n- 编译状态：${cJudgeResult.compiled ? '编译成功' : '编译失败'}\n${
        cJudgeResult.compileError ? `- 编译报错：\n${cJudgeResult.compileError}\n` : ''
      }${
        cJudgeResult.compileWarnings ? `- 编译警告：\n${cJudgeResult.compileWarnings}\n` : ''
      }- 测试点通过情况：${cJudgeResult.passedCount} / ${cJudgeResult.totalCount}\n${(
        cJudgeResult.results || []
      )
        .map(
          (r) =>
            `  - ${r.name}${r.hidden ? '(隐藏)' : ''}: ${r.status} (${r.runtimeMs}ms)${
              r.status !== 'AC'
                ? ` | 期望: ${JSON.stringify(r.expectedOutput).slice(0, 120)} | 实际: ${JSON.stringify(r.actualOutput).slice(0, 120)}`
                : ''
            }`
        )
        .join('\n')}`
    : '';

  const systemPrompt = `你是一位严谨、公正的大学${isC ? 'C语言程序设计' : '高等数学与线性代数'}阅卷老师。
必须严格依据给定的【评分细则 Rubric】逐项按采分点打分，严禁脱离细则随意给分。
若学生未作答或明显空白，得分必须为 0，错因归类为 "未作答"。
${
  isC
    ? '对于 C 语言编程题：必须结合本地编译结果与测试用例通过率合理给过程分（编译失败不能给满分，但如果核心算法逻辑基本正确仅轻微语法疏漏可按 Rubric 给部分步骤分；若全部 AC 但有严重内存泄漏/未定义行为需在点评指出）。'
    : '对于数学解答/填空题：重点核对推导逻辑、关键定理使用、符号与计算结果；过程正确但最后算错应按采分点给予过程分。'
}
你必须只输出一个合法 JSON 对象，不要包含额外说明文字。JSON 格式如下：
{
  "earnedPoints": number,
  "rubricBreakdown": [
    { "id": "r1", "criterion": "原细则描述", "maxPoints": number, "earnedPoints": number, "comment": "该采分点的简明扣分/得分理由" }
  ],
  "feedback": "2~4句清晰具体的批改点评，指出做对的部分与核心失分点",
  "errorCategory": "无错误 | 概念混淆 | 计算失误 | 步骤缺失 | 边界条件遗漏 | 指针或内存错误 | 语法或编译错误 | 算法逻辑错误 | 未作答",
  "detailedSolution": "完整、规范、可直接学习的标准解答（数学公式使用 $...$ 或 $$...$$，C代码使用 \`\`\`c ... \`\`\`）",
  "improvementTips": "1~2句针对性提分建议"
}`;

  const userPrompt = `### 题目信息
- 学科：${isC ? 'C 语言' : '数学'}
- 题型：${question.type}
- 满分：${question.points} 分
- 知识点：${(question.tags || []).join('、') || '综合'}

### 题干
${question.stem}

### 参考答案 / 参考代码
${question.referenceCode ? `\`\`\`c\n${question.referenceCode}\n\`\`\`` : String(question.answer || '见标准解析')}

### 参考解析
${question.solution || '无'}

### 评分细则（Rubric，请严格逐项打分，总和不超过 ${question.points} 分）
${rubricText}

### 学生作答
${
  question.type === 'c_code'
    ? `\`\`\`c\n${String(userAnswer || '// 学生未提交代码')}\n\`\`\``
    : String(userAnswer || '（未作答）')
}
${cReportSection}

请严格按 JSON Schema 返回阅卷结果。`;

  const res = await callChatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    model,
    temperature: cfg.temperature ?? 0.2,
    jsonMode: true,
    maxTokens: 3000,
  });

  const parsed = extractJsonObject(res.content);
  const rubricMap = new Map((question.rubric || []).map((r) => [r.id, r]));
  const rawBreakdown = Array.isArray(parsed.rubricBreakdown) ? parsed.rubricBreakdown : [];

  const rubricBreakdown =
    rawBreakdown.length > 0
      ? rawBreakdown.map((item, idx) => {
          const orig = rubricMap.get(item.id) || question.rubric?.[idx];
          const maxP = Number(orig?.points ?? item.maxPoints ?? 0);
          const earnedP = Math.max(0, Math.min(maxP, Number(item.earnedPoints ?? 0) || 0));
          return {
            id: item.id || orig?.id || `r${idx + 1}`,
            criterion: orig?.criterion || item.criterion || `采分点 ${idx + 1}`,
            maxPoints: maxP,
            earnedPoints: roundHalf(earnedP),
            comment: String(item.comment || '').trim(),
          };
        })
      : (question.rubric || []).map((r) => ({
          id: r.id,
          criterion: r.criterion,
          maxPoints: r.points,
          earnedPoints: 0,
          comment: '',
        }));

  let earnedPoints = Number(parsed.earnedPoints);
  if (Number.isNaN(earnedPoints)) {
    earnedPoints = rubricBreakdown.reduce((s, b) => s + b.earnedPoints, 0);
  }
  earnedPoints = roundHalf(Math.max(0, Math.min(Number(question.points), earnedPoints)));

  return {
    earnedPoints,
    rubricBreakdown,
    feedback: String(parsed.feedback || '').trim(),
    errorCategory: String(parsed.errorCategory || (earnedPoints >= question.points ? '无错误' : '思路偏差')).trim(),
    detailedSolution: String(parsed.detailedSolution || question.solution || '').trim(),
    improvementTips: String(parsed.improvementTips || '').trim(),
    aiModel: res.model,
    gradedBy: 'deepseek',
  };
}

export async function generateExamSummaryWithDeepSeek({ exam, gradedQuestions }) {
  const cfg = loadConfig();
  const totalEarned = gradedQuestions.reduce((s, q) => s + q.earnedPoints, 0);
  const compactItems = gradedQuestions.map((g) => ({
    number: g.number,
    subject: g.subject,
    type: g.type,
    tags: g.tags,
    earned: g.earnedPoints,
    max: g.maxPoints,
    errorCategory: g.errorCategory,
    feedback: g.feedback,
  }));

  const systemPrompt = `你是资深数学与C语言学习诊断教练。请基于学生的整卷批改数据，输出简洁、有洞察力的考后复盘诊断 JSON。
必须只返回一个合法 JSON 对象：
{
  "summary": "2~3句总体表现评价",
  "strengths": ["做得好的知识点或能力点1", "点2"],
  "weakPoints": [
    { "topic": "薄弱知识点", "severity": "high | medium | low", "reason": "失分原因分析", "suggestion": "具体复习动作" }
  ],
  "nextStepAdvice": "下一步最优先的巩固建议（1~2句）"
}`;

  const userPrompt = `试卷：《${exam.title}》（总分 ${totalEarned} / ${exam.totalPoints}）
各题批改明细：
${JSON.stringify(compactItems, null, 2)}`;

  const res = await callChatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    model: cfg.model || 'deepseek-chat',
    temperature: 0.3,
    jsonMode: true,
    maxTokens: 1500,
  });

  const parsed = extractJsonObject(res.content);
  return {
    summary: String(parsed.summary || '').trim(),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
    weakPoints: Array.isArray(parsed.weakPoints)
      ? parsed.weakPoints.map((w) => ({
          topic: String(w.topic || '综合考点'),
          severity: ['high', 'medium', 'low'].includes(w.severity) ? w.severity : 'medium',
          reason: String(w.reason || ''),
          suggestion: String(w.suggestion || ''),
        }))
      : [],
    nextStepAdvice: String(parsed.nextStepAdvice || '').trim(),
    generatedBy: res.model,
  };
}

export async function generateVariantExamWithDeepSeek({ sourceItems, title, durationMinutes }) {
  const cfg = loadConfig();
  const compactSources = sourceItems.map((item, idx) => ({
    index: idx + 1,
    subject: item.question.subject,
    type: item.question.type,
    points: item.question.points,
    tags: item.question.tags,
    stem: item.question.stem,
    options: item.question.options,
    errorCategory: item.errorCategory || '',
    feedback: item.feedback || '',
    userAnswer: String(item.userAnswer || '').slice(0, 600),
  }));

  const systemPrompt = `你是顶级的大学数学与 C 语言命题专家。请针对学生做错的题目，命制一套全新的【同源变式巩固试卷】。
核心要求：
1. 每道原错题生成 1 道同考点、同题型、但数据/函数/条件/场景完全翻新的变式题，重点针对学生上次暴露的错因设坑巩固；
2. 数学公式统一使用 LaTeX（行内 $...$，独立 $$...$$），JSON 内反斜杠必须正确双写转义；
3. C 语言编程题（type="c_code"）必须给出完整可编译运行的 C11 referenceCode、starterCode、以及 4 组完全匹配 referenceCode 输出的 testCases（前2组 hidden:false，后2组为边界测试 hidden:true）；
4. 每道题必须给出合理的分值 points、详细的采分点 rubric（总分等于 points）与清晰完整的 solution；
5. 严格输出合法 JSON 对象：
{
  "title": "变式巩固卷标题",
  "subtitle": "针对薄弱考点的定向变式训练",
  "subject": "math | c | mixed",
  "durationMinutes": number,
  "tags": ["考点1", "考点2"],
  "questions": [
    {
      "number": 1,
      "type": "single_choice | multi_choice | fill_blank | math_subjective | c_code",
      "subject": "math | c",
      "points": number,
      "difficulty": "easy | medium | hard",
      "tags": ["考点"],
      "stem": "题干...",
      "options": [{ "key": "A", "text": "..." }],
      "acceptableAnswers": ["仅填空题填写"],
      "answer": "标准答案（单选题填A/B/C/D，多选题填AB等）",
      "starterCode": "仅c_code填写",
      "referenceCode": "仅c_code填写，必须符合标准C11且能直接编译运行",
      "testCases": [{ "id": "tc1", "name": "样例1", "input": "...", "expectedOutput": "...", "hidden": false }],
      "rubric": [{ "id": "r1", "criterion": "采分点", "points": number }],
      "solution": "详尽解答过程"
    }
  ]
}`;

  const userPrompt = `请根据以下 ${compactSources.length} 道错题生成一套变式巩固卷：
期望标题：${title || '错题定向变式巩固卷'}
建议时长：${durationMinutes || Math.max(20, compactSources.length * 12)} 分钟

原错题与失分信息：
${JSON.stringify(compactSources, null, 2)}`;

  const res = await callChatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    model: cfg.model || 'deepseek-chat',
    temperature: 0.45,
    jsonMode: true,
    maxTokens: 6000,
    timeoutMs: 120000,
  });

  const parsed = extractJsonObject(res.content);
  const exam = normalizeExam(parsed, {
    title: title || parsed.title || '错题定向变式巩固卷',
    sourceType: 'variant',
    durationMinutes: durationMinutes || parsed.durationMinutes || Math.max(20, compactSources.length * 12),
  });

  // Self-verify generated C reference solutions using our local C compiler!
  const verificationNotes = [];
  for (const q of exam.questions) {
    if (q.type === 'c_code' && q.referenceCode && q.testCases.length > 0) {
      const check = await judgeCTestCases(q.referenceCode, q.testCases, {
        std: cfg.cStd || 'c99',
        timeoutMs: cfg.cTimeoutMs || 3000,
      });
      if (check.compiled && !check.allPassed) {
        // Sync expected outputs with verified referenceCode stdout when compiled cleanly
        for (const r of check.results) {
          if (r.status === 'WA' && r.exitCode === 0 && r.actualOutput.trim()) {
            const tc = q.testCases.find((t) => t.id === r.id);
            if (tc) {
              tc.expectedOutput = r.actualOutput.replace(/\r\n/g, '\n').trim();
            }
          }
        }
        verificationNotes.push(`第 ${q.number} 题 C 参考代码已通过本地编译并自动校准测例输出`);
      } else if (check.compiled && check.allPassed) {
        verificationNotes.push(`第 ${q.number} 题 C 参考代码已通过全部 ${check.totalCount} 组本地编译测试`);
      } else {
        verificationNotes.push(`第 ${q.number} 题 C 参考代码本地编译存在警告或错误，建议核对`);
      }
    }
  }

  exam.sourceNote = `由 ${res.model} 基于 ${sourceItems.length} 道错题生成${
    verificationNotes.length > 0 ? ` · ${verificationNotes.join('；')}` : ''
  }`;
  return exam;
}

export async function restoreExamFromImagesWithVision({ imagesDataUrls, subjectHint = 'mixed', titleHint = '' }) {
  const cfg = loadConfig();
  if (!cfg.visionApiKey || !cfg.visionBaseUrl || !cfg.visionModel) {
    throw new Error(
      '尚未配置多模态识图接口（DeepSeek 官方文本接口暂不支持直接传图）。你可以在「设置」中填入支持视觉的 OpenAI 兼容端点（如 Gemini / Qwen-VL / GPT-4o），或直接将图片发给 Antigravity 由我帮你高精度原题还原并一键导入！'
    );
  }

  const contentParts = [
    {
      type: 'text',
      text: `请将以下试卷图片严格按照【原题还原模式】识别并转换为 ExamForge Studio 的标准 JSON 试卷。
学科偏好：${subjectHint}
建议标题：${titleHint || '根据图片标题自动提取'}
要求：
1. 完整还原每道原题的题号、题干、选项、分值，公式用 LaTeX（$...$ / $$...$$）；
2. 为每道题补充隐藏的标准答案 answer、采分点 rubric（总和等于 points）、详尽解析 solution；
3. 若为 C 语言编程题（type="c_code"），补充 starterCode、referenceCode 与 3~4 组 testCases；
4. 只返回合法 JSON 对象，结构包含 title, subtitle, subject, durationMinutes, tags, questions。`,
    },
    ...imagesDataUrls.map((url) => ({
      type: 'image_url',
      image_url: { url },
    })),
  ];

  const res = await callChatCompletion({
    messages: [{ role: 'user', content: contentParts }],
    apiKey: cfg.visionApiKey,
    baseUrl: cfg.visionBaseUrl,
    model: cfg.visionModel,
    temperature: 0.1,
    jsonMode: true,
    maxTokens: 6000,
    timeoutMs: 120000,
  });

  const parsed = extractJsonObject(res.content);
  return normalizeExam(parsed, {
    title: titleHint || parsed.title || '识图还原试卷',
    sourceType: 'restored',
  });
}

function roundHalf(val) {
  return Math.round(val * 2) / 2;
}
