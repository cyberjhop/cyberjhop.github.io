# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A personal portfolio for "Jhop" (Jofil Consulta), a Full Stack Developer, Designer and Video Editor, presented as a dashboard-style single-page app. It's hosted on GitHub Pages at `cyberjhop.github.io`. There's no build process, no framework and no dependencies (vanilla HTML/CSS/JS).

## Development

To preview locally, use any static server:
```bash
python -m http.server 8000
# or
npx serve .
```

Then open `http://localhost:8000`.

## Architecture

**Four files drive the entire site:**
- `index.html`: the app shell (sidebar, topbar, overlays) plus one `<section data-view>` per route. Each section holds static headings and intro text for SEO. It also contains the SVG icon sprite (`<use href="#i-name">`), JSON-LD, and an inline pre-paint script for theme and sidebar state.
- `res/js/data.js`: **all portfolio content** as `window.PORTFOLIO`. That covers profile, stats, socials, experience, education, skill groups, tools, services, values, process, projects, media and channels. Edit content here, not in the HTML.
- `res/js/main.js`: renders every view from the data. `#overview` is a scrolling landing page (hero timeline, work, services, process, why me, library stats, brief builder, contact form): `handleRoute` sets `html.is-landing`, which hides the sidebar/topbar for that route only. In-page scrolling uses `data-scroll="lp-…"` (not hash links, which are reserved for routes). The hero puts the headline, Start a project and View resume on the left and an editor window on the right (from 1024px; stacked below that, text first). On desktop the three monitors overlap at different depths with a pointer and scroll parallax (`bindHeroParallax`, transform only, off on reduced motion and touch), and the timeline sits in its own panel under them. The editor window (`bindTimeline` in section 5b) is a multiviewer with one monitor per track (web, ads, video), each shaped like its work, above the timeline that drives them. A monitor shows its track's clip at the playhead; while on a clip it is live (yellow tally border, clip timecode, only the live video plays), in a gap it holds the last clip dimmed. Timeline clips preview in their monitor; monitors link to the project. The landing header also carries a Resume button (the PDF opens in a new tab). The landing header is a sequence (`bindLandingFx`): one clip per section, each as wide as its section is tall, with a playhead at the reading position and a scroll timecode. To add a landing section, add it to `navLinks` in `renderers.overview`. Changing routes crossfades with the View Transitions API (skipped on reduced motion and for same-route changes). Motion respects `prefers-reduced-motion`; the design avoids decorative effects on purpose (no gradient text, glows, grain or scroll reveals on the landing). It handles the hash router, sidebar (mobile drawer and desktop icon rail), theme toggle, charts, project drawer, lightbox, ⌘K command palette and contact form (mailto fallback).
- `res/css/main.css`: type is Archivo for display (wide, heavy, via `font-stretch`), Inter for UI text and IBM Plex Mono for timecodes only. Design tokens are on `:root` (dark default, light theme via `[data-theme]` and `prefers-color-scheme`), shell, components, views and breakpoints (1280 / 1024 / 768).

**Routes** are hash-based: `#overview`, `#about`, `#experience`, `#skills`, `#projects`, `#media`, `#services` and `#contact`. Deep links look like `#projects/<project-id>` and `#media/<category>`. Anchors from the old scrolling site (`#home`, `#tools`, `#reel`, `#youtube`, `#values`, `#process`) are aliased in `ALIASES` in main.js.

**Content assets live in `projects/`:**
- `projects/graphic/`: design work (emails, Meta ads 1:1 / 16:9 / 9:16, product showcases)
- `projects/video/horizontal/` and `vertical/`: video portfolio. `projects/video/posters/` holds a JPEG poster frame for each local mp4.
- `projects/landing-page/` and `projects/web_development_sessions/`: web development screenshots (used as project galleries)

## Adding content

- **Media item:** add an object to `media` in data.js with `category` (`graphic` | `video` | `ai-video` | `reel`), `format`, `type`, `title` and `kind`:
  - `image`: set `src`.
  - `video`: set `src` and `poster`. Generate the poster with `ffmpeg -ss 1 -i in.mp4 -frames:v 1 -vf "scale='min(640,iw)':-2" -q:v 5 projects/video/posters/<name>.jpg`.
  - `drive`: set `driveId`. If the video opens on black, Drive's thumbnail is black too: add a `poster` (a frame grabbed with ffmpeg) and the grid uses it instead.
  
  Counts, charts, filters and search all update automatically.
- **Project:** add to `projects`. Set `discipline` (`dev` | `design` | `video` | `ai`) and `media`. `more` lists library media ids (`<category>-<slugified title>`, e.g. `graphic-hydrotank`) shown after the main media; with `gallery` images they fill the thumbnail strip under the media in the project panel (shown when a project has more than one piece). You can also add a `gallery` of image paths, `related` (a library filter link), `links` or `showChannels`.
- **Large videos** are hosted on Google Drive (they're gitignored locally). Use `kind: "drive"` with the file id. The grid shows a Drive thumbnail, and the `/preview` iframe loads only in the lightbox or drawer.

- **Images:** grids load small WebP copies from `projects/thumbs/` (same path as the original, `.webp`). After adding or changing any image under `projects/graphic`, `landing-page` or `web_development_sessions`, run `python tools/make-thumbs.py`. The lightbox and project drawer keep the originals.
- **Hero videos:** `profile.timeline.clips` in data.js lists the hero clips (the video ones are three short muted loops (`projects/video/hero-reel*.mp4`, 480x600, ~6s, no audio). Cut new ones with `ffmpeg -ss <t> -t 6 -i in.mp4 -an -vf "scale=480:600,fps=30" -c:v libx264 -crf 31 -pix_fmt yuv420p -movflags +faststart out.mp4` and add a matching poster.
- **Social preview:** `img/og-image.jpg` (1200x630) is the link-share card; the services JSON-LD in index.html mirrors `services` in data.js, so update both together.

## Rules

- Charts and KPIs must be derived from the data or be figures the owner stated (`stats`, skill `progress`). Don't invent metrics.
- Chart colors use the `--series-N` tokens, which were validated for colorblind safety in both themes. Assign them in order.
