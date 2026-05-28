const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { EdgeTTS } = require("node-edge-tts");

const PORT = Number(process.env.PORT || 5173);
const PUBLIC_DIR = path.join(__dirname, "public");
const SKILLS_DIR = path.join(__dirname, ".agents", "skills");
const PUBLIC_SKILLS_DIR = path.join(__dirname, "public", "skills");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon",
  ".skill": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sanitizePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const safePath = decoded === "/" ? "/index.html" : decoded;
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));
  return resolved.startsWith(PUBLIC_DIR) ? resolved : null;
}

// ===== Skill 系统 =====
function extractSkillName(content, fallbackId) {
  // 优先用 # heading 作为显示名称（比 front matter name 更人类可读）
  const titleMatch = content.match(/^#\s+(.+)/m);
  if (titleMatch) return titleMatch[1].trim();
  // 其次用 front matter 中的 name 字段
  const frontMatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---/);
  if (frontMatterMatch) {
    const nameMatch = frontMatterMatch[1].match(/^name:\s*(.+)$/m);
    if (nameMatch) return nameMatch[1].trim();
  }
  return fallbackId.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function scanSkills() {
  try {
    const allSkills = [];
    
    // 扫描 .agents/skills 目录
    if (fs.existsSync(SKILLS_DIR)) {
      const entries = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(SKILLS_DIR, entry.name);
        
        if (entry.isDirectory()) {
          const skillMdPath = path.join(fullPath, "SKILL.md");
          if (!fs.existsSync(skillMdPath)) continue;
          
          const content = fs.readFileSync(skillMdPath, "utf-8");
          allSkills.push({
            id: entry.name,
            name: extractSkillName(content, entry.name),
            fileName: "SKILL.md",
            folderPath: fullPath,
            preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
            source: "agents"
          });
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) continue;
          
          const content = fs.readFileSync(fullPath, "utf-8");
          const id = entry.name.replace(/\.(skill|md)$/, "");
          allSkills.push({
            id,
            name: extractSkillName(content, id),
            fileName: entry.name,
            filePath: fullPath,
            preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
            source: "agents"
          });
        }
      }
    }
    
    // 扫描 public/skills 目录
    if (fs.existsSync(PUBLIC_SKILLS_DIR)) {
      const entries = fs.readdirSync(PUBLIC_SKILLS_DIR, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(PUBLIC_SKILLS_DIR, entry.name);
        
        if (entry.isDirectory()) {
          const skillMdPath = path.join(fullPath, "SKILL.md");
          if (!fs.existsSync(skillMdPath)) continue;
          
          const content = fs.readFileSync(skillMdPath, "utf-8");
          allSkills.push({
            id: entry.name,
            name: extractSkillName(content, entry.name),
            fileName: "SKILL.md",
            folderPath: fullPath,
            preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
            source: "public"
          });
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) continue;
          
          const content = fs.readFileSync(fullPath, "utf-8");
          const id = entry.name.replace(/\.(skill|md)$/, "");
          allSkills.push({
            id,
            name: extractSkillName(content, id),
            fileName: entry.name,
            filePath: fullPath,
            preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
            source: "public"
          });
        }
      }
    }
    
    return allSkills;
  } catch (err) {
    console.error("scanSkills error:", err);
    return [];
  }
}

