# AI Debate Arena

## 项目概述

本地 AI 辩论应用，正方/反方/裁判围绕议题自动完成多轮辩论。纯 Node.js 后端 + 原生 JS 前端，零框架依赖。

## 启动方式

```bash
npm start        # 启动服务器 → http://localhost:5173
```

**重要**：不能直接用 `file://` 协议打开 `index.html`，必须通过 localhost 访问，否则 API 请求会 404。

## 技术架构

- **后端** `server.js`：Node.js 内置 `http` 模块，无 Express
- **前端** `public/`：原生 HTML/CSS/JS，零框架
- **API 格式**：OpenAI-compatible `/chat/completions`，支持任意兼容服务（DeepSeek、OpenAI、Qwen 等）
- **模型切换**：在页面右侧角色配置中填写 Base URL + API Key + 模型名即可切换
- **模拟模式**：无 API Key 时自动使用内置 mock 回复

### 关键 API 端点

| 端点 | 方法 | 用途 |
|---|---|---|
| `/api/chat` | POST | 非流式辩论生成 |
| `/api/chat/stream` | POST | 流式辩论生成（SSE） |
| `/api/tts` | POST | TTS 语音合成（Edge TTS） |
| `/api/skills` | GET | 扫描本地技能列表 |
| `/api/skills/upload` | POST | 上传技能文件 |

### 流式输出机制

- 前端 `app.js:requestAiSpeech()` 中，流式路径使用 `response.body.getReader()` 逐 token 读取 SSE
- 每个 token 通过 `updateMessageText()` 实时更新 DOM
- `buildMockResponse()` 按 6 个辩论阶段生成不同模板的模拟回复

## 项目结构

```
├── server.js              # 后端：静态文件 + API 路由 + Skill 系统 + TTS
├── package.json
├── public/
│   ├── index.html         # 主页面：辩论舞台 + 控制面板
│   ├── app.js             # 前端逻辑：辩论流程 + API 调用 + TTS
│   ├── styles.css         # 赛博朋克风格样式
│   └── poster.html        # 海报页面
├── .agents/skills/        # Skill 定义（SKILL.md 格式）
└── .claude/skills/        # Claude Code 用的 skill 副本
```

## 辩论流程

1. `buildPlan()` 生成 flat 数组：开篇(正/反) → 反驳+质询(每轮正/反) → 总结(正/反) → 裁判
2. `runNextTurn()` 逐个执行，调用 `requestAiSpeech()` 获取 AI 回复
3. 自动朗读开启时，每条消息播放完毕后 `await playTts()` 等待音频结束，再进入下一轮

## Skill / 人格系统

- Skill 文件位于 `.agents/skills/`，格式为 `SKILL.md`
- `extractPersonaName()` 从 `# heading` 或 front matter 提取人格名称
- `buildSkillSystemPrompt()` 将人格定义前置注入 system prompt，用强指令要求模型扮演该人格
- Windows 上 `.claude/skills/` 使用目录副本（非 symlink），因为 MSYS2 symlink 路径对原生 Node.js 不可见

## Token 限制修复

中文约 1.5-2.5 tokens/字。`max_tokens` 和 `max_completion_tokens` 设置为 `maxTokens * 6`（非 `* 2`）。
Prompt 中显式要求 "必须完整结束，不能说到一半就停"。

## TTS 语音系统（claude-feat-tts 分支）

- 使用 `node-edge-tts`（免费，调用微软 Edge 神经网络 TTS）
- 8 个中文语音可选：云希/云扬/云健/云夏/云泽（男声），晓晓/晓伊/晓秋（女声）
- 默认映射：正方=云希，反方=云扬，裁判=晓秋
- 支持自动朗读（全局开关）和手动播放（每条消息的 ▶ 按钮）
- `playTts()` 返回 Promise，等待 `audio.onended` 后才 resolve，确保顺序播放不重叠
- TTS 失败静默忽略，不阻断辩论流程

## Git 分支

- `main` — 稳定版本
- `claude-feat-switch` — 模型切换 + token 限制修复 + skill 系统
- `claude-feat-tts` — TTS 语音功能
- `Cline-test` — Cline 1.1.0 测试分支
