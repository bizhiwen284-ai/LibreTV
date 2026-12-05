// 构建期补丁（由 netlify.toml 的 build.command 调用）
//
// 目的：直播页打开即显示频道列表，并默认展开频道最多的分组。
// 上游 LibreTV 默认是「列表关闭 + 分组全部折叠」，频道少的时候点开面板
// 只看到两行折叠的分组名，很容易以为列表是空的。
//
// 用构建期替换而不是直接改组件源码，是为了以后同步上游更新时不会产生冲突：
// 上游该行的写法一旦变了，这里只会打印警告并跳过，不会让构建失败。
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

console.log(`[patch] 完成，本次应用 ${applied} 处`);