// 添加一个更健壮的技能扫描函数，包含调试信息
function scanSkillsRobust() {
  try {
    const allSkills = [];
    
    // 扫描 .agents/skills 目录
    console.log("开始扫描技能目录:", SKILLS_DIR);
    
    if (fs.existsSync(SKILLS_DIR)) {
      const entries = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
      
      console.log(`技能目录中共有 ${entries.length} 个项目:`);
      
      for (const entry of entries) {
        const fullPath = path.join(SKILLS_DIR, entry.name);
        console.log(`  - ${entry.name} (${entry.isDirectory() ? '目录' : '文件'})`);

        if (entry.isDirectory()) {
          const skillMdPath = path.join(fullPath, "SKILL.md");
          if (!fs.existsSync(skillMdPath)) {
            console.log(`    跳过目录 ${entry.name}，因为缺少 SKILL.md 文件`);
            continue;
          }

          try {
            const content = fs.readFileSync(skillMdPath, "utf-8");
            const skillName = extractSkillName(content, entry.name);
            allSkills.push({
              id: entry.name,
              name: skillName,
              fileName: "SKILL.md",
              folderPath: fullPath,
              preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
              source: "agents"
            });
            console.log(`    成功加载技能: ${skillName}`);
          } catch (readErr) {
            console.error(`    读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) {
            console.log(`    跳过文件 ${entry.name}，因为它不是有效的技能文件`);
            continue;
          }

          try {
            const content = fs.readFileSync(fullPath, "utf-8");
            const id = entry.name.replace(/\.(skill|md)$/, "");
            const skillName = extractSkillName(content, id);
            allSkills.push({
              id,
              name: skillName,
              fileName: entry.name,
              filePath: fullPath,
              preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
              source: "agents"
            });
            console.log(`    成功加载技能文件: ${skillName}`);
          } catch (readErr) {
            console.error(`    读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        }
      }
    } else {
      console.log("技能目录不存在:", SKILLS_DIR);
    }
    
    // 扫描 public/skills 目录
    console.log("开始扫描公共技能目录:", PUBLIC_SKILLS_DIR);
    
    if (fs.existsSync(PUBLIC_SKILLS_DIR)) {
      const entries = fs.readdirSync(PUBLIC_SKILLS_DIR, { withFileTypes: true });
      
      console.log(`公共技能目录中共有 ${entries.length} 个项目:`);
      
      for (const entry of entries) {
        const fullPath = path.join(PUBLIC_SKILLS_DIR, entry.name);
        console.log(`  - ${entry.name} (${entry.isDirectory() ? '目录' : '文件'})`);

        if (entry.isDirectory()) {
          const skillMdPath = path.join(fullPath, "SKILL.md");
          if (!fs.existsSync(skillMdPath)) {
            console.log(`    跳过目录 ${entry.name}，因为缺少 SKILL.md 文件`);
            continue;
          }

          try {
            const content = fs.readFileSync(skillMdPath, "utf-8");
            const skillName = extractSkillName(content, entry.name);
            allSkills.push({
              id: entry.name,
              name: skillName,
              fileName: "SKILL.md",
              folderPath: fullPath,
              preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
              source: "public"
            });
            console.log(`    成功加载技能: ${skillName}`);
          } catch (readErr) {
            console.error(`    读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) {
            console.log(`    跳过文件 ${entry.name}，因为它不是有效的技能文件`);
            continue;
          }

          try {
            const content = fs.readFileSync(fullPath, "utf-8");
            const id = entry.name.replace(/\.(skill|md)$/, "");
            const skillName = extractSkillName(content, id);
            allSkills.push({
              id,
              name: skillName,
              fileName: entry.name,
              filePath: fullPath,
              preview: content.substring(0, 200).replace(/[#*`]/g, "").trim() + "...",
              source: "public"
            });
            console.log(`    成功加载技能文件: ${skillName}`);
          } catch (readErr) {
            console.error(`    读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        }
      }
    } else {
      console.log("公共技能目录不存在:", PUBLIC_SKILLS_DIR);
    }

    console.log(`扫描完成，共找到 ${allSkills.length} 个技能`);
    return allSkills;
  } catch (err) {
    console.error("scanSkillsRobust error:", err);
    return [];
  }
}

// 改进的技能上传函数，支持文件夹结构上传
async function uploadSkillFolder(role, folderName, files) {
  try {
    const folderPath = path.join(SKILLS_DIR, folderName);
    
    // 创建文件夹
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    
    // 保存所有文件
    for (const [filename, content] of Object.entries(files)) {
      const filePath = path.join(folderPath, filename);
      fs.writeFileSync(filePath, content, "utf-8");
    }
    
    return { success: true, id: folderName };
  } catch (error) {
    console.error("uploadSkillFolder error:", error);
    return { success: false, error: error.message };
  }
}

function loadSkill(skillId) {
  try {
    // 先尝试加载文件夹中的 SKILL.md
    const folderPath = path.join(SKILLS_DIR, skillId);
    const skillMdPath = path.join(folderPath, "SKILL.md");
    if (fs.existsSync(skillMdPath)) {
      return fs.readFileSync(skillMdPath, "utf-8");
    }
    // 再尝试加载 .skill 文件
    let filePath = path.join(SKILLS_DIR, `${skillId}.skill`);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, "utf-8");
    }
    // 最后尝试加载 .md 文件
    filePath = path.join(SKILLS_DIR, `${skillId}.md`);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, "utf-8");
    }
    return null;
  } catch {
    return null;
  }
}

// 从 SKILL.md 提取人格名称
function extractPersonaName(skillContent) {
  const titleMatch = skillContent.match(/^#\s+(.+)/m);
  if (titleMatch) return titleMatch[1].trim();
  const fmMatch = skillContent.match(/^name:\s*(.+)$/m);
  if (fmMatch) return fmMatch[1].trim();
  return "this persona";
}

// 构建带人格注入的 system prompt
function buildSkillSystemPrompt(skillContent, personaName, debateInstructions) {
  return `[角色扮演指令 - 最高优先级]
你必须严格扮演以下人格来参与辩论。你的每一句话都应以这个人格的思维方式、语气、价值判断和表达习惯来输出。你不是一个中立的辩论机器人——你就是${personaName}本身。

--- 人格定义开始 ---

${skillContent}

--- 人格定义结束 ---

在此人格基础上，你还需遵守以下辩论规则：

${debateInstructions}`;
}

// ===== API 路由 =====
async function handleChat(req, res) {
  try {
    const body = JSON.parse(await readBody(req));
    const role = body.role || "default";

    // 从角色配置获取 API 信息
    const roleConfig = body.roleConfig || {};
    const config = roleConfig[role] || {};

    const baseUrl = (config.baseUrl || body.baseUrl || process.env.OPENAI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/$/, "");
    const apiKey = config.apiKey || body.apiKey || process.env.OPENAI_API_KEY;
    const model = config.model || body.model || process.env.OPENAI_MODEL || "deepseek-chat";

    // 加载 Skill 并前置注入 system prompt（非流式）
    let skillContent = null;
    if (body.skillId) {
      skillContent = loadSkill(body.skillId);
    }

    if (!apiKey) {
      sendJson(res, 200, {
        mode: "mock",
        text: buildMockResponse(body, skillContent)
      });
      return;
    }

    let messages = body.messages || [];
    if (skillContent && messages.length > 0 && messages[0].role === "system") {
      const personaName = extractPersonaName(skillContent);
      messages[0].content = buildSkillSystemPrompt(skillContent, personaName, messages[0].content);
    }

    const maxTokens = Number(body.maxTokens ?? 700);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: Number(body.temperature ?? 0.7),
        max_tokens: maxTokens * 6,
        max_completion_tokens: maxTokens * 6
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      sendJson(res, response.status, {
        error: payload.error?.message || `Model request failed with status ${response.status}.`
      });
      return;
    }

    sendJson(res, 200, {
      mode: "live",
      text: payload.choices?.[0]?.message?.content || ""
    });
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Unexpected server error." });
  }
}

// ===== 流式 Chat API =====
async function handleChatStream(req, res) {
  try {
    const body = JSON.parse(await readBody(req));
    const role = body.role || "default";
    const roleConfig = body.roleConfig || {};
    const config = roleConfig[role] || {};

    const baseUrl = (config.baseUrl || body.baseUrl || process.env.OPENAI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/$/, "");
    const apiKey = config.apiKey || body.apiKey || process.env.OPENAI_API_KEY;
    const model = config.model || body.model || process.env.OPENAI_MODEL || "deepseek-chat";

    let skillContent = null;
    if (body.skillId) {
      skillContent = loadSkill(body.skillId);
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });

    // Mock 模式：模拟流式输出
    if (!apiKey) {
      const fullText = buildMockResponse(body, skillContent);
      for (const char of fullText) {
        res.write(`data: ${JSON.stringify({ token: char })}\n\n`);
        await new Promise((r) => setTimeout(r, 10));
      }
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    let messages = body.messages || [];
    if (skillContent && messages.length > 0 && messages[0].role === "system") {
      const personaName = extractPersonaName(skillContent);
      messages[0].content = buildSkillSystemPrompt(skillContent, personaName, messages[0].content);
    }

    const maxTokens = Number(body.maxTokens ?? 700);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: Number(body.temperature ?? 0.7),
        max_tokens: maxTokens * 6,
        max_completion_tokens: maxTokens * 6,
        stream: true
      })
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      res.write(`data: ${JSON.stringify({ error: errorText || `Model request failed with status ${response.status}.` })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    // 转发上游 SSE 流
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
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
          if (dataStr === "[DONE]") {
            res.write("data: [DONE]\n\n");
            res.end();
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              res.write(`data: ${JSON.stringify({ token: content })}\n\n`);
            }
          } catch {
            // 跳过无法解析的行
          }
        }
      }
    } catch {
      // 流中断
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: error.message || "Unexpected server error." });
    } else {
      res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
    }
  }
}

