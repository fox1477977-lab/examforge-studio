# ExamForge Studio · 数学与 C 语言智能交互考场

将试卷图片/真题原题还原为沉浸式本地交互网页考场：内置 **KaTeX 数学公式渲染**、**本地 C99 真实编译评测环境**、**防剧透考场与答题卡**、**DeepSeek 按采分点（Rubric）自动批改**，以及**错题本与一键生成同源变式巩固卷**。

---

## 核心特性

- **原题还原模式**：支持粘贴/导入标准试卷 JSON，内置可视化题干编辑器与**原卷配图裁剪器**（直接框选几何图/函数图插入题干），也支持配置可选 Vision API 识图还原。
- **真实 C99 本地编译与评测**：考场内置 CodeMirror 6 代码编辑器，支持自定义 `stdin` 调试、可见样例实时运行，以及交卷时全量隐藏边界测试点评测（带死循环超时 TLE 保护与编译报错定位）。自动检测系统 `gcc`/`clang`，若未安装则自动配置项目内隔离的 `Zig CC (Clang/LLVM)` 工具链，无需管理员权限。
- **DeepSeek 采分点阅卷（Rubric）**：每道主观题与编程题均预置隐藏采分点；交卷时服务端将题干、采分点、你的作答与本地 C 编译器测试报告发给 DeepSeek 逐项打分、归类错因并生成规范解答（数学解答题支持切换 `deepseek-reasoner`）。
- **防剧透考场体验**：答题接口自动剥离答案、解析、采分点与隐藏测例；支持倒计时、暂停、答题卡题号跳转、不确定题标记、自动存草稿、数学快捷 LaTeX 符号栏与实时公式预览、浅色/深色双主题。
- **GitHub 一键同步最新题库（无需装 Git）**：试卷库顶部内置 **「一键同步最新题库」** 按钮，直接通过 GitHub 公开 API（含 jsDelivr 镜像自动容灾）拉取仓库最新的 `data/exams/` 与 `data/assets/`，3 秒更新新试卷和配图，且绝不覆盖个人 API Key、作答记录与错题本。
- **考后复盘闭环**：自动生成薄弱知识点诊断，失分题自动归档进错题本（支持笔记、掌握状态标记、导出 Markdown / JSON），并支持勾选错题由 DeepSeek **一键生成变式巩固卷**（生成的 C 编程变式题自动经本地编译器校验测例）。

---

## 朋友拿到后怎么一键配置？

### 前置条件
- **Windows**：只需有 **Node.js 18+**（如未安装，`setup.bat` 会尝试通过 `winget` 自动安装）；若本机无 `gcc`/`clang`，建议已安装 Python 3 以便脚本自动配置内置 C99 编译器。
- **macOS / Linux**：Node.js 18+，以及 `gcc`/`clang`（macOS 可执行 `xcode-select --install`）或 Python 3。

### Windows 一键启动（推荐）
1. 下载或克隆本仓库：
   ```bash
   git clone https://github.com/fox1477977-lab/examforge-studio.git
   cd examforge-studio
   ```
   （也可以直接在 GitHub 页面点击 **Code → Download ZIP** 解压。）
2. **双击 `setup.bat`**（首次会自动安装依赖、构建页面、检测/安装 C99 编译器，并在浏览器打开 `http://localhost:3456`）。
3. 以后每次使用只需直接双击 **`start.bat`**。

### macOS / Linux 一键启动
```bash
chmod +x setup.sh
./setup.sh
```

### 配置你自己的 AI 阅卷 API Key（OpenAI 兼容）
1. 打开网页 `http://localhost:3456`，点击右上角 **「配置 AI 接口」**（齿轮图标）。
2. 可点击 **「阿里云百炼 / DeepSeek 官方 / 本地 Ollama」** 一键填入接口预设，填入你的 API Key（如 `sk-...`）与模型名后，点击 **「测试 API 连通性」** → **「保存配置」**。
3. 密钥仅保存在你本机的 `data/config.json`（已被 `.gitignore` 忽略，绝不会上传到 GitHub）。
4. 未填 Key 也可直接体验完整考场、客观题自动判分与 C99 本地编译评测；后续填入 Key 后可在成绩单页点击 **「AI 重新批改」**。

### 如何跟上作者的更新？

- 网页顶部的 **版本徽标**（如 `v1.2.0 已最新` / `新版本 v1.3.0`）会自动对比本地 `version.json` 与 GitHub 最新版本，点开可查看更新日志并点击 **「一键更新」**。
- **一键程序更新**（Git 克隆与 ZIP 下载均支持）：
  - Git 克隆用户自动检测干净工作区后执行快进拉取（`ff-only`）；
  - ZIP 用户免 Git 通过 GitHub 源码压缩包（含 jsDelivr 镜像容灾）增量同步代码；
  - 更新过程自动跳过并保护 `data/config.json`、`data/attempts/`、`data/mistakes.json` 与 `.env`，按需自动运行 `npm install` 与前端构建，后端有改动时可在弹窗一键重启服务并刷新页面。
- **仅更新题库**：试卷库页面点击「一键同步最新题库」即可。
- **维护者发版提示**：每次发布新版本时，请同步修改根目录 `version.json` 的 `version` / `build` / `changelog` 再推送。

---

## 项目结构

```text
examforge-studio/
├── setup.bat / setup.sh    # 一键安装依赖、配置 C99 编译器并启动
├── start.bat               # 日常一键启动脚本
├── .env.example            # 环境变量配置示例（也可直接在网页设置面板配置）
├── server/                 # Express 后端 + 本地 C99 编译器沙箱 + DeepSeek 阅卷引擎
├── client/                 # React + TypeScript + Tailwind + KaTeX + CodeMirror 6 前端
└── data/
    ├── exams/              # 试卷库 JSON（支持网页「一键同步最新题库」拉取或放入新卷）
    ├── assets/             # 题目配图资源
    ├── attempts/           # 个人作答记录（已 gitignore）
    ├── mistakes.json       # 个人错题本（已 gitignore）
    └── config.json         # 个人 API 配置（已 gitignore，不含在仓库中）
```

---

## 隐私与安全说明

- 仓库内置 `.gitignore` 已默认排除 `.env`、`data/config.json`、`data/attempts/`、`data/mistakes.json` 与编译缓存目录，推送代码时不会泄露你的 API Key 或个人答题记录。
- 如需分享新还原的试卷给朋友，只需将 `data/exams/*.json` 及对应配图 `data/assets/*` 提交推送即可，朋友拉取后刷新页面立即出现在试卷库中。
