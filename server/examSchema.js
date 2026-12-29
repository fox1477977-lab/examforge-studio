import { nanoid } from 'nanoid';

export const QUESTION_TYPES = [
  'single_choice',
  'multi_choice',
  'fill_blank',
  'math_subjective',
  'c_code',
];

export function normalizeExam(raw, overrides = {}) {
  const id = overrides.id || raw.id || `exam-${nanoid(8)}`;
  const now = new Date().toISOString();
  const questions = Array.isArray(raw.questions)
    ? raw.questions.map((q, idx) => normalizeQuestion(q, idx))
    : [];

  const totalPoints = questions.reduce((sum, q) => sum + Number(q.points || 0), 0);
  const subjects = new Set(questions.map((q) => q.subject));
  let inferredSubject = raw.subject || 'mixed';
  if (!raw.subject) {
    if (subjects.size === 1) {
      inferredSubject = [...subjects][0];
    } else {
      inferredSubject = 'mixed';
    }
  }

  const allTags = new Set(Array.isArray(raw.tags) ? raw.tags : []);
  for (const q of questions) {
    for (const tag of q.tags) allTags.add(tag);
  }

  return {
    id,
    title: String(overrides.title || raw.title || '未命名原题还原试卷').trim(),
    subtitle: String(raw.subtitle || '').trim(),
    subject: ['math', 'c', 'mixed'].includes(inferredSubject) ? inferredSubject : 'mixed',
    sourceType: overrides.sourceType || raw.sourceType || 'restored',
    sourceNote: String(raw.sourceNote || '原题还原模式').trim(),
    durationMinutes: Math.max(5, Number(overrides.durationMinutes || raw.durationMinutes || 60)),
    totalPoints,
    tags: [...allTags].slice(0, 12),
    createdAt: raw.createdAt || now,
    updatedAt: now,
    questions,
  };
}

export function normalizeQuestion(q, idx) {
  const type = QUESTION_TYPES.includes(q.type) ? q.type : 'math_subjective';
  const subject = q.subject === 'c' || type === 'c_code' ? 'c' : q.subject === 'math' ? 'math' : 'math';
  const points = Math.max(1, Number(q.points || (type === 'c_code' || type === 'math_subjective' ? 15 : 5)));

  const rubric = Array.isArray(q.rubric) && q.rubric.length > 0
    ? q.rubric.map((r, rIdx) => ({
        id: r.id || `r${rIdx + 1}`,
        criterion: String(r.criterion || '').trim(),
        points: Math.max(0, Number(r.points || 0)),
      }))
    : [
        {
          id: 'r1',
          criterion: type === 'c_code' ? '代码编译通过并满足核心功能与测试用例' : '解题思路规范且最终答案正确',
          points,
        },
      ];

  const options = Array.isArray(q.options)
    ? q.options.map((opt, oIdx) => {
        if (typeof opt === 'string') {
          return { key: String.fromCharCode(65 + oIdx), text: opt };
        }
        return {
          key: String(opt.key || String.fromCharCode(65 + oIdx)).toUpperCase(),
          text: String(opt.text || ''),
        };
      })
    : [];

  const testCases = Array.isArray(q.testCases)
    ? q.testCases.map((tc, tIdx) => ({
        id: tc.id || `tc${tIdx + 1}`,
        name: String(tc.name || `测试点 ${tIdx + 1}`),
        input: String(tc.input ?? ''),
        expectedOutput: String(tc.expectedOutput ?? ''),
        hidden: Boolean(tc.hidden),
        floatTolerance: tc.floatTolerance ? Number(tc.floatTolerance) : undefined,
      }))
    : [];

  const images = Array.isArray(q.images)
    ? q.images
        .map((img) =>
          typeof img === 'string'
            ? { url: img, caption: '' }
            : { url: String(img.url || ''), caption: String(img.caption || '') }
        )
        .filter((img) => img.url)
    : [];

  return {
    id: q.id || `q${idx + 1}`,
    number: Number(q.number || idx + 1),
    section: String(q.section || defaultSectionName(type)),
    type,
    subject,
    points,
    difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
    tags: Array.isArray(q.tags) ? q.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    stem: String(q.stem || '').trim(),
    images,
    options,
    acceptableAnswers: Array.isArray(q.acceptableAnswers)
      ? q.acceptableAnswers.map((a) => String(a))
      : q.answer !== undefined && type === 'fill_blank'
        ? [String(q.answer)]
        : [],
    starterCode:
      type === 'c_code'
        ? String(
            q.starterCode ||
              '#include <stdio.h>\n\nint main(void) {\n    // 请在此编写你的 C 语言代码\n    return 0;\n}\n'
          )
        : '',
    testCases,
    answer: q.answer !== undefined ? q.answer : '',
    referenceCode: String(q.referenceCode || ''),
    rubric,
    solution: String(q.solution || ''),
  };
}

function defaultSectionName(type) {
  switch (type) {
    case 'single_choice':
      return '一、单项选择题';
    case 'multi_choice':
      return '二、多项选择题';
    case 'fill_blank':
      return '三、填空题';
    case 'math_subjective':
      return '四、解答与证明题';
    case 'c_code':
      return '五、C 语言编程题';
    default:
      return '综合题';
  }
}

export function sanitizeExamForTaking(exam) {
  return {
    ...exam,
    questions: exam.questions.map((q) => {
      const visibleTestCases = (q.testCases || []).filter((tc) => !tc.hidden);
      const hiddenTestCount = (q.testCases || []).length - visibleTestCases.length;
      return {
        id: q.id,
        number: q.number,
        section: q.section,
        type: q.type,
        subject: q.subject,
        points: q.points,
        difficulty: q.difficulty,
        tags: q.tags,
        stem: q.stem,
        images: q.images,
        options: q.options,
        starterCode: q.starterCode,
        testCases: visibleTestCases,
        hiddenTestCount,
      };
    }),
  };
}

export function getAntigravityRestorePrompt() {
  return `请将我上传的试卷图片按【原题还原模式】精准解析为 ExamForge Studio 的标准 JSON 试卷：
1. 严格还原原题题干、选项、题号与分值，不擅自删改原题条件；
2. 数学公式统一使用 LaTeX（行内 $...$，独立公式 $$...$$），JSON 字符串内反斜杠需双写（例如 \\\\frac{1}{2}）；
3. 若原题包含几何图/函数图/流程图/表格图，请将图片裁剪保存到 ExamForge 的 data/assets/ 目录，并在对应题目 images 数组中填写 {"url": "/assets/文件名.png", "caption": "图说明"}；
4. 每道题必须提前编写详细的隐藏评分细则 rubric（按采分点拆分分值，总和等于该题 points）以及标准解析 solution；
5. C 语言编程题请提供 starterCode、referenceCode 以及至少 3~5 组 testCases（含 1~2 组可见样例 hidden:false 和若干隐藏边界测例 hidden:true）；
6. 题目 type 仅限：single_choice | multi_choice | fill_blank | math_subjective | c_code；subject 仅限 math | c。`;
}