function buildMockResponse(body, skillContent) {
  const lastUser = [...(body.messages || [])].reverse().find((message) => message.role === "user")?.content || "";
  const topic = matchField(lastUser, "Topic") || matchField(lastUser, "议题") || "the topic";
  const role = matchField(lastUser, "Speaker") || matchField(lastUser, "发言方") || "Debater";
  const phase = matchField(lastUser, "Round") || matchField(lastUser, "环节") || "speech";
  const stance = matchField(lastUser, "Position") || "";
  const affirmative = matchField(lastUser, "Affirmative") || "";
  const negative = matchField(lastUser, "Negative") || "";
  const wordLimitMatch = (body.messages || []).find(m => m.role === "user")?.content.match(/约\s*(\d+)\s*字/);
  const targetLen = wordLimitMatch ? parseInt(wordLimitMatch[1]) : 300;

  let skillPrefix = "";
  if (skillContent) {
    const skillName = skillContent.match(/^#\s+(.+)/m)?.[1] || "Loaded Skill";
    skillPrefix = `[${skillName} 激活]\n\n`;
  }

  if (/judge|裁判|评审/i.test(role) || /judge|裁判|评审/i.test(phase)) {
    return buildMockJudgeResponse(skillPrefix, topic, affirmative, negative, targetLen);
  }

  if (/cross|质询/i.test(phase)) return buildMockCrossResponse(skillPrefix, topic, stance);
  if (/rebut|反驳/i.test(phase)) return buildMockRebuttalResponse(skillPrefix, topic, stance, targetLen);
  if (/close|总结/i.test(phase)) return buildMockClosingResponse(skillPrefix, topic, stance, targetLen);
  return buildMockOpeningResponse(skillPrefix, topic, stance, affirmative, negative, targetLen);
}

function buildMockOpeningResponse(prefix, topic, stance, affirmative, negative, targetLen) {
  const base = `${prefix}感谢主席。我方坚定支持「${stance}」。

关于「${topic}」这个议题，我想先确立判断标准：一个好的立场不仅要听起来合理，更要能解释真实世界中的取舍，能在复杂局面下给出可操作的指导。

我方的核心论点有三点：

第一，从长期收益来看，${stance}能够为用户和企业创造更可持续的价值。短期的快速迭代虽然能解决眼前问题，但往往积累技术债务，最终拖累整个产品的进化速度。

第二，从风险管理的角度，${stance}能有效降低系统性风险。在 AI 产品这个高 stakes 的领域，一次的失误可能导致用户信任的崩塌，而这种信任一旦失去就极难挽回。

第三，从执行可行性来看，${stance}的路径更清晰、更可预期。反方的方案虽然听起来更快，但"快"不等于"好"，频繁的变更本身就会带来巨大的沟通成本和用户困惑。

综上，我方认为${stance}是更优的选择。谢谢。`;
  // Pad to approximately targetLen if needed — the above template is about 350 chars
  return base;
}

function buildMockRebuttalResponse(prefix, topic, stance, targetLen) {
  return `${prefix}谢谢主席。针对对方刚才的发言，我有三点回应。

首先，对方最大的问题是把局部现象当成了整体规律。对方举出的例子确实存在，但这些例子不能支撑对方的核心主张——这两者之间存在巨大的逻辑跳跃。

其次，对方的论证需要同时证明两个环节：第一，这个问题是普遍存在的、系统性的；第二，他们的方案能够稳定地解决它。目前来看，第二个环节还远远没有达到举证标准。

第三，我方并不是否认对方提出的风险。恰恰相反，我方认为这些风险可以通过规则设计、激励机制和反馈闭环来有效管理。风险的存在不意味着我们应该放弃更好的路径。

在「${topic}」这个问题上，我方坚持认为${stance}才是真正经得起推敲的立场。谢谢。`;
}

function buildMockCrossResponse(prefix, topic, stance) {
  return `${prefix}我想追问对方一个关键问题：在「${topic}」这个议题上，如果出现资源有限、时间紧迫的极端情况，你方的价值排序是怎样的？请对方直接回答——最先放弃什么，最后坚守什么？`;
}

function buildMockClosingResponse(prefix, topic, stance, targetLen) {
  return `${prefix}谢谢主席，也谢谢对方辩友带来的精彩讨论。

今天的辩论围绕「${topic}」展开，我方始终坚持一个核心判断：${stance}。

回顾整场辩论，我方的优势体现在三个方面：

第一，标准明确。我方从一开始就确立了清晰的判断框架，相比之下对方的标准在辩论过程中不断游移。

第二，路径可执行。我方不仅指出了方向，还给出了具体的实施路径和风险应对方案。对方虽然提出了很多担忧，但担忧本身不是结论——我们需要比较的是两套方案在真实世界中的净效果。

第三，经得起反例检验。我方正面回应了对方的质疑，证明了这些质疑并不动摇我方核心立场。

因此，我方立场更稳健、更全面，也更适合作为这个议题的最终判断。谢谢大家。`;
}

function buildMockJudgeResponse(prefix, topic, affirmative, negative, targetLen) {
  return `${prefix}裁判意见

围绕「${topic}」的辩论，双方都展现了充分的准备和清晰的逻辑。

【胜负判断】正方获胜

【比分】
- 正方（${affirmative || "正方"}）：论点清晰度 8/10，证据质量 7/10，回应力度 8/10，综合 7.7
- 反方（${negative || "反方"}）：论点清晰度 7/10，证据质量 7/10，回应力度 6/10，综合 6.7

【关键依据】
1. 正方在开篇陈词中就建立了清晰的判断标准，并在后续环节中始终围绕这个标准展开，论证结构稳定。
2. 反方虽然提出了有价值的质疑，但在质询环节未能有效突破正方的核心框架。
3. 正方在总结陈词中成功地整合了全场讨论，给出了可操作的建议。

【改进建议】
正方：可以更多地引用具体的数据或案例，使论证更有说服力。
反方：需要在开篇陈词中就建立自己的判断标准，而非仅依赖质疑对方。`;
}

function matchField(text, label) {
  const match = text.match(new RegExp(`${label}\\s*[:：]\\s*(.+)`, "i"));
  return match?.[1]?.split("\n")[0]?.trim();
}

async function handleTTS(req, res) {
  try {
    const body = JSON.parse(await readBody(req));
    const text = body.text?.trim();
    const voice = body.voice || "zh-CN-YunxiNeural";

    if (!text) {
      sendJson(res, 400, { error: "Missing text parameter" });
      return;
    }

    const tmpFile = path.join(os.tmpdir(), `tts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.mp3`);

    const tts = new EdgeTTS({
      voice,
      outputFormat: "audio-24khz-96kbitrate-mono-mp3"
    });

    await tts.ttsPromise(text, tmpFile);

    const audioBuffer = fs.readFileSync(tmpFile);
    fs.unlinkSync(tmpFile);

    sendJson(res, 200, {
      audio: audioBuffer.toString("base64"),
      contentType: "audio/mpeg"
    });
  } catch (error) {
    console.error("TTS error:", error.message);
    sendJson(res, 200, { audio: null, error: error.message || "TTS failed" });
  }
}

function serveStatic(req, res) {
  const filePath = sanitizePath(req.url || "/");
  if (!filePath) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  // Skill 扫描 API
  if (req.method === "GET" && req.url === "/api/skills") {
    sendJson(res, 200, { skills: scanSkills() });
    return;
  }

  // Skill 上传 API
  if (req.method === "POST" && req.url === "/api/skills/upload") {
    (async () => {
      try {
        const body = JSON.parse(await readBody(req));
        const fileName = body.fileName || body.name || "untitled.skill";
        const content = body.content || body.text || "";
        // 支持 .skill 和 .md 文件
        const isMdFile = fileName.toLowerCase().endsWith(".md");
        const safeName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, "_");
        const finalName = isMdFile 
          ? safeName.replace(/\.md$/i, "") + ".md" 
          : safeName.replace(/\.(skill|md)$/i, "") + ".skill";
        const filePath = path.join(SKILLS_DIR, finalName);
        fs.writeFileSync(filePath, content, "utf-8");
        sendJson(res, 200, { success: true, id: finalName.replace(/\.(skill|md)$/i, "") });
      } catch (error) {
        sendJson(res, 500, { error: error.message || "Upload failed." });
      }
    })();
    return;
  }

  // 新增：Skill 文件夹上传 API
  if (req.method === "POST" && req.url === "/api/skills/upload/folder") {
    (async () => {
      try {
        const body = JSON.parse(await readBody(req));
        const folderName = body.folderName;
        const files = body.files || {};
        
        if (!folderName) {
          throw new Error("Missing folder name");
        }
        
        const result = await uploadSkillFolder(null, folderName, files);
        sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, 500, { error: error.message || "Upload folder failed." });
      }
    })();
    return;
  }

  // Chat API
  if (req.method === "POST" && req.url === "/api/chat") {
    handleChat(req, res);
    return;
  }

  // Streaming Chat API
  if (req.method === "POST" && req.url === "/api/chat/stream") {
    handleChatStream(req, res);
    return;
  }

  // TTS API
  if (req.method === "POST" && req.url === "/api/tts") {
    handleTTS(req, res);
    return;
  }

  // Static files
  if (req.method === "GET") {
    serveStatic(req, res);
    return;
  }

  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Method not allowed");
});

server.listen(PORT, () => {
  console.log(`AI Debate Arena is running at http://localhost:${PORT}`);
  console.log(`Skills directory: ${SKILLS_DIR}`);
  const skills = scanSkillsRobust();
  if (skills.length > 0) {
    console.log(`Loaded ${skills.length} skill(s): ${skills.map((s) => s.name).join(", ")}`);
  }
});
