import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Owner-only (middleware.ts refuses every POST that has no owner login).
// Gives the browser a one-time upload address so the file goes straight to storage.
// It never passes through this server, so Vercel's 4.5 MB request limit does not apply.

// Free Supabase plan: 50 MB per file. If the plan is upgraded and the limit raised, change this number.
const MAX_BYTES = 50 * 1024 * 1024

const ALLOWED = new Set(['mp4', 'webm', 'm4v', 'mp3', 'm4a', 'wav', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'])
const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/x-m4v': 'm4v',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
}

export async function POST(request: Request) {
  let body: { filename?: unknown; type?: unknown; size?: unknown } = {}
  try { body = await request.json() } catch {}
  const filename = String(body.filename ?? '')
  const type = String(body.type ?? '').toLowerCase()
  const size = Number(body.size ?? 0)

  if (Number.isFinite(size) && size > MAX_BYTES) {
    return NextResponse.json({
      error: `This file is ${(size / 1024 / 1024).toFixed(0)} MB. The limit is ${MAX_BYTES / 1024 / 1024} MB per file. Use a YouTube link for long videos, or a shorter clip.`,
    }, { status: 413 })
  }

  // Work out the file type from the name, else from the declared type.
  const fromName = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : ''
  const ext = ALLOWED.has(fromName) ? fromName : (EXT_BY_MIME[type] || '')
  if (!ext) {
    const isMov = fromName === 'mov' || type === 'video/quicktime'
    return NextResponse.json({
      error: isMov
        ? 'iPhone .mov videos often will not play in browsers. Please export or convert the video as MP4 and try again.'
        : 'This file type is not supported. Use MP4 or WebM video, MP3 or M4A audio, PDF, or a PNG/JPG/GIF/WebP image.',
    }, { status: 400 })
  }

  // The server picks the name, so nothing the browser sends can choose a folder or overwrite a file.
  const path = `media/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { data, error } = await supabaseAdmin.storage.from('uploads').createSignedUploadUrl(path)
  if (error || !data) {
    return NextResponse.json({ error: 'Could not prepare the upload', detail: error?.message }, { status: 500 })
  }
  const { data: pub } = supabaseAdmin.storage.from('uploads').getPublicUrl(path)
  return NextResponse.json({ signedUrl: data.signedUrl, publicUrl: pub.publicUrl, path })
}
