# AI Debate Arena

一个完整的本地AI辩论应用，支持OpenAI兼容模型和离线模拟。

## 项目结构

```
.
├── server.js              # 主服务器文件
├── package.json           # 项目依赖配置
├── skills-lock.json       # 技能锁定文件
├── .agents/skills/        # 本地技能目录
│   ├── andrej-karpathy-perspective/
│   ├── darwin-skill/
│   ├── elon-musk-perspective/
│   └── ... (其他技能)
├── public/skills/         # 公共技能目录
│   └── test-skill/
├── public/                # 前端资源目录
└── ...
```

## 技能加载问题排查

### 常见问题及解决方案

1. **技能目录不存在**
   - 确保 `.agents/skills/` 目录存在
   - 如果缺失，可以从 `skills-lock.json` 中的配置下载相应技能

2. **技能文件损坏或格式错误**
   - 检查技能目录中的 `SKILL.md` 文件是否完整
   - 确保文件编码为 UTF-8

3. **权限问题**
   - 确保 Node.js 进程对技能目录有读取权限

### 调试技巧

启动服务器时，系统会输出详细的技能扫描日志：
```bash
npm start
```

日志将显示：
- 扫描的技能目录路径
- 发现的技能数量
- 每个技能加载的状态
- 任何加载失败的详细错误信息

### 故障排除步骤

1. 检查技能目录是否存在：
   ```bash
   ls -la .agents/skills/
   ```

2. 检查技能文件是否完整：
   ```bash
   cat .agents/skills/andrej-karpathy-perspective/SKILL.md
   ```

3. 查看服务器启动日志，确认技能加载情况

## 功能特性

- 支持多种AI模型（如DeepSeek）
- 本地运行，无需网络连接
- 支持技能系统，可以加载预定义的角色技能
- 支持离线模拟模式
- 流式响应支持
- 响应式前端界面

## 启动方式

```bash
# 安装依赖
npm install

# 启动服务器
npm start

# 或者开发模式
npm run dev
```

访问 `http://localhost:5173` 开始使用。

## 技能系统

技能系统允许您加载预定义的角色模板，例如：
- Andrej Karpathy 视角
- Elon Musk 视角
- Paul Graham 视角
- 等等...

技能文件必须包含 `SKILL.md` 文件，并遵循特定格式。