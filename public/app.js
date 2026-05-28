const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const elements = {
  topic: $("#topic"),
  sideA: $("#sideA"),
  sideB: $("#sideB"),
  roundCount: $("#roundCount"),
  judgeCriteria: $("#judgeCriteria"),
  maxTokens: $("#maxTokens"),
  transcript: $("#transcript"),
  currentRound: $("#currentRound"),
  progressLabel: $("#progressLabel"),
  modeLabel: $("#modeLabel"),
  startDebate: $("#startDebate"),
  nextTurn: $("#nextTurn"),
  autoRun: $("#autoRun"),
  resetDebate: $("#resetDebate"),
  exportMarkdown: $("#exportMarkdown"),
  exportJson: $("#exportJson"),
  autoPlayToggle: $("#autoPlayToggle"),
  template: $("#messageTemplate")
};

const STORAGE_KEY = "ai-debate-arena-settings-v3";

const ROLES = ["affirmative", "negative", "judge"];

const DEFAULT_TTS_VOICES = {
  affirmative: "zh-CN-YunxiNeural",
  negative: "zh-CN-YunyangNeural",
  judge: "zh-CN-XiaoqiuNeural"
};

let state = {
  plan: [],
  turnIndex: 0,
  transcript: [],
  running: false,
  liveResponses: false,
  activeRole: "affirmative",
  skills: [],
  ttsEnabled: false
};

// ===== 角色配置读取 =====
function getRoleConfig(role) {
  return {
    name: $(`#${role}Name`)?.value || role,
    live: $(`#${role}Live`)?.checked || false,
    apiKey: $(`#${role}ApiKey`)?.value?.trim() || "",
    baseUrl: $(`#${role}BaseUrl`)?.value?.trim() || "https://api.deepseek.com/v1",
    model: $(`#${role}Model`)?.value?.trim() || "deepseek-chat",
    temperature: Number($(`#${role}Temperature`)?.value || 0.7),
    skillId: $(`#${role}Skill`)?.value || "",
    ttsVoice: $(`#${role}TtsVoice`)?.value || DEFAULT_TTS_VOICES[role]
  };
}

function getAllRoleConfigs() {
  const configs = {};
  ROLES.forEach((role) => {
    configs[role] = getRoleConfig(role);
  });
  return configs;
}

function getSettings() {
  return {
    topic: elements.topic.value.trim(),
    sideA: elements.sideA.value.trim(),
    sideB: elements.sideB.value.trim(),
    roundCount: clamp(Number(elements.roundCount.value), 1, 3),
    judgeCriteria: elements.judgeCriteria.value.trim(),
    maxTokens: Number(elements.maxTokens.value || 520),
    roleConfigs: getAllRoleConfigs()
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value || min, min), max);
}

