#!/usr/bin/env node
// Creates a new ScreenKit project:
//   npx create-screenkit my-prototype
//
// Copies the template that ships inside this package into a new folder, names the project after
// the folder, and runs `npm install`. It never writes into a folder that already has files in it.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const MIN_NODE_MAJOR = 20;
const DEFAULT_FOLDER = 'my-prototype';
// Files a folder may already contain and still count as empty.
const IGNORABLE = new Set(['.git', '.DS_Store', 'Thumbs.db']);

const HELP = `Start a new ScreenKit project.

Usage:
  npx create-screenkit <folder-name>

Examples:
  npx create-screenkit my-prototype
  npx create-screenkit .              use the current (empty) folder

Options:
  --no-install   create the files, but don't install what the project needs
  --version      show the ScreenKit version
  --help         show this message`;

const here = dirname(fileURLToPath(import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

const stop = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

/** Turns a folder name into a valid npm project name: "My App!" becomes "my-app". */
const toProjectName = (folder) =>
  folder
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 200) || DEFAULT_FOLDER;

const askForFolder = async () => {
  if (!process.stdin.isTTY) stop(`Please give the new folder a name, for example:\n  npx create-screenkit ${DEFAULT_FOLDER}`);
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl+C or Ctrl+D at the question: leave quietly, having created nothing.
  prompt.on('close', () => process.exit(1));
  const answer = await prompt.question(`What should the new folder be called? (${DEFAULT_FOLDER}) `);
  prompt.removeAllListeners('close');
  prompt.close();
  return answer.trim() || DEFAULT_FOLDER;
};

if (Number(process.versions.node.split('.')[0]) < MIN_NODE_MAJOR) {
  stop(`ScreenKit needs Node.js ${MIN_NODE_MAJOR} or newer, and this computer has ${process.versions.node}.\nGet the latest version from https://nodejs.org, then try again.`);
}

const args = process.argv.slice(2);
const flags = args.filter((arg) => arg.startsWith('-'));
const names = args.filter((arg) => !arg.startsWith('-'));

if (flags.includes('--help') || flags.includes('-h')) {
  console.log(HELP);
  process.exit(0);
}
if (flags.includes('--version') || flags.includes('-v')) {
  console.log(readJson(join(here, 'package.json')).version);
  process.exit(0);
}
const unknown = flags.find((flag) => flag !== '--no-install');
if (unknown) stop(`Unknown option: ${unknown}\n\n${HELP}`);
if (names.length > 1) {
  stop(`Please use a single folder name. If it has spaces, put it in quotes:\n  npx create-screenkit "${names.join(' ')}"`);
}

const template = join(here, 'template');
if (!existsSync(template)) stop('The template is missing. Run `npm run build:create` first, then use create-screenkit/dist.');

const target = resolve(names[0]?.trim() || (await askForFolder()));
if (existsSync(target)) {
  if (!statSync(target).isDirectory()) stop(`There is already a file at ${target}. Please choose another name.`);
  if (readdirSync(target).some((entry) => !IGNORABLE.has(entry))) {
    stop(`The folder ${target} already has files in it, so nothing was changed. Please choose another name.`);
  }
}

console.log(`\nCreating a ScreenKit project in ${target}`);
mkdirSync(target, { recursive: true });
cpSync(template, target, { recursive: true });
// npm leaves .gitignore files out of packages, so it travels under another name.
renameSync(join(target, '_gitignore'), join(target, '.gitignore'));

const name = toProjectName(basename(target));
const packagePath = join(target, 'package.json');
writeJson(packagePath, { ...readJson(packagePath), name });
const lockPath = join(target, 'package-lock.json');
const lock = readJson(lockPath);
lock.name = name;
lock.packages[''].name = name;
writeJson(lockPath, lock);

const wantsInstall = !flags.includes('--no-install');
let installed = false;
if (wantsInstall) {
  console.log('\nInstalling what it needs. This can take a minute...\n');
  // One fixed string run through the shell, because npm is a .cmd file on Windows.
  installed = spawnSync('npm install', { cwd: target, stdio: 'inherit', shell: true }).status === 0;
}

const folder = relative(process.cwd(), target);
const steps = [];
if (folder) steps.push(`cd ${/^[\w./\\-]+$/.test(folder) ? folder : `"${folder}"`}`);
if (!installed) steps.push('npm install');
steps.push('npm run dev');

if (wantsInstall && !installed) {
  console.error('\nThe project was created, but installing did not finish (see the messages above).');
  console.error('Check your internet connection, then run:\n');
} else {
  console.log('\nDone! To start it, run:\n');
}
console.log(`${steps.map((step) => `  ${step}`).join('\n')}\n`);
console.log('Then open the address it shows in your browser. Your first screen is in src/prototype/screens/HomeScreen.tsx\n');
if (wantsInstall && !installed) process.exitCode = 1;
