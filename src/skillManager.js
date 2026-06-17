// 技能管理模块
const fs = require("fs");
const path = require("path");

const SKILLS_DIR = path.join(__dirname, "..", ".agents", "skills");
const PUBLIC_SKILLS_DIR = path.join(__dirname, "..", "public", "skills");

/**
 * 从技能内容中提取名称
 * @param {string} content - 技能内容
 * @param {string} fallbackId - 备用ID
 * @returns {string} 技能名称
 */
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

/**
 * 扫描所有技能
 * @returns {Array} 技能数组
 */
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
          } catch (readErr) {
            console.error(`读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) continue;
          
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
          } catch (readErr) {
            console.error(`读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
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
          } catch (readErr) {
            console.error(`读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        } else if (entry.isFile()) {
          const isSkill = entry.name.endsWith(".skill");
          const isMd = entry.name.endsWith(".md") && entry.name !== "SKILL.md";
          if (!isSkill && !isMd) continue;
          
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
          } catch (readErr) {
            console.error(`读取技能文件失败 ${entry.name}:`, readErr.message);
            continue;
          }
        }
      }
    }
    
    return allSkills;
  } catch (err) {
    console.error("scanSkills error:", err);
    return [];
  }
}

/**
 * 加载指定技能
 * @param {string} skillId - 技能ID
 * @returns {string|null} 技能内容或null
 */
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

/**
 * 从 SKILL.md 提取人格名称
 * @param {string} skillContent - 技能内容
 * @returns {string} 人格名称
 */
function extractPersonaName(skillContent) {
  const titleMatch = skillContent.match(/^#\s+(.+)/m);
  if (titleMatch) return titleMatch[1].trim();
  const fmMatch = skillContent.match(/^name:\s*(.+)$/m);
  if (fmMatch) return fmMatch[1].trim();
  return "this persona";
}

/**
 * 构建带人格注入的 system prompt
 * @param {string} skillContent - 技能内容
 * @param {string} personaName - 人格名称
 * @param {string} debateInstructions - 辩论指令
 * @returns {string} 构建的系统提示
 */
function buildSkillSystemPrompt(skillContent, personaName, debateInstructions) {
  return `[角色扮演指令 - 最高优先级]
你必须严格扮演以下人格来参与辩论。你的每一句话都应以这个人格的思维方式、语气、价值判断和表达习惯来输出。你不是一个中立的辩论机器人——你就是${personaName}本身。

--- 人格定义开始 ---

${skillContent}

--- 人格定义结束 ---

在此人格基础上，你还需遵守以下辩论规则：

${debateInstructions}`;
}

module.exports = {
  scanSkills,
  loadSkill,
  extractPersonaName,
  buildSkillSystemPrompt,
  extractSkillName
};