function saveSettings() {
  const settings = getSettings();
  const toSave = { ...settings, ttsEnabled: state.ttsEnabled };
  ROLES.forEach((role) => {
    if (toSave.roleConfigs[role]) {
      toSave.roleConfigs[role].apiKey = "";
    }
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
}

function loadSettings() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return;
  try {
    const settings = JSON.parse(saved);
    if (settings.topic) elements.topic.value = settings.topic;
    if (settings.sideA) elements.sideA.value = settings.sideA;
    if (settings.sideB) elements.sideB.value = settings.sideB;
    if (settings.roundCount) elements.roundCount.value = settings.roundCount;
    if (settings.judgeCriteria) elements.judgeCriteria.value = settings.judgeCriteria;
    if (settings.maxTokens) elements.maxTokens.value = settings.maxTokens;

    if (settings.roleConfigs) {
      ROLES.forEach((role) => {
        const config = settings.roleConfigs[role];
        if (!config) return;
        if (config.name) $(`#${role}Name`).value = config.name;
        if (config.baseUrl) $(`#${role}BaseUrl`).value = config.baseUrl;
        if (config.model) $(`#${role}Model`).value = config.model;
        if (config.temperature) $(`#${role}Temperature`).value = config.temperature;
        if (config.skillId) $(`#${role}Skill`).value = config.skillId;
        if (config.ttsVoice) $(`#${role}TtsVoice`).value = config.ttsVoice;
      });
    }
    if (typeof settings.ttsEnabled === "boolean") {
      state.ttsEnabled = settings.ttsEnabled;
      updateAutoPlayButton();
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

// ===== 协议检测 =====
const IS_FILE_PROTOCOL = window.location.protocol === "file:";
const SERVER_URL = "http://localhost:5173";

if (IS_FILE_PROTOCOL) {
  document.addEventListener("DOMContentLoaded", () => {
    const banner = document.getElementById("fileProtocolWarning");
    if (banner) {
      banner.style.display = "block";
      banner.querySelector(".server-url").textContent = SERVER_URL;
    }
  });
}

// ===== Skill 系统 =====
async function scanSkills() {
  if (IS_FILE_PROTOCOL) {
    console.warn("技能扫描需要服务器，请通过 " + SERVER_URL + " 访问");
    return false;
  }
  try {
    const res = await fetch("/api/skills");
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    state.skills = data.skills || [];
    updateSkillDropdowns();
    return true;
  } catch (error) {
    console.error("Failed to scan skills:", error);
    toast("技能扫描失败: " + error.message);
    return false;
  }
}

function updateSkillDropdowns() {
  ROLES.forEach((role) => {
    const select = $(`#${role}Skill`);
    if (!select) return;
    const currentValue = select.value;
    select.innerHTML = '<option value="">-- 无 Skill --</option>';
    state.skills.forEach((skill) => {
      const option = document.createElement("option");
      option.value = skill.id;
      option.textContent = skill.name;
      select.appendChild(option);
    });
    if (currentValue) select.value = currentValue;
  });
}

async function uploadSkillFile(role, file) {
  try {
    const content = await file.text();
    const res = await fetch("/api/skills/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, content })
    });
    const data = await res.json();
    if (data.success) {
      toast(`Skill "${file.name}" 上传成功`);
      await scanSkills();
      const select = $(`#${role}Skill`);
      if (select) select.value = data.id;
      saveSettings();
    } else {
      toast(`上传失败: ${data.error}`);
    }
  } catch (error) {
    toast(`上传失败: ${error.message}`);
  }
}

// 新增：支持文件夹上传的函数
async function uploadSkillFolder(role, folderName, files) {
  try {
    const res = await fetch("/api/skills/upload/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        folderName: folderName,
        files: files
      })
    });
    const data = await res.json();
    if (data.success) {
      toast(`Skill 文件夹 "${folderName}" 上传成功`);
      await scanSkills();
      const select = $(`#${role}Skill`);
      if (select) select.value = data.id;
      saveSettings();
    } else {
      toast(`上传失败: ${data.error}`);
    }
  } catch (error) {
    toast(`上传失败: ${error.message}`);
  }
}

// ===== 角色 Tab 切换 =====
function setupRoleTabs() {
  $$(".role-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const role = tab.dataset.role;
      $$(".role-tab").forEach((t) => t.classList.remove("active"));
      $$(".role-config").forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      const config = $(`.role-config[data-role="${role}"]`);
      if (config) config.classList.add("active");
      state.activeRole = role;
    });
  });
}

// ===== Skill 上传监听 =====
function setupSkillUploads() {
  ROLES.forEach((role) => {
    const input = $(`#uploadSkill${role.charAt(0).toUpperCase() + role.slice(1)}`);
    if (input) {
      input.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) uploadSkillFile(role, file);
      });
    }
  });
}

// ===== Skill 刷新按钮 =====
function setupSkillRefresh() {
  ROLES.forEach((role) => {
    const btn = $(`#refreshSkills${role.charAt(0).toUpperCase() + role.slice(1)}`);
    if (btn) {
      btn.addEventListener("click", () => {
        scanSkills();
        toast("已扫描本地 Skill");
      });
    }
  });
}

