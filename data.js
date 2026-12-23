window.InspirationSeed = {
  nodes: [
    {
      id: 'a',
      type: '图片',
      title: '流动的色彩，像一场梦',
      note: '让颜色跟着鼠标流动，停下来时慢慢沉淀。',
      images: [
        'https://images.unsplash.com/photo-1541701494587-cb58502866ab?w=640&q=85',
      ],
      x: 65,
      y: 85,
      tags: '流体, 色彩',
      status: '待开始',
    },
    {
      id: 'b',
      type: '交互',
      title: '拖拽，让画面有了生命',
      note: '不是点击按钮，而是直接触碰画面里的东西。可以和流体结合。',
      url: 'https://codepen.io/search/pens?q=fluid',
      x: 65,
      y: 440,
      tags: '拖拽, 物理反馈',
      status: '待开始',
    },
    {
      id: 'c',
      type: '想法',
      title: '一座可以触摸的色彩花园',
      note: '把流动色彩 + 拖拽反馈组合成一个交互网页。每一次触碰，都长出不同的颜色。',
      x: 420,
      y: 250,
      tags: '交互网页, 实验',
      status: '进行中',
      solution: '先用 Canvas 做一个单点拖拽实验，验证颜色扩散的手感。',
      tasks: [
        { text: '整理色彩和运动参考', done: true },
        { text: '做出第一个可交互 Demo', done: false },
        { text: '测试触摸屏上的表现', done: false },
      ],
    },
    {
      id: 'd',
      type: '图片组',
      title: '光与自然的几种表达',
      note: '透明材质里保留一点不确定性。也许可以做成桌面的小夜灯。',
      images: [
        'https://images.unsplash.com/photo-1497250681960-ef046c08a56e?w=640&q=85',
        'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=640&q=85',
      ],
      x: 785,
      y: 80,
      tags: '自然, 材质',
      status: '待开始',
    },
    {
      id: 'e',
      type: '视频',
      title: '观察：流动的节奏',
      note: '先慢，再快，再回到平静。这个节奏值得试试。',
      url: 'https://www.youtube.com/results?search_query=fluid+art+animation',
      x: 780,
      y: 450,
      tags: '动画, 节奏',
      status: '待开始',
    },
    {
      id: 'f',
      type: '执行',
      title: '色彩花园 · 第一版实验',
      note: '先做最小的体验，不急着做完整网站。',
      x: 420,
      y: 585,
      tags: 'Canvas, 原型',
      status: '待开始',
      solution: '拖拽产生粒子，松手后逐渐扩散。',
      tasks: [
        { text: '创建画布与粒子系统', done: false },
        { text: '实现拖拽与扩散', done: false },
      ],
    },
  ],
  edges: [
    {
      id: 'ab',
      from: 'a',
      to: 'c',
      type: '启发',
      note: '流动的色彩成为花园的视觉语言',
    },
    {
      id: 'bc',
      from: 'b',
      to: 'c',
      type: '结合',
      note: '用拖拽代替按钮，让探索更直接',
    },
    { id: 'dc', from: 'd', to: 'c', type: '参考', note: '借用自然生长的感觉' },
    {
      id: 'ec',
      from: 'e',
      to: 'c',
      type: '参考',
      note: '参考运动节奏，而不是复制画面',
    },
    {
      id: 'cf',
      from: 'c',
      to: 'f',
      type: '落实',
      note: '先做一个最小可体验实验',
    },
  ],
};
window.InspirationTypes = ['图片', '图片组', '交互', '视频', '想法', '执行'];

