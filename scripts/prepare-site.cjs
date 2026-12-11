const fs = require('node:fs/promises');
const path = require('node:path');
const PUBLIC_FILES = ['index.html','court.html','archive.html','who-is-who.html','admin.html','style.css','landing.js','app.js','admin.js','archive.js','firebase-client.js','student-accounts.js','student-batch.js','student-batch-admin.js','school-login-sheet.js','portraits.js','jury-reasoning.js','case-content.js','court-ui.js','court-reading.js','trial-periods.js','jury-tracker.js','roster-data.js','roster-bulk.js','court-roster.js','olympos-emblem.svg','courtroom-architecture.svg','portrait-frame.svg','mythological-entrance.svg','admin-workspace.js','admin-workspace.css','archive-print.css','how-it-works.html','encyclopedia.js','encyclopedia-view.js','encyclopedia-structure.js','encyclopedia-interactive.js','encyclopedia-editor.js','encyclopedia-admin.js','encyclopedia-save.js','encyclopedia-studio.js','encyclopedia-studio-data.js','codex-import.schema.json','codex-import-blank.json','codex-import-athena.json','codex-import-batch.json','codex-authoring-guide.md','encyclopedia-data.js','encyclopedia.css','school-directory.js','international-court.js','international-client.js','school-data.js','attribution-policy.js','school-admin.js','school-attribution.js','flag-tr.svg','flag-ro.svg','flag-gr.svg'];
async function prepareSite(root = path.join(__dirname, '..')) {
  const output = path.join(root, 'dist');
  await fs.mkdir(output, {recursive:true});
  // Refuse extra files rather than inadvertently publishing a previous export or credential.
  for (const filename of await fs.readdir(output)) if (!PUBLIC_FILES.includes(filename)) throw Error('Unexpected file in dist. Move it out before preparing hosting.');
  for (const filename of PUBLIC_FILES) await fs.copyFile(path.join(root,filename),path.join(output,filename));
  return output;
}
if (require.main === module) prepareSite().then(()=>console.log('Public site prepared in dist; nothing deployed.')).catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={prepareSite,PUBLIC_FILES};
