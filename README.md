# 抖音摸鱼助手 (Douyin Moyu Helper)

> 把抖音网页版（`douyin.com`）一键伪装成 **VS Code 代码编辑器** 或 **技术需求文档（RFC）** 的零依赖 Chrome / Edge 浏览器扩展。上班摸鱼刷抖音防社死，支持固定底部可缩放小窗、透明度/灰度隐身、老板键一键保命、纯白防闪屏与推荐流专注。

![Manifest V3](https://img.shields.io/badge/Manifest-V3-007acc?style=flat-square)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-22c55e?style=flat-square)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local-6366f1?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)

---

## 为什么做这个插件？

在公司用电脑刷抖音网页版时，全屏彩色画面、闪烁弹幕和红色提示太显眼，切屏忘暂停更是社死现场。**抖音摸鱼助手**用纯原生 JS + Shadow DOM 在 `douyin.com` 上盖了一层逼真的工作台界面，既不影响抖音原本的推荐算法与登录态，又能把视频藏在右下角低存在感小窗里。

## 核心特性

- **双工作台伪装（VS Code / 技术文档）**：
  - **VS Code 模式**：左侧文件树支持点击切换代码文件，顶部吸顶注释常驻显示快捷键，底部状态栏完整还原。
  - **技术文档模式**：清爽的架构 RFC 评审文档视图，适合非研发岗位。
  - 同步替换浏览器标签页 **Title 与 Favicon**，从标签栏也看不出在刷抖音。
- **固定底部小窗 + 自由缩放**：
  - 视频通过 Canvas 镜像绘制（不破坏抖音 React DOM），紧贴底部蓝色状态栏上方，绝不遮挡也不上下跳动。
  - 不同横竖屏比例的视频自动等比居中适配，窗口尺寸恒定；支持拖拽左上角/顶边/左边自由缩放并自动记忆尺寸。
- **多维隐身控制**：
  - 支持 **透明度调节（10%~100%）** 与 **灰度去色**，视频画面常驻清晰显示，不依赖鼠标悬停。
  - 按 `Esc` 可手动一键触发老板键（暂停+静音+隐藏小窗）。
- **零延迟防闪屏 & 推荐流专注**：
  - `document_start` 阶段同步覆盖纯白遮罩，刷新或跳转页面绝不闪出抖音画面。
  - 开启伪装时自动离开「精选」瀑布流并切到「推荐」竖屏信息流，只抓取推荐主视频。
- **零依赖 · 100% 本地运行**：
  - 无需构建工具，不收集、不上传任何用户数据，零额外权限，所有偏好保存在浏览器 `localStorage`。

---

## 快速安装（Chrome / Edge / Arc / Brave）

1. 下载本仓库代码：点击页面右上角 **Code → Download ZIP** 并解压（或执行 `git clone https://github.com/s654470559/douyin-moyu-helper.git`）。
2. 打开浏览器扩展管理页：
   - Chrome：`chrome://extensions/`
   - Edge：`edge://extensions/`
3. 开启右上角 **开发者模式（Developer mode）**。
4. 点击 **加载已解压的扩展程序（Load unpacked）**，选择解压后的项目根目录。
5. 打开 [抖音网页版](https://www.douyin.com/?recommend=1)，按 `Ctrl+\` 或点击浏览器右上角插件图标即可开启。

---

## 快捷键一览

| 快捷键 | 功能 | 说明 |
| --- | --- | --- |
| `Ctrl+\` | 开关伪装工作台 | 输入框内同样生效 |
| `Esc` | 老板键 | 瞬间暂停并静音所有视频、隐藏小窗，再按恢复 |
| `↑` / `↓` | 上一个 / 下一个视频 | 也支持小窗内滚轮或悬浮按钮切换 |
| `Space` | 播放 / 暂停 | 也可直接点击视频画面 |
| `M` | 静音 / 取消静音 | 老板键恢复后默认保持静音防社死 |
| `[` / `]` | 降低 / 提高透明度 | 每次步进 10% |
| `G` | 切换灰度 / 原色 | 默认开启灰度降低画面存在感 |

---

## 目录结构

```text
├── manifest.json          # Chrome Manifest V3 扩展配置
├── shared/config.js       # 默认配置、主题、快捷键映射与缩放算法
├── content/disguise.js    # Shadow DOM 伪装层、Canvas 镜像与防闪屏逻辑
├── popup/                 # 浏览器右上角控制弹窗
├── icons/                 # 16 / 48 / 128 扩展图标
└── tests/config.test.js   # Node 内置单测 (node --test)
```

## 本地开发与测试

```bash
# 运行单元测试（需 Node.js >= 18）
node --test tests/config.test.js
```

修改代码后，在 `chrome://extensions/` 点击扩展卡片右下角的刷新图标（↻），再刷新抖音网页即可生效。

---

## 常见问题（FAQ）

- **Q：会读取我的抖音账号或上传数据吗？**
  不会。扩展仅在 `*://*.douyin.com/*` 本地运行，无任何外部网络请求，所有设置保存在本地 `localStorage`。
- **Q：为什么刷新页面会先闪一下白屏？**
  这是刻意设计的防闪屏保护：在抖音页面加载完成前用纯白遮罩盖住，防止刷新瞬间暴露抖音画面。
- **Q：支持 Firefox 或 Safari 吗？**
  当前基于 Chrome Manifest V3 开发，兼容所有 Chromium 内核浏览器（Chrome、Edge、Arc、Brave 等）。

---

## 免责声明

本项目仅供前端技术学习与个人娱乐使用，与抖音官方无任何隶属关系，请合理安排工作与休息时间。

## License

[MIT](./LICENSE)
