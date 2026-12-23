const fs = require('node:fs');
const path = require('node:path');
const Babel = require('@babel/standalone');
const postcss = require('postcss');
const tailwind = require('tailwindcss');

async function build() {
  const source = __dirname;
  const output = path.join(source, 'production');
  const runtimePath = process.argv[2];
  if (!runtimePath) {
    throw new Error('Supply the verified existing repository runtime.js path');
  }
  fs.mkdirSync(output, { recursive: true });
  fs.copyFileSync(runtimePath, path.join(output, 'runtime.js'));
  for (const name of ['app', 'components']) {
    const code = fs.readFileSync(path.join(source, `${name}.jsx`), 'utf8');
    const compiled = Babel.transform(code, {
      presets: ['react'],
      comments: true,
      compact: false,
      filename: `${name}.jsx`,
    }).code;
    fs.writeFileSync(path.join(output, `${name}.js`), `(function () {\n${compiled}\n})();\n`);
  }
  for (const name of ['cloud.js', 'data.js']) {
    fs.copyFileSync(path.join(source, name), path.join(output, name));
  }
  const css = await postcss([
    tailwind({
      content: [path.join(source, 'app.jsx'), path.join(source, 'components.jsx')],
      theme: { extend: {} },
      plugins: [],
    }),
  ]).process(
    `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n${fs.readFileSync(path.join(source, 'styles.css'), 'utf8')}`, 
    { from: undefined },
  );
  fs.writeFileSync(path.join(output, 'styles.css'), css.css);
  fs.writeFileSync(
    path.join(output, 'index.html'),
    '<!doctype html>\n<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="referrer" content="no-referrer"><title>灵感花园 · 私人云工作台</title><link rel="stylesheet" href="./styles.css?v=v8"></head><body><div id="root"></div><script src="./runtime.js?v=v8"></script><script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js"></script><script src="./cloud.js?v=v8"></script><script src="./data.js?v=v8"></script><script src="./components.js?v=v8"></script><script src="./app.js?v=v8"></script></body></html>\n',
  );
  console.log('Built production HTML, precompiled JSX, React runtime and Tailwind CSS.');
}
build().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
