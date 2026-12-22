/* =========================================================
   REEL MODAL
   The Home hero plays the silent reel on a loop. Its
   "Play Reel" button opens the full reel, with sound, in the
   JT video player on top of a blurred copy of the loop.

   Markup, in the hero embed:
     <div class="reel-hero" data-reel>
       <video ...the silent loop... ></video>
       <button data-reel-open
               data-reel-src="full 1080p mp4"
               data-reel-src-small="full 720p mp4">
     </div>

   - Uses video-player.js for playback, so load after it.
   - The blur is a tiny canvas copy of the loop that CSS
     blurs and scales up: cheap, and it keeps moving.
   - Closes on the X, Escape, a click outside the player, the
     end of the reel, or a page change. Scrolling is locked
     while it's open and Tab stays inside.
   - Delegated from the document, so it survives Barba page
     changes with no re-init.
   - On a first visit the loop starts from its first shot as
     the page loader lifts, not behind it.
========================================================= */

(() => {

  if (window.jtReelModal) return;

  window.jtReelModal = true;


  const LENIS_REASON = "reel-modal";
  const FADE_MS = 500;
  const COPY_MS = 66;           // blurred copy: about 15 frames a second

  let open = null;              // { root, player, button, stop }


  /* -----------------------------------------
     STYLES (player styles live in the case study
     embeds, so Home gets its own copy here)
  ----------------------------------------- */

  const CSS = `
.reel-modal{position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#0a0f12;opacity:0;transition:opacity ${FADE_MS}ms cubic-bezier(.2,.7,.2,1);overscroll-behavior:contain;touch-action:none}
.reel-modal.is-open{opacity:1}
.reel-modal_blur{position:absolute;inset:-12%;width:124%;height:124%;object-fit:cover;filter:blur(36px) saturate(1.25);transform:translateZ(0)}
.reel-modal_tint{position:absolute;inset:0;background:rgba(10,15,18,.5)}
.reel-modal_stage{position:relative;width:min(92vw,calc((100vh - 9rem)*16/9),1600px);width:min(92vw,calc((100svh - 9rem)*16/9),1600px);transform:translateY(24px) scale(.96);transition:transform ${FADE_MS + 200}ms cubic-bezier(.2,.7,.2,1)}
.reel-modal.is-open .reel-modal_stage{transform:none}
.reel-modal_close{position:absolute;z-index:2;top:max(1.25rem,env(safe-area-inset-top));right:1.5rem;display:flex;align-items:center;justify-content:center;width:2.75rem;height:2.75rem;padding:0;border:0;border-radius:50%;background:rgba(10,15,18,.55);color:#f7f7f7;cursor:pointer;transition:background-color .25s ease,color .25s ease}
.reel-modal_close svg{width:1.25rem;height:1.25rem}
.reel-modal_close:hover,.reel-modal_close:focus-visible{background:var(--color--accent,#daf40a);color:#0a0f12}
.reel-modal .jt-player{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:var(--spacing--radius-md,16px);background:#0a0f12;font-family:var(--typography--font-primary,Arial,sans-serif);isolation:isolate;outline:none;box-shadow:0 30px 90px rgba(0,0,0,.45);touch-action:manipulation}
.reel-modal .jt-player_video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.reel-modal .jt-player_big-play{display:none}
.reel-modal .jt-player_controls{position:absolute;left:var(--spacing--space-xs,.75rem);right:var(--spacing--space-xs,.75rem);bottom:var(--spacing--space-xs,.75rem);z-index:4;display:flex;align-items:center;gap:clamp(.5rem,1vw,.875rem);padding:.5rem .875rem;border-radius:var(--spacing--radius-md,16px);background:var(--color--bg-primary,#0a0f12);color:var(--color--text-primary,#f7f7f7);opacity:0;transform:translateY(12px);pointer-events:none;transition:opacity .35s ease,transform .35s ease}
.reel-modal .jt-player.is-active .jt-player_controls,.reel-modal .jt-player.is-paused .jt-player_controls,.reel-modal .jt-player:has(:focus-visible) .jt-player_controls{opacity:1;transform:none;pointer-events:auto}
.reel-modal .jt-player_btn{display:flex;align-items:center;justify-content:center;flex:none;width:2rem;height:2rem;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;cursor:pointer;transition:background-color .25s ease,color .25s ease}
.reel-modal .jt-player_btn:hover,.reel-modal .jt-player_btn:focus-visible{background:var(--color--accent,#daf40a);color:#0a0f12}
.reel-modal .jt-player_btn svg{width:1.15rem;height:1.15rem;fill:currentColor}
.reel-modal .jt-icon-play,.reel-modal .jt-icon-muted,.reel-modal .is-paused .jt-icon-pause,.reel-modal .is-muted .jt-icon-vol{display:none}
.reel-modal .is-paused .jt-icon-play,.reel-modal .is-muted .jt-icon-muted{display:block}
.reel-modal .jt-player_time{flex:none;min-width:2.6em;font-size:var(--typography--type-xsmall,.8rem);font-variant-numeric:tabular-nums;text-align:center}
.reel-modal .jt-player_track{position:relative;flex:1;height:1.5rem;cursor:pointer;outline:none;touch-action:none}
.reel-modal .jt-player_track::before,.reel-modal .jt-player_buffer,.reel-modal .jt-player_fill{content:"";position:absolute;left:0;top:50%;height:3px;border-radius:3px;transform:translateY(-50%);transition:height .2s ease}
.reel-modal .jt-player_track::before{right:0;background:currentColor;opacity:.18}
.reel-modal .jt-player_buffer{width:0;background:currentColor;opacity:.25}
.reel-modal .jt-player_fill{width:0;background:var(--color--accent,#daf40a)}
.reel-modal .jt-player_track:hover::before,.reel-modal .jt-player_track:hover .jt-player_buffer,.reel-modal .jt-player_track:hover .jt-player_fill,.reel-modal .jt-player_track:focus-visible .jt-player_fill,.reel-modal .is-seeking .jt-player_fill{height:5px}
.reel-modal .jt-player:fullscreen{border-radius:0;aspect-ratio:auto}
.reel-modal .jt-player:fullscreen .jt-player_video{object-fit:contain}
@media (max-width:767px){.reel-modal_stage{width:calc(100vw - 1.5rem)}.reel-modal .jt-player_btn{width:2.5rem;height:2.5rem}.reel-modal .jt-player_controls{padding:.25rem .5rem}.reel-modal .jt-player_time[data-jt="duration"]{display:none}}
@media (max-width:950px) and (orientation:landscape){.reel-modal_stage{width:min(calc(100vw - 9rem),calc((100svh - 1.5rem)*16/9))}}
@media (prefers-reduced-motion:reduce){.reel-modal_stage{transform:none;transition:none}}
`;

  const icon = (d) =>
    '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";

  const line =
    'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"';

  const SPEAKER = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>';

  /* Same markup as the case study players */

  const PLAYER = `
<div class="jt-player" tabindex="-1">
  <video class="jt-player_video" playsinline preload="metadata"></video>
  <button class="jt-player_big-play" type="button" tabindex="-1" aria-hidden="true"></button>
  <div class="jt-player_controls">
    <button class="jt-player_btn" data-jt="toggle" type="button" aria-label="Pause">
      ${icon('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>').replace("<svg", '<svg class="jt-icon-pause"')}
      ${icon('<path d="M8 5.5v13l11-6.5z"/>').replace("<svg", '<svg class="jt-icon-play"')}
    </button>
    <span class="jt-player_time" data-jt="current">0:00</span>
    <div class="jt-player_track" data-jt="track" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
      <div class="jt-player_buffer" data-jt="buffer"></div>
      <div class="jt-player_fill" data-jt="fill"></div>
    </div>
    <span class="jt-player_time" data-jt="duration">0:00</span>
    <button class="jt-player_btn" data-jt="mute" type="button" aria-label="Mute">
      ${icon(SPEAKER + `<path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" ${line}/>`).replace("<svg", '<svg class="jt-icon-vol"')}
      ${icon(SPEAKER + `<path d="M15.5 9.5l5 5M20.5 9.5l-5 5" ${line}/>`).replace("<svg", '<svg class="jt-icon-muted"')}
    </button>
    <button class="jt-player_btn" data-jt="fullscreen" type="button" aria-label="Full screen">
      ${icon(`<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" ${line} stroke-linejoin="round"/>`)}
    </button>
  </div>
</div>`;


  /* -----------------------------------------
     THE MOVING BLUR
     Copies the hero loop into a 160px wide canvas.
  ----------------------------------------- */

  function copyLoop(loop, canvas) {

    const ctx = canvas.getContext("2d");
    let raf = 0;
    let last = -COPY_MS;

    function frame(now) {

      raf = requestAnimationFrame(frame);

      if (now - last < COPY_MS || loop.readyState < 2) return;

      last = now;
      ctx.drawImage(loop, 0, 0, canvas.width, canvas.height);

    }

    frame(performance.now());

    return () => cancelAnimationFrame(raf);

  }


  /* -----------------------------------------
     OPEN
  ----------------------------------------- */

  function openReel(button) {

    if (open) return;

    if (!document.getElementById("reel-modal-css")) {

      const style = document.createElement("style");
      style.id = "reel-modal-css";
      style.textContent = CSS;
      document.head.appendChild(style);

    }

    const small = window.matchMedia("(max-width: 767px)").matches;

    const src =
      (small && button.dataset.reelSrcSmall) ||
      button.dataset.reelSrc;

    const root = document.createElement("div");

    root.className = "reel-modal";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Work reel");
    root.setAttribute("data-lenis-prevent", "");

    root.innerHTML =
      '<canvas class="reel-modal_blur" width="160" height="90" aria-hidden="true"></canvas>' +
      '<div class="reel-modal_tint"></div>' +
      '<div class="reel-modal_stage">' + PLAYER + "</div>" +
      '<button class="reel-modal_close" type="button" aria-label="Close reel">' +
      icon(`<path d="M6 6l12 12M18 6L6 18" ${line}/>`) +
      "</button>";

    document.body.appendChild(root);

    const player = root.querySelector(".jt-player");
    const video = root.querySelector(".jt-player_video");
    const reel = button.closest("[data-reel]");
    const loop = reel && reel.querySelector("video");

    player.dataset.src = src;

    open = {
      root,
      player,
      button,
      stop: loop
        ? copyLoop(loop, root.querySelector(".reel-modal_blur"))
        : () => {}
    };

    if (window.stopLenis) window.stopLenis(LENIS_REASON);
    document.documentElement.style.overflow = "hidden";


    /* video-player.js starts it with sound: this runs inside
       the visitor's click, which is what browsers ask for */

    player.querySelector(".jt-player_big-play").click();

    video.addEventListener("ended", closeReel);

    root.getBoundingClientRect();   // so the fade runs
    root.classList.add("is-open");

    player.focus({ preventScroll: true });

  }


  /* -----------------------------------------
     CLOSE
  ----------------------------------------- */

  function closeReel() {

    if (!open) return;

    const { root, player, button, stop } = open;
    const video = player.querySelector("video");

    open = null;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    video.removeEventListener("ended", closeReel);
    video.pause();

    root.classList.remove("is-open");
    root.style.pointerEvents = "none";

    document.documentElement.style.overflow = "";
    if (window.startLenis) window.startLenis(LENIS_REASON);

    if (button.isConnected) button.focus({ preventScroll: true });

    setTimeout(() => {

      stop();

      // Lets go of the download as well.
      video.removeAttribute("src");
      video.load();

      root.remove();

    }, FADE_MS);

  }


  /* -----------------------------------------
     CLICKS AND KEYS
  ----------------------------------------- */

  document.addEventListener("click", (e) => {

    if (!e.target.closest) return;

    const button = e.target.closest("[data-reel-open]");

    if (button) {
      openReel(button);
      return;
    }

    if (
      open &&
      open.root.contains(e.target) &&
      !e.target.closest(".jt-player")
    ) {
      closeReel();
    }

  });

  document.addEventListener("keydown", (e) => {

    if (!open) return;

    if (e.key === "Escape" && !document.fullscreenElement) {

      closeReel();

    } else if (e.key === "Tab") {

      const stops = Array.from(
        open.root.querySelectorAll('button:not([tabindex="-1"]), [tabindex="0"]')
      ).filter((el) => el.offsetParent !== null);

      const at = stops.indexOf(document.activeElement);

      e.preventDefault();

      stops[
        (at + (e.shiftKey ? -1 : 1) + stops.length + (at < 0 && e.shiftKey ? 1 : 0)) %
          stops.length
      ].focus();

    }

  });


  /* -----------------------------------------
     START WITH THE PAGE
     The loop autoplays (and buffers) behind the page loader.
     When the loader lifts, gsap.js drops "is-loading" from
     <html>: go back to the first shot at that moment.
  ----------------------------------------- */

  const page = document.documentElement;

  if (page.classList.contains("is-loading")) {

    const lifted = new MutationObserver(() => {

      if (page.classList.contains("is-loading")) return;

      lifted.disconnect();

      const loop = document.querySelector("[data-reel] video");

      if (!loop) return;

      loop.currentTime = 0;
      loop.play().catch(() => {});

    });

    lifted.observe(page, { attributes: true, attributeFilter: ["class"] });

  }


  /* -----------------------------------------
     PAGE CHANGES
  ----------------------------------------- */

  function hookBarba() {

    if (window.barba && barba.hooks) barba.hooks.beforeLeave(closeReel);

  }

  if (document.readyState === "complete") {
    hookBarba();
  } else {
    window.addEventListener("load", hookBarba, { once: true });
  }

})();
