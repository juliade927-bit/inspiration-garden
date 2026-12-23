/* @jsxRuntime classic */
/* global React, ReactDOM */
const { useState, useEffect, useRef } = React;
const { SmallButton, MaterialCard } = window;
const uid = () => Math.random().toString(36).slice(2, 10);
// Old browser data is deliberately neither read nor overwritten.
const fieldClass =
  'w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs outline-none focus:border-[var(--brand)]';
function App({ initialWorkspace, initialRevision }) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const revision = useRef(initialRevision);
  const latest = useRef(workspace);
  latest.current = workspace;
  const acknowledged = useRef(JSON.stringify(workspace));
  const saving = useRef(false);
  const conflict = useRef(false);
  const mounted = useRef(true);
  const [syncMessage, setSyncMessage] = useState('✓ 已从云端读取');
  const [, refreshImages] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [uploadRetry, setUploadRetry] = useState(null);
  const [retryTick, setRetryTick] = useState(0);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  async function flush() {
    if (saving.current || conflict.current || !mounted.current) {
      return;
    }
    const snapshot = latest.current;
    const serialized = JSON.stringify(snapshot);
    if (serialized === acknowledged.current) {
      setSaved(true);
      return;
    }
    saving.current = true;
    setSyncMessage('正在保存到云端…');
    try {
      const result = await window.IGCloud.save(revision.current, snapshot);
      revision.current = result.revision;
      acknowledged.current = serialized;
      if (mounted.current) {
        setSaved(latest.current === snapshot);
        setSyncMessage('✓ 已保存到云端');
      }
    } catch (error) {
      if (error.code === '40001' || error.code === '23505') {
        conflict.current = true;
        setSyncMessage('云端版本冲突 · 先导出本页备份，再重新读取');
      } else {
        setSyncMessage('云保存失败 · 内容仍在本页，点击重试');
      }
      setSaved(false);
    } finally {
      saving.current = false;
    }
    if (
      mounted.current &&
      !conflict.current &&
      acknowledged.current === serialized &&
      latest.current !== snapshot
    ) {
      flush();
    }
  }
  useEffect(() => {
    const warn = (e) => {
      if (
        JSON.stringify(latest.current) !== acknowledged.current ||
        uploadBusy.current
      ) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const activeProject =
    workspace.projects.find((p) => p.id === workspace.activeProjectId) ||
    workspace.projects[0];
  const { board } = activeProject;
  const setBoard = (change) =>
    setWorkspace((w) => ({
      ...w,
      projects: w.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              board: typeof change === 'function' ? change(p.board) : change,
            }
          : p,
      ),
    }));
  const [projectDraft, setProjectDraft] = useState(null);
  const [deleteProjectId, setDeleteProjectId] = useState(null);
  const [showTrash, setShowTrash] = useState(false);
  const importInput = useRef(null);
  const [view, setView] = useState('画布');
  const [filter, setFilter] = useState('全部');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [picked, setPicked] = useState([]);
  const [collision, setCollision] = useState(false);
  const [saved, setSaved] = useState(true);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });
  const [context, setContext] = useState(null);
  const [edgeEditor, setEdgeEditor] = useState(null);
  const [help, setHelp] = useState(false);
  const [link, setLink] = useState(null);
  const [sizes, setSizes] = useState({});
  const stage = useRef(null);
  const world = useRef(null);
  const drag = useRef(null);
  const skipClick = useRef(false);
  const initialized = useRef(false);
  const fileInput = useRef(null);
  const uploadTarget = useRef(null);
  const uploadBusy = useRef(false);
  const undoRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;
  const visible = board.nodes.filter(
    (n) =>
      (filter === '全部' || n.type === filter) &&
      `${n.title || ''} ${n.note || ''} ${n.tags || ''} ${(n.ideas || []).map((r) => `${r.title || ''} ${r.text || ''}`).join(' ')} ${(n.executions || []).map((r) => `${r.title || ''} ${r.text || ''}`).join(' ')}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const notify = (text) => setToast(text);
  const isEditing = (el) =>
    Boolean(el?.closest('input,textarea,select,[contenteditable="true"]'));
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(''), 4200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const unchanged = JSON.stringify(workspace) === acknowledged.current;
    setSaved(unchanged);
    if (!unchanged && !conflict.current) {
      setSyncMessage('等待云端保存…');
    }
    const timer = setTimeout(flush, 650);
    return () => clearTimeout(timer);
  }, [workspace]);
  useEffect(() => {
    let cancelled = false;
    setImageError(false);
    const refs = [
      ...new Set(
        board.nodes
          .flatMap((n) => n.images || [])
          .filter((s) => s.startsWith('ig://')),
      ),
    ];
    Promise.all(refs.map((s) => window.IGCloud.resolve(s)))
      .then(() => {
        if (!cancelled) {
          refreshImages((n) => n + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImageError(true);
          refreshImages((n) => n + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [board.nodes, retryTick]);
  useEffect(() => {
    setSelected(null);
    setPicked([]);
    setContext(null);
    setEdgeEditor(null);
    setLink(null);
    setCollision(false);
    setFilter('全部');
    setQuery('');
    setSizes({});
    undoRef.current = null;
    drag.current = null;
    initialized.current = false;
    requestAnimationFrame(fitAll);
  }, [activeProject.id]);
  useEffect(() => {
    if (!stage.current || view !== '画布') {
      return;
    }
    if (!initialized.current) {
      initialized.current = true;
      requestAnimationFrame(fitAll);
    }
    const observer = new ResizeObserver(() => measureCards());
    stage.current
      .querySelectorAll('article')
      .forEach((el) => observer.observe(el));
    measureCards();
    return () => observer.disconnect();
  }, [board.nodes, view, filter, query]);
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        setContext(null);
        setEdgeEditor(null);
        setHelp(false);
        setLink(null);
        drag.current = null;
        setCollision(false);
        setPicked([]);
        return;
      }
      if (isEditing(e.target)) {
        return;
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        (selected || picked.length)
      ) {
        e.preventDefault();
        removeNodes(picked.length ? picked : [selected]);
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z' &&
        undoRef.current
      ) {
        e.preventDefault();
        setBoard(undoRef.current);
        undoRef.current = null;
        notify('已撤销删除');
      }
      if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
        fitAll();
      }
    };
    window.addEventListener('keydown', handler);
    const paste = (e) => {
      if (isEditing(e.target)) {
        return;
      }
      const files = Array.from(e.clipboardData?.files || []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length) {
        e.preventDefault();
        loadFiles(files);
      }
    };
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('paste', paste);
    };
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) {
      return;
    }
    const wheel = (e) => {
      if (
        isEditing(e.target) ||
        e.target.closest('[data-floating],[data-gallery-scroll]')
      ) {
        return;
      }
      e.preventDefault();
      setContext(null);
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        setCamera((c) => {
          const scale = Math.max(
            0.25,
            Math.min(2.5, c.scale * Math.exp(-e.deltaY * 0.007)),
          );
          return {
            scale,
            x: px - ((px - c.x) * scale) / c.scale,
            y: py - ((py - c.y) * scale) / c.scale,
          };
        });
      } else {
        setCamera((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [view]);
  function measureCards() {
    if (!world.current) {
      return;
    }
    const next = {};
    world.current.querySelectorAll('article[data-node]').forEach((el) => {
      next[el.dataset.node] = { w: el.offsetWidth, h: el.offsetHeight };
    });
    setSizes((s) => (JSON.stringify(s) === JSON.stringify(next) ? s : next));
  }
  function updateNode(id, patch) {
    setBoard((b) => ({
      ...b,
      nodes: b.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  }
  function fitAll() {
    const el = stage.current;
    if (!el) {
      return;
    }
    const { nodes } = boardRef.current;
    if (!nodes.length) {
      setCamera({
        x: el.clientWidth / 2 - 129,
        y: el.clientHeight / 2 - 130,
        scale: 1,
      });
      return;
    }
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + 258));
    const maxY = Math.max(
      ...nodes.map(
        (n) =>
          n.y +
          (world.current?.querySelector(`article[data-node="${n.id}"]`)
            ?.offsetHeight ||
            sizes[n.id]?.h ||
            345),
      ),
    );
    const scale = Math.min(
      1,
      (el.clientWidth - 130) / (maxX - minX),
      (el.clientHeight - 115) / (maxY - minY),
    );
    setCamera({
      scale: Math.max(0.25, scale),
      x: (el.clientWidth - (maxX - minX) * scale) / 2 - minX * scale,
      y: (el.clientHeight - (maxY - minY) * scale) / 2 - minY * scale,
    });
  }
  function pointFromScreen(x, y) {
    const r = stage.current?.getBoundingClientRect();
    return r
      ? {
          x: (x - r.left - camera.x) / camera.scale,
          y: (y - r.top - camera.y) / camera.scale,
        }
      : { x: 65, y: 85 };
  }
  function centerPoint() {
    const r = stage.current?.getBoundingClientRect();
    return r
      ? pointFromScreen(
          r.left + r.width / 2 - 129 * camera.scale,
          r.top + r.height / 2 - 140 * camera.scale,
        )
      : { x: 65, y: 85 };
  }
  function freePosition(nodes, start = centerPoint()) {
    let p = start;
    for (let i = 0; i < 100; i++) {
      if (
        !nodes.some(
          (n) =>
            Math.abs(n.x - p.x) < 275 &&
            Math.abs(n.y - p.y) < (sizes[n.id]?.h || 340) + 20,
        )
      ) {
        return p;
      }
      p = {
        x: start.x + (i % 3) * 290,
        y: start.y + Math.ceil((i + 1) / 3) * 390,
      };
    }
    return p;
  }
  function focusCard(n) {
    const el = stage.current;
    if (!el) {
      return;
    }
    setCamera((c) => ({
      ...c,
      x: el.clientWidth / 2 - (n.x + 129) * c.scale,
      y: el.clientHeight / 2 - (n.y + 170) * c.scale,
    }));
  }
  function createNode(type, position, extra = {}) {
    const id = uid();
    const p = position || freePosition(board.nodes);
    const n = {
      id,
      type,
      title: '',
      note: '',
      images: [],
      url: '',
      tags: '',
      status: '待开始',
      solution: '',
      tasks: [],
      ...p,
      ...extra,
    };
    setBoard((b) => ({ ...b, nodes: [...b.nodes, n] }));
    setSelected(id);
    setPicked([]);
    setView('画布');
    setFilter('全部');
    setQuery('');
    setContext(null);
    setEdgeEditor(null);
    if (!position) {
      setTimeout(() => focusCard(n), 50);
    }
    notify(`已添加${type}卡片，直接在卡片上编辑`);
    return id;
  }
  function removeNodes(ids) {
    const actual = ids.filter((id) => board.nodes.some((n) => n.id === id));
    if (!actual.length) {
      return;
    }
    undoRef.current = board;
    setBoard((b) => ({
      ...b,
      nodes: b.nodes.filter((n) => !actual.includes(n.id)),
      edges: b.edges.filter(
        (e) => !actual.includes(e.from) && !actual.includes(e.to),
      ),
    }));
    setSelected(null);
    setPicked([]);
    setContext(null);
    setEdgeEditor(null);
    notify(`已删除 ${actual.length} 张卡片与对应关联 · Ctrl / ⌘ Z 撤销`);
  }
  function addPorts(id) {
    updateNode(id, { ports: ['left', 'right', 'top', 'bottom'] });
    setSelected(id);
    setContext(null);
    notify('关联点已添加 · 拖动任一圆点，靠近另一张卡片吸附');
  }
  function pickNode(n, e) {
    if (skipClick.current) {
      return;
    }
    if (collision || e.shiftKey) {
      setPicked((p) =>
        p.includes(n.id) ? p.filter((id) => id !== n.id) : [...p, n.id],
      );
    } else {
      setSelected(n.id);
      setPicked([]);
    }
    setContext(null);
  }
  function beginNode(e, n) {
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    setSelected(n.id);
    setContext(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      kind: 'node',
      id: n.id,
      sx: e.clientX,
      sy: e.clientY,
      x: n.x,
      y: n.y,
    };
  }
  function beginPan(e) {
    if (
      e.button !== 0 ||
      e.target.closest(
        'article,button,input,textarea,select,[data-floating],[data-edge]',
      )
    ) {
      return;
    }
    setContext(null);
    setEdgeEditor(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      kind: 'pan',
      sx: e.clientX,
      sy: e.clientY,
      x: camera.x,
      y: camera.y,
    };
  }
  function anchor(n, side) {
    const h = sizes[n.id]?.h || 320;
    return side === 'left'
      ? { x: n.x, y: n.y + h / 2 }
      : side === 'right'
        ? { x: n.x + 258, y: n.y + h / 2 }
        : side === 'top'
          ? { x: n.x + 129, y: n.y }
          : { x: n.x + 129, y: n.y + h };
  }
  function autoSides(a, b) {
    if (Math.abs(a.x - b.x) < 150) {
      return a.y < b.y ? ['bottom', 'top'] : ['top', 'bottom'];
    }
    return a.x < b.x ? ['right', 'left'] : ['left', 'right'];
  }
  function snapTarget(p, source) {
    let best = null;
    let bestDistance = Infinity;
    visible
      .filter((n) => n.id !== source)
      .forEach((n) => {
        const h = sizes[n.id]?.h || 320;
        const dx = Math.max(n.x - p.x, 0, p.x - n.x - 258);
        const dy = Math.max(n.y - p.y, 0, p.y - n.y - h);
        const distance = Math.hypot(dx, dy) * camera.scale;
        if (distance < 44 && distance < bestDistance) {
          const distances = {
            left: Math.abs(p.x - n.x),
            right: Math.abs(p.x - n.x - 258),
            top: Math.abs(p.y - n.y),
            bottom: Math.abs(p.y - n.y - h),
          };
          const side = Object.keys(distances).sort(
            (a, b) => distances[a] - distances[b],
          )[0];
          best = { id: n.id, side };
          bestDistance = distance;
        }
      });
    return best;
  }
  function beginLink(e, id, side) {
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    setSelected(id);
    setContext(null);
    setEdgeEditor(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointFromScreen(e.clientX, e.clientY);
    drag.current = { kind: 'link', from: id, fromSide: side, p, target: null };
    setLink({ from: id, fromSide: side, p, target: null });
  }
  function pointerMove(e) {
    const d = drag.current;
    if (!d) {
      return;
    }
    if (d.kind === 'link') {
      const p = pointFromScreen(e.clientX, e.clientY);
      const target = snapTarget(p, d.from);
      drag.current = { ...d, p, target };
      setLink({ ...d, p, target });
      return;
    }
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      skipClick.current = true;
      if (d.kind === 'node') {
        updateNode(d.id, {
          x: d.x + dx / camera.scale,
          y: d.y + dy / camera.scale,
        });
      } else {
        setCamera((c) => ({ ...c, x: d.x + dx, y: d.y + dy }));
      }
    }
  }
  function pointerUp() {
    const d = drag.current;
    if (d?.kind === 'link') {
      if (d.target) {
        const existing = board.edges.find(
          (e) => e.from === d.from && e.to === d.target.id,
        );
        if (existing) {
          setEdgeEditor({ id: existing.id });
          notify('这两张卡片已有连线，已打开关联备注');
        } else {
          const edge = {
            id: uid(),
            from: d.from,
            to: d.target.id,
            fromSide: d.fromSide,
            toSide: d.target.side,
            type: '启发',
            note: '',
          };
          setBoard((b) => ({
            ...b,
            nodes: b.nodes.map((n) =>
              n.id === d.target.id
                ? {
                    ...n,
                    ports: [...new Set([...(n.ports || []), d.target.side])],
                  }
                : n,
            ),
            edges: [...b.edges, edge],
          }));
          setEdgeEditor({ id: edge.id });
          notify('已吸附连接 · 可直接选择关系并写备注');
        }
      } else {
        notify('未连接 · 将线拖到另一张卡片附近再松开');
      }
      setLink(null);
    } else if (d?.kind === 'pan' && !skipClick.current) {
      setSelected(null);
      setPicked([]);
    }
    drag.current = null;
    setTimeout(() => {
      skipClick.current = false;
    }, 0);
  }
  function cancelPointer() {
    drag.current = null;
    setLink(null);
    skipClick.current = false;
  }
  function openContext(e) {
    if (isEditing(e.target)) {
      return;
    }
    e.preventDefault();
    const card = e.target.closest('[data-node]');
    const id = card?.dataset.node;
    if (id) {
      setSelected(id);
    }
    const position = pointFromScreen(e.clientX, e.clientY);
    setEdgeEditor(null);
    setHelp(false);
    setContext({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 220)),
      y: Math.max(
        8,
        Math.min(e.clientY, window.innerHeight - (id ? 440 : 340)),
      ),
      position,
      nodeId: id,
    });
  }
  function requestUpload(id = null, files = null) {
    if (uploadBusy.current) {
      notify('图片正在处理，请稍后追加');
      return;
    }
    if (id) {
      setSelected(id);
    }
    if (files) {
      loadFiles(files, id);
    } else {
      uploadTarget.current = id;
      fileInput.current.multiple =
        !id || board.nodes.find((n) => n.id === id)?.type === '图片组';
      fileInput.current.click();
    }
  }
  async function loadFiles(files, targetId = null) {
    const allFiles = Array.from(files || []);
    if (!allFiles.length) {
      return;
    }
    if (uploadBusy.current) {
      notify('图片正在处理，请稍后追加');
      return;
    }
    const imgs = allFiles.filter((f) => f.type.startsWith('image/'));
    if (imgs.length !== allFiles.length) {
      notify('请选择 JPG、PNG、WebP 等图片文件，此批未添加');
      return;
    }
    const target = board.nodes.find((n) => n.id === targetId);
    const grouped = target?.type === '图片组';
    if (targetId && !target) {
      notify('目标卡片已不存在，此批未添加');
      return;
    }
    if (target && !grouped && imgs.length > 1) {
      notify('单图卡只能替换一张，多张图片请加入图片组；原图未更改');
      return;
    }
    if (imgs.length > 12 || imgs.some((f) => f.size > 8 * 1024 * 1024)) {
      notify('一次最多 12 张图片，单张不超过 8 MB；此批未添加');
      return;
    }
    const projectId = activeProject.id;
    uploadBusy.current = true;
    setBusy(true);
    try {
      const urls = [];
      for (const file of imgs) {
        const blob = await new Promise((resolve, reject) => {
          const source = URL.createObjectURL(file);
          const image = new Image();
          image.onerror = () => {
            URL.revokeObjectURL(source);
            reject(new Error('图片解码失败'));
          };
          image.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = Math.min(
              1,
              1200 / Math.max(image.width, image.height),
            );
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            canvas
              .getContext('2d')
              .drawImage(image, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(source);
            canvas.toBlob(
              (value) =>
                value ? resolve(value) : reject(new Error('图片转换失败')),
              'image/jpeg',
              0.8,
            );
          };
          image.src = source;
        });
        urls.push(await window.IGCloud.upload(blob, projectId));
      }
      setUploadRetry(null);
      const start = centerPoint();
      const additions = target
        ? []
        : urls.map((url, i) => ({
            id: uid(),
            type: '图片',
            images: [url],
            title: imgs[i].name.replace(/\.[^.]+$/, ''),
            note: '',
            tags: '',
            status: '待开始',
          }));
      let first = null;
      setWorkspace((w) => ({
        ...w,
        projects: w.projects.map((p) => {
          if (p.id !== projectId) {
            return p;
          }
          const b = p.board;
          let nodes = b.nodes.map((n) =>
            n.id === targetId
              ? {
                  ...n,
                  images: grouped ? [...(n.images || []), ...urls] : [urls[0]],
                  title: n.title || imgs[0].name.replace(/\.[^.]+$/, ''),
                }
              : n,
          );
          for (const item of additions) {
            const n = { ...item, ...freePosition(nodes, start) };
            if (!first) {
              first = n;
            }
            nodes = [...nodes, n];
          }
          return { ...p, board: { ...b, nodes } };
        }),
      }));
      setView('画布');
      setFilter('全部');
      setQuery('');
      setContext(null);
      setSelected(targetId || additions[0]?.id);
      if (!target) {
        setTimeout(() => {
          if (first) {
            focusCard(first);
          }
        }, 80);
      }
      notify(
        grouped
          ? `已追加 ${urls.length} 张到图片组 · 原图与记录保留`
          : target
            ? '单张图片已替换 · 备注与连线保留'
            : `已添加 ${urls.length} 张独立图片卡片`,
      );
    } catch {
      setUploadRetry({ files: imgs, targetId, projectId });
      notify('图片上传失败，此批未加入，原图保留 · 可点击重试');
    } finally {
      uploadBusy.current = false;
      setBusy(false);
      uploadTarget.current = null;
    }
  }
  function switchProject(id) {
    setWorkspace((w) => ({ ...w, activeProjectId: id }));
    setDeleteProjectId(null);
    setProjectDraft(null);
    setView('画布');
  }
  function saveProject() {
    const name = projectDraft?.name.trim();
    if (!name) {
      notify('请写一个项目名称');
      return;
    }
    if (name.length > 40) {
      notify('项目名称最多 40 个字');
      return;
    }
    if (projectDraft.id) {
      setWorkspace((w) => ({
        ...w,
        projects: w.projects.map((p) =>
          p.id === projectDraft.id ? { ...p, name } : p,
        ),
      }));
    } else {
      const id = uid();
      setWorkspace((w) => ({
        ...w,
        activeProjectId: id,
        projects: [
          ...w.projects,
          { id, name, board: { nodes: [], edges: [], schemaVersion: 4 } },
        ],
      }));
      setView('画布');
    }
    setProjectDraft(null);
    notify('项目已保存');
  }
  function deleteProject(id) {
    setWorkspace((w) => {
      const p = w.projects.find((item) => item.id === id);
      if (!p) {
        return w;
      }
      let projects = w.projects.filter((item) => item.id !== id);
      if (!projects.length) {
        projects = [
          {
            id: uid(),
            name: '新项目',
            board: { nodes: [], edges: [], schemaVersion: 4 },
          },
        ];
      }
      return {
        ...w,
        projects,
        activeProjectId:
          w.activeProjectId === id ? projects[0].id : w.activeProjectId,
        deletedProjects: [
          ...w.deletedProjects,
          { ...p, deletedAt: Date.now() },
        ],
      };
    });
    setDeleteProjectId(null);
    notify('项目已移入最近删除，素材与关联完整保留');
  }
  function restoreProject(id) {
    setWorkspace((w) => {
      const p = w.deletedProjects.find((item) => item.id === id);
      if (!p) {
        return w;
      }
      return {
        ...w,
        projects: [...w.projects, p],
        deletedProjects: w.deletedProjects.filter((item) => item.id !== id),
        activeProjectId: id,
      };
    });
    setShowTrash(false);
    setView('画布');
    notify('项目已完整恢复');
  }
  async function importBackup(file) {
    if (!file || busy) {
      return;
    }
    setBusy(true);
    try {
      const raw = JSON.parse(await file.text());
      const incoming = window.migrateInspirationWorkspace(raw);
      const metadata = Object.fromEntries(
        Object.entries(incoming).filter(
          ([key]) => !['projects', 'deletedProjects'].includes(key),
        ),
      );
      const reId = async (p) =>
        window.IGCloud.importProject({
          ...p,
          id: uid(),
          importedWorkspaceMetadata: metadata,
        });
      const projects = [];
      const deleted = [];
      for (const p of incoming.projects) {
        projects.push(await reId(p));
      }
      for (const p of incoming.deletedProjects) {
        deleted.push(await reId(p));
      }
      setWorkspace((w) => ({
        ...w,
        projects: [...w.projects, ...projects],
        activeProjectId: projects[0].id,
        deletedProjects: [...w.deletedProjects, ...deleted],
      }));
      setView('画布');
      notify('备份已作为新项目导入，等待云端保存确认；现有内容未覆盖');
    } catch (error) {
      notify(`导入失败，原数据未改变：${error.message || '备份无效'}`);
    } finally {
      setBusy(false);
    }
  }
  async function exportBoard() {
    try {
      notify('正在生成含图片字节的完整备份…');
      const backup = await window.IGCloud.exportBackup(workspace);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], {
          type: 'application/json',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = '灵感花园-全部项目备份.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('已导出完整备份 · 包含最近删除、图片字节与历史记录');
    } catch {
      notify('备份下载失败，未生成不完整备份；请恢复网络后重试');
    }
  }
  function makeCollision() {
    const sources = board.nodes.filter((n) => picked.includes(n.id));
    if (sources.length < 2) {
      setCollision(true);
      notify('点击卡片顶部选择两张以上，再点「灵感碰撞」');
      return;
    }
    const owner = sources[0];
    const idea = {
      id: uid(),
      text: `试着把「${sources.map((n) => n.title || n.type).join('」和「')}」结合起来。`,
      sourceIds: sources.map((n) => n.id),
      status: '待开始',
      solution: '',
      tasks: [],
    };
    setBoard((b) => ({
      ...b,
      nodes: b.nodes.map((n) =>
        n.id === owner.id ? { ...n, ideas: [...(n.ideas || []), idea] } : n,
      ),
      edges: [
        ...b.edges,
        ...sources
          .slice(1)
          .filter(
            (n) =>
              !b.edges.some(
                (e) =>
                  (e.from === n.id && e.to === owner.id) ||
                  (e.to === n.id && e.from === owner.id),
              ),
          )
          .map((n) => ({
            id: uid(),
            from: n.id,
            to: owner.id,
            type: '结合',
            note: '碰撞来源',
          })),
      ],
    }));
    setSelected(owner.id);
    setPicked([]);
    setCollision(false);
    setView('画布');
    setFilter('全部');
    setQuery('');
    setTimeout(() => focusCard(owner), 50);
    notify('碰撞想法已写到第一张素材下方，来源关联保留');
  }
  function pathBetween(a, b, fromSide, toSide) {
    const offsets = {
      left: [-85, 0],
      right: [85, 0],
      top: [0, -85],
      bottom: [0, 85],
    };
    const oa = offsets[fromSide] || [85, 0];
    const ob = offsets[toSide] || [-85, 0];
    return `M${a.x} ${a.y} C${a.x + oa[0]} ${a.y + oa[1]},${b.x + ob[0]} ${b.y + ob[1]},${b.x} ${b.y}`;
  }
  const editingEdge = board.edges.find((e) => e.id === edgeEditor?.id);
  function edgePosition() {
    const a = board.nodes.find((n) => n.id === editingEdge?.from);
    const b = board.nodes.find((n) => n.id === editingEdge?.to);
    const r = stage.current?.getBoundingClientRect();
    if (!a || !b || !r) {
      return { left: window.innerWidth / 2 - 175, top: 176 };
    }
    const [s1, s2] = autoSides(a, b);
    const p1 = anchor(a, editingEdge.fromSide || s1);
    const p2 = anchor(b, editingEdge.toSide || s2);
    return {
      left: Math.max(
        r.left + 12,
        Math.min(
          window.innerWidth - 362,
          r.left + camera.x + ((p1.x + p2.x) / 2) * camera.scale - 175,
        ),
      ),
      top: Math.max(
        r.top + 12,
        Math.min(
          window.innerHeight - 290,
          r.top + camera.y + ((p1.y + p2.y) / 2) * camera.scale + 20,
        ),
      ),
    };
  }
  function updateEdge(patch) {
    if (!editingEdge) {
      return;
    }
    setBoard((b) => ({
      ...b,
      edges: b.edges.map((e) =>
        e.id === editingEdge.id ? { ...e, ...patch } : e,
      ),
    }));
  }
  function renderCard(n, compact = false) {
    return (
      <MaterialCard
        node={{ ...n, images: (n.images || []).map(window.IGCloud.cached) }}
        compact={compact}
        selected={selected === n.id}
        chosen={picked.includes(n.id)}
        snapSide={link?.target?.id === n.id ? link.target.side : null}
        onClick={(e) => pickNode(n, e)}
        onDrag={(e) => beginNode(e, n)}
        onUpdate={updateNode}
        onUpload={requestUpload}
        onAddPorts={addPorts}
        onPortDrag={beginLink}
      />
    );
  }
  return (
    <div
      className="relative h-screen w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)] flex text-sm"
      onPointerDown={(e) => {
        if (!e.target.closest('[data-floating]')) {
          setContext(null);
        }
      }}
    >
      <aside className="w-[176px] xl:w-[196px] shrink-0 bg-[var(--panel)] border-r border-white/[0.06] flex flex-col p-4">
        <div className="flex items-center gap-2 px-1 pt-2 pb-7">
          <span className="text-[32px] text-[var(--brand)] leading-none">
            ✳
          </span>
          <div>
            <h1 className="text-base font-medium tracking-widest">灵感花园</h1>
          </div>
        </div>
        <button
          onClick={() => createNode('图片')}
          className="rounded-lg bg-[var(--brand)] text-[var(--bg)] py-2.5 text-xs font-medium hover:brightness-110 active:scale-95 transition"
        >
          ＋ 图片卡片
        </button>
        <div className="grid grid-cols-3 gap-1 mt-2">
          {['图片组', '视频', '交互'].map((t) => (
            <SmallButton
              key={t}
              title={`添加${t}`}
              className="!px-1 !text-[10px] border border-white/10"
              onClick={() => createNode(t)}
            >
              ＋{t === '交互' ? '链接' : t}
            </SmallButton>
          ))}
        </div>
        <div className="mt-7 mb-3 px-2 text-[9px] text-[var(--muted)] tracking-widest">
          我的工作台
        </div>
        {[
          ['画布', '⌘', '灵感画布'],
          ['素材', '▦', '全部素材'],
        ].map(([v, icon, text]) => (
          <button
            key={v}
            onClick={() => {
              setView(v);
              setFilter('全部');
              setQuery('');
              setContext(null);
              setEdgeEditor(null);
            }}
            className={`flex items-center gap-3 px-3 py-3 rounded-lg mb-1 text-left transition ${view === v ? 'bg-white/[0.06] text-[var(--brand)]' : 'text-[var(--muted)] hover:bg-white/5'}`}
          >
            <span className="text-base">{icon}</span>
            <span className="text-xs flex-1">{text}</span>
            {v !== '画布' && (
              <span className="text-[9px] opacity-60">
                {board.nodes.length}
              </span>
            )}
          </button>
        ))}
        <section
          className="border-t border-white/[0.06] mt-6 pt-4 flex-1 min-h-0 overflow-auto"
          aria-label="Project 项目管理"
        >
          <div className="flex items-center justify-between px-2 mb-3">
            <h2 className="text-[10px] text-[var(--muted)] tracking-widest">
              Project
            </h2>
            <button
              aria-label="新增项目"
              onClick={() => {
                setProjectDraft({ name: '' });
                setDeleteProjectId(null);
              }}
              className="text-[var(--brand)] text-lg leading-none hover:brightness-125"
            >
              ＋
            </button>
          </div>
          {workspace.projects.map((p) => (
            <div
              key={p.id}
              className={`group rounded-lg mb-1 transition ${p.id === activeProject.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}
            >
              <div className="flex items-center">
                <button
                  disabled={busy}
                  aria-label={`打开项目 ${p.name}`}
                  aria-pressed={p.id === activeProject.id}
                  onClick={() => switchProject(p.id)}
                  className="flex-1 min-w-0 text-left px-3 py-3 text-[11px] flex items-center gap-2"
                >
                  <span
                    className={
                      p.id === activeProject.id
                        ? 'text-[var(--brand)]'
                        : 'text-white/20'
                    }
                  >
                    ·
                  </span>
                  <span className="truncate flex-1">{p.name}</span>
                  <span className="text-[9px] text-[var(--muted)]">
                    {p.board.nodes.length}
                  </span>
                </button>
                <button
                  aria-label={`管理项目 ${p.name}`}
                  className="px-2 text-[var(--muted)] hover:text-[var(--brand)]"
                  onClick={() => {
                    setDeleteProjectId(deleteProjectId === p.id ? null : p.id);
                    setProjectDraft(null);
                  }}
                >
                  ···
                </button>
              </div>
              {deleteProjectId === p.id && (
                <div
                  data-floating="true"
                  className="px-3 pb-3 text-[10px] leading-5"
                >
                  <button
                    className="text-[var(--brand)] mb-2"
                    onClick={() => {
                      setProjectDraft({ id: p.id, name: p.name });
                      setDeleteProjectId(null);
                    }}
                  >
                    重命名
                  </button>
                  <p className="text-[var(--muted)]">移入最近删除后可恢复。</p>
                  <div className="flex justify-between mt-2">
                    <button onClick={() => setDeleteProjectId(null)}>
                      取消
                    </button>
                    <button
                      disabled={busy}
                      className="text-red-300"
                      onClick={() => deleteProject(p.id)}
                    >
                      确认移入最近删除
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {projectDraft && (
            <form
              data-floating="true"
              className="p-2 mt-2 rounded-lg bg-white/[0.03]"
              onSubmit={(e) => {
                e.preventDefault();
                saveProject();
              }}
            >
              <input
                autoFocus
                aria-label="项目名称"
                maxLength={40}
                placeholder="给项目起个名字"
                value={projectDraft.name}
                onChange={(e) =>
                  setProjectDraft((d) => ({ ...d, name: e.target.value }))
                }
                className="w-full bg-transparent border-b border-[var(--brand)]/40 outline-none py-2 text-[11px]"
              />
              <div className="flex justify-between pt-3 text-[10px]">
                <button type="button" onClick={() => setProjectDraft(null)}>
                  取消
                </button>
                <button type="submit" className="text-[var(--brand)]">
                  保存项目
                </button>
              </div>
            </form>
          )}
          <button
            className="text-[10px] text-[var(--muted)] hover:text-[var(--brand)] px-2 mt-3"
            onClick={() => setShowTrash((v) => !v)}
          >
            最近删除 · {workspace.deletedProjects.length}
          </button>
          {showTrash && (
            <div className="px-2 mt-2 space-y-2">
              {!workspace.deletedProjects.length && (
                <p className="text-[10px] text-[var(--muted)]">
                  没有已删除的项目
                </p>
              )}
              {workspace.deletedProjects.map((p) => (
                <div key={p.id} className="text-[10px] flex items-center gap-2">
                  <span className="truncate flex-1 text-[var(--muted)]">
                    {p.name}
                  </span>
                  <button
                    aria-label={`恢复项目 ${p.name}`}
                    className="text-[var(--brand)]"
                    onClick={() => restoreProject(p.id)}
                  >
                    恢复
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
        <div className="mt-auto">
          <button
            onClick={exportBoard}
            className="text-left w-full text-[10px] text-[var(--muted)] hover:text-[var(--brand)] p-2"
          >
            ↓ 导出全部项目备份
          </button>
          <button
            onClick={() => importInput.current.click()}
            className="text-left w-full text-[10px] text-[var(--muted)] hover:text-[var(--brand)] p-2"
          >
            ↑ 导入备份为新项目
          </button>
          <input
            ref={importInput}
            aria-label="导入项目备份"
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              importBackup(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <div className="border-t border-white/5 pt-3 mt-2 flex items-center gap-2">
            <span className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center text-[10px]">
              我
            </span>
            <div className="text-[10px]">
              私人工作台
              <p className="text-[8px] text-[var(--muted)] mt-1">
                Supabase 私有云保存
              </p>
              <button
                className="text-[var(--brand)] mt-2"
                onClick={async () => {
                  if (
                    (!saved || busy) &&
                    !window.confirm(
                      '仍有未保存或处理中的内容，退出将丢失本页改动。建议先导出备份。确认退出？',
                    )
                  ) {
                    return;
                  }
                  await window.IGCloud.client.auth.signOut({ scope: 'local' });
                }}
              >
                退出登录
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-[62px] shrink-0 border-b border-white/[0.06] bg-[var(--panel)] flex items-center justify-between px-6 gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-[var(--muted)] hidden lg:block">
              我的工作台
            </span>
            <span className="text-white/20 hidden lg:block">/</span>
            <h2 className="text-[13px] max-w-[240px] truncate">
              {activeProject.name}
            </h2>
            <span className="text-[9px] px-2 py-1 border border-white/10 rounded text-[var(--muted)]">
              私人
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] mr-3 hidden xl:block ${saved ? 'text-[var(--muted)]' : 'text-[var(--brand)]'}`}
            >
              {syncMessage}
            </span>
            <SmallButton onClick={flush} className="!text-[10px]">
              重试保存
            </SmallButton>
            {imageError && (
              <SmallButton onClick={() => setRetryTick((n) => n + 1)}>
                重试图片读取
              </SmallButton>
            )}
            {uploadRetry && (
              <SmallButton
                onClick={() =>
                  uploadRetry.projectId === activeProject.id
                    ? loadFiles(uploadRetry.files, uploadRetry.targetId)
                    : notify('请回到上传失败的项目后重试')
                }
              >
                重试上传
              </SmallButton>
            )}
            {view === '画布' && (
              <SmallButton
                title="显示全部卡片"
                onClick={fitAll}
                className="!text-[11px]"
              >
                适应画布
              </SmallButton>
            )}
            <SmallButton
              onClick={() => {
                setHelp((v) => !v);
                setEdgeEditor(null);
              }}
              className="!text-[11px]"
            >
              使用提示
            </SmallButton>
            <button
              onClick={makeCollision}
              className={`rounded-lg border text-[11px] px-3 py-2 transition ${collision ? 'bg-[var(--brand)] text-[var(--bg)] border-[var(--brand)]' : 'border-[var(--brand)]/40 text-[var(--brand)] hover:bg-[var(--brand)]/10'}`}
            >
              ✦ 灵感碰撞{picked.length ? ` (${picked.length})` : ''}
            </button>
          </div>
        </header>
        <div className="flex px-5 py-3 gap-1 items-center shrink-0 border-b border-white/[0.04]">
          {['全部', ...window.InspirationTypes].map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-2.5 py-1 text-[10px] rounded transition ${filter === t ? 'bg-white/[0.08] text-[var(--brand)]' : 'text-[var(--muted)] hover:bg-white/5'}`}
            >
              {t}
            </button>
          ))}
          <span className="ml-3 text-[10px] text-[var(--muted)] hidden xl:block">
            {board.nodes.length} 张卡片 · {board.edges.length} 条关联
          </span>
          <input
            aria-label="搜索灵感"
            placeholder="⌕ 搜索灵感"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ml-auto w-32 focus:w-40 transition-all bg-transparent outline-none text-[11px] placeholder:text-[var(--muted)]"
          />
        </div>
        {view === '画布' ? (
          <div
            data-canvas="true"
            ref={stage}
            onContextMenu={openContext}
            onPointerDown={beginPan}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={cancelPointer}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              loadFiles(e.dataTransfer.files);
            }}
            className="relative flex-1 min-h-0 overflow-hidden cursor-grab active:cursor-grabbing bg-[radial-gradient(circle,var(--dot)_1px,transparent_1px)] [background-size:22px_22px] touch-none"
          >
            {collision && (
              <div
                data-floating="true"
                className="absolute z-30 top-3 left-1/2 -translate-x-1/2 bg-[var(--panel)] border border-[var(--brand)]/30 rounded-full px-4 py-2 text-[11px] text-[var(--brand)]"
              >
                已选 {picked.length} 张 · 点击卡片顶部多选，再点灵感碰撞
                <button
                  className="ml-3"
                  aria-label="取消碰撞"
                  onClick={() => {
                    setCollision(false);
                    setPicked([]);
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <div
              ref={world}
              data-world="true"
              className="absolute left-0 top-0 origin-top-left w-[1px] h-[1px]"
              style={{
                transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
              }}
            >
              <svg
                className="absolute left-0 top-0 w-[1px] h-[1px] overflow-visible pointer-events-none"
                aria-label="卡片关联图谱"
              >
                {board.edges
                  .filter(
                    (e) =>
                      visible.some((n) => n.id === e.from) &&
                      visible.some((n) => n.id === e.to),
                  )
                  .map((e) => {
                    const a = board.nodes.find((n) => n.id === e.from);
                    const b = board.nodes.find((n) => n.id === e.to);
                    if (!a || !b) {
                      return null;
                    }
                    const [s1, s2] = autoSides(a, b);
                    const p1 = anchor(a, e.fromSide || s1);
                    const p2 = anchor(b, e.toSide || s2);
                    const d = pathBetween(
                      p1,
                      p2,
                      e.fromSide || s1,
                      e.toSide || s2,
                    );
                    const active =
                      e.from === selected ||
                      e.to === selected ||
                      editingEdge?.id === e.id;
                    return (
                      <g
                        key={e.id}
                        data-edge={e.id}
                        className="pointer-events-auto cursor-pointer"
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={() => {
                          setContext(null);
                          setHelp(false);
                          setEdgeEditor({ id: e.id });
                        }}
                      >
                        <path
                          d={d}
                          stroke={active ? 'var(--brand)' : 'var(--line)'}
                          strokeWidth={active ? 1.8 : 1.2}
                          fill="none"
                          opacity={active ? 0.95 : 0.5}
                        />
                        <path
                          d={d}
                          stroke="transparent"
                          strokeWidth="18"
                          fill="none"
                        />
                      </g>
                    );
                  })}
                {link &&
                  (() => {
                    const a = board.nodes.find((n) => n.id === link.from);
                    if (!a) {
                      return null;
                    }
                    const target = board.nodes.find(
                      (n) => n.id === link.target?.id,
                    );
                    const start = anchor(a, link.fromSide);
                    const end = target
                      ? anchor(target, link.target.side)
                      : link.p;
                    return (
                      <path
                        data-preview-line="true"
                        d={pathBetween(
                          start,
                          end,
                          link.fromSide,
                          link.target?.side,
                        )}
                        stroke="var(--brand)"
                        strokeWidth="2"
                        strokeDasharray={target ? undefined : '5 4'}
                        fill="none"
                      />
                    );
                  })()}
              </svg>
              {visible.map((n) => (
                <div
                  key={n.id}
                  className="absolute cursor-default"
                  style={{ left: n.x, top: n.y }}
                >
                  {renderCard(n)}
                </div>
              ))}
            </div>
            {!visible.length && (
              <div className="absolute inset-0 flex items-center justify-center text-[var(--muted)] text-xs pointer-events-none">
                {board.nodes.length
                  ? '没有匹配的灵感，试试其他关键词。'
                  : '右键画布，收集第一份灵感。'}
              </div>
            )}
            {link && (
              <div className="absolute top-3 right-5 text-[11px] text-[var(--brand)] pointer-events-none">
                {link.target
                  ? '已吸附 · 松开建立关联'
                  : '拖到另一张卡片附近 · Esc 取消'}
              </div>
            )}
          </div>
        ) : (
          <div
            className="flex-1 min-h-0 overflow-auto p-6"
            onContextMenu={openContext}
          >
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-5 items-start">
              {visible.map((n) => (
                <div key={n.id}>{renderCard(n, true)}</div>
              ))}
              <button
                onClick={() => createNode('图片')}
                className="h-52 border border-dashed border-white/10 rounded-xl text-[var(--muted)] hover:text-[var(--brand)] hover:border-[var(--brand)] text-xs"
              >
                ＋ 收集下一份灵感
              </button>
            </div>
          </div>
        )}
      </main>
      {board.migrationNotice && (
        <div
          data-floating="true"
          className="fixed bottom-5 right-5 z-30 max-w-[340px] bg-[var(--panel)] border border-[var(--brand)]/30 rounded-xl p-4 text-[11px] leading-6"
        >
          <div className="text-[var(--brand)]">
            历史记录已整合，内容没有丢失。
          </div>
          <p className="text-[var(--muted)]">
            想法和执行已归入关联素材；无关联的记录保留为历史素材。原节点与原连线完整保存在导出备份中。
          </p>
          <button
            className="text-[var(--brand)] mt-2"
            onClick={() => setBoard((b) => ({ ...b, migrationNotice: false }))}
          >
            知道了 ✓
          </button>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          loadFiles(e.target.files, uploadTarget.current);
          e.target.value = '';
        }}
      />
      {context && (
        <div
          data-floating="true"
          role="menu"
          aria-label="画布右键菜单"
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-50 w-[208px] bg-[var(--panel)] border border-white/15 rounded-xl p-1.5 shadow-2xl animate-enter"
          style={{ left: context.x, top: context.y }}
        >
          {window.InspirationTypes.map((t) => (
            <button
              role="menuitem"
              aria-label={`${t === '交互' ? '交互 / 网页链接' : t}卡片`}
              key={t}
              className="w-full flex items-center gap-3 px-3 py-2 text-[11px] rounded-md text-left hover:bg-[var(--brand)] hover:text-[var(--bg)] transition"
              onClick={() => createNode(t, context.position)}
            >
              <span className="opacity-60">＋</span>
              {t === '交互' ? '交互 / 网页链接' : t}卡片
            </button>
          ))}
          {context.nodeId && (
            <div className="border-t border-white/10 mt-1 pt-1">
              <button
                role="menuitem"
                onClick={() => addPorts(context.nodeId)}
                className="w-full px-3 py-2 text-left text-xs rounded-md hover:bg-white/5 text-[var(--brand)]"
              >
                ＋ 添加关联点
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  updateNode(context.nodeId, { ports: [] });
                  setContext(null);
                }}
                className="w-full px-3 py-2 text-left text-xs rounded-md hover:bg-white/5 text-[var(--muted)]"
              >
                隐藏关联点（保留连线）
              </button>
              <button
                role="menuitem"
                onClick={() => removeNodes([context.nodeId])}
                className="w-full px-3 py-2 text-left text-xs rounded-md hover:bg-white/5 text-red-300"
              >
                删除卡片 <span className="float-right opacity-50">Delete</span>
              </button>
            </div>
          )}
        </div>
      )}
      {editingEdge && (
        <div
          data-floating="true"
          aria-label="关联原位编辑"
          className="fixed z-40 w-[350px] max-w-[90vw] bg-[var(--panel)] border border-[var(--brand)]/30 rounded-xl p-4 shadow-2xl animate-enter"
          style={edgePosition()}
        >
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-xs">关联</h3>
            <button
              aria-label="关闭关联编辑"
              onClick={() => setEdgeEditor(null)}
              className="text-[var(--muted)] hover:text-white"
            >
              ×
            </button>
          </div>
          <p className="text-[10px] text-[var(--muted)] truncate mb-3">
            {board.nodes.find((n) => n.id === editingEdge.from)?.title ||
              '未命名卡片'}{' '}
            →{' '}
            {board.nodes.find((n) => n.id === editingEdge.to)?.title ||
              '未命名卡片'}
          </p>
          <div className="flex gap-1 mb-3">
            {['启发', '参考', '结合', '落实'].map((t) => (
              <SmallButton
                key={t}
                active={editingEdge.type === t}
                onClick={() => updateEdge({ type: t })}
                className="!text-[11px]"
              >
                {t}
              </SmallButton>
            ))}
          </div>
          <textarea
            aria-label="关联备注"
            placeholder="关联备注"
            className={`${fieldClass} resize-none leading-6`}
            rows="3"
            value={editingEdge.note || ''}
            onChange={(e) => updateEdge({ note: e.target.value })}
          />
          <div className="flex justify-between mt-3 items-center">
            <button
              onClick={() => {
                undoRef.current = board;
                setBoard((b) => ({
                  ...b,
                  edges: b.edges.filter((e) => e.id !== editingEdge.id),
                }));
                setEdgeEditor(null);
                notify('连线已删除，卡片保留 · Ctrl / ⌘ Z 撤销');
              }}
              className="text-[10px] text-[var(--muted)] hover:text-red-300"
            >
              删除连线
            </button>
            <SmallButton
              active
              onClick={() => setEdgeEditor(null)}
              className="!text-[11px]"
            >
              完成 ✓
            </SmallButton>
          </div>
        </div>
      )}
      {help && (
        <div
          data-floating="true"
          className="fixed z-40 top-[76px] right-6 w-[340px] max-w-[90vw] bg-[var(--panel)] border border-white/15 rounded-xl p-5 shadow-2xl animate-enter"
        >
          <div className="flex justify-between mb-4">
            <h3 className="text-sm">把操作，留在画布上。</h3>
            <button aria-label="关闭使用提示" onClick={() => setHelp(false)}>
              ×
            </button>
          </div>
          <div className="space-y-3 text-[11px] leading-6 text-[var(--muted)]">
            <p>
              <b className="text-[var(--brand)] font-normal">漫游与收集</b>
              <br />
              默认拖动空白处漫游；滚动平移，Ctrl / ⌘ + 滚动缩放，F
              显示全部。右键原位添加图片、图片组、交互、视频卡。
            </p>
            <p>
              <b className="text-[var(--brand)] font-normal">连接</b>
              <br />
              选中卡片，点「＋关联点」或右键主动添加。拖动圆点靠近另一张卡片，亮起后松开即可吸附连接。连线上不显示文字；点击线仍可编辑关系与备注，历史内容保留。
            </p>
            <p>
              <b className="text-[var(--brand)] font-normal">
                记录、删除与执行
              </b>
              <br />
              点击图片区上传，备注就在图片下面。卡片顶部可拖动；选中后按 Delete
              / Backspace 删除，Ctrl / ⌘ Z
              撤销删除。输入时不会删卡。每张素材下方逐行记想法，回车添加；每个想法可展开方案与执行步骤，素材也可直接记录执行。Shift
              + 点击顶部多选碰撞，想法写入第一张素材，不新增卡片。
            </p>
            <p className="border-t border-white/10 pt-3 text-[10px]">
              项目、备注和关联使用 Supabase
              私有云保存，图片通过登录身份读取。保存失败时请留在本页重试或先导出完整备份；版本冲突时先导出，再重新登录读取云端，禁止直接覆盖其他会话。历史网站数据不会跨域自动迁移，请先在原站导出，再主动导入。此版本不含
              AI 自动生成、链接抓取或视频解析。
            </p>
          </div>
        </div>
      )}
      {(busy || toast) && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] bg-[var(--panel)] border border-[var(--brand)]/30 rounded-full px-5 py-3 text-[11px] text-[var(--brand)] shadow-xl"
        >
          {busy ? '正在处理图片…' : `✓ ${toast}`}
        </div>
      )}
    </div>
  );
}
function CloudEntry() {
  const [state, setState] = useState({ phase: 'loading' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const generation = useRef(0);
  const identity = useRef(null);
  async function initialize() {
    const turn = ++generation.current;
    setState({ phase: 'loading' });
    try {
      const {
        data: { user },
        error,
      } = await window.IGCloud.client.auth.getUser();
      if (turn !== generation.current) {
        return;
      }
      if (error || !user) {
        identity.current = null;
        window.IGCloud.clear();
        setState({ phase: 'login' });
        return;
      }
      identity.current = user.id;
      const allowed = await window.IGCloud.access();
      if (turn !== generation.current) {
        return;
      }
      if (!allowed) {
        setState({ phase: 'denied' });
        return;
      }
      let row = await window.IGCloud.load();
      if (!row) {
        const id = uid();
        const empty = {
          schemaVersion: 5,
          activeProjectId: id,
          projects: [
            {
              id,
              name: '我的第一个项目',
              board: { nodes: [], edges: [], schemaVersion: 4 },
            },
          ],
          deletedProjects: [],
        };
        try {
          row = await window.IGCloud.save(-1, empty);
        } catch (e) {
          if (e.code === '23505') {
            row = await window.IGCloud.load();
          } else {
            throw e;
          }
        }
      }
      if (turn === generation.current) {
        setState({
          phase: 'ready',
          workspace: window.migrateInspirationWorkspace(row.payload),
          revision: row.revision,
          id: user.id,
        });
      }
    } catch {
      if (turn === generation.current) {
        window.IGCloud.clear();
        setState({ phase: 'error' });
      }
    }
  }
  useEffect(() => {
    initialize();
    const {
      data: { subscription },
    } = window.IGCloud.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        ++generation.current;
        identity.current = null;
        window.IGCloud.clear();
        setPassword('');
        setState({ phase: 'login' });
      } else if (
        event === 'SIGNED_IN' &&
        identity.current !== session.user.id
      ) {
        setTimeout(initialize, 0);
      }
    });
    return () => {
      ++generation.current;
      subscription.unsubscribe();
      window.IGCloud.clear();
    };
  }, []);
  async function login(e) {
    e.preventDefault();
    setWorking(true);
    setMessage('');
    try {
      const { error } = await window.IGCloud.client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setMessage('登录失败，请核对应用账号、密码及邮件确认状态');
      } else {
        setPassword('');
        await initialize();
      }
    } catch {
      setMessage('网络连接失败，请重试');
    } finally {
      setWorking(false);
    }
  }
  if (state.phase === 'ready') {
    return (
      <App
        key={state.id}
        initialWorkspace={state.workspace}
        initialRevision={state.revision}
      />
    );
  }
  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
      <section className="w-full max-w-sm border border-white/10 bg-[var(--panel)] rounded-xl p-8">
        <h1 className="text-xl mb-2">✳ 灵感花园</h1>
        <p className="text-xs text-[var(--muted)] mb-6">个人私有云工作台</p>
        {state.phase === 'loading' ? (
          <p role="status">正在验证登录与私有权限…</p>
        ) : state.phase === 'login' ? (
          <form onSubmit={login} className="space-y-4">
            <label className="block text-xs">
              应用账号邮箱
              <input
                className={`${fieldClass} mt-2`}
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block text-xs">
              密码
              <input
                className={`${fieldClass} mt-2`}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              disabled={working}
              className="w-full bg-[var(--brand)] text-[var(--bg)] rounded-lg p-3"
            >
              {working ? '正在登录…' : '登录私人工作台'}
            </button>
            <p role="status" className="text-xs text-[var(--brand)]">
              {message}
            </p>
            <p className="text-xs leading-6 text-[var(--muted)]">
              仅已确认并绑定的应用账号可访问。Supabase
              控制台登录不等于工作台登录；首次使用需本人创建应用账号并确认绑定。
            </p>
          </form>
        ) : (
          <div className="space-y-4 text-xs leading-6">
            <p role="alert">
              {state.phase === 'denied'
                ? '此应用账号尚未获准访问。数据与图片访问由服务端拒绝，请先确认唯一账号绑定。'
                : '云端连接失败，未加载任何私人项目。'}
            </p>
            <button className="text-[var(--brand)]" onClick={initialize}>
              重新验证
            </button>
            <button
              className="ml-4"
              onClick={() =>
                window.IGCloud.client.auth.signOut({ scope: 'local' })
              }
            >
              退出账号
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(<CloudEntry />);