// ===== TTS 语音播放 =====
async function playTts(text, role) {
  if (!text || text.length < 2) return;
  const voice = getRoleConfig(role).ttsVoice || DEFAULT_TTS_VOICES[role];

  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice })
    });
    const data = await res.json();
    if (!data.audio) return;

    const audio = new Audio(`data:${data.contentType};base64,${data.audio}`);
    await new Promise((resolve) => {
      audio.onended = resolve;
      audio.onerror = resolve;
      audio.play().catch(resolve);
    });
  } catch {
    // TTS 失败不阻断辩论
  }
}

function updateAutoPlayButton() {
  if (!elements.autoPlayToggle) return;
  const span = elements.autoPlayToggle.querySelector("span");
  if (state.ttsEnabled) {
    elements.autoPlayToggle.classList.add("active");
    elements.autoPlayToggle.title = "自动朗读（开启中）";
    if (span) span.textContent = "🔊";
  } else {
    elements.autoPlayToggle.classList.remove("active");
    elements.autoPlayToggle.title = "自动朗读（关闭中）";
    if (span) span.textContent = "🔇";
  }
}

// ===== 辩论逻辑 =====
function buildPlan(settings) {
  const plan = [
    { phase: "开篇陈词", speaker: "正方", side: "A", stance: settings.sideA },
    { phase: "开篇陈词", speaker: "反方", side: "B", stance: settings.sideB }
  ];

  for (let i = 1; i <= settings.roundCount; i += 1) {
    plan.push(
      { phase: `第 ${i} 轮反驳`, speaker: "正方", side: "A", stance: settings.sideA },
      { phase: `第 ${i} 轮反驳`, speaker: "反方", side: "B", stance: settings.sideB },
      { phase: `第 ${i} 轮质询`, speaker: "正方", side: "A", stance: settings.sideA },
      { phase: `第 ${i} 轮质询`, speaker: "反方", side: "B", stance: settings.sideB }
    );
  }

  plan.push(
    { phase: "总结陈词", speaker: "正方", side: "A", stance: settings.sideA },
    { phase: "总结陈词", speaker: "反方", side: "B", stance: settings.sideB },
    { phase: "裁判点评", speaker: "裁判", side: "judge", stance: "中立裁判" }
  );

  return plan;
}

function startDebate() {
  const settings = getSettings();
  if (!settings.topic) {
    toast("请先填写辩题。");
    return;
  }

  state = {
    plan: buildPlan(settings),
    turnIndex: 0,
    transcript: [],
    running: false,
    liveResponses: false,
    activeRole: state.activeRole,
    skills: state.skills,
    ttsEnabled: state.ttsEnabled
  };

  elements.transcript.classList.remove("empty");
  elements.transcript.innerHTML = "";
  elements.nextTurn.disabled = false;
  elements.autoRun.disabled = false;
  updateStatus();
  runNextTurn();
}

async function runNextTurn() {
  if (state.running || state.turnIndex >= state.plan.length) return false;

  state.running = true;
  setActionState(false);

  const settings = getSettings();
  const turn = state.plan[state.turnIndex];
  const loadingId = addMessage({
    speaker: turn.speaker,
    phase: turn.phase,
    side: turn.side,
    text: "正在思考..."
  });

  try {
    const text = await requestAiSpeech(settings, turn, loadingId);
    updateMessage(loadingId, text);

    // 自动朗读（等待播放完毕再进入下一轮）
    const role = turn.side === "A" ? "affirmative" : turn.side === "B" ? "negative" : "judge";
    if (state.ttsEnabled) await playTts(text, role);

    state.transcript.push({
      speaker: turn.speaker,
      phase: turn.phase,
      side: turn.side,
      text,
      at: new Date().toISOString()
    });
    state.turnIndex += 1;
    saveSettings();

    // 辩论完成时自动保存
    if (state.turnIndex >= state.plan.length) {
      saveDebateToHistory();
    }

    return true;
  } catch (error) {
    updateMessage(loadingId, `生成失败：${error.message}`);
    toast(error.message);
    return false;
  } finally {
    state.running = false;
    setActionState(true);
    updateStatus();
  }
}

