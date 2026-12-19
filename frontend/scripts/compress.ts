// Writes Brotli (.br) and gzip (.gz) copies of the built text files, at the strongest settings,
// so the API can send them as they are instead of compressing on every request.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

export const compressible = ['.js', '.css', '.html', '.svg', '.json', '.webmanifest', '.xml', '.txt']
const minimum = 1024

async function* files(folder: string): AsyncGenerator<string> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name)
    if (entry.isDirectory()) yield* files(full)
    else yield full
  }
}

export async function precompress(outDir: string): Promise<number> {
  let written = 0
  for await (const file of files(outDir)) {
    if (!compressible.includes(path.extname(file)) || (await stat(file)).size < minimum) continue
    const source = await readFile(file)
    const brotli = brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: source.length } })
    const gzip = gzipSync(source, { level: 9 })
    // A copy that isn't smaller is left out, and the server then sends the original.
    if (brotli.length < source.length) { await writeFile(`${file}.br`, brotli); written++ }
    if (gzip.length < source.length) { await writeFile(`${file}.gz`, gzip); written++ }
  }
  return written
}
