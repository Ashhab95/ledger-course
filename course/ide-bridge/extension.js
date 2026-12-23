// The course app cannot reach into the editor's page (another origin), and the web workbench does not notice when
// settings.json changes on disk. So the helper server writes the settings it wants to LEDGER_IDE_BRIDGE_FILE (a small
// JSON object of setting → value) and this extension, which runs beside the editor, applies them through VS Code's own
// configuration API. That path updates every open editor window at once.
const vscode = require('vscode');
const fs = require('node:fs');

function activate(context) {
  const file = process.env.LEDGER_IDE_BRIDGE_FILE;
  if (!file) return;
  let last = '';
  const apply = async () => {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { return; }
    if (text === last) return;
    last = text;
    let wanted;
    try { wanted = JSON.parse(text); } catch { return; }
    const config = vscode.workspace.getConfiguration();
    for (const [key, value] of Object.entries(wanted)) {
      if (key.startsWith('_') || config.inspect(key)?.globalValue === value) continue;
      try { await config.update(key, value, vscode.ConfigurationTarget.Global); } catch { last = ''; /* try again on the next tick */ }
    }
  };
  void apply();
  fs.watchFile(file, { interval: 400 }, () => void apply());
  context.subscriptions.push({ dispose: () => fs.unwatchFile(file) });
}

module.exports = { activate, deactivate() {} };
