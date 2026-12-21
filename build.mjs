import {transformSync} from 'esbuild';
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
function bundle(ext) {
  const root = 'src/' + ext;
  return fs.readdirSync(root).sort().filter(name =>
    /^[0-9][a-z0-9-]+[.](js|css)$/i.test(name) && name.endsWith('.' + ext)
  ).map(name => fs.readFileSync(root + '/' + name, 'utf8').replace(/\r\n/g, '\n').trimEnd()).join('\n') + '\n';
}
const source = 'const ATELIER_PUBLIC_RELEASE = true;\n' + bundle('js');
const js = transformSync(source, {
  loader: 'js', target: 'es2020', minify: true, sourcemap: false,
  legalComments: 'inline',
  banner: '/*! Atelier Home 1.0.4 (c) 2026 ira-koze. SPDX-License-Identifier: LicenseRef-MITNC-1.0. License: https://github.com/the-shop/mitnc/blob/main/LICENSE. Voice preview: hexgrad/Kokoro-82M, Apache-2.0. */'
}).code;
new vm.Script(js);
const css = transformSync(bundle('css'), {
  loader: 'css', minifyWhitespace: true, legalComments: 'inline',
  banner: '/*! Atelier Home 1.0.4 (c) 2026 ira-koze. SPDX-License-Identifier: LicenseRef-MITNC-1.0. License: https://github.com/the-shop/mitnc/blob/main/LICENSE. */'
}).code;
fs.mkdirSync('dist', {recursive:true});
fs.writeFileSync('dist/main.js', js);
fs.writeFileSync('main.js', js);
fs.writeFileSync('dist/styles.css', css);
fs.writeFileSync('dist/manifest.json', fs.readFileSync('manifest.json','utf8').replace(/\r\n/g, '\n'));
