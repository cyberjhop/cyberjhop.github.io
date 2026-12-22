/* =========================================================================
   Jhop — Portfolio Dashboard
   Renders every view from window.PORTFOLIO (res/js/data.js).

   Sections:
     1. Helpers & derived data
     2. Theme, toast, storage
     3. Sidebar (mobile drawer + desktop collapse)
     4. Router (hash routes, legacy anchor aliases)
     5. Shared components (thumbs, chips, charts)
     6. Views: overview, about, experience, skills, projects, media, services, contact
     7. Project drawer
     8. Lightbox (image / local mp4 / Google Drive)
     9. Command palette
    10. Boot
   ========================================================================= */
(function () {
	"use strict";

	const D = window.PORTFOLIO;
	if (!D) return;

	// ===== 1. HELPERS & DERIVED DATA =====
	const root = document.documentElement;
	const $ = (sel, ctx = document) => ctx.querySelector(sel);
	const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
	const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
	const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
	const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
	const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
	const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
	const mqMobile = window.matchMedia("(max-width: 767px)");
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

	const drivePreview = (id) => `https://drive.google.com/file/d/${id}/preview`;
	const driveThumb = (id) => `https://drive.google.com/thumbnail?id=${id}&sz=w640`;

	const NOW = new Date();
	const NOW_YEAR = NOW.getFullYear();
	const NOW_FRAC = NOW_YEAR + NOW.getMonth() / 12;

	const DISCIPLINES = {
		dev: { label: "Development", icon: "code" },
		design: { label: "Design", icon: "image" },
		video: { label: "Video", icon: "film" },
		ai: { label: "AI", icon: "sparkles" },
	};
	const CATEGORY_LABEL = Object.fromEntries(D.mediaCategories.map((c) => [c.id, c.label]));
	const SOCIAL_ICON = { github: "github", linkedin: "linkedin", x: "xlogo", instagram: "instagram" };

	// Give every media item a stable id for search + deep links.
	const seen = {};
	D.media.forEach((m) => {
		let id = `${m.category}-${slug(m.title)}`;
		seen[id] = (seen[id] || 0) + 1;
		if (seen[id] > 1) id += `-${seen[id]}`;
		m.id = id;
	});
	// Projects list extra pieces from the library by id (`more` in data.js).
	const mediaById = Object.fromEntries(D.media.map((m) => [m.id, m]));

	const countBy = (list, key) =>
		list.reduce((acc, item) => {
			acc[item[key]] = (acc[item[key]] || 0) + 1;
			return acc;
		}, {});

	const careerStart = Math.min(...D.experience.map((e) => e.start));
	const currentRole = D.experience.find((e) => e.end === null);

	// Experience dates: `end: null` = present; no `end` at all = a past role whose end date isn't listed.
	// Optional `startMonth` (1-12) shows as "Sep 2026" and places the bar within the year.
	const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	const startText = (r) => (r.startMonth ? `${MONTHS[r.startMonth - 1]} ${r.start}` : `${r.start}`);
	const startFrac = (r) => r.start + (r.startMonth ? (r.startMonth - 1) / 12 : 0);
	function durationLabel(r) {
		if (r.end === undefined) return "";
		const span = (r.end === null ? NOW_FRAC : r.end) - startFrac(r);
		if (span < 1) return "< 1 yr";
		const yrs = Math.floor(span);
		return r.end === null ? `${yrs}+ yrs` : plural(yrs, "yr");
	}
	const periodLabel = (r) =>
		r.end === null ? `${startText(r)} — Present` : r.end === undefined ? `From ${startText(r)}` : r.start === r.end ? `${r.start}` : `${startText(r)} — ${r.end}`;

	// ===== 2. THEME, TOAST, STORAGE =====
	const store = {
		get(k) {
			try {
				return localStorage.getItem(k);
			} catch (e) {
				return null;
			}
		},
		set(k, v) {
			try {
				localStorage.setItem(k, v);
			} catch (e) {
				/* storage unavailable: preference just won't persist */
			}
		},
	};

	const themeBtn = $("#themeBtn");
	const effectiveTheme = () => root.getAttribute("data-theme") || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

	function syncThemeButton() {
		const next = effectiveTheme() === "dark" ? "light" : "dark";
		themeBtn.setAttribute("aria-label", `Switch to ${next} theme`);
	}
	function toggleTheme() {
		const next = effectiveTheme() === "dark" ? "light" : "dark";
		root.setAttribute("data-theme", next);
		store.set("theme", next);
		syncThemeButton();
		toast(`${next === "dark" ? "Dark" : "Light"} theme`);
	}
	themeBtn.addEventListener("click", toggleTheme);
	syncThemeButton();

	const toastEl = $("#toast");
	let toastTimer;
	function toast(msg) {
		toastEl.textContent = msg;
		toastEl.classList.add("show");
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
	}

	async function copyEmail() {
		try {
			await navigator.clipboard.writeText(D.profile.email);
			toast(`Copied ${D.profile.email}`);
		} catch (e) {
			window.location.href = `mailto:${D.profile.email}`;
		}
	}

	// Focus trap shared by the sidebar drawer, project drawer, lightbox and palette.
	const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, iframe, video[controls], [tabindex]:not([tabindex="-1"])';
	function trapFocus(container, e) {
		if (e.key !== "Tab") return;
		const items = $$(FOCUSABLE, container).filter((el) => el.getClientRects().length);
		if (!items.length) return;
		const first = items[0];
		const last = items[items.length - 1];
		if (e.shiftKey && document.activeElement === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && document.activeElement === last) {
			e.preventDefault();
			first.focus();
		}
	}

	// Overlay manager so body scroll lock + Escape work for any stacked layer.
	const openLayers = [];
	function pushLayer(layer) {
		openLayers.push(layer);
		document.body.classList.add("no-scroll");
	}
	function popLayer(layer) {
		const i = openLayers.indexOf(layer);
		if (i > -1) openLayers.splice(i, 1);
		if (!openLayers.length) document.body.classList.remove("no-scroll");
	}

	// ===== 3. SIDEBAR =====
	const sidebar = $("#sidebar");
	const backdrop = $("#sidebarBackdrop");
	const menuBtn = $("#menuBtn");
	const collapseBtn = $("#collapseBtn");
	const sidebarLayer = { close: closeSidebar, el: sidebar };

	$("#sidebarSocials").innerHTML = D.socials
		.map((s) => `<li><a class="icon-btn" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(s.label)}" data-tip="${esc(s.label)}">${icon(SOCIAL_ICON[s.id] || "external")}</a></li>`)
		.join("");

	// Tooltip labels for the collapsed icon rail.
	$$(".nav-item").forEach((a) => a.setAttribute("data-tip", $(".nav-label", a).textContent));

	$$("[data-count]").forEach((el) => {
		const key = el.getAttribute("data-count");
		el.textContent = D[key] ? D[key].length : "";
	});

	function openSidebar() {
		root.classList.add("sidebar-open");
		backdrop.hidden = false;
		menuBtn.setAttribute("aria-expanded", "true");
		pushLayer(sidebarLayer);
		const active = $(".nav-item.active", sidebar) || $(".nav-item", sidebar);
		active && active.focus();
	}
	function closeSidebar() {
		if (!root.classList.contains("sidebar-open")) return;
		root.classList.remove("sidebar-open");
		backdrop.hidden = true;
		menuBtn.setAttribute("aria-expanded", "false");
		popLayer(sidebarLayer);
		menuBtn.focus();
	}
	menuBtn.addEventListener("click", openSidebar);
	backdrop.addEventListener("click", closeSidebar);
	$("#sidebarClose").addEventListener("click", closeSidebar);
	sidebar.addEventListener("keydown", (e) => root.classList.contains("sidebar-open") && trapFocus(sidebar, e));
	sidebar.addEventListener("click", (e) => {
		if (e.target.closest("a") && root.classList.contains("sidebar-open")) {
			root.classList.remove("sidebar-open");
			backdrop.hidden = true;
			menuBtn.setAttribute("aria-expanded", "false");
			popLayer(sidebarLayer);
		}
	});
	mqMobile.addEventListener("change", () => !mqMobile.matches && root.classList.contains("sidebar-open") && closeSidebar());

	// Icon rail: always on tablet widths, user-toggled on desktop, never on mobile.
	const mqTablet = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
	function syncRail() {
		root.classList.toggle("is-rail", mqTablet.matches || (!mqMobile.matches && root.classList.contains("sidebar-collapsed")));
	}
	mqTablet.addEventListener("change", syncRail);
	mqMobile.addEventListener("change", syncRail);

	function syncCollapseButton() {
		syncRail();
		const collapsed = root.classList.contains("sidebar-collapsed");
		collapseBtn.setAttribute("aria-expanded", String(!collapsed));
		collapseBtn.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
	}
	collapseBtn.addEventListener("click", () => {
		root.classList.toggle("sidebar-collapsed");
		store.set("sidebar", root.classList.contains("sidebar-collapsed") ? "collapsed" : "expanded");
		syncCollapseButton();
	});
	syncCollapseButton();

	// ===== 4. ROUTER =====
	const ROUTES = $$("[data-view]").map((v) => v.getAttribute("data-view"));
	// Anchors from the previous single-page portfolio keep working.
	const ALIASES = {
		home: ["overview"],
		tools: ["skills"],
		reel: ["media", "reel"],
		youtube: ["media", "channels"],
		values: ["about"],
		process: ["services"],
	};
	const rendered = {};
	const renderers = {};
	let currentRoute = null;
	let firstRoute = true;

	function parseHash() {
		const raw = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
		let [route, param] = raw.split("/");
		if (ALIASES[route]) {
			const [aliasRoute, aliasParam] = ALIASES[route];
			route = aliasRoute;
			param = aliasParam || param;
			history.replaceState(null, "", `#${route}${param ? "/" + param : ""}`);
		}
		if (!ROUTES.includes(route)) route = "overview";
		return { route, param: param || null };
	}

	function handleRoute() {
		const { route, param } = parseHash();
		const view = $(`[data-view="${route}"]`);

		if (route !== currentRoute) {
			root.classList.toggle("is-landing", route === "overview");
			$$("[data-view]").forEach((v) => v.classList.toggle("is-active", v === view));
			$$(".nav-item[data-route]").forEach((a) => {
				const on = a.getAttribute("data-route") === route;
				a.classList.toggle("active", on);
				on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
			});
			const title = view.getAttribute("data-title");
			const group = view.getAttribute("data-group");
			$("#crumbPage").textContent = title;
			const crumbGroup = $("#crumbGroup");
			crumbGroup.textContent = group;
			crumbGroup.hidden = !group;
			document.title = route === "overview" ? "Jhop — Full Stack Developer · Designer · Video Editor" : `${title} · Jhop`;

			if (!rendered[route] && renderers[route]) {
				renderers[route]($("[data-render]", view));
				rendered[route] = true;
				countUpIn(view);
				if (route !== "overview") revealIn(view);
			}
			if (route !== "projects") closeDrawer(true);
			window.scrollTo(0, 0);
			if (!firstRoute) {
				const h1 = $("h1", view);
				h1.setAttribute("tabindex", "-1");
				h1.focus({ preventScroll: true });
			}
			currentRoute = route;
		}
		firstRoute = false;

		if (route === "projects") {
			param ? openProject(param) : closeDrawer(true);
		}
		if (route === "media") mediaState.applyParam(param);
	}
	// Changing page crossfades with the View Transitions API (the sidebar holds still between app pages).
	// Same-page changes (a project drawer, a library filter) and reduced motion skip it.
	window.addEventListener("hashchange", () => {
		const changing = parseHash().route !== currentRoute;
		if (!changing || !document.startViewTransition || reducedMotion.matches) return handleRoute();
		document.startViewTransition(handleRoute);
	});

	// Programmatic navigation is synchronous (pushState + handleRoute) so callers
	// can act on the rendered view immediately; back/forward still fire hashchange.
	const go = (hash) => {
		if (location.hash !== `#${hash}`) history.pushState(null, "", `#${hash}`);
		handleRoute();
	};

	// ===== 5. SHARED COMPONENTS =====

	// Grids use small WebP copies in projects/thumbs/ (mirrors the original folder layout); lightbox and
	// project detail keep the originals. If a thumbnail is missing the <img> falls back to the original.
	const THUMB_RE = /^projects\/(graphic|landing-page|web_development_sessions)\//;
	const thumbSrc = (src) => (THUMB_RE.test(src) ? src.replace(/^projects\//, "projects/thumbs/").replace(/\.(png|jpe?g)$/i, ".webp") : src);
	const lazyImg = (src, alt) => `<img src="${esc(thumbSrc(src))}" data-full="${esc(src)}" alt="${alt}" loading="lazy" decoding="async" />`;

	// Thumbnail for a media-like object ({kind, src|driveId, title}).
	function thumb(m, { hoverPlay = false } = {}) {
		const alt = esc(m.title || "");
		if (m.kind === "image") return lazyImg(m.src, alt);
		// Local video: show the poster frame; the mp4 only loads when a tile is hovered/focused.
		if (m.kind === "video")
			return hoverPlay
				? `<video src="${esc(m.src)}" poster="${esc(m.poster || "")}" muted playsinline loop preload="none" data-hover-play aria-label="${alt}"></video>`
				: `<img src="${esc(m.poster || "")}" alt="${alt}" loading="lazy" decoding="async" />`;
		if (m.poster) return `<img src="${esc(m.poster)}" alt="${alt}" loading="lazy" decoding="async" />`;
		return `<img src="${driveThumb(m.driveId)}" alt="${alt}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-drive-thumb />`;
	}

	// Drive posters fail if the file isn't public or thumbnails are blocked — show a tidy fallback tile.
	document.addEventListener(
		"error",
		(e) => {
			const img = e.target;
			if (img.tagName === "IMG" && img.hasAttribute("data-full") && img.getAttribute("src") !== img.getAttribute("data-full")) {
				img.src = img.getAttribute("data-full");
				return;
			}
			if (img.tagName === "IMG" && img.hasAttribute("data-drive-thumb")) {
				const fb = document.createElement("span");
				fb.className = "thumb-fallback";
				fb.innerHTML = icon("play");
				img.replaceWith(fb);
			}
		},
		true
	);

	// Hover/focus-to-play for local video tiles (no constant autoplay).
	function bindHoverPlay(container) {
		const play = (e) => {
			const v = e.target.closest("[data-hover-wrap]") && $("video[data-hover-play]", e.target.closest("[data-hover-wrap]"));
			if (v && !reducedMotion.matches) v.play().catch(() => {});
		};
		const stop = (e) => {
			const v = e.target.closest("[data-hover-wrap]") && $("video[data-hover-play]", e.target.closest("[data-hover-wrap]"));
			if (v) v.pause();
		};
		container.addEventListener("pointerover", play);
		container.addEventListener("pointerout", stop);
		container.addEventListener("focusin", play);
		container.addEventListener("focusout", stop);
	}

	const chips = (tags, cls = "") => `<ul class="chips ${cls}">${tags.map((t) => `<li class="chip">${esc(t)}</li>`).join("")}</ul>`;
	const badge = (disc) => {
		const d = DISCIPLINES[disc];
		return `<span class="badge badge-${disc}">${icon(d.icon, "icon-sm")}${esc(d.label)}</span>`;
	};
	const cardHead = (title, action = "") => `<header class="card-head"><h2>${title}</h2>${action}</header>`;
	const cardLink = (href, label) => `<a class="card-link" href="${href}">${esc(label)}${icon("arrow-right", "icon-sm")}</a>`;
	const srTable = (caption, head, rows) =>
		`<div class="sr-only"><table><caption>${esc(caption)}</caption><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
			.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
			.join("")}</tbody></table></div>`;

	// --- Chart tooltip (pointer only; every value is also labelled or in a table) ---
	const tip = $("#chartTip");
	document.addEventListener("pointermove", (e) => {
		const t = e.target.closest && e.target.closest("[data-chart-tip]");
		if (!t) {
			tip.hidden = true;
			return;
		}
		tip.textContent = t.getAttribute("data-chart-tip");
		tip.hidden = false;
		const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
		const y = e.clientY - tip.offsetHeight - 12;
		tip.style.transform = `translate(${x}px, ${y < 8 ? e.clientY + 18 : y}px)`;
	});

	// Chart: media library by category (single series → one hue, direct value labels).
	function categoryChart() {
		const counts = countBy(D.media, "category");
		const total = D.media.length;
		const max = Math.max(...Object.values(counts));
		const rows = D.mediaCategories.map((c) => ({ ...c, n: counts[c.id] || 0 }));
		return `
			<div class="bar-chart" role="group" aria-label="Creative library pieces by category">
				${rows
					.map(
						(r) => `
					<a class="bar-row" href="#media/${r.id}" data-chart-tip="${r.n} of ${total} pieces · ${Math.round((r.n / total) * 100)}%">
						<span class="bar-label">${esc(r.label)}</span>
						<span class="bar-track"><span class="bar-fill" style="--w:${(r.n / max) * 100}%"></span></span>
						<span class="bar-value">${r.n}</span>
					</a>`
					)
					.join("")}
			</div>
			${srTable("Creative library by category", ["Category", "Pieces"], rows.map((r) => [r.label, r.n]))}`;
	}

	// Chart: format mix inside a category (stacked 100% bar, categorical slots in fixed order).
	function formatMix(category) {
		const items = D.media.filter((m) => m.category === category);
		const counts = Object.entries(countBy(items, "format")).sort((a, b) => b[1] - a[1]);
		const total = items.length;
		return `
			<div class="mix">
				<div class="mix-head"><span>${esc(CATEGORY_LABEL[category])}</span><span class="muted">${plural(total, "piece")}</span></div>
				<div class="mix-bar" role="img" aria-label="${esc(CATEGORY_LABEL[category])} by format: ${counts.map(([f, n]) => `${f} ${n}`).join(", ")}">
					${counts.map(([f, n], i) => `<span class="mix-seg" style="--w:${(n / total) * 100}%;--c:var(--series-${i + 1})" data-chart-tip="${esc(f)}: ${n} of ${total}"></span>`).join("")}
				</div>
				<ul class="legend">
					${counts.map(([f, n], i) => `<li><span class="swatch" style="--c:var(--series-${i + 1})"></span>${esc(f)}<span class="legend-n">${n}</span></li>`).join("")}
				</ul>
			</div>`;
	}

	// Chart: career timeline (Gantt). Work + tertiary education on a shared year axis.
	function timelineChart() {
		const edu = D.education.filter((e) => e.level === "Tertiary").map((e) => ({ label: e.school, sub: e.degree, start: e.start, end: e.end, kind: "edu" }));
		const work = D.experience.map((e) => ({ label: e.org, sub: e.role, start: e.start, startMonth: e.startMonth, end: e.end, kind: "work" }));
		const rows = [...edu, ...work].sort((a, b) => startFrac(a) - startFrac(b) || (a.kind === "edu" ? -1 : 1));
		const min = Math.min(...rows.map((r) => r.start));
		const max = NOW_YEAR + 1;
		const pos = (y) => ((y - min) / (max - min)) * 100;
		const years = [];
		for (let y = min; y <= max; y++) years.push(y);

		return `
			<div class="gantt" role="group" aria-label="Career and education timeline, ${min} to present">
				<ul class="legend legend-inline" aria-hidden="true">
					<li><span class="swatch" style="--c:var(--series-1)"></span>Work</li>
					<li><span class="swatch" style="--c:var(--series-3)"></span>Education</li>
				</ul>
				<div class="gantt-rows">
					${rows
						.map((r) => {
							// Unknown end: a one-year bar that fades out, so it doesn't claim an end date.
							const end = r.end === null ? NOW_FRAC : r.end === undefined || r.end === r.start ? r.start + 1 : r.end;
							const s = startFrac(r);
							// Bars under a year are too narrow for their label, which then sits to the left of the bar.
							const state = [r.end === null ? "is-current" : r.end === undefined ? "is-open-end" : "", end - s < 1 ? "is-narrow" : ""].join(" ").trim();
							return `
						<div class="gantt-row">
							<div class="gantt-label"><strong>${esc(r.label)}</strong><span>${esc(r.sub)}</span></div>
							<div class="gantt-track">
								${years.map((y) => `<span class="gantt-grid" style="--x:${pos(y)}%"></span>`).join("")}
								<span class="gantt-bar ${state}" style="--x:${pos(s)}%;--w:${pos(end) - pos(s)}%;--c:var(--series-${r.kind === "edu" ? 3 : 1})"
									data-chart-tip="${esc(r.label)} · ${periodLabel(r)}"><span class="gantt-bar-text">${periodLabel(r)}</span></span>
							</div>
						</div>`;
						})
						.join("")}
					<div class="gantt-row gantt-axis" aria-hidden="true">
						<div class="gantt-label"></div>
						<div class="gantt-track">${years
							.filter((y) => y < max)
							.map((y) => `<span class="gantt-year" style="--x:${pos(y)}%">${y % 2 === 1 && years.length > 8 ? "" : y}</span>`)
							.join("")}</div>
					</div>
				</div>
			</div>
			${srTable("Career timeline", ["Organisation", "Role", "Period"], rows.map((r) => [r.label, r.sub, periodLabel(r)]))}`;
	}

	function skillMeter(g) {
		return `
			<div class="meter-head"><span>Stated proficiency</span><span class="meter-value">${g.level} · ${g.progress}%</span></div>
			<div class="meter" role="progressbar" aria-valuenow="${g.progress}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(g.name)} proficiency"><span style="--w:${g.progress}%"></span></div>`;
	}

	function socialList(cls = "") {
		return `<ul class="social-list ${cls}">${D.socials
			.map(
				(s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${icon(SOCIAL_ICON[s.id])}<span><strong>${esc(s.label)}</strong><small>${esc(s.handle)}</small></span>${icon(
					"external",
					"icon-sm muted"
				)}</a></li>`
			)
			.join("")}</ul>`;
	}

	// ===== 5b. MOTION =====
	// All motion is skipped under prefers-reduced-motion; final content is always in the DOM.

	// Count whole-number stats up from 0 the first time they scroll into view.
	const COUNT_RE = /^(\d+)(\+?(?: yrs)?)$/;
	function countUpIn(view) {
		if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
		const targets = $$(".kpi-value, .stat-value", view)
			.map((n) => ({ n, m: COUNT_RE.exec(n.textContent.trim()) }))
			.filter((t) => t.m);
		if (!targets.length) return;
		const io = new IntersectionObserver((entries) => {
			entries.forEach((e) => {
				if (!e.isIntersecting) return;
				io.unobserve(e.target);
				const t = targets.find((x) => x.n === e.target);
				const end = Number(t.m[1]);
				const start = performance.now();
				const dur = 900;
				const tick = (now) => {
					const k = Math.min((now - start) / dur, 1);
					const eased = 1 - Math.pow(1 - k, 3);
					t.n.textContent = `${Math.round(end * eased)}${t.m[2]}`;
					if (k < 1) requestAnimationFrame(tick);
				};
				requestAnimationFrame(tick);
			});
		});
		targets.forEach((t) => {
			t.n.textContent = `0${t.m[2]}`;
			io.observe(t.n);
		});
	}

	// Fade/slide cards in as they enter the viewport, staggered within each row of siblings.
	function revealIn(view) {
		if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
		const cards = $$(".view-body .card, .view-body .section-head, .view-body .lp-head, .view-body .lp-work-card", view);
		if (!cards.length) return;
		const io = new IntersectionObserver(
			(entries) => {
				entries.forEach((e) => {
					if (!e.isIntersecting) return;
					e.target.classList.add("in");
					io.unobserve(e.target);
				});
			},
			{ rootMargin: "0px 0px -6% 0px", threshold: 0.05 }
		);
		cards.forEach((c, i) => {
			c.setAttribute("data-reveal", "");
			c.style.setProperty("--i", String(i % 4));
			io.observe(c);
		});
	}

	// Landing extras: the header sequence and the mobile sticky CTA.
	// The header shows the page as an edit: one clip per section, each as wide as the section is tall, and a
	// playhead at the reader's scroll position. The clip under the middle of the viewport is the current one.
	// The timecode reads the scroll position at one frame per pixel (24 fps).
	function bindLandingFx(el) {
		const seq = $("[data-seq]", el);
		const clips = $$(".seq-clip", seq);
		const head = $("[data-seq-head]", seq);
		const tc = $("[data-seq-tc]", seq);
		const secs = clips.map((c) => document.getElementById(c.getAttribute("data-for")));
		const pad = (n) => String(n).padStart(2, "0");
		let tops = [];
		let heights = [];
		let current = -1;

		const measure = () => {
			if (!root.classList.contains("is-landing")) return;
			tops = secs.map((s) => s.getBoundingClientRect().top + window.scrollY);
			heights = secs.map((s) => s.offsetHeight || 1);
			clips.forEach((c, i) => c.style.setProperty("--w", String(heights[i])));
			// A clip too narrow for its name keeps the block and drops the label (the link text stays for screen readers).
			clips.forEach((c) => {
				c.classList.remove("is-tight");
				const a = c.firstElementChild;
				c.classList.toggle("is-tight", a.scrollWidth > a.clientWidth + 1);
				a.title = c.classList.contains("is-tight") ? a.textContent : "";
			});
			update();
		};
		let queued = false;
		const update = () => {
			queued = false;
			if (!root.classList.contains("is-landing") || !tops.length) return;
			const y = window.scrollY;
			const f = Math.max(0, Math.round(y));
			tc.textContent = `00:${pad(Math.floor(f / 1440) % 60)}:${pad(Math.floor(f / 24) % 60)}:${pad(f % 24)}`;
			// The playhead marks the reading line (45% down the viewport) inside the clip it falls in.
			const mid = y + window.innerHeight * 0.45;
			let on = 0;
			tops.forEach((t, i) => {
				if (mid >= t) on = i;
			});
			const frac = Math.min(Math.max((mid - tops[on]) / heights[on], 0), 1);
			const clip = clips[on];
			head.style.transform = `translateX(${(clip.offsetLeft + frac * clip.offsetWidth).toFixed(1)}px)`;
			if (on !== current) {
				current = on;
				clips.forEach((c, i) => {
					const a = c.firstElementChild;
					c.classList.toggle("is-on", i === on);
					i === on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
				});
			}
		};
		window.addEventListener(
			"scroll",
			() => {
				if (!queued) {
					queued = true;
					requestAnimationFrame(update);
				}
			},
			{ passive: true }
		);
		window.addEventListener("resize", measure);
		// Section heights move as images and fonts load; re-measure whenever any section changes size.
		if ("ResizeObserver" in window) {
			const ro = new ResizeObserver(() => requestAnimationFrame(measure));
			secs.forEach((s) => ro.observe(s));
		}
		window.addEventListener("hashchange", () => requestAnimationFrame(measure));
		measure();

		if (!("IntersectionObserver" in window)) return;

		// Mobile sticky CTA: show once the hero is gone, hide again at the contact section.
		const cta = $(".lp-sticky-cta", el);
		const seen = { hero: true, contact: false };
		const sync = () => cta.classList.toggle("is-on", !seen.hero && !seen.contact);
		const watch = (target, key) => {
			if (!target) return;
			new IntersectionObserver((entries) => {
				seen[key] = entries[0].isIntersecting;
				sync();
			}).observe(target);
		};
		watch($("#lp-top", el), "hero");
		watch($("#lp-contact", el), "contact");
	}

	// Hero parallax (desktop with a mouse): the three cards of the stack sit at different depths, the front
	// (video) card nearest. The pointer shifts them against its movement and scrolling lifts the nearer ones
	// faster. `transform` only (the CSS tilt and hover lift use `rotate`/`translate`, so they compose); one rAF
	// loop that stops when settled; off on reduced motion, touch and screens under 1024px.
	const HERO_DEPTH = { web: 0.45, ads: 0.9, video: 1.4 };
	function bindHeroParallax(el) {
		const stage = $("[data-parallax]", el);
		const hero = $("#lp-top", el);
		if (!stage || !hero) return;
		const layers = $$("[data-depth]", stage).map((n) => ({ n, d: Number(n.getAttribute("data-depth")) }));
		const wide = window.matchMedia("(min-width: 1024px)");
		let px = 0;
		let py = 0;
		let cx = 0;
		let cy = 0;
		let raf = 0;
		const on = () => !reducedMotion.matches && wide.matches && root.classList.contains("is-landing");
		const paint = () => {
			raf = 0;
			if (!on()) {
				layers.forEach((l) => (l.n.style.transform = ""));
				cx = cy = 0;
				return;
			}
			cx += (px - cx) * 0.12;
			cy += (py - cy) * 0.12;
			const s = Math.min(window.scrollY, hero.offsetHeight);
			layers.forEach(({ n, d }) => {
				n.style.transform = `translate3d(${(-cx * d * 14).toFixed(2)}px, ${(-cy * d * 10 - s * d * 0.06).toFixed(2)}px, 0)`;
			});
			if (Math.abs(px - cx) > 0.002 || Math.abs(py - cy) > 0.002) raf = requestAnimationFrame(paint);
		};
		const kick = () => {
			if (!raf) raf = requestAnimationFrame(paint);
		};
		hero.addEventListener("pointermove", (e) => {
			if (e.pointerType !== "mouse") return;
			const r = hero.getBoundingClientRect();
			px = ((e.clientX - r.left) / r.width) * 2 - 1;
			py = ((e.clientY - r.top) / r.height) * 2 - 1;
			kick();
		});
		hero.addEventListener("pointerleave", () => {
			px = py = 0;
			kick();
		});
		window.addEventListener(
			"scroll",
			() => {
				if (window.scrollY < hero.offsetHeight + 200) kick();
			},
			{ passive: true }
		);
		wide.addEventListener("change", kick);
		reducedMotion.addEventListener("change", kick);
	}

	// Hero multiviewer: one monitor per track (web, ads, video) above the timeline, like an editor's monitor wall.
	// Each monitor shows the clip on its track at the playhead. On a clip it is live (tally border, clip timecode);
	// in a gap it holds the last clip, dimmed. Only a live video plays (none on reduced motion or data saver: posters
	// show). Click a clip to preview it, drag the ruler (arrow keys work too) to scrub, click a monitor to open the project.
	function bindTimeline(el) {
		const reel = $("[data-reel]", el);
		if (!reel) return;
		const T = Number(reel.getAttribute("data-duration"));
		const clips = $$("[data-clip]", reel);
		const head = $("[data-playhead]", reel);
		const flag = $("[data-flag]", reel);
		const ruler = $("[data-ruler]", reel);
		const span = {};
		clips.forEach((b) => {
			const s = Number(b.getAttribute("data-start"));
			span[b.getAttribute("data-clip")] = { b, s, e: s + Number(b.getAttribute("data-len")) };
		});
		const cams = $$("[data-cam]", reel).map((cam) => ({
			cam,
			items: $$("[data-layer]", cam).map((layer) => ({ layer, ...span[layer.getAttribute("data-layer")], video: $("video", layer) })),
			title: $("[data-cam-title]", cam),
			tc: $("[data-cam-tc]", cam),
			cur: null,
			live: null,
		}));
		const pad = (n) => String(n).padStart(2, "0");

		const conn = navigator.connection || {};
		const slow = conn.saveData || /(^|-)[23]g$/.test(conn.effectiveType || "");
		const motion = !reducedMotion.matches;

		// Start where all three tracks have a clip, so the first frame shows web, ads and video together.
		let t = 6;
		let holdUntil = 0;
		let visible = true;
		let last = performance.now();
		const hold = (ms) => (holdUntil = performance.now() + ms);

		const syncVideo = () => {
			const go = motion && !slow && visible && !document.hidden;
			cams.forEach((c) =>
				c.items.forEach((it) => {
					if (!it.video) return;
					if (go && it === c.cur && c.live) {
						it.video.preload = "auto";
						it.video.play().catch(() => {});
					} else it.video.pause();
				})
			);
		};
		const render = () => {
			head.style.setProperty("--p", (t / T).toFixed(4));
			flag.textContent = `00:${pad(Math.floor(t))}`;
			ruler.setAttribute("aria-valuenow", String(Math.round(t)));
			clips.forEach((b) => {
				const x = span[b.getAttribute("data-clip")];
				b.classList.toggle("is-active", t >= x.s && t < x.e);
			});
			let changed = false;
			cams.forEach((c) => {
				let cur = c.items.find((it) => t >= it.s && t < it.e);
				const live = !!cur;
				if (!cur) cur = [...c.items].reverse().find((it) => it.s <= t) || c.items[c.items.length - 1];
				if (cur !== c.cur) {
					c.items.forEach((it) => it.layer.classList.toggle("is-on", it === cur));
					const title = cur.b.getAttribute("data-title");
					c.title.textContent = title;
					c.cam.href = cur.b.getAttribute("data-href");
					c.cam.setAttribute("aria-label", `${title}, open the project`);
					c.cur = cur;
					changed = true;
				}
				if (live !== c.live) {
					c.cam.classList.toggle("is-live", live);
					c.live = live;
					changed = true;
				}
				const code = live ? `00:${pad(Math.floor(t - cur.s))}` : "";
				if (c.tc.textContent !== code) c.tc.textContent = code;
			});
			if (changed) syncVideo();
		};
		const seek = (time, holdMs = 6000) => {
			t = Math.max(0, Math.min(T - 0.01, time));
			hold(holdMs);
			render();
		};

		// A clip on the timeline previews in its monitor; the monitor itself opens the project.
		clips.forEach((b) => b.addEventListener("click", () => seek(span[b.getAttribute("data-clip")].s + 0.05, 8000)));
		const seekFromPointer = (e) => {
			const r = ruler.getBoundingClientRect();
			seek(((e.clientX - r.left) / r.width) * T);
		};
		ruler.addEventListener("pointerdown", (e) => {
			ruler.setPointerCapture(e.pointerId);
			seekFromPointer(e);
			const move = (ev) => seekFromPointer(ev);
			const up = () => {
				ruler.removeEventListener("pointermove", move);
				ruler.removeEventListener("pointerup", up);
			};
			ruler.addEventListener("pointermove", move);
			ruler.addEventListener("pointerup", up);
		});
		ruler.addEventListener("keydown", (e) => {
			const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
			if (!step) return;
			e.preventDefault();
			seek(t + step);
		});

		if ("IntersectionObserver" in window)
			new IntersectionObserver((entries) => {
				visible = entries[0].isIntersecting;
				syncVideo();
			}).observe(reel);
		document.addEventListener("visibilitychange", syncVideo);

		render();
		if (!motion) return; // reduced motion: posters and a parked playhead with all three monitors live

		// Start after the page has loaded so the videos never compete with first paint.
		const start = () => {
			syncVideo();
			last = performance.now();
			const tick = (now) => {
				const dt = Math.min((now - last) / 1000, 0.25);
				last = now;
				if (visible && !document.hidden && now > holdUntil && root.classList.contains("is-landing")) {
					t += dt;
					if (t >= T) t -= T;
					render();
				}
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		};
		document.readyState === "complete" ? setTimeout(start, 900) : window.addEventListener("load", () => setTimeout(start, 900), { once: true });
	}

	// "Plan your project": chips build a draft message that is dropped into the contact form.
	function bindBrief(el) {
		const box = $("[data-brief]", el);
		if (!box) return;
		const picks = new Set();
		let when = "";
		const preview = $("[data-brief-preview]", box);
		const apply = $("[data-brief-apply]", box);
		const hint = $("[data-brief-hint]", box);

		const compose = () => {
			const list = [...picks];
			const lines = ["Hi Jhop,", "", list.length ? `I'm interested in: ${list.join(", ")}.` : "I'd like to talk about a project."];
			if (when) lines.push(`Timeline: ${when}.`);
			lines.push("", "A bit about my project: ");
			return { subject: list.length ? `Project inquiry: ${list.join(", ")}` : "Project inquiry", message: lines.join("\n") };
		};
		const refresh = () => {
			preview.textContent = compose().message.trim();
			apply.disabled = picks.size === 0;
			hint.hidden = picks.size > 0;
		};

		box.addEventListener("click", (e) => {
			const chip = e.target.closest("[data-service]");
			if (!chip) return;
			const name = chip.getAttribute("data-service");
			picks.has(name) ? picks.delete(name) : picks.add(name);
			chip.setAttribute("aria-pressed", String(picks.has(name)));
			refresh();
		});
		box.addEventListener("change", (e) => {
			if (e.target.name === "brief-when") {
				when = e.target.value;
				refresh();
			}
		});
		apply.addEventListener("click", () => {
			const c = compose();
			const subject = $("#lp-subject", el);
			const message = $("#lp-message", el);
			subject.value = c.subject;
			message.value = c.message;
			$("#lp-contact", el).scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
			message.focus({ preventScroll: true });
			message.setSelectionRange(message.value.length, message.value.length);
			toast("Draft added to the form. Finish it and hit send.");
		});
		refresh();
	}

	// In-page scrolling for the landing page. Hash links stay reserved for routes, so these are data-scroll.
	document.addEventListener("click", (e) => {
		const a = e.target.closest("[data-scroll]");
		if (a) {
			e.preventDefault();
			const id = a.getAttribute("data-scroll");
			const behavior = reducedMotion.matches ? "auto" : "smooth";
			if (id === "lp-top") window.scrollTo({ top: 0, behavior });
			else document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
			return;
		}
		if (e.target.closest("[data-open-search]")) openPalette();
		if (e.target.closest("[data-toggle-theme]")) toggleTheme();
	});

	// ===== 5c. CONTACT FORM (shared by the Contact view and the landing page) =====
	// `k` is an id prefix so both copies can live in the DOM at once.
	function contactFormCard(p, k) {
		return `
			<article class="card form-card">
				${cardHead("Send a message")}
				<form class="contact-form" id="${k}Form" novalidate>
					<div class="form-row">
						<div class="field">
							<label for="${k}-name">Name</label>
							<input type="text" id="${k}-name" name="name" placeholder="Your name" autocomplete="name" required aria-describedby="${k}-err-name" />
							<p class="field-error" id="${k}-err-name"></p>
						</div>
						<div class="field">
							<label for="${k}-email">Email</label>
							<input type="email" id="${k}-email" name="email" placeholder="your@email.com" autocomplete="email" required aria-describedby="${k}-err-email" />
							<p class="field-error" id="${k}-err-email"></p>
						</div>
					</div>
					<div class="field">
						<label for="${k}-subject">Subject</label>
						<input type="text" id="${k}-subject" name="subject" placeholder="Project inquiry" required aria-describedby="${k}-err-subject" />
						<p class="field-error" id="${k}-err-subject"></p>
					</div>
					<div class="field">
						<label for="${k}-message">Message</label>
						<textarea id="${k}-message" name="message" rows="6" placeholder="Tell me about your project..." required aria-describedby="${k}-err-message"></textarea>
						<p class="field-error" id="${k}-err-message"></p>
					</div>
					<div class="form-foot">
						<button type="submit" class="btn btn-primary">${icon("send")}Send message</button>
						<p class="muted small">${esc(p.responseTime)} Opens your email app.</p>
					</div>
				</form>
			</article>`;
	}

	// Mailto fallback — GitHub Pages has no backend.
	function bindContactForm(form, p) {
		const messages = {
			valueMissing: "This field is required.",
			typeMismatch: "Enter a valid email address.",
		};
		const validate = (input) => {
			const err = $(`#${input.getAttribute("aria-describedby")}`);
			const v = input.validity;
			const msg = v.valid ? "" : v.valueMissing ? messages.valueMissing : messages.typeMismatch;
			err.textContent = msg;
			input.setAttribute("aria-invalid", String(!!msg));
			return !msg;
		};
		$$("input, textarea", form).forEach((i) => i.addEventListener("blur", () => i.value && validate(i)));
		form.addEventListener("submit", (e) => {
			e.preventDefault();
			const fields = $$("input, textarea", form);
			const invalid = fields.filter((f) => !validate(f));
			if (invalid.length) {
				invalid[0].focus();
				return;
			}
			const [name, email, subject, message] = fields.map((f) => f.value);
			const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
			window.location.href = `mailto:${p.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
		});
	}

	// ===== 6. VIEWS =====

	// ----- Overview (landing page) -----
	// A front door built around the work itself: an editing timeline in the hero (web, ads and video tracks,
	// real projects as clips), then work, services, process, why me, library, brief and contact.
	renderers.overview = (el) => {
		const p = D.profile;
		const tl = p.timeline;
		const T = tl.duration;
		const trackLabel = Object.fromEntries(tl.tracks.map((t) => [t.id, t.label]));
		const featured = D.projects.slice(0, 6);
		const facts = D.stats
			.filter((s) => /^\d+\+?$/.test(s.value))
			.map((s) => `${s.value} ${s.label.toLowerCase()}`)
			.join(", ");
		const clipImg = (m) => new URL(m.kind === "video" ? m.poster : thumbSrc(m.src), document.baseURI).href;
		// A card shows work at its own shape: video fills the frame, stills sit whole over a blurred copy of themselves.
		const camMedia = (m) =>
			m.kind === "video"
				? `<video data-hero-video src="${esc(m.src)}" poster="${esc(m.poster)}" muted loop playsinline preload="none" tabindex="-1"></video>`
				: `<img class="cam-blur" src="${esc(thumbSrc(m.src))}" alt="" decoding="async" /><img class="cam-fit" src="${esc(thumbSrc(m.src))}" alt="" decoding="async" />`;
		// Every landing section, in page order: the header shows them as clips in a sequence.
		const navLinks = [
			["lp-top", "Intro"],
			["lp-work", "Work"],
			["lp-services", "Services"],
			["lp-process", "Process"],
			["lp-why", "Why me"],
			["lp-proof", "Library"],
			["lp-brief", "Brief"],
			["lp-contact", "Contact"],
		];
		const secHead = (id, title, sub) => `<header class="lp-sec-head"><h2 id="${id}">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</header>`;
		const ticks = Array.from({ length: T + 1 }, (_, s) => {
			const major = s % 5 === 0;
			return `<i class="tl-tick${major ? " is-major" : ""}" style="--x:${(s / T) * 100}%">${major ? `<b>00:${String(s).padStart(2, "0")}</b>` : ""}</i>`;
		}).join("");

		el.innerHTML = `
			<header class="lp-nav">
				<div class="lp-wrap lp-nav-in">
					<a class="brand" href="#overview" data-scroll="lp-top" aria-label="Jhop, back to top">
						<span class="brand-mark" aria-hidden="true">J</span>
						<span class="brand-text"><strong>Jhop</strong></span>
					</a>
					<nav class="seq" data-seq aria-label="Page sections">
						<div class="seq-rail">
							<ol class="seq-track">
								${navLinks.map(([id, label]) => `<li class="seq-clip" data-for="${id}"><a href="#overview" data-scroll="${id}">${label}</a></li>`).join("")}
							</ol>
							<span class="seq-head" data-seq-head aria-hidden="true"></span>
						</div>
						<span class="seq-tc" data-seq-tc aria-hidden="true">00:00:00:00</span>
					</nav>
					<div class="lp-nav-actions">
						<button class="icon-btn" data-open-search aria-label="Search the portfolio">${icon("search")}</button>
						<button class="icon-btn" data-toggle-theme aria-label="Toggle light or dark theme">
							<svg class="icon theme-icon-dark" aria-hidden="true"><use href="#i-sun"></use></svg>
							<svg class="icon theme-icon-light" aria-hidden="true"><use href="#i-moon"></use></svg>
						</button>
						<a class="btn btn-secondary btn-sm lp-resume" href="${esc(p.resume)}" target="_blank" rel="noopener" aria-label="Resume (PDF, opens in a new tab)">${icon("file")}<span>Resume</span></a>
						<a class="btn btn-primary btn-sm" href="#overview" data-scroll="lp-contact">${icon("zap")}<span>Hire me</span></a>
					</div>
				</div>
			</header>

			<section class="lp-hero" id="lp-top" aria-label="Introduction">
				<div class="lp-wrap lp-hero-grid">
					<div class="lp-hero-copy">
						<p class="lp-title">${esc(p.heroTitle)}</p>
						<div class="lp-hero-row">
							<p class="lp-lede">${esc(p.tagline)}</p>
							<div class="lp-hero-act">
								<div class="lp-cta-row">
									<a class="btn btn-primary btn-lg" href="#overview" data-scroll="lp-contact">${icon("send")}Start a project</a>
									<a class="btn btn-secondary btn-lg" href="${esc(p.resume)}" target="_blank" rel="noopener">${icon("file")}View resume<span class="sr-only"> (PDF, opens in a new tab)</span></a>
								</div>
								<p class="lp-status"><span class="status-dot" aria-hidden="true"></span><span>${esc(p.availability)}. ${esc(p.responseTime)}<br /><span class="lp-facts">${esc(facts.charAt(0).toUpperCase() + facts.slice(1))}.</span></span></p>
							</div>
						</div>
					</div>

					<div class="nle-win" data-reel data-duration="${T}">
						<div class="cams" data-parallax>
							${tl.tracks
								.map((t) => {
									const own = tl.clips.map((c, i) => ({ ...c, i })).filter((c) => c.track === t.id);
									return `
							<a class="cam" data-cam="${t.id}" data-track="${t.id}" data-depth="${HERO_DEPTH[t.id] || 1}" href="${esc(own[0].href)}" aria-label="${esc(own[0].title)}, open the project">
								<span class="cam-screen">
									${own.map((c) => `<span class="cam-layer" data-layer="${c.i}">${camMedia(c.media)}</span>`).join("")}
								</span>
								<span class="cam-hud" aria-hidden="true"><span class="cam-track">${esc(t.label)}</span><span class="cam-tc" data-cam-tc></span></span>
								<span class="cam-cap" aria-hidden="true"><strong data-cam-title>${esc(own[0].title)}</strong><span class="cam-open">Open project</span></span>
							</a>`;
								})
								.join("")}
						</div>

					<div class="tl" role="group" aria-label="Reel timeline with web, ads and video tracks. Choose a clip to preview it.">
						<div class="tl-labels" aria-hidden="true">
							<span class="tl-gap"></span>
							${tl.tracks.map((t) => `<span class="tl-name" data-track="${t.id}">${esc(t.label)}</span>`).join("")}
						</div>
						<div class="tl-right">
							<div class="tl-ruler" data-ruler role="slider" tabindex="0" aria-label="Reel position in seconds" aria-valuemin="0" aria-valuemax="${T}" aria-valuenow="0">${ticks}</div>
							${tl.tracks
								.map(
									(t) => `
								<div class="tl-lane" data-track="${t.id}">
									${tl.clips
										.map((c, i) => ({ c, i }))
										.filter(({ c }) => c.track === t.id)
										.map(
											({ c, i }) => `<button type="button" class="tl-clip" data-clip="${i}" data-start="${c.start}" data-len="${c.len}" data-track="${c.track}" data-title="${esc(c.title)}" data-href="${esc(c.href)}" data-track-label="${esc(trackLabel[c.track])}" style="--s:${(c.start / T) * 100}%;--l:${(c.len / T) * 100}%;--i:${i};--img:url(&quot;${esc(clipImg(c.media))}&quot;)" aria-label="Preview ${esc(c.title)}, ${esc(trackLabel[c.track])} track"><span>${esc(c.title)}</span></button>`
										)
										.join("")}
								</div>`
								)
								.join("")}
							<span class="tl-playhead" data-playhead aria-hidden="true"><span class="tl-flag" data-flag>00:00</span></span>
						</div>
					</div>
					</div>
				</div>
			</section>

			<section class="lp-section lp-work" id="lp-work" aria-labelledby="lp-h-work">
				<div class="lp-wrap">
					${secHead("lp-h-work", "Selected work", "Hover a project to preview it. Most ad pieces are spec work, made for brand briefs and editing tests.")}
					<ul class="work-grid">
						${featured
							.map(
								(x, i) => `
							<li class="work-item work-${i + 1}"><a class="work-link" href="#projects/${x.id}" data-hover-wrap data-disc="${x.discipline}">
								<span class="work-media">${thumb({ ...x.media, title: "" }, { hoverPlay: true })}</span>
								<span class="work-cap"><strong>${esc(x.title)}</strong><small>${esc(x.type)}</small></span>
							</a></li>`
							)
							.join("")}
					</ul>
					<p class="lp-more"><a class="lp-text-link" href="#projects">All projects</a><a class="lp-text-link" href="#media">Browse the library (${D.media.length} pieces)</a></p>
				</div>
			</section>

			<section class="lp-section lp-yellow" id="lp-services" aria-labelledby="lp-h-services">
				<div class="lp-wrap">
					${secHead("lp-h-services", "What I do", "One person for the website, the ads and the video, so nothing gets lost between freelancers.")}
					<ul class="svc-list">
						${D.services.map((s) => `<li class="svc"><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p>${chips(s.tags, "chips-sm")}</li>`).join("")}
					</ul>
				</div>
			</section>

			<section class="lp-section" id="lp-process" aria-labelledby="lp-h-process">
				<div class="lp-wrap">
					${secHead("lp-h-process", "How a project runs", "From the first message to the final files.")}
					<ol class="flow">
						${D.process.map((s, i) => `<li class="flow-step"><span class="flow-mark" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p></li>`).join("")}
					</ol>
				</div>
			</section>

			<section class="lp-section lp-why" id="lp-why" aria-labelledby="lp-h-why">
				<div class="lp-wrap lp-why-grid">
					<div>
						<h2 id="lp-h-why">One collaborator, end to end</h2>
						<p class="lp-statement">${esc(p.outro)}</p>
					</div>
					<dl class="vals">
						${D.values.map((v) => `<div><dt>${esc(v.title)}</dt><dd>${esc(v.desc)}</dd></div>`).join("")}
					</dl>
				</div>
			</section>

			<section class="lp-section" id="lp-proof" aria-labelledby="lp-h-proof">
				<div class="lp-wrap">
					${secHead("lp-h-proof", `${D.media.length} pieces in the library`, "Graphics, videos and reel clips I've made. Pick a bar to filter the library.")}
					<div class="proof">
						<div class="proof-col"><h3>By category</h3>${categoryChart()}</div>
						<div class="proof-col"><h3>By format</h3><div class="mix-stack">${formatMix("graphic")}${formatMix("video")}</div></div>
					</div>
				</div>
			</section>

			<section class="lp-section lp-brief-sec" id="lp-brief" aria-labelledby="lp-h-brief">
				<div class="lp-wrap">
					${secHead("lp-h-brief", "Plan your project", "Pick what applies and I'll draft your message. You can edit it before sending.")}
					<div class="lp-brief" data-brief>
						<div class="lp-brief-pick">
							<fieldset class="brief-group">
								<legend>What do you need?</legend>
								<div class="brief-chips">
									${D.services.map((x) => `<button type="button" class="brief-chip" data-service="${esc(x.title)}" aria-pressed="false">${icon(x.icon, "icon-sm")}${esc(x.title)}</button>`).join("")}
								</div>
							</fieldset>
							<fieldset class="brief-group">
								<legend>When do you need it?</legend>
								<div class="brief-chips">
									${["As soon as possible", "Within a month", "I'm flexible"].map((t) => `<label class="brief-chip"><input type="radio" name="brief-when" value="${esc(t)}" class="sr-only" />${esc(t)}</label>`).join("")}
								</div>
							</fieldset>
						</div>
						<div class="brief-draft">
							<p class="brief-label">Your draft</p>
							<p class="brief-text" data-brief-preview aria-live="polite"></p>
							<button type="button" class="btn btn-primary" data-brief-apply disabled>${icon("send")}Use this in the form</button>
							<p class="muted small" data-brief-hint>Pick at least one service to continue.</p>
						</div>
					</div>
				</div>
			</section>

			<section class="lp-section lp-contact" id="lp-contact" aria-labelledby="lp-h-contact">
				<div class="lp-wrap lp-contact-grid">
					<div class="lp-contact-copy">
						<h2 id="lp-h-contact">Ready to start your project?</h2>
						<p class="lp-statement">I'm available for freelance work and exciting new projects. Tell me what you need and I'll get back to you.</p>
						<p class="status-line"><span class="status-dot" aria-hidden="true"></span>${esc(p.availability)}. ${esc(p.responseTime)}</p>
						<ul class="kv-list">
							<li>${icon("mail")}<a href="mailto:${esc(p.email)}">${esc(p.email)}</a><button class="icon-btn icon-btn-sm" data-copy-email aria-label="Copy email address">${icon("copy", "icon-sm")}</button></li>
							<li>${icon("phone")}<a href="${esc(p.phoneHref)}">${esc(p.phone)}</a></li>
							<li>${icon("pin")}<span>${esc(p.location)}</span></li>
						</ul>
						<ul class="icon-row" aria-label="Social profiles">
							${D.socials.map((s) => `<li><a class="icon-btn" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(s.label)}">${icon(SOCIAL_ICON[s.id])}</a></li>`).join("")}
						</ul>
						<p class="lp-more-links small">More about me: <a href="#about">About</a>, <a href="#experience">Experience</a>, <a href="#skills">Skills and tools</a>, <a href="${esc(p.resume)}" download>Resume (PDF)</a></p>
					</div>
					${contactFormCard(p, "lp")}
				</div>
			</section>

			<a class="btn btn-primary btn-lg lp-sticky-cta" href="#overview" data-scroll="lp-contact">${icon("send")}Start a project</a>`;

		bindContactForm($("form", el), p);
		bindHoverPlay(el);
		bindLandingFx(el);
		bindTimeline(el);
		bindHeroParallax(el);
		bindBrief(el);
	};

	// ----- About -----
	renderers.about = (el) => {
		const p = D.profile;
		el.innerHTML = `
			<div class="about-grid">
				<aside class="card about-card">
					<img class="about-photo" src="${esc(p.photo)}" alt="Portrait of ${esc(p.fullName)}" loading="lazy" />
					<h2>${esc(p.fullName)}</h2>
					<p class="muted">${esc(p.roles.join(" · "))}</p>
					<p class="status-line"><span class="status-dot" aria-hidden="true"></span>Available for work</p>
					<ul class="kv-list">
						<li>${icon("pin")}<span>${esc(p.location)}</span></li>
						<li>${icon("mail")}<a href="mailto:${esc(p.email)}">${esc(p.email)}</a></li>
					</ul>
					${socialList("social-list-compact")}
					<div class="btn-row btn-row-stack">
						<a class="btn btn-primary" href="${esc(p.resume)}" download>${icon("download")}Download resume</a>
						<a class="btn btn-secondary" href="#contact">Let's work together</a>
					</div>
				</aside>

				<div class="about-main">
					<article class="card prose-card">
						${cardHead("Hi, I'm Jhop")}
						<p class="lead">${esc(p.intro)}</p>
						<ul class="check-list">${p.highlights.map((h) => `<li>${icon("check")}${esc(h)}</li>`).join("")}</ul>
						<p>${esc(p.outro)}</p>
						<p class="muted">${esc(p.summary)}</p>
					</article>

					<ul class="stat-row" aria-label="At a glance">
						${D.stats.map((s) => `<li class="card stat"><span class="stat-value">${esc(s.value)}</span><span class="stat-label">${esc(s.label)}</span></li>`).join("")}
					</ul>

					<article class="card">
						${cardHead("Working style")}
						<p>${esc(p.personalSkills)}</p>
						${chips(p.softSkills)}
					</article>
				</div>
			</div>

			<section class="section" aria-labelledby="h-values">
				<div class="section-head"><h2 id="h-values">What I bring to every project</h2><p class="muted">The principles behind every pixel, line of code, and cut.</p></div>
				<ul class="tile-grid">
					${D.values.map((v) => `<li class="card tile"><span class="tile-icon">${icon(v.icon)}</span><h3>${esc(v.title)}</h3><p>${esc(v.desc)}</p></li>`).join("")}
				</ul>
			</section>`;
	};

	// ----- Experience -----
	renderers.experience = (el) => {
		const summary = [
			{ label: "Current role", value: currentRole ? currentRole.org : "—", sub: currentRole ? `since ${startText(currentRole)}` : "" },
			{ label: "Career since", value: careerStart, sub: `${plural(D.experience.length, "role")} across ${plural(new Set(D.experience.map((e) => e.org)).size, "organisation")}` },
			{ label: "Education", value: "BS Information Technology", sub: `${D.education[0].school}, ${D.education[0].end}` },
		];
		el.innerHTML = `
			<ul class="kpi-row kpi-row-3" aria-label="Career summary">
				${summary.map((s) => `<li class="card kpi"><span class="kpi-label">${esc(s.label)}</span><span class="kpi-value kpi-value-sm">${esc(s.value)}</span><span class="kpi-sub">${esc(s.sub)}</span></li>`).join("")}
			</ul>

			<article class="card">
				${cardHead("Timeline")}
				${timelineChart()}
			</article>

			<div class="exp-grid">
				<section class="card" aria-labelledby="h-roles">
					${cardHead('<span id="h-roles">Roles</span>')}
					<ol class="timeline">
						${D.experience
							.map(
								(e) => `
							<li class="timeline-item ${e.end === null ? "is-current" : ""}">
								<span class="timeline-dot" aria-hidden="true"></span>
								<div class="timeline-meta"><span>${periodLabel(e)}</span>${durationLabel(e) ? `<span class="pill">${durationLabel(e)}</span>` : ""}${e.end === null ? '<span class="pill pill-accent">Current</span>' : ""}</div>
								<h3>${esc(e.role)}</h3>
								<p class="timeline-org">${esc(e.org)}</p>
								<p>${esc(e.desc)}</p>
								${chips(e.tags, "chips-sm")}
							</li>`
							)
							.join("")}
					</ol>
				</section>

				<section class="card" aria-labelledby="h-edu">
					${cardHead('<span id="h-edu">Education</span>')}
					<ol class="edu-list">
						${D.education
							.map(
								(e) => `
							<li>
								<span class="edu-icon">${icon("cap")}</span>
								<div>
									<p class="eyebrow">${esc(e.level)} · ${e.start} — ${e.end}</p>
									<h3>${esc(e.degree || e.school)}</h3>
									${e.degree ? `<p class="timeline-org">${esc(e.school)}</p>` : ""}
									<p class="muted small">${esc(e.place)}</p>
								</div>
							</li>`
							)
							.join("")}
					</ol>
					<a class="btn btn-secondary btn-block" href="${esc(D.profile.resume)}" target="_blank" rel="noopener">${icon("file")}View full resume (PDF)</a>
				</section>
			</div>`;
	};

	// ----- Skills -----
	renderers.skills = (el) => {
		el.innerHTML = `
			<ul class="skill-grid">
				${D.skillGroups
					.map(
						(g) => `
					<li class="card skill-card">
						<div class="skill-card-head"><span class="tile-icon">${icon(g.icon)}</span><h2>${esc(g.name)}</h2></div>
						${skillMeter(g)}
						${chips(g.tags)}
					</li>`
					)
					.join("")}
			</ul>

			<article class="card">
				${cardHead("Tools &amp; technologies", `<span class="muted small">${plural(D.tools.length, "tool")}</span>`)}
				<p class="card-sub">The toolkit I use to bring ideas to life.</p>
				<div class="tool-matrix">
					${D.toolGroups
						.map((grp) => {
							const tools = D.tools.filter((t) => t.group === grp);
							return `
						<section class="tool-group" aria-label="${esc(grp)}">
							<h3>${esc(grp)} <span class="muted">${tools.length}</span></h3>
							<ul>${tools
								.map((t) => `<li class="tool">${t.img ? `<img src="${esc(t.img)}" alt="" />` : t.icon}<span>${esc(t.name)}</span></li>`)
								.join("")}</ul>
						</section>`;
						})
						.join("")}
				</div>
			</article>

			<div class="two-col">
				<article class="card">
					${cardHead("Also on my resume")}
					${chips(D.otherSkills)}
				</article>
				<article class="card">
					${cardHead("Soft skills")}
					${chips(D.profile.softSkills)}
				</article>
			</div>

			<aside class="card cta-card">
				<div><h2>Have a project in mind?</h2><p class="muted">Tell me what you need and I'll put together a custom quote.</p></div>
				<a class="btn btn-primary" href="#contact">Get a custom quote</a>
			</aside>`;
	};

	// ----- Projects -----
	const projectState = { q: "", disc: "all", sort: "featured", view: store.get("projectsView") === "table" ? "table" : "grid", list: D.projects.slice() };

	renderers.projects = (el) => {
		const counts = countBy(D.projects, "discipline");
		el.innerHTML = `
			<div class="toolbar" role="search">
				<label class="search-field">
					${icon("search")}
					<span class="sr-only">Search projects</span>
					<input type="search" id="projectSearch" placeholder="Search projects, tags, tools…" autocomplete="off" />
				</label>
				<div class="chip-group" role="group" aria-label="Filter by discipline">
					<button class="filter-chip" aria-pressed="true" data-disc="all">All <span>${D.projects.length}</span></button>
					${Object.keys(DISCIPLINES)
						.filter((k) => counts[k])
						.map((k) => `<button class="filter-chip" aria-pressed="false" data-disc="${k}">${esc(DISCIPLINES[k].label)} <span>${counts[k]}</span></button>`)
						.join("")}
				</div>
				<div class="toolbar-end">
					<label class="select-field"><span class="sr-only">Sort projects</span>
						<select id="projectSort"><option value="featured">Featured order</option><option value="az">Name A–Z</option><option value="discipline">Discipline</option></select>
					</label>
					<div class="segmented" role="group" aria-label="Layout">
						<button data-layout="grid" aria-pressed="${projectState.view === "grid"}" aria-label="Grid view">${icon("grid")}</button>
						<button data-layout="table" aria-pressed="${projectState.view === "table"}" aria-label="Table view">${icon("list")}</button>
					</div>
				</div>
			</div>
			<p class="result-count" id="projectCount" aria-live="polite"></p>
			<div id="projectResults"></div>`;

		$("#projectSearch", el).addEventListener("input", (e) => {
			projectState.q = e.target.value.trim().toLowerCase();
			drawProjects();
		});
		$("#projectSort", el).addEventListener("change", (e) => {
			projectState.sort = e.target.value;
			drawProjects();
		});
		$$("[data-disc]", el).forEach((b) =>
			b.addEventListener("click", () => {
				projectState.disc = b.getAttribute("data-disc");
				$$("[data-disc]", el).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
				drawProjects();
			})
		);
		$$("[data-layout]", el).forEach((b) =>
			b.addEventListener("click", () => {
				projectState.view = b.getAttribute("data-layout");
				store.set("projectsView", projectState.view);
				$$("[data-layout]", el).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
				drawProjects();
			})
		);
		el.addEventListener("click", (e) => {
			if (e.target.closest("[data-clear-filters]")) {
				projectState.q = "";
				projectState.disc = "all";
				$("#projectSearch", el).value = "";
				$$("[data-disc]", el).forEach((x) => x.setAttribute("aria-pressed", String(x.getAttribute("data-disc") === "all")));
				drawProjects();
			}
		});
		bindHoverPlay(el);
		drawProjects();
	};

	function drawProjects() {
		const s = projectState;
		let list = D.projects.filter((p) => {
			if (s.disc !== "all" && p.discipline !== s.disc) return false;
			if (!s.q) return true;
			const hay = [p.title, p.type, p.desc, p.role, DISCIPLINES[p.discipline].label, ...p.tags].join(" ").toLowerCase();
			return s.q.split(/\s+/).every((w) => hay.includes(w));
		});
		if (s.sort === "az") list = list.slice().sort((a, b) => a.title.localeCompare(b.title));
		if (s.sort === "discipline") list = list.slice().sort((a, b) => DISCIPLINES[a.discipline].label.localeCompare(DISCIPLINES[b.discipline].label));
		s.list = list;

		$("#projectCount").textContent = `Showing ${list.length} of ${plural(D.projects.length, "project")}`;
		const out = $("#projectResults");

		if (!list.length) {
			out.innerHTML = `<div class="empty">${icon("search")}<h2>No projects match</h2><p class="muted">Try a different search term or discipline.</p><button class="btn btn-secondary btn-sm" data-clear-filters>Clear filters</button></div>`;
			return;
		}
		if (s.view === "table") {
			out.innerHTML = `
				<div class="table-wrap card">
					<table class="data-table">
						<thead><tr><th scope="col">Project</th><th scope="col">Discipline</th><th scope="col">Role</th><th scope="col">Tags</th><th scope="col"><span class="sr-only">Open</span></th></tr></thead>
						<tbody>
							${list
								.map(
									(p) => `
								<tr>
									<th scope="row"><a class="table-title" href="#projects/${p.id}"><span class="row-thumb">${thumb({ ...p.media, title: "" })}</span><span><strong>${esc(p.title)}</strong><small>${esc(p.type)}</small></span></a></th>
									<td data-label="Discipline">${badge(p.discipline)}</td>
									<td data-label="Role">${esc(p.role)}</td>
									<td data-label="Tags">${chips(p.tags, "chips-sm")}</td>
									<td class="cell-action"><a class="icon-btn" href="#projects/${p.id}" aria-label="Open ${esc(p.title)}" tabindex="-1">${icon("chevron-right")}</a></td>
								</tr>`
								)
								.join("")}
						</tbody>
					</table>
				</div>`;
			return;
		}
		out.innerHTML = `
			<ul class="project-grid">
				${list
					.map(
						(p) => `
					<li class="card project-card" data-hover-wrap>
						<div class="project-thumb">${thumb({ ...p.media, title: "" }, { hoverPlay: true })}${p.media.kind !== "image" ? `<span class="media-kind">${icon("play", "icon-sm")}Video</span>` : ""}</div>
						<div class="project-body">
							${badge(p.discipline)}
							<h2><a class="stretched" href="#projects/${p.id}">${esc(p.title)}</a></h2>
							<p>${esc(p.desc)}</p>
							${chips(p.tags, "chips-sm")}
						</div>
						<span class="project-open" aria-hidden="true">View details${icon("arrow-right", "icon-sm")}</span>
					</li>`
					)
					.join("")}
			</ul>`;
	}

	// ----- Creative library -----
	const mediaState = {
		filter: "all",
		q: "",
		density: store.get("mediaDensity") === "compact" ? "compact" : "comfortable",
		list: D.media.slice(),
		applyParam(param) {
			if (param === "channels") {
				const ch = $("#channels");
				ch && ch.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth" });
				return;
			}
			const f = param && (param === "all" || CATEGORY_LABEL[param]) ? param : param ? "all" : this.filter;
			if (f !== this.filter || !rendered.media) this.filter = f;
			setMediaFilter(this.filter, false);
		},
	};

	renderers.media = (el) => {
		const counts = countBy(D.media, "category");
		el.innerHTML = `
			<div class="toolbar" role="search">
				<div class="chip-group" role="group" aria-label="Filter by category">
					<button class="filter-chip" data-cat="all" aria-pressed="true">All <span>${D.media.length}</span></button>
					${D.mediaCategories.map((c) => `<button class="filter-chip" data-cat="${c.id}" aria-pressed="false">${esc(c.label)} <span>${counts[c.id] || 0}</span></button>`).join("")}
				</div>
				<label class="search-field">
					${icon("search")}
					<span class="sr-only">Search the library</span>
					<input type="search" id="mediaSearch" placeholder="Search by brand, format…" autocomplete="off" />
				</label>
				<div class="segmented" role="group" aria-label="Density">
					<button data-density="comfortable" aria-pressed="${mediaState.density === "comfortable"}" aria-label="Large tiles">${icon("grid")}</button>
					<button data-density="compact" aria-pressed="${mediaState.density === "compact"}" aria-label="Compact tiles">${icon("list")}</button>
				</div>
			</div>
			<p class="result-count" id="mediaCount" aria-live="polite"></p>
			<div id="mediaResults"></div>

			<section class="section" id="channels" aria-labelledby="h-channels">
				<div class="section-head"><h2 id="h-channels">YouTube channels</h2><p class="muted">Channels I've run myself, for video projects and experiments.</p></div>
				<ul class="channel-grid">
					${D.channels
						.map(
							(c) => `
						<li><a class="card channel" href="${esc(c.url)}" target="_blank" rel="noopener">
							<span class="channel-icon">${icon("youtube")}</span>
							<span class="channel-text"><strong>${esc(c.name)}</strong><small>${esc(c.desc)}</small></span>
							<span class="pill pill-muted">${esc(c.status)}</span>
							${icon("external", "icon-sm muted")}
						</a></li>`
						)
						.join("")}
				</ul>
			</section>`;

		$$("[data-cat]", el).forEach((b) => b.addEventListener("click", () => setMediaFilter(b.getAttribute("data-cat"), true)));
		$("#mediaSearch", el).addEventListener("input", (e) => {
			mediaState.q = e.target.value.trim().toLowerCase();
			drawMedia();
		});
		$$("[data-density]", el).forEach((b) =>
			b.addEventListener("click", () => {
				mediaState.density = b.getAttribute("data-density");
				store.set("mediaDensity", mediaState.density);
				$$("[data-density]", el).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
				drawMedia();
			})
		);
		el.addEventListener("click", (e) => {
			const tile = e.target.closest("[data-media-index]");
			if (tile) openLightbox(mediaState.list, Number(tile.getAttribute("data-media-index")));
			if (e.target.closest("[data-clear-media]")) {
				mediaState.q = "";
				$("#mediaSearch", el).value = "";
				setMediaFilter("all", true);
			}
		});
		bindHoverPlay(el);
	};

	function setMediaFilter(filter, updateHash) {
		mediaState.filter = filter;
		$$("[data-cat]").forEach((x) => x.setAttribute("aria-pressed", String(x.getAttribute("data-cat") === filter)));
		if (updateHash) history.replaceState(null, "", filter === "all" ? "#media" : `#media/${filter}`);
		drawMedia();
	}

	function drawMedia() {
		const s = mediaState;
		const out = $("#mediaResults");
		if (!out) return;
		s.list = D.media.filter((m) => {
			if (s.filter !== "all" && m.category !== s.filter) return false;
			if (!s.q) return true;
			const hay = [m.title, m.type, m.format, m.brand, CATEGORY_LABEL[m.category]].join(" ").toLowerCase();
			return s.q.split(/\s+/).every((w) => hay.includes(w));
		});
		$("#mediaCount").textContent = `Showing ${s.list.length} of ${plural(D.media.length, "piece")}`;
		if (!s.list.length) {
			out.innerHTML = `<div class="empty">${icon("search")}<h2>Nothing matches “${esc(s.q)}”</h2><p class="muted">Try a brand name like Caviar or a format like email.</p><button class="btn btn-secondary btn-sm" data-clear-media>Reset library</button></div>`;
			return;
		}
		out.innerHTML = `
			<ul class="media-grid ${s.density === "compact" ? "is-compact" : ""}">
				${s.list
					.map(
						(m, i) => `
					<li>
						<button class="media-tile" data-media-index="${i}" data-hover-wrap aria-label="View ${esc(m.title)} (${esc(m.format)})">
							<span class="media-thumb">${thumb({ ...m, title: "" }, { hoverPlay: true })}${m.kind !== "image" ? `<span class="media-kind">${icon("play", "icon-sm")}</span>` : ""}</span>
							<span class="media-caption"><strong>${esc(m.title)}</strong><small>${esc(m.format)}</small></span>
						</button>
					</li>`
					)
					.join("")}
			</ul>`;
	}

	// ----- Services -----
	renderers.services = (el) => {
		el.innerHTML = `
			<ul class="tile-grid">
				${D.services.map((s) => `<li class="card tile"><span class="tile-icon">${icon(s.icon)}</span><h2>${esc(s.title)}</h2><p>${esc(s.desc)}</p>${chips(s.tags, "chips-sm")}</li>`).join("")}
			</ul>

			<section class="section" aria-labelledby="h-process">
				<div class="section-head"><h2 id="h-process">How we'll work together</h2><p class="muted">A simple, transparent process from first message to final delivery.</p></div>
				<ol class="stepper">
					${D.process.map((p, i) => `<li class="card step"><span class="step-num">${String(i + 1).padStart(2, "0")}</span><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p></li>`).join("")}
				</ol>
			</section>

			<aside class="card cta-card">
				<div><h2>Ready when you are</h2><p class="muted">${esc(D.profile.availability)}. ${esc(D.profile.responseTime)}</p></div>
				<a class="btn btn-primary" href="#contact">${icon("send")}Start a project</a>
			</aside>`;
	};

	// ----- Contact -----
	renderers.contact = (el) => {
		const p = D.profile;
		el.innerHTML = `
			<div class="contact-grid">
				<div class="contact-side">
					<article class="card">
						<p class="status-line"><span class="status-dot" aria-hidden="true"></span>Currently available for freelance</p>
						<ul class="info-list">
							<li><span class="tile-icon">${icon("pin")}</span><div><h2>Location</h2><p>Negros Occidental<br />Philippines</p></div></li>
							<li><span class="tile-icon">${icon("mail")}</span><div><h2>Email</h2><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></div><button class="icon-btn" data-copy-email aria-label="Copy email address">${icon("copy")}</button></li>
							<li><span class="tile-icon">${icon("phone")}</span><div><h2>Phone</h2><a href="${esc(p.phoneHref)}">${esc(p.phone)}</a></div></li>
						</ul>
					</article>
					<article class="card">
						${cardHead("Elsewhere")}
						${socialList()}
					</article>
				</div>

				${contactFormCard(p, "contact")}
			</div>

			<aside class="card cta-card cta-card-accent">
				<div><h2>Let's work together.</h2><p>I'm available for freelance work and exciting new projects. Let's collaborate and bring your ideas to life!</p></div>
				<div class="btn-row">
					<a class="btn btn-primary" href="mailto:${esc(p.email)}">${icon("mail")}Send email</a>
					<a class="btn btn-secondary" href="${esc(p.resume)}" download>${icon("download")}Download resume</a>
				</div>
			</aside>`;

		bindContactForm($("form", el), p);
	};

	document.addEventListener("click", (e) => {
		if (e.target.closest("[data-copy-email]")) copyEmail();
	});

	// ===== 7. PROJECT DRAWER =====
	const drawer = $("#projectDrawer");
	const drawerBody = $("#drawerBody");
	const drawerLayer = { close: () => closeDrawer(), el: drawer };
	let drawerProject = null;
	let drawerReturnFocus = null;

	function mediaEmbed(m, title) {
		if (m.kind === "image") return `<button class="drawer-hero-btn" data-hero-zoom aria-label="View ${esc(title)} full size"><img src="${esc(m.src)}" alt="${esc(title)}" /><span class="zoom-hint">${icon("maximize", "icon-sm")}</span></button>`;
		if (m.kind === "video") return `<video src="${esc(m.src)}" poster="${esc(m.poster || "")}" controls playsinline muted ${reducedMotion.matches ? "" : "autoplay"} loop></video>`;
		return `<iframe src="${drivePreview(m.driveId)}" title="${esc(title)} video" allow="autoplay; fullscreen" allowfullscreen loading="lazy"></iframe>`;
	}

	function openProject(id) {
		const p = D.projects.find((x) => x.id === id);
		if (!p) {
			history.replaceState(null, "", "#projects");
			return;
		}
		if (drawerProject === p && !drawer.hidden) return;
		const wasOpen = !drawer.hidden;
		drawerProject = p;
		if (!wasOpen) drawerReturnFocus = document.activeElement;

		// Every piece in the project: the main media, library items listed in `more`, then gallery images.
		// With more than one, a thumbnail strip under the main media swaps what it shows.
		const pieces = [
			{ ...p.media, title: p.media.title || p.title },
			...(p.more || []).map((id) => mediaById[id]).filter(Boolean),
			...(p.gallery || []).map((src, i) => ({ kind: "image", src, title: `${p.title} — image ${i + 2}` })),
		];
		const n = pieces.length;
		const stripImg = (m) => {
			const src = m.kind === "image" ? thumbSrc(m.src) : m.poster || (m.driveId ? driveThumb(m.driveId) : "");
			return src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" />` : "";
		};
		$("#drawerEyebrow").textContent = p.type;
		drawerBody.innerHTML = `
			<div class="drawer-hero ${p.media.kind === "drive" ? "is-embed" : ""} ${n > 1 ? "has-strip" : ""}" data-drawer-hero>${mediaEmbed(pieces[0], pieces[0].title)}</div>
			${
				n > 1
					? `<div class="drawer-strip-wrap">
				<ul class="drawer-strip" data-strip aria-label="${n} pieces in this project. Use the arrow keys to move between them.">
					${pieces
						.map(
							(m, i) => `<li><button type="button" class="strip-thumb" data-piece="${i}" aria-pressed="${i === 0}" aria-label="Show ${esc(m.title)}, ${i + 1} of ${n}" ${i ? 'tabindex="-1"' : ""}>${stripImg(m)}${m.kind === "image" ? "" : `<span class="strip-play" aria-hidden="true">${icon("play", "icon-sm")}</span>`}</button></li>`
						)
						.join("")}
				</ul>
				<p class="strip-cap" aria-live="polite"><span class="strip-pos" data-piece-pos>1 / ${n}</span><span data-piece-title>${esc(pieces[0].title)}</span></p>
			</div>`
					: ""
			}
			<div class="drawer-content">
				${badge(p.discipline)}
				<h2 id="drawerTitle">${esc(p.title)}</h2>
				<p class="lead">${esc(p.desc)}</p>
				<dl class="meta-grid">
					<div><dt>Role</dt><dd>${esc(p.role)}</dd></div>
					<div><dt>Discipline</dt><dd>${esc(DISCIPLINES[p.discipline].label)}</dd></div>
					<div><dt>Type</dt><dd>${esc(p.type)}</dd></div>
				</dl>
				<h3 class="subhead">Tags &amp; tools</h3>
				${chips(p.tags)}
				${
					p.showChannels
						? `<h3 class="subhead">Channels</h3><ul class="link-list">${D.channels
								.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${icon("youtube")}${esc(c.name)}<span class="pill pill-muted">${esc(c.status)}</span>${icon("external", "icon-sm muted")}</a></li>`)
								.join("")}</ul>`
						: ""
				}
				${p.links ? `<h3 class="subhead">Links</h3><ul class="link-list">${p.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${icon("github")}${esc(l.label)}${icon("external", "icon-sm muted")}</a></li>`).join("")}</ul>` : ""}
				<div class="btn-row">
					${p.related ? `<a class="btn btn-secondary" href="#${p.related.route}/${p.related.filter}">${esc(p.related.label)}${icon("arrow-right")}</a>` : ""}
					<button type="button" class="btn btn-primary" data-similar>${icon("send")}Start a similar project</button>
				</div>
			</div>`;

		// Jump to the landing-page contact form with a message that mentions this project.
		$("[data-similar]", drawerBody)?.addEventListener("click", () => {
			go("overview");
			requestAnimationFrame(() => {
				const subject = $("#lp-subject");
				const message = $("#lp-message");
				if (!subject || !message) return;
				subject.value = `Project inquiry: something like "${p.title}"`;
				message.value = `Hi Jhop,

I saw your "${p.title}" project (${p.type}) and I'd like something similar.

A bit about my project: `;
				$("#lp-contact").scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
				message.focus({ preventScroll: true });
				message.setSelectionRange(message.value.length, message.value.length);
				toast("Message drafted. Add your details and send.");
			});
		});

		const heroEl = $("[data-drawer-hero]", drawerBody);
		let shown = 0;
		heroEl.addEventListener("click", (e) => {
			if (e.target.closest("[data-hero-zoom]")) openLightbox(pieces, shown);
		});
		const strip = $("[data-strip]", drawerBody);
		if (strip) {
			const thumbs = $$("[data-piece]", strip);
			const show = (i) => {
				if (i === shown) return;
				shown = i;
				const m = pieces[i];
				heroEl.classList.toggle("is-embed", m.kind === "drive");
				heroEl.innerHTML = mediaEmbed(m, m.title);
				thumbs.forEach((b, k) => {
					b.setAttribute("aria-pressed", String(k === i));
					b.tabIndex = k === i ? 0 : -1;
				});
				$("[data-piece-pos]", drawerBody).textContent = `${i + 1} / ${n}`;
				$("[data-piece-title]", drawerBody).textContent = m.title;
				thumbs[i].scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
			};
			thumbs.forEach((b, i) => b.addEventListener("click", () => show(i)));
			// One tab stop for the strip; arrow keys, Home and End move through it (and show the piece).
			strip.addEventListener("keydown", (e) => {
				const i = thumbs.indexOf(document.activeElement);
				if (i < 0) return;
				const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
				if (to === undefined) return;
				e.preventDefault();
				const next = (to + n) % n;
				show(next);
				thumbs[next].focus({ preventScroll: true });
			});
		}

		const list = projectState.list.length ? projectState.list : D.projects;
		const idx = list.indexOf(p);
		$("#drawerPrev").disabled = list.length < 2;
		$("#drawerNext").disabled = list.length < 2;
		drawer.dataset.prev = list[(idx - 1 + list.length) % list.length].id;
		drawer.dataset.next = list[(idx + 1) % list.length].id;

		if (!wasOpen) {
			drawer.hidden = false;
			requestAnimationFrame(() => drawer.classList.add("open"));
			pushLayer(drawerLayer);
		}
		drawerBody.scrollTop = 0;
		$(".drawer-panel [data-close]", drawer).focus();
	}

	function closeDrawer(silent) {
		if (drawer.hidden) return;
		drawer.classList.remove("open");
		drawer.hidden = true;
		drawerBody.innerHTML = ""; // stops any playing media
		drawerProject = null;
		popLayer(drawerLayer);
		if (!silent) {
			history.replaceState(null, "", "#projects");
			if (drawerReturnFocus && document.contains(drawerReturnFocus)) drawerReturnFocus.focus();
		}
	}
	$$("[data-close]", drawer).forEach((b) => b.addEventListener("click", () => closeDrawer()));
	const stepDrawer = (id) => {
		history.replaceState(null, "", `#projects/${id}`);
		openProject(id);
	};
	$("#drawerPrev").addEventListener("click", () => stepDrawer(drawer.dataset.prev));
	$("#drawerNext").addEventListener("click", () => stepDrawer(drawer.dataset.next));
	drawer.addEventListener("keydown", (e) => trapFocus(drawer, e));

	// ===== 8. LIGHTBOX =====
	const lightbox = $("#lightbox");
	const stage = $("#lightboxStage");
	const lbLayer = { close: closeLightbox, el: lightbox };
	const lb = { items: [], index: 0, returnFocus: null };

	function openLightbox(items, index) {
		lb.items = items;
		lb.index = index;
		lb.returnFocus = document.activeElement;
		lightbox.hidden = false;
		lightbox.classList.toggle("single", items.length < 2);
		pushLayer(lbLayer);
		showLightboxItem();
		$("#lightboxClose").focus();
	}

	function showLightboxItem() {
		const m = lb.items[lb.index];
		const title = esc(m.title || "");
		// Same three media types the original lightbox handled: image, local .mp4, Google Drive iframe.
		if (m.kind === "drive" || (m.src && m.src.includes("drive.google.com"))) {
			stage.innerHTML = `<iframe src="${m.driveId ? drivePreview(m.driveId) : esc(m.src)}" title="${title}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
		} else if (m.kind === "video") {
			stage.innerHTML = `<video src="${esc(m.src)}" poster="${esc(m.poster || "")}" controls autoplay playsinline></video>`;
		} else {
			stage.innerHTML = `<img src="${esc(m.src)}" alt="${title}" />`;
		}
		stage.className = `lightbox-stage is-${m.kind}`;
		$("#lightboxCaption").textContent = [m.title, m.format].filter(Boolean).join(" · ");
		$("#lightboxPos").textContent = lb.items.length > 1 ? `${lb.index + 1} / ${lb.items.length}` : "";
	}

	function stepLightbox(dir) {
		if (lb.items.length < 2) return;
		lb.index = (lb.index + dir + lb.items.length) % lb.items.length;
		showLightboxItem();
	}

	function closeLightbox() {
		if (lightbox.hidden) return;
		stage.innerHTML = ""; // stops local video and kills the Drive iframe
		lightbox.hidden = true;
		popLayer(lbLayer);
		if (lb.returnFocus && document.contains(lb.returnFocus)) lb.returnFocus.focus();
	}

	$("#lightboxClose").addEventListener("click", closeLightbox);
	$("#lightboxPrev").addEventListener("click", () => stepLightbox(-1));
	$("#lightboxNext").addEventListener("click", () => stepLightbox(1));
	lightbox.addEventListener("click", (e) => {
		if (e.target === lightbox || e.target === stage) closeLightbox();
	});
	lightbox.addEventListener("keydown", (e) => {
		if (e.key === "ArrowLeft") stepLightbox(-1);
		else if (e.key === "ArrowRight") stepLightbox(1);
		else trapFocus(lightbox, e);
	});
	let touchX = null;
	stage.addEventListener("touchstart", (e) => (touchX = e.changedTouches[0].screenX), { passive: true });
	stage.addEventListener(
		"touchend",
		(e) => {
			if (touchX === null) return;
			const dx = touchX - e.changedTouches[0].screenX;
			if (Math.abs(dx) > 50) stepLightbox(dx > 0 ? 1 : -1);
			touchX = null;
		},
		{ passive: true }
	);

	// ===== 9. COMMAND PALETTE =====
	const palette = $("#palette");
	const pInput = $("#paletteInput");
	const pList = $("#paletteList");
	const paletteLayer = { close: closePalette, el: palette };
	let pResults = [];
	let pActive = 0;
	let pReturnFocus = null;

	const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
	$("#searchKbd").textContent = isMac ? "⌘K" : "Ctrl K";

	const paletteIndex = [
		...$$("[data-view]").map((v) => ({
			type: "Pages",
			title: v.getAttribute("data-title"),
			sub: v.getAttribute("data-group") || "Dashboard",
			ic: $(`.nav-item[data-route="${v.getAttribute("data-view")}"] use`)?.getAttribute("href").slice(3) || "home",
			run: () => go(v.getAttribute("data-view")),
		})),
		{ type: "Actions", title: "Copy email address", sub: D.profile.email, ic: "copy", run: copyEmail },
		{ type: "Actions", title: "Send an email", sub: "Opens your mail app", ic: "mail", run: () => (window.location.href = `mailto:${D.profile.email}`) },
		{ type: "Actions", title: "Open resume (PDF)", sub: "Opens in a new tab", ic: "file", run: () => window.open(D.profile.resume, "_blank", "noopener") },
		{ type: "Actions", title: "Toggle light / dark theme", sub: "Appearance", ic: "sun", run: toggleTheme },
		...D.projects.map((p) => ({ type: "Projects", title: p.title, sub: p.type, keys: p.tags.join(" "), ic: DISCIPLINES[p.discipline].icon, run: () => go(`projects/${p.id}`) })),
		...D.experience.map((e) => ({ type: "Experience", title: e.role, sub: `${e.org} · ${periodLabel(e)}`, ic: "briefcase", run: () => go("experience") })),
		...D.skillGroups.flatMap((g) => g.tags.map((t) => ({ type: "Skills", title: t, sub: g.name, ic: g.icon, run: () => go("skills") }))),
		...D.tools.map((t) => ({ type: "Skills", title: t.name, sub: `Tool · ${t.group}`, ic: "cpu", run: () => go("skills") })),
		...D.media.map((m) => ({
			type: "Creative library",
			title: m.title,
			sub: `${CATEGORY_LABEL[m.category]} · ${m.format}`,
			keys: [m.brand, m.type].join(" "),
			ic: m.kind === "image" ? "image" : "film",
			run: () => {
				mediaState.q = "";
				const ms = $("#mediaSearch");
				if (ms) ms.value = "";
				go(`media/${m.category}`);
				const i = mediaState.list.indexOf(m);
				openLightbox(mediaState.list, Math.max(i, 0));
			},
		})),
		...D.channels.map((c) => ({ type: "Links", title: c.name, sub: "YouTube channel", ic: "youtube", run: () => window.open(c.url, "_blank", "noopener") })),
		...D.socials.map((s) => ({ type: "Links", title: s.label, sub: s.handle, ic: SOCIAL_ICON[s.id], run: () => window.open(s.url, "_blank", "noopener") })),
	];

	function searchPalette(q) {
		q = q.trim().toLowerCase();
		if (!q) return paletteIndex.filter((i) => i.type === "Pages" || i.type === "Actions");
		const words = q.split(/\s+/);
		return paletteIndex
			.map((item) => {
				const title = item.title.toLowerCase();
				const hay = `${title} ${item.sub} ${item.keys || ""} ${item.type}`.toLowerCase();
				if (!words.every((w) => hay.includes(w))) return null;
				const score = title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2;
				return { item, score };
			})
			.filter(Boolean)
			.sort((a, b) => a.score - b.score)
			.slice(0, 40)
			.map((r) => r.item);
	}

	function drawPalette() {
		pResults = searchPalette(pInput.value);
		pActive = 0;
		if (!pResults.length) {
			pList.innerHTML = `<li class="palette-empty" role="presentation">No results for “${esc(pInput.value)}”</li>`;
			pInput.removeAttribute("aria-activedescendant");
			return;
		}
		// Group by type, keeping first-seen group order.
		const groups = [];
		pResults.forEach((r) => {
			let g = groups.find((x) => x.type === r.type);
			if (!g) groups.push((g = { type: r.type, items: [] }));
			g.items.push(r);
		});
		pResults = groups.flatMap((g) => g.items);
		let n = 0;
		pList.innerHTML = groups
			.map(
				(g) =>
					`<li class="palette-group" role="presentation">${esc(g.type)}</li>` +
					g.items
						.map((r) => {
							const i = n++;
							return `<li class="palette-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="false">${icon(r.ic)}<span class="palette-title">${esc(r.title)}</span><span class="palette-sub">${esc(r.sub)}</span></li>`;
						})
						.join("")
			)
			.join("");
		highlight(0);
	}

	function highlight(i) {
		const items = $$(".palette-item", pList);
		if (!items.length) return;
		pActive = (i + items.length) % items.length;
		items.forEach((el, j) => el.setAttribute("aria-selected", String(j === pActive)));
		items[pActive].scrollIntoView({ block: "nearest" });
		pInput.setAttribute("aria-activedescendant", `pal-${pActive}`);
	}

	function runPalette(i) {
		const r = pResults[i];
		if (!r) return;
		closePalette(true);
		r.run();
	}

	function openPalette() {
		if (!palette.hidden) return;
		pReturnFocus = document.activeElement;
		palette.hidden = false;
		pushLayer(paletteLayer);
		pInput.value = "";
		drawPalette();
		pInput.focus();
	}
	function closePalette(skipFocus) {
		if (palette.hidden) return;
		palette.hidden = true;
		popLayer(paletteLayer);
		if (skipFocus !== true && pReturnFocus && document.contains(pReturnFocus)) pReturnFocus.focus();
	}

	$("#searchBtn").addEventListener("click", openPalette);
	$$("[data-close]", palette).forEach((b) => b.addEventListener("click", closePalette));
	pInput.addEventListener("input", drawPalette);
	pInput.addEventListener("keydown", (e) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			highlight(pActive + 1);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			highlight(pActive - 1);
		} else if (e.key === "Enter") {
			e.preventDefault();
			runPalette(pActive);
		} else if (e.key === "Tab") {
			e.preventDefault();
		}
	});
	pList.addEventListener("click", (e) => {
		const item = e.target.closest(".palette-item");
		if (item) runPalette(Number(item.getAttribute("data-i")));
	});
	pList.addEventListener("pointermove", (e) => {
		const item = e.target.closest(".palette-item");
		if (item && Number(item.getAttribute("data-i")) !== pActive) highlight(Number(item.getAttribute("data-i")));
	});

	// ===== GLOBAL KEYS =====
	document.addEventListener("keydown", (e) => {
		const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
			e.preventDefault();
			palette.hidden ? openPalette() : closePalette();
			return;
		}
		if (e.key === "/" && !typing && palette.hidden) {
			e.preventDefault();
			openPalette();
			return;
		}
		if (e.key === "Escape" && openLayers.length) {
			e.preventDefault();
			openLayers[openLayers.length - 1].close();
		}
	});

	// ===== 10. BOOT =====
	handleRoute();
})();
