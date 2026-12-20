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
const js = 'const ATELIER_PUBLIC_RELEASE = true;\n' + bundle('js');
new vm.Script(js);
fs.mkdirSync('dist', {recursive:true});
fs.writeFileSync('dist/main.js', js);
fs.writeFileSync('main.js', js);
fs.writeFileSync('dist/styles.css', bundle('css'));
fs.writeFileSync('dist/manifest.json', fs.readFileSync('manifest.json','utf8').replace(/\r\n/g, '\n'));
