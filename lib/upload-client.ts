// Browser-side helper: sends a file straight to storage and returns its public link.
// Used by the channel editor and the exclusive-content manager.
export async function uploadFile(file: File): Promise<string> {
  // 1) ask the site for a one-time upload address (owner login required)
  const prep = await fetch('/api/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, type: file.type, size: file.size }),
  })
  if (prep.status === 401) {
    throw new Error('Your owner login has expired. Log in again at /login, then try the upload again.')
  }
  if (!prep.ok) {
    const d = await prep.json().catch(() => ({} as { error?: string }))
    throw new Error(d.error || 'Could not prepare the upload')
  }
  const { signedUrl, publicUrl } = await prep.json()

  // 2) send the file straight to storage (not through the site)
  const fd = new FormData()
  fd.append('cacheControl', '3600')
  fd.append('', file, file.name)
  const put = await fetch(signedUrl, { method: 'PUT', body: fd, headers: { 'x-upsert': 'false' } })
  if (put.status === 413) throw new Error('That file is bigger than the 50 MB limit. Use a YouTube link for long videos, or a shorter clip.')
  if (!put.ok) throw new Error('The upload failed. Please try again.')
  return publicUrl as string
}
