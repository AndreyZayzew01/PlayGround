export const PROJECT_MANIFEST_FILE = 'playground.json'
export const PROJECT_MANIFEST_VERSION = 1

export function createProjectManifest(mode) {
  return `${JSON.stringify({
    schemaVersion: PROJECT_MANIFEST_VERSION,
    mode,
  }, null, 2)}\n`
}
