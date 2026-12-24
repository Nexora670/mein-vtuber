// Baut den Ordner "win" mit dem fertigen Windows-Programm. Danach: makensis setup.nsi
import fs from 'node:fs';
import path from 'node:path';
import { downloadArtifact } from '@electron/get';
import extract from 'extract-zip';
import * as R from 'resedit';
import * as P from 'pe-library';

const ELECTRON = '45.8.2', here = import.meta.dirname, win = path.join(here, 'win'), exe = path.join(win, 'Mein VTuber.exe');
fs.rmSync(win, { recursive: true, force: true });
await extract(await downloadArtifact({ version: ELECTRON, artifactName: 'electron', platform: 'win32', arch: 'x64' }), { dir: win });
fs.renameSync(path.join(win, 'electron.exe'), exe);
fs.rmSync(path.join(win, 'resources', 'default_app.asar'), { force: true });
for (const f of fs.readdirSync(path.join(win, 'locales'))) if (!['de.pak', 'en-US.pak'].includes(f)) fs.rmSync(path.join(win, 'locales', f));
fs.cpSync(path.join(here, '..', 'app'), path.join(win, 'resources', 'app'), { recursive: true });

// Symbol und Programmname eintragen
const pe = P.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = P.NtExecutableResource.from(pe);
const g = R.Resource.IconGroupEntry.fromEntries(res.entries)[0];
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, R.Data.IconFile.from(fs.readFileSync(path.join(here, 'icon.ico'))).icons.map(i => i.data));
const v = R.Resource.VersionInfo.fromEntries(res.entries)[0];
v.setFileVersion(1, 0, 0, 0); v.setProductVersion(1, 0, 0, 0);
v.setStringValues(v.getAllLanguagesForStringValues()[0], { FileDescription: 'Mein VTuber', ProductName: 'Mein VTuber', CompanyName: '', InternalName: 'Mein VTuber', OriginalFilename: 'Mein VTuber.exe' });
v.outputToResourceEntries(res.entries); res.outputResource(pe);
fs.writeFileSync(exe, Buffer.from(pe.generate()));
console.log('Fertig:', exe);