// Upgrade old boards without discarding original nodes, edges or extension fields.
window.migrateInspirationBoard = function (board) {
  if (!board.nodes.some((n) => ['想法', '执行'].includes(n.type))) {
    return board;
  }
  const legacy = board.nodes.filter((n) => ['想法', '执行'].includes(n.type));
  const materials = board.nodes
    .filter((n) => !['想法', '执行'].includes(n.type))
    .map((n) => ({
      ...n,
      ideas: [...(n.ideas || [])],
      executions: [...(n.executions || [])],
    }));
  const owners = {};
  legacy.forEach((old) => {
    const visited = new Set([old.id]);
    const queue = [old.id];
    let owner;
    while (queue.length && !owner) {
      const id = queue.shift();
      for (const edge of board.edges.filter(
        (e) => e.from === id || e.to === id,
      )) {
        const other = edge.from === id ? edge.to : edge.from;
        owner = materials.find((n) => n.id === other);
        if (owner) {
          break;
        }
        if (!visited.has(other)) {
          visited.add(other);
          queue.push(other);
        }
      }
    }
    if (!owner) {
      owner = {
        ...old,
        type: '交互',
        title: old.title || '历史记录',
        note: '',
        solution: '',
        tasks: [],
        ideas: [],
        executions: [],
        legacyContainer: true,
      };
      materials.push(owner);
    }
    owners[old.id] = owner.id;
    const record = {
      ...old,
      text: old.note || '',
      sourceNodeId: old.id,
      migrated: true,
    };
    const key = old.type === '想法' ? 'ideas' : 'executions';
    owner[key].push(record);
  });
  const internal = [];
  const edges = board.edges.map((e) => ({
    ...e,
    from: owners[e.from] || e.from,
    to: owners[e.to] || e.to,
  }));
  const visibleEdges = edges.filter((e) => {
    if (e.from === e.to) {
      internal.push(e);
      return false;
    }
    return true;
  });
  internal.forEach((e) => {
    const owner = materials.find((n) => n.id === e.from);
    if (owner) {
      owner.embeddedRelations = [...(owner.embeddedRelations || []), e];
    }
  });
  return {
    ...board,
    nodes: materials,
    edges: visibleEdges,
    schemaVersion: 4,
    migrationNotice: true,
    migrationBackup: {
      ...(board.migrationBackup || {}),
      v3: { nodes: board.nodes, edges: board.edges },
    },
  };
};
window.InspirationTypes = ['图片', '图片组', '交互', '视频'];
window.InspirationSeed = window.migrateInspirationBoard(window.InspirationSeed);
// The demo starts with a non-overlapping row; saved user positions stay untouched.
window.InspirationSeed.nodes.forEach((n, i) => {
  n.x = 65 + i * 310;
  n.y = 85;
});
window.InspirationSeed.migrationNotice = false;

// Project workspace: the complete legacy board lives inside the first project.
window.migrateInspirationWorkspace = function (input) {
  const validBoard = (b) =>
    b && Array.isArray(b.nodes) && Array.isArray(b.edges);
  if (input && Array.isArray(input.projects) && input.projects.length) {
    if (!input.projects.every((p) => p.id && validBoard(p.board))) {
      throw new Error('Invalid project backup');
    }
    if (
      input.deletedProjects !== undefined &&
      (!Array.isArray(input.deletedProjects) ||
        !input.deletedProjects.every((p) => p.id && validBoard(p.board)))
    ) {
      throw new Error('Invalid deleted project backup');
    }
    return {
      ...input,
      schemaVersion: 5,
      projects: input.projects.map((p) => ({
        ...p,
        board: window.migrateInspirationBoard(p.board),
      })),
      deletedProjects: Array.isArray(input.deletedProjects)
        ? input.deletedProjects
        : [],
      activeProjectId: input.projects.some(
        (p) => p.id === input.activeProjectId,
      )
        ? input.activeProjectId
        : input.projects[0].id,
    };
  }
  if (!validBoard(input)) {
    throw new Error('Invalid board backup');
  }
  return {
    schemaVersion: 5,
    activeProjectId: 'legacy-project',
    projects: [
      {
        id: 'legacy-project',
        name: '色彩与触感实验',
        board: window.migrateInspirationBoard(input),
      },
    ],
    deletedProjects: [],
  };
};
