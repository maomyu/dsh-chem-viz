# 化学可视化 · dsh-chem-viz

把一道高考化学工艺流程题做成 **左知识卡 / 右 3D 工厂** 的投影级课件：左侧是可滚动的知识点、流程图与分步追问，右侧是可旋转、可缩放的 3D 产线，底部按工段切片，支持剖切、全流程运行、重置与全屏。

内置示例：**2026 湖南卷 · 化学 · 第 16 题「硫化铅精矿制高纯铅」**，八个工段：

`全景` → `料仓` → `加压氧化` → `胺浸` → `沉铅` → `还原` → `再生` → `成品`

## 使用

1. 左侧栏点击 **化学可视化**。
2. 顶部下拉选择课程；底部工段按钮切换视角，或按 `1`–`8`。
3. `空格` 运行 / 暂停全流程；`R` 重置；`C` 剖切；`F` 全屏。
4. 点击 **AI 生成** 打开对话抽屉，用自然语言描述新的知识点，生成一门新课程：
   - `生成：把「电解饱和食盐水」做成知识点可视化`
   - `修改当前课程：把「沉铅」改成「碳酸钠沉铅」`
5. 生成结果会写入 `~/.dsh/chem-viz/courses.json`，并在下拉框出现。

## 数据与模型

- 课程 JSON 由 `data/lead-smelting.json` 播种，首次启动复制到磁盘。
- 字段：`title / context / palette / intro / known / questions / stages / flow / equations`。
- `stages[]` 每项包含：`tab / focus / caption / chips / equation / questionRefs / cardScroll`。
- Agent 工具 `chem_viz` 提供 `list | get | generate | update | remove`；对话是一等入口，工具用于自动化。

## 架构

- **Host**（`src/host.js`）：`TypertRemoteService`，负责课程存储、LLM 生成、`chem_viz` 工具和系统提示。
- **Client**（`src/client.jsx` → `app.jsx`）：注册 `sidebar.panellist` 入口与 `main` 工作台。
- **3D 场景**（`src/scene/`）：Three.js 程序化厂房、设备、管线、标签引导线；`makeAutoclave/makeTank/...` 输出带 `userData.cutaway` 的整机与剖切实体。
- **知识卡**（`knowledge.jsx` + `flow.jsx`）：课程内容、SVG 流程图与分步追问答案。
- **对话**（`ai-drawer.jsx`）：调用 `generate`，把生成结果写回同一 store。

## 本地开发

```bash
npm install
npm run build            # 构建 dist/client.js
npm run build:preview    # 构建独立预览
npm run serve            # http://127.0.0.1:4173
npm run check            # 语法 + bundle 检查
npm test                 # schema / store / 真实宿主传输回归
```

预览参数：`?stage=2&cutaway=1&drawer=1`（工段、剖切、打开对话）。

## 安装

在 DSH「插件 → DSH Deck」中搜索「化学可视化」并安装或更新；更新后按提示重启。
开发发布先运行 `npm test && npm run build && npm run check`，再 `npm pack`，通过社区发布脚本上传。正式安装使用社区包地址。

`engines.dsh` 为 `>=0.2.2-rc.2 <0.3.0`；`cordis.patch.yml` 注入 `chem-viz` 配置，数据目录走 `dshHomePath('chem-viz')`。

### 0.1.6 最终画面校准

- 加压氧化近景对准反应釜中心并留足边缘空间，独立视区内完整显示设备与剖口。
- 讲解卡按卡片自身坐标定位题目，自动滚动后保留题目开头。

### 0.1.5 界面与交互

- 桌面端知识卡、三维场景与控制区独立排版；760px 以下切换纵向阅读，320px 窄屏按钮保持完整。
- 纸白底色、墨绿主色、暖金设备标签，宋体标题与清晰的正文层级；字体和图标均无需外部网络。
- 主流程可直接点击跳转，完整物料循环图按需展开；补齐原料与成品到对应工段的关联。
- 工段支持方向键、Home/End 导航，剖切状态可读；AI 抽屉自动聚焦，Esc 关闭后恢复焦点。
- 相机按场景宽高比调整取景；暂停且无交互时跳过重复渲染，遵循系统减少动效偏好。

### 0.1.4 修复（0.1.5 已包含）

- 修正宿主接口重复包装 `{ ok, value }` 导致课程列表为 `undefined`、页面报 `.map` 错误的问题。Host 只返回业务数据，由 Typert Gateway 包装一次。
- 客户端兼容重启前的旧 Host，并校验课程数据；连接或生成失败显示可重试错误。
- 3D 初始化失败显示原因及「重试场景」，重建时恢复当前课程、工段和剖切状态。
- `test/transport.test.js` 使用真实 Host 方法和课程存储，经宿主格式包装后送入客户端，覆盖全部请求操作及失败路径。

## 验收

- 已检查容器宽度 1440 / 1120 / 900 / 768 / 760 / 600 / 390 / 320px：页面和控制区无横向溢出，知识卡不遮挡模型。
- 八个工段切换、六个主流程节点跳转、剖切和播放/暂停正常；相机过渡约 900ms，减少动效时直接切换。
- 对话生成新知识点后，下拉框与卡片/场景同步刷新，无需刷新页面。

## 已知边界

- 3D 场景为教学风格的**程序化近似**，不是真实工厂测绘；设备比例、管线走向为可读性服务。
- 生成依赖当前 Agent 的默认模型；模型不可用时返回可读错误，不会破坏已有课程。
- 课程内容会校验并收敛工段数量（2–10）与题目数量（≤8），异常输入会被修正而不是写坏 JSON。
