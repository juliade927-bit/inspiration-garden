/* global supabase */
// Only the public browser key is shipped. Database and Storage enforce access.
window.IGCloud = (() => {
  const client = supabase.createClient(
    'https://giabueviiptxtpnokpwu.supabase.co',
    'sb_publishable_BDaE-exHaZ6Q_3i0QVCtrw_pqH8dwUB',
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );
  const bucket = 'ig-private-media';
  const urls = new Map();
  const pending = new Map();
  const prefix = 'ig://';
  let epoch = 0;
  function clear() {
    epoch++;
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
    pending.clear();
  }
  async function access() {
    const { data, error } = await client.rpc('ig_access');
    if (error) {
      throw error;
    }
    return data === true;
  }
  async function load() {
    const { data, error } = await client
      .from('ig_workspaces')
      .select('payload,revision')
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data;
  }
  async function save(revision, payload) {
    const { data, error } = await client.rpc('ig_save', {
      expected_revision: revision,
      new_payload: payload,
    });
    if (error) {
      throw error;
    }
    if (!data?.[0]) {
      throw new Error('保存未返回确认');
    }
    return data[0];
  }
  async function upload(blob, projectId) {
    const turn = epoch;
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || !user) {
      throw new Error('请重新登录');
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(projectId)) {
      throw new Error('项目标识无效');
    }
    const registered = await client
      .from('ig_media_projects')
      .select('project_id')
      .eq('owner_id', user.id)
      .eq('project_id', projectId)
      .maybeSingle();
    if (registered.error) {
      throw registered.error;
    }
    if (!registered.data) {
      const result = await client
        .from('ig_media_projects')
        .insert({ owner_id: user.id, project_id: projectId });
      if (result.error && result.error.code !== '23505') {
        throw result.error;
      }
    }
    const path = `${user.id}/${projectId}/${crypto.randomUUID()}`;
    const result = await client.storage
      .from(bucket)
      .upload(path, blob, { contentType: blob.type, upsert: false });
    if (result.error) {
      throw result.error;
    }
    if (turn !== epoch) {
      throw new Error('会话已结束');
    }
    const ref = prefix + path;
    urls.set(ref, URL.createObjectURL(blob));
    return ref;
  }
  async function download(ref) {
    const { data, error } = await client.storage
      .from(bucket)
      .download(ref.slice(prefix.length));
    if (error) {
      throw error;
    }
    return data;
  }
  async function resolve(ref) {
    if (!ref.startsWith(prefix)) {
      return ref;
    }
    if (urls.has(ref)) {
      return urls.get(ref);
    }
    const turn = epoch;
    if (!pending.has(ref)) {
      pending.set(
        ref,
        download(ref)
          .then((blob) => {
            if (turn !== epoch) {
              throw new Error('会话已结束');
            }
            const url = URL.createObjectURL(blob);
            urls.set(ref, url);
            return url;
          })
          .finally(() => {
            if (turn === epoch) {
              pending.delete(ref);
            }
          }),
      );
    }
    return pending.get(ref);
  }
  function cached(ref) {
    return ref?.startsWith(prefix) ? urls.get(ref) || '' : ref;
  }
  async function walk(value, fn) {
    if (typeof value === 'string') {
      return fn(value);
    }
    if (Array.isArray(value)) {
      const out = [];
      for (const item of value) {
        out.push(await walk(item, fn));
      }
      return out;
    }
    if (value && typeof value === 'object') {
      const out = {};
      for (const [key, item] of Object.entries(value)) {
        out[key] = await walk(item, fn);
      }
      return out;
    }
    return value;
  }
  async function exportBackup(workspace) {
    const memo = new Map();
    return walk(workspace, async (text) => {
      if (!text.startsWith(prefix)) {
        return text;
      }
      if (!memo.has(text)) {
        memo.set(
          text,
          download(text).then(
            (blob) =>
              new Promise((resolveRead, reject) => {
                const reader = new FileReader();
                reader.onerror = reject;
                reader.onload = () => resolveRead(reader.result);
                reader.readAsDataURL(blob);
              }),
          ),
        );
      }
      return memo.get(text);
    });
  }
  async function importProject(project) {
    const memo = new Map();
    return walk(project, async (text) => {
      if (text.startsWith('blob:')) {
        throw new Error('备份含失效临时图片，请从原站重新导出');
      }
      if (text.startsWith(prefix)) {
        throw new Error('备份缺少图片字节，请重新导出完整备份');
      }
      if (!text.startsWith('data:image/')) {
        return text;
      }
      if (!memo.has(text)) {
        memo.set(
          text,
          fetch(text)
            .then((r) => r.blob())
            .then((blob) => upload(blob, project.id)),
        );
      }
      return memo.get(text);
    });
  }
  return {
    client,
    access,
    load,
    save,
    upload,
    resolve,
    cached,
    clear,
    walk,
    exportBackup,
    importProject,
  };
})();
