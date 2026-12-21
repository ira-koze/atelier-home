const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const original = Module._load;
Module._load = function(name, ...rest) {
  if (name === 'obsidian') return {
    Plugin:class {}, ItemView:class {}, FileView:class {}, Modal:class {},
    Notice:class {}, PluginSettingTab:class {}, Setting:class {}
  };
  return original.call(this, name, ...rest);
};
const Plugin = require('./dist/main.js');
Module._load = original;
const core = Plugin.core;

test('starts with an empty profile and opt-in lookups', async () => {
  const p = new Plugin();
  p.loadData = async () => null;
  await p.loadSettings();
  assert.equal(p.settings.greetingName, '');
  for (const key of ['enableNextcloudCalendar','libraryOnlineMetadata','bookmarkAutoFetchMetadata','enableCameraGestures','autoOpenOnStartup'])
    assert.equal(p.settings[key], false, key);
});
test('content uses generic folders', () => {
  assert.equal(core.resolveCanonicalScriptFolder('main'), '1-projects/content/scripts/Main Channel');
});
test('daily review counts previously reviewed quotes toward the goal', () => {
  const day = '2026-12-20';
  const items = ['a','b','c','d','e'].map(id => ({id, text:'Example quote '+id}));
  const progress = core.dailyReviewProgress(items, {a:{lastReviewed:day}}, day, 4);
  assert.equal(progress.completed, 1);
  assert.equal(progress.remaining.length, 3);
  assert.ok(progress.remaining.every(item => item.id !== 'a'));
});
test('Inbox mirrors yield to a named project', () => {
  const task = {text:'Draft proposal', due:'2026-12-20', isTaskFeed:true};
  const items = core.dedupeTasks(['Inbox','Project'].map(listName => ({...task,listName})));
  assert.deepEqual(items.map(t => t.listName), ['Project']);
});

test('jots keep their content and flags across an edit', () => {
  const entry = {id:'sample-id',timestamp:'2026-12-20 12:05',body:'A quick thought #ideas',pinned:true};
  const text = core.upsertNativeJotInMarkdown('',entry);
  const revised = core.upsertNativeJotInMarkdown(text,{...entry,body:'Revised #ideas'});
  const items = core.parseNativeJotsMarkdown(revised,'0-planning/Jots/2026-12.md');
  assert.equal(items.length,1);
  assert.equal(items[0].pinned,true);
  assert.equal(items[0].body,'Revised #ideas');
  assert.equal(items[0].id,entry.id);
});
test('imported tasks retain the project name and due date', () => {
  const line = '- [ ] draft proposal [list::Project] [due::2026-12-20] #taskfeed';
  const task = core.parseTaskLine(line,{path:'3-resources/Integrations/Synced/Imported-Tasks.md',line:1,basename:'Imported-Tasks'},'2026-12-20');
  assert.equal(task.isTaskFeed,true);
  assert.equal(task.source,'Project');
  assert.equal(task.text,'Draft proposal');
  assert.equal(task.due,'2026-12-20');
});
test('publish only the three installation files with community naming', () => {
  const fs = require('node:fs');
  assert.deepEqual(fs.readdirSync('dist').sort(),['main.js','manifest.json','styles.css']);
  for(const file of [...fs.readdirSync('dist').map(name=>'dist/'+name),'README.md','LICENSE','NOTICE','versions.json']){
    assert.doesNotMatch(fs.readFileSync(file,'utf8'),/planify|memo/i,file);
  }
});

test('compiled styles avoid priority flags, global resets and unsupported font aliases', () => {
  const css = require('node:fs').readFileSync('dist/styles.css','utf8');
  assert.doesNotMatch(css, /!\s*important\b|(?:^|[;{])\s*all\s*:|\bui-monospace\b|flex-wrap:\s*balance\b/i);
  assert.match(css, /@supports\s*\(column-count:\s*2\)\s*and\s*\(column-fill:\s*auto\)/);
  assert.match(css, /@supports\s+not\s*\(column-count:\s*2\)/);
});

test('release declares the MITNC-1.0 license', () => {
  const fs = require('node:fs');
  const manifest = JSON.parse(fs.readFileSync('manifest.json','utf8'));
  const pkg = JSON.parse(fs.readFileSync('package.json','utf8'));
  assert.match(fs.readFileSync('LICENSE','utf8'), /SPDX-License-Identifier: LicenseRef-MITNC-1\.0/);
  assert.equal(pkg.license, 'SEE LICENSE IN LICENSE');
  assert.doesNotMatch(manifest.description, /closed source/i);
});