async function runAll() {
  while (state.turnIndex < state.plan.length) {
    const completed = await runNextTurn();
    if (!completed) break;
  }
}

function setActionState(enabled) {
  const complete = state.turnIndex >= state.plan.length;
  elements.nextTurn.disabled = !enabled || complete;
  elements.autoRun.disabled = !enabled || complete;
  elements.startDebate.disabled = !enabled;
}

async function requestAiSpeech(settings, turn, loadingId) {
  const messages = buildMessages(settings, turn);
  const role = turn.side === "A" ? "affirmative" : turn.side === "B" ? "negative" : "judge";
  const roleConfig = settings.roleConfigs[role] || {};
  const shouldUseLive = roleConfig.live && roleConfig.apiKey;

  // 非流式路径
  if (!shouldUseLive) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role,
        roleConfig: settings.roleConfigs,
        messages,
        apiKey: "",
        baseUrl: roleConfig.baseUrl,
        model: roleConfig.model,
        temperature: roleConfig.temperature,
        maxTokens: settings.maxTokens,
        skillId: roleConfig.skillId || null
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "AI 请求失败。");
    state.liveResponses ||= payload.mode === "live";
    return payload.text || "没有生成内容。";
  }

  // 流式路径
  state.liveResponses = true;
  const response = await fetch("/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role,
      roleConfig: settings.roleConfigs,
      messages,
      apiKey: roleConfig.apiKey,
      baseUrl: roleConfig.baseUrl,
      model: roleConfig.model,
      temperature: roleConfig.temperature,
      maxTokens: settings.maxTokens,
      skillId: roleConfig.skillId || null
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || `Stream request failed with status ${response.status}.`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === "[DONE]") break;

      try {
        const parsed = JSON.parse(dataStr);
        if (parsed.error) throw new Error(parsed.error);
        if (parsed.token) {
          fullText += parsed.token;
          updateMessageText(loadingId, fullText);
        }
      } catch (e) {
        if (e.message && !e.message.includes("JSON")) throw e;
      }
    }
  }

  return fullText || "没有生成内容。";
}

function buildMessages(settings, turn) {
  const priorTranscript = state.transcript
    .map((entry) => `${entry.phase}｜${entry.speaker}：${entry.text}`)
    .join("\n\n");

  const isJudge = turn.side === "judge";
  const wordLimit = settings.maxTokens || 520;
  const system = isJudge
    ? `You are a strict debate judge. You MUST write a complete judgment of approximately ${wordLimit} Chinese characters. Structure: (1) Winner announcement, (2) Score breakdown for each side on clarity/evidence/rebuttal, (3) Key deciding reasons, (4) Improvement suggestions for both sides. Respond in Chinese. Do NOT use markdown formatting. Make sure your response is COMPLETE — never end mid-sentence.`
    : `You are a skilled debate agent. You MUST write a complete speech of approximately ${wordLimit} Chinese characters. Structure your response as: (1) Opening framing, (2) 2-3 core arguments with examples, (3) Rebuttal of the opponent's strongest point, (4) Strong closing. Argue forcefully but fairly, and avoid fabricating statistics. Respond in Chinese. Do NOT use markdown formatting. CRITICAL: Your response MUST be complete and end with a proper conclusion — never stop mid-sentence or mid-argument.`;

  const user = [
    `Topic: ${settings.topic}`,
    `Round: ${turn.phase}`,
    `Speaker: ${turn.speaker}`,
    `Position: ${turn.stance}`,
    `Affirmative: ${settings.sideA}`,
    `Negative: ${settings.sideB}`,
    `Judge Criteria: ${settings.judgeCriteria}`,
    `Required length: Write a COMPLETE speech of approximately ${wordLimit} Chinese characters. Finish your entire argument with a proper ending.`,
    priorTranscript ? `Transcript so far:\n${priorTranscript}` : "Transcript so far: none",
    isJudge
      ? "输出要求：给出一份完整的裁判意见，包含胜负判断、比分、关键理由和改进建议。完成后用自然语气收尾，不要在中途截断。"
      : `输出要求：写一篇完整的辩论发言，约${wordLimit}字。结构：开篇框架 → 2-3个核心论点配例子 → 反驳对方最强论点 → 有力收尾。必须完整结束，不能说到一半就停。`
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user }
  ];
}

