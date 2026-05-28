const http = require("http");
const fs = require("fs");
const path = require("path");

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
            // 尝试读取其他可能的文件
            try {
              const files = fs.readdirSync(fullPath);
              console.log(`    目录中的文件: ${files.join(', ')}`);
            } catch (listErr) {
              console.error(`    列出目录文件失败 ${entry.name}:`, listErr.message);
            }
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
            // 尝试读取其他可能的文件
            try {
              const files = fs.readdirSync(fullPath);
              console.log(`    目录中的文件: ${files.join(', ')}`);
            } catch (listErr) {
              console.error(`    列出目录文件失败 ${entry.name}:`, listErr.message);
            }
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
    // 记录更详细的错误信息
    console.error("Error stack:", err.stack);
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
    console.log("尝试加载技能:", skillId);
    // 先尝试加载文件夹中的 SKILL.md
    const folderPath = path.join(SKILLS_DIR, skillId);
    const skillMdPath = path.join(folderPath, "SKILL.md");
    if (fs.existsSync(skillMdPath)) {
      console.log("从文件夹加载技能:", skillMdPath);
      return fs.readFileSync(skillMdPath, "utf-8");
    }
    // 再尝试加载 .skill 文件
    let filePath = path.join(SKILLS_DIR, `${skillId}.skill`);
    if (fs.existsSync(filePath)) {
      console.log("从 .skill 文件加载技能:", filePath);
      return fs.readFileSync(filePath, "utf-8");
    }
    // 最后尝试加载 .md 文件
    filePath = path.join(SKILLS_DIR, `${skillId}.md`);
    if (fs.existsSync(filePath)) {
      console.log("从 .md 文件加载技能:", filePath);
      return fs.readFileSync(filePath, "utf-8");
    }
    console.log("未找到技能:", skillId);
    return null;
  } catch (error) {
    console.error("加载技能失败:", skillId, error.message);
    return null;
  }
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

    // 加载 Skill
    let skillContent = null;
    if (body.skillId) {
      console.log("正在加载技能:", body.skillId);
      skillContent = loadSkill(body.skillId);
      console.log("技能加载结果:", !!skillContent);
    }

    if (!apiKey) {
      sendJson(res, 200, {
        mode: "mock",
        text: buildMockResponse(body, skillContent)
      });
      return;
    }

    // 如果有 Skill，将其注入到 system prompt
    let messages = body.messages || [];
    if (skillContent && messages.length > 0 && messages[0].role === "system") {
      messages[0].content += `\n\n---\n\nYou are using a loaded skill profile. Follow this persona guide:\n\n${skillContent}`;
    }

    // 设置 max_tokens 为 maxTokens 的 2 倍，确保模型有足够空间输出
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
        max_tokens: maxTokens * 2,
        max_completion_tokens: maxTokens * 2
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
    console.error("handleChat error:", error);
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
      messages[0].content += `\n\n---\n\nYou are using a loaded skill profile. Follow this persona guide:\n\n${skillContent}`;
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
        max_tokens: maxTokens * 2,
        max_completion_tokens: maxTokens * 2,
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

  let skillPrefix = "";
  if (skillContent) {
    const skillName = skillContent.match(/^#\s+(.+)/m)?.[1] || "Loaded Skill";
    skillPrefix = `[${skillName} 激活]\n\n`;
  }

  if (/judge|裁判|评审/i.test(role) || /judge|裁判|评审/i.test(phase)) {
    return `${skillPrefix}裁判意见：围绕"${topic}"，双方都提出了可比较的理由。\n\n胜方：暂定为论证更具体、回应更直接的一方。\n\n关键依据：1. 是否定义清楚；2. 是否回应对方最强论点；3. 是否给出可检验的例子。\n\n改进建议：下一轮应减少抽象判断，补充数据、案例或边界条件。`;
  }

  const openings = [
    `${skillPrefix}我方在"${topic}"上主张先把判断标准说清楚：一个好立场不仅要听起来合理，还要能解释真实场景中的取舍。\n\n核心论点有三点。第一，它能带来更高的长期收益；第二，它降低了系统性风险；第三，它比反方方案更容易执行。`,
    `${skillPrefix}我也承认对方可能会强调短期成本，但短期摩擦不等于长期不可行。真正要比较的是总成本，而不是眼前最显眼的成本。`
  ];

  const rebuttals = [
    `${skillPrefix}针对对方在"${topic}"上的说法，我认为最大问题是把局部现象当成整体规律。\n\n对方的论证需要证明两个环节：这个问题普遍存在，以及他们的方案能稳定解决它。现在看，第二个环节还没有被充分证明。`,
    `${skillPrefix}我方不是否认风险，而是认为风险可以通过规则、激励和反馈机制管理。`
  ];

  const cross = [
    `${skillPrefix}我想追问一个问题：在"${topic}"中，如果出现资源有限、时间紧迫的情况，你方标准如何排序？`,
    `${skillPrefix}如果你方承认存在例外，那么例外的边界在哪里？谁来判断？`
  ];

  const closing = [
    `${skillPrefix}总结来说，关于"${topic}"，我方的优势在于标准明确、路径可执行、能处理反例。\n\n对方提出的担忧值得重视，但担忧本身不是结论。我们需要比较两套方案在真实世界中的净效果。`,
    `${skillPrefix}因此，我方立场更稳健，也更适合作为最终判断。`
  ];

  const bank = /cross|质询/i.test(phase)
    ? cross
    : /rebut|反驳/i.test(phase)
      ? rebuttals
      : /close|总结/i.test(phase)
        ? closing
        : openings;

  return bank[Math.floor(Math.random() * bank.length)];
}

function matchField(text, label) {
  const match = text.match(new RegExp(`${label}\\s*[:：]\\s*(.+)`, "i"));
  return match?.[1]?.split("\n")[0]?.trim();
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
