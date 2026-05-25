# opencode-model-memory

**OpenCode TUI 插件** — 自动记住每个 Agent 最后选的模型，重启后不丢失。

**OpenCode TUI plugin** — automatically remembers the last selected model per agent/mode across sessions.

---

## 问题 / The Problem

在 OpenCode TUI 中切换 Agent（如 Prometheus、Sisyphus）并选择模型后，关闭再打开，模型又回到了默认值。这是因为 OpenCode 没有内置的「每个 Agent 记住上次模型」机制。

When you switch agents (e.g. Prometheus, Sisyphus) and pick a model in the OpenCode TUI, that choice is lost after you close and reopen. OpenCode has no built-in way to persist the model selection per agent.

---

## 解决方案 / The Solution

这个插件监听三个事件来精确捕获你的每次模型选择：

| 事件 / Event | 作用 / Purpose |
|---|---|
| `session.next.model.switched` | **即时保存** — 你一切换模型就记录（Instant save） |
| `session.next.agent.switched` | **追踪当前 Agent** — 知道你是用哪个 Agent 切的模型 |
| `message.updated` (用户消息) | **兜底保存** — 万一上面的事件没触发，发消息时也会存 |

- 数据存在 TUI **KV 持久化存储**中（跨 session 保留）
- 插件启动时自动将保存的模型写入 `opencode.json`，让 OpenCode 下次直接读它作为默认值

---

## 安装 / Installation

### 前置条件 / Prerequisites

- OpenCode ≥ 1.14.0
- Node.js ≥ 18

### 方式一：从 npm 安装（推荐）

```bash
npm install -g opencode-model-memory
```

然后在你的 `opencode.json` 中添加：

```json
{
  "plugin": ["npm:opencode-model-memory"]
}
```

### 方式二：GitHub 安装

```json
{
  "plugin": ["github:YOUR_GITHUB_USERNAME/opencode-model-memory"]
}
```

### 方式三：本地开发

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/opencode-model-memory.git
cd opencode-model-memory
npm install
npm run build
```

然后在 `opencode.json` 中使用：

```json
{
  "plugin": ["file:///absolute/path/to/opencode-model-memory"]
}
```

---

## 使用 / Usage

安装后重启 OpenCode，插件会自动在后台工作：

1. 正常使用 OpenCode，切换 Agent、选择模型
2. 关闭 OpenCode
3. 重新打开 → 每个 Agent 的模型自动恢复到最后一次使用的那个

你会在启动时看到一条 toast 提示：
> "已恢复 N 个 Agent 的上次模型选择"

---

## 发布到 npm / Publishing to npm

如果你是作者，发布到 npm：

```bash
# 1. 先在 GitHub 上创建仓库，改好 package.json 里的 repository url
# 2. 修改 package.json 中的 "author" 字段
# 3. 登录 npm
npm login

# 4. 构建 & 发布
npm run build
npm publish
```

发布成功后，其他人直接用 `npm:opencode-model-memory` 安装。

---

## 验证是否生效 / Verification

```bash
# 查看 opencode.json 是否被自动写入了 agent 配置
cat ~/.opencode/opencode.json
```

应该能看到类似以下内容：

```json
{
  "plugin": ["npm:opencode-model-memory"],
  "agent": {
    "Prometheus": { "model": "deepseek/deepseek-v4-pro" },
    "Sisyphus": { "model": "anthropic/claude-opus-4-7" }
  }
}
```

---

## 构建 / Build

```bash
npm install
npm run build    # 输出到 dist/
npm run watch    # 开发时监听文件变更
```

---

## 项目结构 / Project Structure

```
opencode-model-memory/
├── src/
│   └── index.ts          # 插件主源码
├── dist/                 # 编译输出（gitignore 了）
├── package.json
├── tsconfig.json
├── README.md
├── LICENSE
└── .gitignore
```

---

## 工作原理 / How It Works

```
┌─ OpenCode TUI 启动 ─────────────────────┐
│                                          │
│  插件初始化                                │
│    ├─ 读取 KV store (agentModelMap)       │
│    ├─ 合并到 opencode.json                │
│    └─ 显示 toast 提示                      │
│                                          │
├─ 用户切换模型 ────────────────────────────┤
│                                          │
│  session.next.model.switched 事件触发      │
│    ├─ 获取当前 agent + 新 model           │
│    ├─ 保存到 KV store                     │
│    └─ 写入 opencode.json                  │
│                                          │
├─ 用户发送消息（兜底）──────────────────────┤
│                                          │
│  message.updated (user) 事件触发           │
│    └─ 同样保存 agent → model              │
│                                          │
└──────────────────────────────────────────┘
```

---

## 常见问题 / FAQ

**Q: 插件写入 opencode.json 会覆盖我已有的配置吗？**
A: 不会。插件只更新 `agent.<name>.model` 字段，你已有的 `prompt`、`tools`、`temperature` 等配置完全不受影响。

**Q: 我手动改了模型，插件会不会把旧模型覆盖回来？**
A: 每次模型切换事件都会触发保存，所以下次打开时一定是最后一次使用的模型。

**Q: 插件没生效怎么办？**
A: 检查 OpenCode 版本是否 ≥ 1.14.0；检查 `opencode.json` 中的 plugin 路径是否正确。

**Q: 名字为什么叫 model-memory？**
A: "Memory" 暗示"记住"的意思，比 persist 更自然好记。

---

## License

MIT