function addMessage(entry) {
  const id = crypto.randomUUID();
  const node = elements.template.content.firstElementChild.cloneNode(true);
  node.dataset.id = id;
  node.dataset.role = entry.side === "A" ? "affirmative" : entry.side === "B" ? "negative" : "judge";
  node.classList.toggle("side-b", entry.side === "B");
  node.classList.toggle("judge", entry.side === "judge");
  node.querySelector(".speaker").textContent = entry.speaker;
  node.querySelector(".round").textContent = entry.phase;
  node.querySelector(".message-body").textContent = entry.text;
  elements.transcript.appendChild(node);
  elements.transcript.scrollTop = elements.transcript.scrollHeight;
  return id;
}

function updateMessage(id, text) {
  const node = elements.transcript.querySelector(`[data-id="${id}"]`);
  if (!node) return;
  node.querySelector(".message-body").textContent = text;
  elements.transcript.scrollTop = elements.transcript.scrollHeight;
}

function updateMessageText(id, text) {
  const node = elements.transcript.querySelector(`[data-id="${id}"]`);
  if (!node) return;
  node.querySelector(".message-body").textContent = text;
  elements.transcript.scrollTop = elements.transcript.scrollHeight;
}

function updateStatus() {
  const current = state.plan[state.turnIndex];
  elements.currentRound.textContent = current ? `${current.phase}｜${current.speaker}` : "已完成";
  elements.progressLabel.textContent = `${Math.min(state.turnIndex, state.plan.length)} / ${state.plan.length}`;
  elements.modeLabel.textContent = state.liveResponses ? "真实模型" : "模拟 AI";
}

function resetDebate() {
  state = {
    plan: [],
    turnIndex: 0,
    transcript: [],
    running: false,
    liveResponses: false,
    activeRole: state.activeRole,
    skills: state.skills,
    ttsEnabled: state.ttsEnabled
  };
  elements.transcript.classList.add("empty");
  elements.transcript.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">⚡</div>
      <h2>设置议题后开始辩论</h2>
      <p>双方 AI 会按开篇、反驳、质询、总结和裁判点评推进。<br>没有 API key 时也能先用模拟模式跑完整流程。</p>
    </div>
  `;
  elements.nextTurn.disabled = true;
  elements.autoRun.disabled = true;
  elements.startDebate.disabled = false;
  updateStatus();
}

function exportMarkdown() {
  if (!state.transcript.length) {
    toast("还没有辩论记录可导出。");
    return;
  }

  const settings = getSettings();
  const content = [
    `# AI Debate Arena`,
    "",
    `辩题：${settings.topic}`,
    "",
    `正方：${settings.sideA}`,
    "",
    `反方：${settings.sideB}`,
    "",
    ...state.transcript.flatMap((entry) => [
      `## ${entry.phase}｜${entry.speaker}`,
      "",
      entry.text,
      ""
    ])
  ].join("\n");

  downloadFile("ai-debate-transcript.md", content, "text/markdown;charset=utf-8");
}

function exportJson() {
  if (!state.transcript.length) {
    toast("还没有辩论记录可导出。");
    return;
  }

  downloadFile(
    "ai-debate-transcript.json",
    JSON.stringify({ settings: getSettings(), transcript: state.transcript }, null, 2),
    "application/json;charset=utf-8"
  );
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 2800);
}

// ===== 辩论历史持久化 =====
const HISTORY_KEY = "ai-debate-history";

