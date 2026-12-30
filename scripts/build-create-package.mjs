// Puts together the `create-screenkit` npm package, which lets people start a project with
// `npx create-screenkit my-prototype`. The result goes in create-screenkit/dist/ (git-ignored).
//
//   npm run build:create                    put the package together
//   npm publish ./create-screenkit/dist     release it (public, and close to permanent)
//
// The template is a copy of this repository, minus the files that are only about maintaining
// ScreenKit itself. Only files tracked by git are copied, so private files and Apple's iPhone Duo
// model can't slip in. The package always gets the same version number as ScreenKit.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'create-screenkit');
const dist = join(source, 'dist');
const template = join(dist, 'template');

// Not useful in someone's own project. A trailing slash means the whole folder.
const LEFT_OUT = [
  '.claude/rules/', // notes for releasing ScreenKit itself
  '.github/',
  'create-screenkit/',
  'scripts/build-create-package.mjs',
  'CODE_OF_CONDUCT.md',
  'CONTRIBUTING.md',
  'README.md', // replaced by create-screenkit/project-readme.md
  'SECURITY.md',
];
// About ScreenKit rather than the new project. "version" stays: the ⋯ menu shows it.
const LEFT_OUT_OF_PACKAGE_JSON = ['description', 'license', 'author', 'homepage', 'repository', 'bugs', 'keywords'];

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

const files = git('ls-files', '-z')
  .split('\0')
  .filter((file) => file && !LEFT_OUT.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry)));

const forbidden = files.filter((file) => file.startsWith('public/duo-model/') || /\.(usdz|usdc)$/i.test(file));
if (forbidden.length > 0) {
  console.error(`Stopped: Apple's iPhone Duo model must never be shared, but git is tracking ${forbidden.join(', ')}`);
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
for (const file of files) {
  // npm leaves .gitignore files out of packages; index.mjs gives it its real name back.
  const to = join(template, file === '.gitignore' ? '_gitignore' : file);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(root, file), to);
}
copyFileSync(join(source, 'project-readme.md'), join(template, 'README.md'));

const screenkit = readJson(join(root, 'package.json'));
const project = structuredClone(screenkit);
for (const field of LEFT_OUT_OF_PACKAGE_JSON) delete project[field];
delete project.scripts['build:create'];
writeJson(join(template, 'package.json'), project);

for (const file of ['index.mjs', 'README.md']) copyFileSync(join(source, file), join(dist, file));
copyFileSync(join(root, 'LICENSE'), join(dist, 'LICENSE'));

// The source package.json is marked private so it can't be published by accident without its template.
const { private: _private, name, ...rest } = readJson(join(source, 'package.json'));
const { version, license, author, homepage, repository, bugs, keywords } = screenkit;
writeJson(join(dist, 'package.json'), { name, version, ...rest, license, author, homepage, repository, bugs, keywords });

console.log(`create-screenkit ${version} is ready in create-screenkit/dist (${files.length + 1} template files).`);
if (git('status', '--porcelain').trim()) {
  console.warn('Note: this includes changes that are not committed yet. Commit them before publishing.');
}
