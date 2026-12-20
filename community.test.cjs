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
  const task = {text:'Draft proposal', due:'2026-12-20', isPlanify:true};
  const items = core.dedupeTasks(['Inbox','Project'].map(listName => ({...task,listName})));
  assert.deepEqual(items.map(t => t.listName), ['Project']);
});
