# Mermaid Viewer

在本地预览 Mermaid 图表、Markdown 文档和 JSON 数据，支持离线使用。

**[下载 Mac 版 1.1.2（Apple 芯片，2.7 MB）](https://github.com/git-qiaozq/mermaid-viewer/releases/download/macOS-1.1.2/MermaidViewer-1.1.2-AppleSilicon.zip)** · [安装说明](#mac-版下载安装) · [最新发布](https://github.com/git-qiaozq/mermaid-viewer/releases/latest)

## 功能特性

- **Mermaid 图表渲染**：支持流程图、时序图、类图、状态图、ER图、甘特图、饼图等
- **Markdown 文档渲染**：完整支持 GFM (GitHub Flavored Markdown)
- **JSON 数据展示** 支持格式校验、四空格格式化、压缩为一行、复制纯文本、字段和值搜索、路径复制、原文定位和无损数字导出。
- **智能识别**：自动检测输入内容类型（Mermaid/Markdown/JSON）
- **文件上传**：支持 `.md`、`.mmd`、`.json`、`.txt`、`.markdown` 文件
- **文件夹浏览**：打开本地文件夹，快速浏览和加载文件（Mac 独立版或 Chrome/Edge）
- **历史记录** 最多保留 30 条，可关闭自动保存。超过 512 KiB 的文档跳过自动记录。
- **导出功能**：支持导出为 SVG、PNG 和 JSON 格式
- **暗黑主题**：精美的暗黑风格界面设计
- **完全离线**：所有依赖库已内置，无需网络连接

## Mac 版下载安装

Mac 独立版仅支持 **Apple 芯片（arm64）和 macOS 13 及以上版本**。在苹果菜单中选择「关于本机」可查看芯片和系统版本。Intel Mac 可使用[网页版](#网页版快速开始)。

1. 下载 [MermaidViewer-1.1.2-AppleSilicon.zip](https://github.com/git-qiaozq/mermaid-viewer/releases/download/macOS-1.1.2/MermaidViewer-1.1.2-AppleSilicon.zip)。安装包已内置渲染组件和示例，无需安装 Python 或 Xcode。
2. 在访达中双击 ZIP 解压，把 `MermaidViewer.app` 拖入「应用程序」文件夹。若已安装旧版，请先保存文档并退出旧版，再选择「替换」。
3. 从「应用程序」打开 Mermaid Viewer，点击「示例」→「流程图」查看预览，或按 ⌘O 打开本地文件。

### 首次打开时提示无法验证开发者

Mac 版使用临时签名（ad hoc），未经 Apple 公证。若 macOS 提示无法验证开发者，请先确认下载来源可信。若 ZIP 保存在「下载」文件夹中，可在「终端」运行以下命令，将输出与 [1.1.2 发布页](https://github.com/git-qiaozq/mermaid-viewer/releases/tag/macOS-1.1.2)上的 SHA-256 校验值比对。

```bash
shasum -a 256 ~/Downloads/MermaidViewer-1.1.2-AppleSilicon.zip
```

确认来源可信且校验值一致后，可前往「系统设置」→「隐私与安全性」，找到 Mermaid Viewer，点击「仍要打开」并按提示确认。若校验值不一致，或系统提示应用已损坏、会损害电脑，请停止安装。详见 [Apple 官方说明](https://support.apple.com/zh-cn/102445)。

### Mac 版常用操作

- 用 ⌘O 打开 UTF-8 文件，⇧⌘O 打开文件夹，⌘N 新建窗口，⌘T 新建标签页。Finder 中也可选「打开方式 → Mermaid Viewer」。
- ⌘S 保存源文件，⇧⌘S 另存为。Mac 版预览 JSON 时保留源文格式，可单独导出格式化的 JSON。当前文件无未保存编辑时，外部更改会自动刷新。
- ⌘E 导出 SVG，⇧⌘E 导出 PNG，⇧⌘C 复制图表。⌘F 查找源文，⇧⌘F 搜索 JSON，⌘B 切换预览，⇧⌘H 打开历史与收藏。
- 在普通或全屏预览区，用触控板双指张合可围绕指针缩放。触摸屏可双指缩放、单指拖动。缩放范围为 25% 至 300%，按 ⌘0 复位。网页版也支持 Ctrl 加滚轮缩放。
- Mac 版与浏览器分别保存历史和收藏。Markdown 支持常用 HTML 排版，过滤脚本及事件属性。相对路径图片限于当前文件所在目录及子目录。

### 从源码构建 Mac 版（可选）

Mac 版使用 Swift、AppKit 和 WKWebView。在装有 Xcode 命令行工具的 Mac 上，从仓库根目录运行以下命令。

```bash
# 仅构建，产物位于 build.noindex/MermaidViewer.app
./script/build.sh

# 重新构建、校验签名并安装
./script/install.sh
open /Applications/MermaidViewer.app
```

仓库根目录的 `MermaidViewer.app` 是网页版旧启动器。安装脚本使用 `macOS/` 下的源码和旧启动器内的图标，生成本机临时签名的独立应用，未做 Apple 公证。构建目录使用 `build.noindex/`，避免 Spotlight 收录开发副本。

升级前请先退出已安装的版本。安装脚本会将同一应用标识的旧版压缩为 ZIP，存放在 `~/Library/Application Support/MermaidViewer/Backups/`。脚本会先解压核对文件内容和签名，验证通过后再替换应用。需要恢复时，解压即可得到 `MermaidViewer.app`。

构建完成后，可从「示例」打开流程图，导出 PNG，再从 Finder 打开 `examples/sample-document.md`，核对目录跳转和内嵌图表。用临时 JSON 文件测试保存、外部刷新和退出前的未保存提示。

从仓库根目录运行 `./script/build.sh && swift tests/preview.swift` 可检查当前源码的网页和 Mac 预览页面。测试使用隔离的 WebKit 存储和模拟的文件选择、导出与复制操作，不会安装应用或修改个人收藏。

## 网页版系统要求

- Python 3.x（仅使用标准库，无需安装额外依赖）
- 现代浏览器（Chrome、Firefox、Edge、Safari）

## 网页版快速开始

### 1. 启动服务器

**方式一：命令行启动（显示控制台）**

```bash
cd mermaid-viewer
python server.py
```

**方式二：无窗口启动（Windows 推荐）**

双击 `start.pyw` 文件，服务器将在后台运行，不显示控制台窗口。

服务器默认运行在 `http://localhost:8080`

> 注：如果你的环境是 `python3`，请使用 `python3 server.py`

### 2. 访问应用

打开浏览器，访问 `http://localhost:8080`

### 3. 关闭服务器

两种方式：
- **方式一**：点击界面右上角的「退出」按钮（推荐）
- **方式二**：在终端按 `Ctrl+C`

## 使用说明

### 输入方式

1. **直接输入** 支持 Mermaid 代码、Markdown 文档和 JSON 数据。
2. **文件上传**：点击"上传文件"按钮选择文件
3. **拖拽上传**：将文件直接拖拽到编辑区
4. **打开文件夹**：点击"打开文件夹"按钮选择目录，通过悬浮导航快速切换文件

### 模式切换

- **自动**：自动检测输入内容类型
- **Mermaid**：强制按 Mermaid 格式渲染
- **Markdown**：强制按 Markdown 格式渲染
- **JSON** 按 JSON 语法校验并显示树，支持对象、数组及单个字符串、数字、布尔值和 `null`。

### 导出功能

#### 导出 Mermaid 图表
- **导出 SVG**：矢量格式，适合编辑和缩放
- **导出 PNG**：位图格式，适合分享和嵌入

#### 导出 Markdown 文档
- **导出 Markdown**：保存原始 Markdown 文件
- **导出带样式 HTML** 会等待图表渲染完成。网页版需要先用「打开文件夹」载入文档，才能将已读取的本地图片嵌入 HTML。网络图片仍使用原链接。

#### 导出 JSON 数据
- **导出 JSON** 可选择格式化排版或保留编辑框中的原文。

### 网页版快捷键

| 快捷键                 | 功能           |
| ---------------------- | -------------- |
| `Ctrl/Cmd + S`         | 保存到历史记录 |
| `Ctrl/Cmd + E`         | 导出 SVG       |
| `Ctrl/Cmd + Shift + E` | 导出 PNG       |
| `Ctrl/Cmd + H`         | 切换历史面板   |
| `Ctrl/Cmd + Shift + F` | 搜索 JSON 字段或值 |
| `Escape`               | 关闭历史面板   |

## Mermaid 示例

### 流程图

```
graph TD
    A[开始] --> B{判断条件}
    B -->|是| C[执行操作A]
    B -->|否| D[执行操作B]
    C --> E[结束]
    D --> E
```

### 时序图

```
sequenceDiagram
    participant A as 用户
    participant B as 系统
    participant C as 数据库
    A->>B: 发送请求
    B->>C: 查询数据
    C-->>B: 返回结果
    B-->>A: 响应数据
```

### 类图

```
classDiagram
    Animal <|-- Duck
    Animal <|-- Fish
    Animal : +int age
    Animal : +String gender
    Animal: +isMammal()
    Animal: +mate()
    class Duck{
        +String beakColor
        +swim()
        +quack()
    }
    class Fish{
        -int sizeInFeet
        -canEat()
    }
```

### 饼图

```
pie title 项目时间分配
    "开发" : 45
    "测试" : 25
    "文档" : 15
    "会议" : 15
```

## JSON 示例

### 基础对象

```json
{
  "name": "张三",
  "age": 28,
  "email": "zhangsan@example.com",
  "isActive": true,
  "phone": null
}
```

### 嵌套数据结构

```json
{
  "company": "技术公司",
  "department": "开发部",
  "employees": [
    {
      "id": 1,
      "name": "张三",
      "position": "高级工程师",
      "salary": 25000,
      "skills": ["Python", "JavaScript", "Go"]
    },
    {
      "id": 2,
      "name": "李四",
      "position": "产品经理",
      "salary": 22000,
      "skills": ["产品设计", "用户研究", "数据分析"]
    }
  ],
  "founded": 2015,
  "headquarters": {
    "city": "北京",
    "address": "中关村大街1号"
  }
}
```

### API 响应示例

```json
{
  "status": 200,
  "message": "success",
  "data": {
    "userId": 12345,
    "username": "user_demo",
    "profile": {
      "avatar": "https://example.com/avatar.jpg",
      "bio": "这是个演示账户",
      "followers": 1250,
      "following": 320
    },
    "posts": [
      {
        "id": 1,
        "title": "我的第一篇文章",
        "content": "文章内容...",
        "likes": 450,
        "comments": 28,
        "createdAt": "2024-12-18"
      }
    ]
  },
  "timestamp": 1703072641000
}
```

## 项目结构

```
mermaid-viewer/
├── server.py              # Python HTTP 服务器（命令行启动）
├── start.pyw              # 无窗口启动脚本（Windows 双击启动）
├── README.md              # 使用说明
├── macOS/                 # 独立版源码与原生桥接
├── script/                # 构建、安装及备份
├── tests/                 # WebKit 回归测试
├── examples/              # 示例文件
│   ├── orders.json        # 订单示例
│   ├── flowchart.mmd      # 流程图示例
│   ├── sequence.mmd       # 时序图示例
│   ├── class-diagram.mmd  # 类图示例
│   ├── state-diagram.mmd  # 状态图示例
│   ├── er-diagram.mmd     # ER图示例
│   ├── gantt.mmd          # 甘特图示例
│   ├── pie-chart.mmd      # 饼图示例
│   └── sample-document.md # Markdown文档示例
└── static/
    ├── index.html         # 主页面
    ├── css/
    │   ├── style.css      # 应用样式
    │   ├── json.css       # JSON 预览样式
    │   └── highlight-dark.min.css  # 代码高亮主题
    └── js/
        ├── app.js         # 应用逻辑
        ├── mermaid.min.js # Mermaid 图表库
        ├── marked.min.js  # Markdown 解析库
        ├── highlight.min.js # 代码高亮库
        ├── json-source.js # JSON 校验、索引与格式化
        └── json-view.js   # JSON 树、搜索及定位
```

## 示例文件

项目包含多个示例文件，可以直接上传到工具中查看：

| 文件名               | 类型     | 说明               |
| -------------------- | -------- | ------------------ |
| `flowchart.mmd`      | Mermaid  | 用户请求处理流程图 |
| `sequence.mmd`       | Mermaid  | 用户登录时序图     |
| `class-diagram.mmd`  | Mermaid  | 动物类继承关系图   |
| `state-diagram.mmd`  | Mermaid  | 审批状态转换图     |
| `er-diagram.mmd`     | Mermaid  | 电商系统ER图       |
| `gantt.mmd`          | Mermaid  | 项目开发甘特图     |
| `pie-chart.mmd`      | Mermaid  | 开发时间分配饼图   |
| `sample-document.md` | Markdown | 使用指南文档       |
| `orders.json`         | JSON     | 长订单号和高精度价格 |

## JSON 功能详解

点击「示例」中的「JSON 订单示例」，在右侧输入 `orderId`，按 Enter 跳到第二条记录。底部显示 `$.orders[1].orderId`，点击「定位」即可在左侧选中对应的源文。

![搜索第二个订单号并定位原文](docs/images/json-search.png)

### 查找、折叠与复制

- 打开 `.json` 文件会进入 JSON 模式。粘贴对象和数组可使用自动模式，检查片段或单个值时可手动切到 JSON。
- 在输入区底部点击「格式化」，按每级四个空格排版。点击「压缩」可将 JSON 合并为一行，勾选「自动换行」可折行查看，复制时仍为一行。
- 格式化和压缩只调整字符串外的空白，保留字段顺序、重复键、转义和 `7000.0` 等数字写法。校验失败时保留原文。打开的文件需要手动保存才会写回磁盘。
- 「复制纯文本」复制左侧编辑框的全部内容，包括当前缩进和换行。右侧预览每级缩进四个字符，数组下标显示在行尾，不影响括号和字段对齐。
- 搜索范围可选「全部」「字段」「值」。按不区分大小写的子串匹配，每个节点计一次。搜索会自动展开折叠的父节点。Enter 和 Shift + Enter 前后切换，Esc 清除搜索。
- 点击行选中节点，点击箭头展开或折叠。树获得焦点后，可用上下键选行，左右键折叠、展开。右上角按钮可全部展开或折叠。
- 「复制路径」使用从 0 开始的数组下标。带点号、空格等特殊字符的键使用方括号，例如 `$.orders[1].details["delivery.date"]`。同名重复键可能具有相同的路径，点「定位」可以区分原文中的位置。
- 「复制值」会复制完整字符串内容，去掉 JSON 外层引号并还原转义。数字保留原始写法，对象和数组按源文复制。长值可点击「展开全文」查看。
- 校验失败时会显示原因、行号和列号。点击「定位到错误」选中出错位置。预览不会自动改写输入，也不会截掉尾部文字。

### 大文件与历史

大 JSON 在支持 Web Worker 的环境中使用本机后台线程解析和格式化，树形预览仅渲染可见行及附近内容。切换文档会取消旧任务并释放索引。大文件仍需将原文与索引装入内存，实际容量取决于设备和数据结构。

- JSON 达到 65,536 个字符时默认关闭源文自动换行。可以用编辑区底部的「自动换行」切换，显示方式不影响导出。
- 超过 512 KiB 的文本会跳过自动历史记录，仍可保存源文件或导出。取消勾选历史面板中的「自动保存历史」可停止新增自动记录，已有记录会保留。
- 打开文件夹仅读取当前层，展开时再读取子目录。

### 导出 JSON

- 「导出格式化 JSON」与输入栏的「格式化」一样，每级缩进四个空格。「导出 JSON 原文」保留编辑框中的排版。
- 两种导出都要求内容是完整的 JSON，均保留长整数、高精度小数、指数写法和字段顺序。重复键会在预览中标出，导出时保留所有同名字段。

## 离线部署

本工具已包含所有必要的依赖库，可直接复制整个文件夹到任何支持 Python 的环境中运行。

### 内置依赖

- **mermaid.min.js** (v10.x) - Mermaid 图表渲染引擎
- **marked.min.js** - Markdown 解析器
- **highlight.min.js** (v11.9.0) - 代码语法高亮

## 自定义配置

### 修改端口

编辑 `server.py` 文件，修改 `PORT` 变量：

```python
PORT = 8080  # 修改为你需要的端口
```

### 修改主题颜色

编辑 `static/css/style.css` 文件，修改 CSS 变量：

```css
:root {
    --bg-primary: #0d1117;      /* 主背景色 */
    --accent-cyan: #39d4ff;     /* 强调色 */
    --accent-purple: #a371f7;   /* 紫色强调 */
    /* ... */
}
```

## 许可证

MIT License

## 更新日志

### Mac 独立版 1.1.2

- JSON 输入区底部集中放置「格式化」「压缩」「复制纯文本」三个按钮。
- 点击「压缩」将 JSON 合并为一行，保留字符串内的空格、转义、数字写法和重复键。可勾选「自动换行」折行查看，复制时仍为一行。

### Mac 独立版 1.1.1

- JSON 输入栏新增「格式化」和「复制纯文本」。格式化只调整字符串外的空白，保留数字写法、重复键和字段顺序。
- 输入、预览和格式化导出统一按每级四个空格缩进。数组下标移到预览行尾，展开和折叠时同层内容保持对齐。

### Mac 独立版 1.1.0

- 新增 JSON 模式、校验和错误定位、字段和值搜索、路径与完整值复制。
- 大 JSON 使用后台索引、虚拟滚动和按需展示。新增自动历史开关，文件夹按层展开。
- Mac 版发布标签为 `macOS-1.1.0`。仓库原有 `V1.1.0` 标签保留早期网页版的历史。

本版同时包含 1.0.4 开发阶段的修复。

- 清空收藏或历史前，确认目标列表和条数。保存失败时保留原列表并提示原因。
- JSON 预览和导出保留数字精度，预览不再改写输入内容。
- 图表导出、复制和 HTML 导出等待最新预览，网页版导出的 HTML 可嵌入本地图片。
- Mac 版从文件夹重复选择当前文件时保留未保存的编辑。

### Mac 独立版 1.0.3

- 将应用图标从「潮汐」更新为「叠图」，在 Finder 和 Dock 中使用绿色玻璃图层与节点连线图案。

### Mac 独立版 1.0.2

- 启用「潮汐」应用图标，更新 Finder 和 Dock 使用的各尺寸图标。
- 补充 Mac 版下载、安装和首次打开说明。

### 网页版 v1.2.0

- 新增文件夹浏览功能
- 支持打开本地文件夹，快速浏览和切换文件
- 悬浮导航设计，鼠标悬停展开文件列表
- 自动识别并显示支持的文件类型（.md/.mmd/.json/.txt）
- 点击文件即可加载到编辑器并渲染
- 注：文件夹浏览功能需要 Chrome 86+ 或 Edge 86+ 浏览器

### 网页版 v1.1.0

- 新增 JSON 数据展示功能
- 支持 JSON 文件上传和导出
- 增强智能内容类型识别
- 优化大型文件处理性能

### 网页版 v1.0.0

- 初始版本发布
- 支持 Mermaid 图表渲染
- 支持 Markdown 文档渲染
- 支持历史记录功能
- 支持 SVG/PNG 导出
