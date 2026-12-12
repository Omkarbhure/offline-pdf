/* eslint-env node */
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const BASE_DIR = path.join(os.tmpdir(), 'offline-pdf-converter-jest');
const CACHES_DIR = path.join(BASE_DIR, 'caches');
const DOCS_DIR = path.join(BASE_DIR, 'documents');

function normalize(targetPath) {
  return targetPath.startsWith('file://') ? targetPath.slice(7) : targetPath;
}

module.exports = {
  CachesDirectoryPath: CACHES_DIR,
  DocumentDirectoryPath: DOCS_DIR,
  DownloadDirectoryPath: path.join(BASE_DIR, 'downloads'),

  async exists(targetPath) {
    try {
      await fs.access(normalize(targetPath));
      return true;
    } catch {
      return false;
    }
  },

  async mkdir(dirPath) {
    await fs.mkdir(normalize(dirPath), { recursive: true });
  },

  async readFile(filePath, encoding = 'utf8') {
    const clean = normalize(filePath);
    if (encoding === 'base64') {
      const buf = await fs.readFile(clean);
      return buf.toString('base64');
    }
    return fs.readFile(clean, encoding);
  },

  async writeFile(filePath, contents, encoding = 'utf8') {
    const clean = normalize(filePath);
    await fs.mkdir(path.dirname(clean), { recursive: true });
    if (encoding === 'base64') {
      await fs.writeFile(clean, Buffer.from(contents, 'base64'));
      return;
    }
    await fs.writeFile(clean, contents, encoding);
  },

  async copyFile(srcPath, destPath) {
    const cleanDest = normalize(destPath);
    await fs.mkdir(path.dirname(cleanDest), { recursive: true });
    await fs.copyFile(normalize(srcPath), cleanDest);
  },

  async moveFile(srcPath, destPath) {
    const cleanSrc = normalize(srcPath);
    const cleanDest = normalize(destPath);
    await fs.mkdir(path.dirname(cleanDest), { recursive: true });
    try {
      await fs.rename(cleanSrc, cleanDest);
    } catch {
      await fs.copyFile(cleanSrc, cleanDest);
      await fs.unlink(cleanSrc);
    }
  },

  async unlink(targetPath) {
    const clean = normalize(targetPath);
    await fs.rm(clean, { recursive: true, force: true });
  },

  async stat(targetPath) {
    const stats = await fs.stat(normalize(targetPath));
    return {
      size: stats.size,
      isFile: () => stats.isFile(),
      isDirectory: () => stats.isDirectory(),
    };
  },

  async readDir(dirPath) {
    const entries = await fs.readdir(normalize(dirPath), { withFileTypes: true });
    return Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(normalize(dirPath), entry.name);
        const stats = await fs.stat(fullPath);
        return {
          name: entry.name,
          path: fullPath,
          size: stats.size,
          isFile: () => entry.isFile(),
          isDirectory: () => entry.isDirectory(),
        };
      }),
    );
  },
};
