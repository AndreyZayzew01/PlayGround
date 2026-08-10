import { strToU8, zipSync } from 'fflate'

export function createProjectArchive(files) {
  const encodedFiles = Object.fromEntries(
    Object.entries(files).map(([path, content]) => [path, strToU8(content)]),
  )
  return zipSync(encodedFiles, { level: 6 })
}

export function downloadProjectArchive(files, filename, options = {}) {
  const documentRef = options.documentRef ?? document
  const urlApi = options.urlApi ?? URL
  const BlobCtor = options.BlobCtor ?? Blob
  const archive = createProjectArchive(files)
  const blob = new BlobCtor([archive], { type: 'application/zip' })
  const objectUrl = urlApi.createObjectURL(blob)
  const anchor = documentRef.createElement('a')

  anchor.href = objectUrl
  anchor.download = filename
  documentRef.body.append(anchor)

  try {
    anchor.click()
  } finally {
    anchor.remove()
    urlApi.revokeObjectURL(objectUrl)
  }
}
