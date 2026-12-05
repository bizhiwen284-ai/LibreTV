// 构建期补丁（由 netlify.toml 的 build.command 调用）
//
// 1) 直播页打开即显示频道列表，并默认展开频道最多的分组。
//    上游默认「列表关闭 + 分组全部折叠」，频道少的时候点开面板只看到两行
//    折叠的分组名，很容易以为列表是空的。
// 2) 手机横屏时让播放器自动铺满全屏。
//    iOS 的 Safari 不支持对普通元素调用 requestFullscreen（video 元素上连
//    requestFullscreen 都没有），而 hls.js 走的是 MSE，视频也无法调起系统
//    原生全屏，所以全屏按钮在 iPhone 上经常没反应、只能竖屏看。用一条
//    orientation: landscape 的样式，把播放器在横屏时固定铺满视口，用户
//    把手机转过去就是满屏横屏，不依赖任何全屏 API。
//
// 用构建期替换而不是直接改组件源码，是为了以后同步上游更新时不冲突：
// 上游对应代码一旦变了，这里只打印警告并跳过，不会让构建失败。
import fs from 'node:fs';

const patches = [
  {
    file: 'src/app/live/page.tsx',
    from: 'const [listOpen, setListOpen] = useState(false);',
    to: 'const [listOpen, setListOpen] = useState(true); // [patch] 打开即显示频道列表',
    marker: '[patch] 打开即显示频道列表',
  },
  {
    file: 'src/components/live-channel-list.tsx',
    from: 'const [expandedGroup, setExpandedGroup] = useState<string | null>(null);',
    to: `const [expandedGroup, setExpandedGroup] = useState<string | null>(() => {
    // [patch] 频道不多时默认展开频道最多的分组（优先正在播放频道所在的分组）
    if (!channels.length || channels.length > 60) return null;
    const playing = channels.find((c) => c.url === currentUrl);
    if (playing) return playing.group ?? '';
    const counts = new Map<string, number>();
    for (const c of channels) {
      const g = c.group ?? '';
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    let best: string | null = null;
    let bestCount = -1;
    for (const [g, n] of counts) {
      if (n > bestCount) {
        best = g;
        bestCount = n;
      }
    }
    return best;
  });`,
    marker: '[patch] 频道不多时默认展开频道最多的分组',
  },
];

/** 追加型补丁：文件里没有 marker 就把 text 追加到末尾 */
const appends = [
  {
    file: 'src/app/globals.css',
    marker: '[patch] 手机横屏自动全屏',
    text: `
/* [patch] 手机横屏自动全屏 —— iPhone 不支持元素级全屏 API，
   横屏时直接把播放器固定铺满视口，转屏即满屏，绕过全屏按钮 */
@media (orientation: landscape) and (max-height: 560px) {
  .art-video-player {
    position: fixed !important;
    inset: 0 !important;
    z-index: 9990 !important;
    width: 100vw !important;
    height: 100vh !important;
    border-radius: 0 !important;
  }
}
`,
  },
];

let applied = 0;
for (const p of patches) {
  const src = fs.readFileSync(p.file, 'utf8');
  if (src.includes(p.marker)) {
    console.log(`[patch] 已应用，跳过：${p.file}`);
    continue;
  }
  if (!src.includes(p.from)) {
    console.warn(`[patch] 未找到目标代码，跳过（上游可能已改动）：${p.file}`);
    continue;
  }
  fs.writeFileSync(p.file, src.replace(p.from, p.to));
  applied += 1;
  console.log(`[patch] 已应用：${p.file}`);
}

for (const a of appends) {
  const src = fs.readFileSync(a.file, 'utf8');
  if (src.includes(a.marker)) {
    console.log(`[patch] 已追加，跳过：${a.file}`);
    continue;
  }
  fs.writeFileSync(a.file, src + a.text);
  applied += 1;
  console.log(`[patch] 已追加：${a.file}`);
}

console.log(`[patch] 完成，本次应用 ${applied} 处`);
