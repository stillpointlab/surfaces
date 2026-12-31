/// <reference lib="dom" />
/**
 * YouTube URL parsing, safe external URL checking, and single-click
 * load-and-play facade helpers for Song Page references.
 */
import { html } from '@stillpointlab/common-format/html';

import type { SafeHtml } from '@stillpointlab/common-format/html';

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{6,20}$/;

/** Return `raw` if it is a valid `http:` or `https:` URL, otherwise `null`. */
export function safeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Extract a YouTube video ID from standard watch, short, shorts, or embed URLs
 * (`youtube.com`, `m.youtube.com`, `youtu.be`, `youtube-nocookie.com`).
 */
export function extractYouTubeVideoId(raw: string): string | null {
  const safe = safeExternalUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  const host = url.hostname.replace(/^www\./, '').toLowerCase();

  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v');
    } else {
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') {
        candidate = segments[1] ?? null;
      }
    }
  }

  return candidate && YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
}

/** Privacy-enhanced single-click autoplay embed URL (`youtube-nocookie.com`). */
export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
}

/**
 * Render either the single-click load-and-play facade or the live
 * `youtube-nocookie.com` iframe once clicked, plus an external fallback link.
 */
export function renderYouTubePlayer(options: {
  refId: string;
  label: string;
  url: string;
  playing: boolean;
  fullPane: boolean;
}): SafeHtml {
  const videoId = extractYouTubeVideoId(options.url);
  const external = safeExternalUrl(options.url);
  const fallbackLink = external
    ? html`<a class="songs-ext-link" href="${external}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>`
    : html`<span class="songs-muted">Invalid URL</span>`;

  if (!videoId) {
    return html`<div class="songs-yt-fallback">
      <p class="songs-muted">Could not parse a YouTube video ID from this link.</p>
      ${fallbackLink}
    </div>`;
  }

  if (options.playing) {
    return html`<div class="songs-yt-stage ${options.fullPane ? 'songs-yt-stage-full' : ''}">
      <iframe
        class="songs-yt-iframe"
        src="${youtubeEmbedUrl(videoId)}"
        title="${options.label}"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
      ></iframe>
      <div class="songs-yt-bar">
        <span class="songs-yt-label">${options.label}</span>
        ${fallbackLink}
      </div>
    </div>`;
  }

  return html`<div class="songs-yt-stage ${options.fullPane ? 'songs-yt-stage-full' : ''}">
    <button
      type="button"
      class="songs-yt-facade"
      data-action="play-youtube"
      data-ref-id="${options.refId}"
      aria-label="Play ${options.label}"
    >
      <span class="songs-yt-play-circle" aria-hidden="true">▶</span>
      <span class="songs-yt-facade-title">${options.label}</span>
      <span class="songs-yt-facade-sub">Click once to load &amp; play via youtube-nocookie.com</span>
    </button>
    <div class="songs-yt-bar">
      <span class="songs-yt-label">${options.label}</span>
      ${fallbackLink}
    </div>
  </div>`;
}
