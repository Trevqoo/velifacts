import path from 'node:path';
import JSZip from 'jszip';

export class UnsafeArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeArchiveError';
  }
}

export interface InspectedSourceFile {
  relativePath: string;
  sizeBytes: number;
  content: string;
}

export interface SafeArchiveInspection {
  totalFiles: number;
  totalUncompressedBytes: number;
  textFiles: InspectedSourceFile[];
  skippedBinaryPaths: string[];
}

const MAX_ARCHIVE_BYTES = 25 * 1024 * 1024; // 25 MB compressed
const MAX_TOTAL_UNCOMPRESSED_BYTES = 80 * 1024 * 1024; // 80 MB uncompressed
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per source file
const MAX_ENTRY_COUNT = 500;
const MAX_COMPRESSION_RATIO = 60;

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.py', '.rb', '.go',
  '.rs', '.java', '.kt', '.php', '.cs', '.html', '.htm', '.css', '.scss',
  '.yml', '.yaml', '.toml', '.xml', '.md', '.txt', '.sql', '.sh', '.env.example',
  'dockerfile'
]);

export function assertSafeEntryPath(entryName: string): string {
  if (!entryName || entryName.includes('\0')) {
    throw new UnsafeArchiveError('Archive entry contains null bytes or empty path.');
  }
  const normalizedSlashes = entryName.replace(/\\/g, '/');
  if (normalizedSlashes.startsWith('/') || /^[a-zA-Z]:/.test(normalizedSlashes)) {
    throw new UnsafeArchiveError(`Absolute path rejected in archive: "${entryName}".`);
  }
  const segments = normalizedSlashes.split('/');
  if (segments.some((s) => s === '..')) {
    throw new UnsafeArchiveError(`Path traversal (Zip-Slip) attempt rejected: "${entryName}".`);
  }
  const posixClean = path.posix.normalize(normalizedSlashes).replace(/^\.\//, '');
  if (posixClean.startsWith('..') || posixClean.startsWith('/')) {
    throw new UnsafeArchiveError(`Normalized path escaped root boundary: "${entryName}".`);
  }
  return posixClean;
}

export async function inspectZipBufferSafely(buffer: Buffer): Promise<SafeArchiveInspection> {
  if (buffer.length < 4) {
    throw new UnsafeArchiveError('Uploaded archive is empty or truncated.');
  }
  if (buffer.length > MAX_ARCHIVE_BYTES) {
    throw new UnsafeArchiveError(`Archive exceeds maximum upload limit of ${MAX_ARCHIVE_BYTES} bytes.`);
  }
  // PK\x03\x04 or PK\x05\x06 (empty zip)
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new UnsafeArchiveError('Invalid ZIP file signature (magic bytes mismatch).');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer, { createFolders: false });
  } catch {
    throw new UnsafeArchiveError('Malformed or corrupted ZIP archive.');
  }

  const entries = Object.values(zip.files);
  if (entries.length > MAX_ENTRY_COUNT) {
    throw new UnsafeArchiveError(`Archive contains ${entries.length} entries, exceeding limit of ${MAX_ENTRY_COUNT}.`);
  }

  let totalUncompressedBytes = 0;
  let totalFiles = 0;
  const textFiles: InspectedSourceFile[] = [];
  const skippedBinaryPaths: string[] = [];

  for (const entry of entries) {
    const safePath = assertSafeEntryPath(entry.name);
    if (entry.dir) continue;

    // Reject symlinks on Unix external attributes if flagged (0120000)
    const unixPermissions = typeof entry.unixPermissions === 'number' ? entry.unixPermissions : 0;
    if ((unixPermissions & 0o170000) === 0o120000) {
      throw new UnsafeArchiveError(`Symbolic link rejected in archive: "${safePath}".`);
    }

    if (
      safePath.includes('node_modules/') ||
      safePath.includes('.git/') ||
      safePath.includes('vendor/')
    ) {
      continue;
    }

    const rawData = await entry.async('nodebuffer');
    totalFiles += 1;
    totalUncompressedBytes += rawData.length;

    if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new UnsafeArchiveError('Archive uncompressed payload exceeds safe memory limit (Zip-Bomb protection).');
    }

    if (buffer.length > 0 && totalUncompressedBytes / buffer.length > MAX_COMPRESSION_RATIO && totalUncompressedBytes > 1024 * 1024) {
      throw new UnsafeArchiveError('Suspicious archive compression ratio detected (Zip-Bomb protection).');
    }

    const lowerBase = path.posix.basename(safePath).toLowerCase();
    const ext = path.posix.extname(lowerBase);
    const isInspectableText =
      TEXT_EXTENSIONS.has(ext) ||
      lowerBase === 'dockerfile' ||
      lowerBase === 'package.json' ||
      lowerBase === 'requirements.txt';

    if (!isInspectableText || rawData.length > MAX_SINGLE_FILE_BYTES) {
      skippedBinaryPaths.push(safePath);
      continue;
    }

    // Skip if binary null byte detected in first 1024 bytes
    if (rawData.subarray(0, 1024).includes(0)) {
      skippedBinaryPaths.push(safePath);
      continue;
    }

    textFiles.push({
      relativePath: safePath,
      sizeBytes: rawData.length,
      content: rawData.toString('utf8')
    });
  }

  return {
    totalFiles,
    totalUncompressedBytes,
    textFiles,
    skippedBinaryPaths
  };
}