function saveDebateToHistory() {
  if (!state.transcript.length) return;
  const settings = getSettings();
  const record = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    topic: settings.topic,
    sideA: settings.sideA,
    sideB: settings.sideB,
    createdAt: new Date().toISOString(),
    transcript: [...state.transcript]
  };

  const history = getHistory();
  history.unshift(record);
  // 最多保留 20 条
  if (history.length > 20) history.length = 20;
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistoryList();
  toast("辩论记录已保存");
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function loadDebateFromHistory(id) {
  const history = getHistory();
  const record = history.find((r) => r.id === id);
  if (!record) return;

  // 恢复议题设置
  elements.topic.value = record.topic;
  elements.sideA.value = record.sideA;
  elements.sideB.value = record.sideB;

  // 恢复到 state
  state.transcript = record.transcript;
  state.turnIndex = record.transcript.length;
  state.plan = buildPlan(getSettings());
  state.running = false;
  state.liveResponses = false;

  // 渲染记录
  elements.transcript.classList.remove("empty");
  elements.transcript.innerHTML = "";
  record.transcript.forEach((entry) => {
    const id = crypto.randomUUID();
    const node = elements.template.content.firstElementChild.cloneNode(true);
    node.dataset.id = id;
    node.dataset.role = entry.side === "A" ? "affirmative" : entry.side === "B" ? "negative" : "judge";
    node.classList.toggle("side-b", entry.side === "B");
    node.classList.toggle("judge", entry.side === "judge");
    node.querySelector(".speaker").textContent = entry.speaker;
    node.querySelector(".round").textContent = entry.phase;
    node.querySelector(".message-body").textContent = entry.text;
    elements.transcript.appendChild(node);
  });

  elements.nextTurn.disabled = true;
  elements.autoRun.disabled = true;
  elements.startDebate.disabled = false;
  updateStatus();
  toast(`已加载：${record.topic}`);
}

function deleteHistoryRecord(id) {
  const history = getHistory().filter((r) => r.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistoryList();
  toast("已删除记录");
}

function renderHistoryList() {
  const container = document.getElementById("historyList");
  if (!container) return;
  const history = getHistory();

  if (!history.length) {
    container.innerHTML = '<p class="history-empty">暂无历史记录</p>';
    return;
  }

  container.innerHTML = history
    .map(
      (record) => `
    <div class="history-item">
      <div class="history-meta">
        <span class="history-topic">${escapeHtml(record.topic)}</span>
        <span class="history-date">${new Date(record.createdAt).toLocaleDateString("zh-CN")}</span>
      </div>
      <div class="history-actions">
        <button class="history-load" data-id="${record.id}">加载</button>
        <button class="history-delete" data-id="${record.id}">删除</button>
      </div>
    </div>`
    )
    .join("");

  container.querySelectorAll(".history-load").forEach((btn) => {
    btn.addEventListener("click", () => loadDebateFromHistory(btn.dataset.id));
  });
  container.querySelectorAll(".history-delete").forEach((btn) => {
    btn.addEventListener("click", () => deleteHistoryRecord(btn.dataset.id));
  });
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ===== 事件绑定 =====
document.addEventListener("input", (event) => {
  if (event.target.closest("#settingsForm")) saveSettings();
});

elements.startDebate.addEventListener("click", startDebate);
elements.nextTurn.addEventListener("click", runNextTurn);
elements.autoRun.addEventListener("click", runAll);

// 自动朗读切换
elements.autoPlayToggle.addEventListener("click", () => {
  state.ttsEnabled = !state.ttsEnabled;
  updateAutoPlayButton();
  saveSettings();
});

// 消息上的播放按钮（事件委托）
elements.transcript.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-action='speak']");
  if (!btn) return;
  const msg = btn.closest(".message");
  if (!msg) return;
  const text = msg.querySelector(".message-body").textContent;
  const role = msg.dataset.role || "affirmative";
  playTts(text, role);
});
elements.resetDebate.addEventListener("click", resetDebate);
elements.exportMarkdown.addEventListener("click", exportMarkdown);
elements.exportJson.addEventListener("click", exportJson);

// 初始化
setupRoleTabs();
setupSkillUploads();
setupSkillRefresh();
loadSettings();
scanSkills();
updateStatus();
renderHistoryList();