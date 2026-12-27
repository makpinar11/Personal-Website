/* mustafakpinar.com · Network map interactions.
   Plain script, no dependencies, nothing sent anywhere. Every page works without it. */
(() => {
  "use strict";
  const doc = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  /* ---------- Clocks ---------- */
  const clocks = $$(".clock, .board-clock");
  function tick() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    clocks.forEach((c) => (c.innerHTML = `${hh}<span class="colon">:</span>${mm}`));
  }
  if (clocks.length) {
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- Night service ---------- */
  const nightBtn = $(".night-toggle");
  function paintTheme() {
    const night = doc.dataset.theme === "night";
    if (!nightBtn) return;
    nightBtn.setAttribute("aria-pressed", String(night));
    const lbl = $(".lbl", nightBtn);
    if (lbl) lbl.textContent = night ? "Day service" : "Night service";
    nightBtn.setAttribute("aria-label", night ? "Switch to day service (light theme)" : "Switch to night service (dark theme)");
  }
  if (nightBtn) {
    paintTheme();
    nightBtn.addEventListener("click", () => {
      const night = doc.dataset.theme !== "night";
      if (night) doc.dataset.theme = "night";
      else delete doc.dataset.theme;
      store.set("ma-theme", night ? "night" : "day");
      paintTheme();
    });
  }

  /* ---------- Mobile menu ---------- */
  const menuBtn = $(".menu-btn");
  const sheet = $(".menu-sheet");
  if (menuBtn && sheet) {
    const close = () => {
      sheet.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
    };
    menuBtn.addEventListener("click", () => {
      const open = !sheet.classList.contains("open");
      sheet.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
    });
    $$("a, button", sheet).forEach((a) => a.addEventListener("click", close));
    document.addEventListener("keydown", (e) => e.key === "Escape" && close());
    addEventListener("resize", () => innerWidth > 1080 && close());
  }

  /* ---------- Chime (only after a click) ---------- */
  let audio;
  function chime(notes = [659, 523]) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      notes.forEach((f, i) => {
        const o = audio.createOscillator();
        const g = audio.createGain();
        const t = audio.currentTime + i * 0.3;
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.62);
      });
    } catch (e) {}
  }

  /* ---------- Copy email ---------- */
  $$("[data-copy]").forEach((btn) => {
    const status = btn.parentElement.querySelector(".copy-status");
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copy;
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch (e) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.append(ta);
        ta.select();
        try { ok = document.execCommand("copy"); } catch (err) {}
        ta.remove();
      }
      // Confirm in place: the icon turns into a check and the button pulses once.
      btn.classList.remove("done");
      void btn.offsetWidth;
      btn.classList.toggle("done", ok);
      if (status) status.textContent = ok ? "Copied" : "Copy failed: select the address above";
      clearTimeout(btn._t);
      btn._t = setTimeout(() => {
        btn.classList.remove("done");
        if (status) status.textContent = "";
      }, 2600);
    });
  });

  /* ---------- Résumé: the whole timetable on one sheet ---------- */
  const sheetEl = $("#resume");
  if (sheetEl && typeof sheetEl.showModal === "function") {
    const openResume = (from) => {
      if (sheetEl.open) return;
      sheetEl.classList.remove("closing");
      sheetEl.showModal();
      doc.classList.add("resume-open");
      dispatchEvent(new Event("ma:modal"));
      // Grow out of the button that opened it, not out of nowhere.
      if (from && from.getBoundingClientRect) {
        const b = from.getBoundingClientRect();
        const d = sheetEl.getBoundingClientRect();
        sheetEl.style.transformOrigin = `${Math.round(b.left + b.width / 2 - d.left)}px ${Math.round(b.top + b.height / 2 - d.top)}px`;
      } else sheetEl.style.transformOrigin = "";
      $(".resume-body", sheetEl).scrollTop = 0;
    };
    const closeResume = () => {
      if (!sheetEl.open || sheetEl.classList.contains("closing")) return;
      if (reduce) return sheetEl.close();
      sheetEl.classList.add("closing");
      setTimeout(() => {
        sheetEl.classList.remove("closing");
        sheetEl.close();
      }, 190);
    };
    sheetEl.addEventListener("close", () => doc.classList.remove("resume-open"));
    sheetEl.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeResume();
    });
    sheetEl.addEventListener("click", (e) => e.target === sheetEl && closeResume());
    $$("[data-resume]").forEach((b) => b.addEventListener("click", () => openResume(b)));
    $("[data-close]", sheetEl).addEventListener("click", closeResume);
    $("[data-print]", sheetEl).addEventListener("click", () => {
      doc.classList.add("print-resume");
      print();
    });
    addEventListener("afterprint", () => doc.classList.remove("print-resume"));
    if (location.hash === "#resume") openResume(null);
  }

  /* ---------- Station pages: table of contents highlight ---------- */
  const tocLinks = $$(".toc a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    const map = new Map(tocLinks.map((a) => [a.getAttribute("href").slice(1), a]));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          tocLinks.forEach((a) => a.classList.remove("on"));
          const a = map.get(e.target.id);
          if (a) a.classList.add("on");
        });
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    map.forEach((_, id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  /* Everything below is for the homepage only. */
  const svg = $(".map");
  if (!svg) return;

  /* ---------- Map: draw-in, trains, tooltips ---------- */
  const lines = $$(".line:not(.ext)", svg);
  const order = ["r", "i", "b", "d"];
  function drawMap() {
    if (reduce) return;
    lines.forEach((p) => {
      p.style.setProperty("--len", p.getTotalLength());
      p.style.setProperty("--delay", `${order.indexOf(p.dataset.line) * 0.22}s`);
    });
    $$(".stn", svg).forEach((s, i) => s.style.setProperty("--delay", `${0.6 + i * 0.07}s`));
    svg.classList.add("draw");
  }

  const colours = { r: "var(--r)", d: "var(--d)", i: "var(--i)", b: "var(--b)" };
  const NS = "http://www.w3.org/2000/svg";
  const trainLayer = $(".trains", svg);
  const trains = lines.map((path, k) => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "train");
    g.innerHTML = `<rect class="body" x="-20" y="-9" width="40" height="18" rx="7" fill="${colours[path.dataset.line]}"/><rect class="win" x="-13" y="-4" width="7" height="8" rx="2"/><rect class="win" x="-3" y="-4" width="7" height="8" rx="2"/><rect class="win" x="7" y="-4" width="7" height="8" rx="2"/>`;
    trainLayer.append(g);
    const len = path.getTotalLength();
    const t = { g, path, len, s: (len * (k + 1)) / 5, dir: 1, boost: 0 };
    g.addEventListener("click", () => {
      t.boost = 1.6;
      chime([880, 988]);
    });
    return t;
  });
  function place(t) {
    const p = t.path.getPointAtLength(t.s);
    const q = t.path.getPointAtLength(clamp(t.s + t.dir * 2, 0, t.len));
    const a = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    t.g.setAttribute("transform", `translate(${p.x},${p.y}) rotate(${a})`);
  }
  trains.forEach(place);
  let mapVisible = true;
  if ("IntersectionObserver" in window) new IntersectionObserver((e) => (mapVisible = e[0].isIntersecting)).observe(svg);
  let last = performance.now();
  let trainsFrom = Infinity;
  function runTrains(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduce && mapVisible && now > trainsFrom && !document.hidden) {
      trains.forEach((t) => {
        const speed = 70 * (t.boost > 0 ? 4 : 1);
        t.boost = Math.max(0, t.boost - dt);
        t.s += t.dir * speed * dt;
        if (t.s >= t.len) { t.s = t.len; t.dir = -1; }
        if (t.s <= 0) { t.s = 0; t.dir = 1; }
        place(t);
      });
    }
    requestAnimationFrame(runTrains);
  }
  requestAnimationFrame(runTrains);
  function startMap() {
    drawMap();
    trainsFrom = performance.now() + (reduce ? 0 : 1800);
  }

  const wrap = $(".map-wrap");
  const tip = $(".tip");
  function showTip(stn) {
    let html;
    if (stn.dataset.tip === "origin") {
      html = `<p class="op">Interchange · origin</p><h4>UMBC</h4><p>B.S. Information Systems, cybersecurity concentration, 2026. The Research, Identity and Build lines all start here.</p>`;
    } else {
      const card = document.getElementById(stn.dataset.stop);
      if (!card) return;
      let blurb = $(".blurb", card).textContent.trim();
      if (blurb.length > 150) blurb = blurb.slice(0, 147).replace(/\s+\S*$/, "") + "…";
      html = `<p class="op">${$(".op", card).textContent}</p><h4>${$("h4", card).textContent}</h4><p>${blurb}</p><span class="go">Click to ride there ↓</span>`;
    }
    tip.innerHTML = html;
    tip.hidden = false;
    const circles = $$("circle", stn);
    const c = circles[circles.length - 1].getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    const x = clamp(c.left + c.width / 2 - w.left - 145, 0, Math.max(0, w.width - 290));
    const above = c.top - w.top > tip.offsetHeight + 40;
    const y = above ? c.top - w.top - tip.offsetHeight - 18 : c.bottom - w.top + 18;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
    stn.classList.add("on");
  }
  function hideTip(stn) {
    tip.hidden = true;
    stn.classList.remove("on");
  }
  $$(".stn", svg).forEach((stn) => {
    stn.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && showTip(stn));
    stn.addEventListener("pointerleave", () => hideTip(stn));
    stn.addEventListener("focus", () => showTip(stn));
    stn.addEventListener("blur", () => hideTip(stn));
    stn.addEventListener("click", () => {
      hideTip(stn);
      chime([784]);
    });
  });

  /* ---------- Opening intro (once per visit) ---------- */
  const intro = $(".intro");
  const FLAP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  function scramble(el, text, ms, done) {
    const chars = Array.from(text);
    const start = performance.now();
    (function step(now) {
      const k = clamp((now - start) / ms, 0, 1);
      const settled = Math.floor(k * chars.length);
      el.textContent = chars.map((ch, i) => (i < settled || ch === " " ? ch : FLAP[(Math.random() * FLAP.length) | 0])).join("");
      if (k < 1) requestAnimationFrame(step);
      else if (done) done();
    })(start);
  }
  if (intro && doc.classList.contains("intro-on")) {
    let finished = false;
    const timers = [];
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      try { sessionStorage.setItem("ma-intro", "1"); } catch (e) {}
      intro.classList.add("open");
      startMap();
      setTimeout(() => {
        doc.classList.remove("intro-on");
        intro.classList.add("gone");
      }, 800);
    };
    scramble($(".intro-name", intro), "MUSTAFA AKPINAR", 650);
    timers.push(setTimeout(finish, 1250));
    intro.addEventListener("click", finish);
    addEventListener("keydown", finish, { once: true });
    addEventListener("wheel", finish, { once: true, passive: true });
    addEventListener("touchstart", finish, { once: true, passive: true });
  } else {
    if (intro) intro.classList.add("gone");
    startMap();
  }

  /* ---------- The ride ---------- */
  const body = $(".ride-body");
  const train = $(".train-v");
  const bubble = $(".bubble", train);
  const groups = $$(".group");
  const stops = $$(".stop");
  const DOT = 41; // the station dot's centre, from the top of a stop
  const TOP = 84; // where an auto-ride stop sits under the header
  if (reduce) document.body.classList.add("no-doors");
  else
    stops.forEach((s) => {
      const doors = document.createElement("div");
      doors.className = "doors";
      doors.setAttribute("aria-hidden", "true");
      const bullet = s.dataset.bullet;
      const bl = bullet && bullet !== "hub" ? `<i class="bl ${bullet}">${bullet === "x" ? "?" : bullet.toUpperCase()}</i>` : "";
      const leaf = '<span class="glass"></span><span class="handle"></span><span class="gap"></span>';
      doors.innerHTML = `<span class="lamp"></span><span class="door l">${leaf}</span><span class="door r">${leaf}</span><span class="door-plaque"><small>${bl}Now arriving</small>${s.dataset.name}</span>`;
      s.append(doors);
    });

  function countUp(stop) {
    $$("[data-count]", stop).forEach((b) => {
      if (b.dataset.done) return;
      b.dataset.done = "1";
      if (reduce) return;
      const end = +b.dataset.count;
      const suf = b.dataset.suffix || "";
      const t0 = performance.now();
      const step = (now) => {
        const k = clamp((now - t0) / 1100, 0, 1);
        b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))) + (k === 1 ? suf : "");
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  const auto = { on: false, paused: false, i: -1, timers: [], raf: 0, sound: store.get("ma-sound") === "on", busy: false };
  const anchorY = () => (auto.on ? Math.min(innerHeight * 0.5, TOP + DOT) : innerHeight * 0.5);
  // On a phone the stops are taller than the screen, so the doors open as a stop comes into view.
  const doorY = () => (auto.on ? anchorY() : innerHeight * (innerWidth <= 760 ? 0.85 : 0.5));

  function ride() {
    const r = body.getBoundingClientRect();
    const th = train.offsetHeight;
    const y = clamp(anchorY() - r.top - th / 2, 0, r.height - th);
    train.style.setProperty("--ty", `${y}px`);
    const ay = r.top + y + th / 2;
    const g = groups.find((gr) => {
      const b = gr.getBoundingClientRect();
      return ay >= b.top - 40 && ay <= b.bottom;
    });
    if (g) train.style.setProperty("--tc", getComputedStyle(g).getPropertyValue("--c"));
    stops.forEach((s) => {
      const arrived = reduce || s.getBoundingClientRect().top + DOT <= doorY() + 24;
      if (arrived && !s.classList.contains("arrived")) countUp(s);
      s.classList.toggle("arrived", arrived);
    });
  }
  addEventListener("scroll", ride, { passive: true });
  addEventListener("resize", ride);
  ride();

  /* ---------- Auto-ride: stop, wait to read, count down, go ---------- */
  const panel = $(".ride-panel");
  const live = $("#ride-live");
  const rp = {
    state: $(".rp-state", panel),
    name: $(".rp-name", panel),
    bar: $(".progress", panel),
    toggle: $(".rp-toggle", panel),
    next: $(".rp-next", panel),
    sound: $(".rp-sound", panel),
    exit: $(".rp-exit", panel),
  };
  // The bubble sits beside the train when there is room; otherwise the panel shows the message.
  const say = (html, ms) => {
    bubble.innerHTML = html;
    bubble.classList.remove("cramped");
    const room = train.getBoundingClientRect().left - 24;
    if (bubble.offsetWidth > room) {
      bubble.classList.add("cramped");
      rp.state.textContent = bubble.textContent;
    }
    bubble.classList.add("show");
    clearTimeout(say.t);
    if (ms)
      say.t = setTimeout(() => {
        bubble.classList.remove("show");
        if (bubble.classList.contains("cramped") && panel.dataset.phase === "dwell") rp.state.textContent = "Now at";
      }, ms);
  };
  const hush = () => bubble.classList.remove("show");
  const later = (fn, ms) => auto.timers.push(setTimeout(fn, ms));
  const clearAll = () => {
    auto.timers.forEach(clearTimeout);
    auto.timers = [];
    cancelAnimationFrame(auto.raf);
    clearTimeout(say.t);
  };
  const progress = (p) => rp.bar.style.setProperty("--p", p);
  const stopTop = (s) => s.getBoundingClientRect().top + scrollY;
  const groupOf = (s) => s.closest(".group");
  function paintSound() {
    rp.sound.textContent = auto.sound ? "Sound on" : "Sound off";
    rp.sound.setAttribute("aria-pressed", String(auto.sound));
  }
  paintSound();

  let ownScroll = false;
  function glide(to, ms, done) {
    cancelAnimationFrame(auto.raf);
    const from = scrollY;
    const max = doc.scrollHeight - innerHeight;
    to = clamp(to, 0, max);
    if (reduce || Math.abs(to - from) < 2 || ms <= 0) {
      ownScroll = true;
      scrollTo(0, to);
      requestAnimationFrame(() => (ownScroll = false));
      if (done) done();
      return;
    }
    const t0 = performance.now();
    const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    (function step(now) {
      const k = clamp((now - t0) / ms, 0, 1);
      ownScroll = true;
      scrollTo(0, from + (to - from) * ease(k));
      if (k < 1) auto.raf = requestAnimationFrame(step);
      else {
        requestAnimationFrame(() => (ownScroll = false));
        if (done) done();
      }
    })(t0);
  }

  function readTime(s) {
    const words = s.textContent.trim().split(/\s+/).length;
    return clamp(1500 + words * 180, 4500, 15000);
  }

  function goTo(i) {
    if (!auto.on || auto.paused) return;
    if (i >= stops.length) return endOfLine();
    const prev = stops[auto.i];
    const s = stops[i];
    auto.i = i;
    auto.busy = true;
    rp.state.textContent = "Next stop";
    rp.name.textContent = s.dataset.name;
    progress(0);
    const changing = prev && groupOf(prev) !== groupOf(s);
    panel.dataset.phase = "travel";
    if (changing) say(`Change for <b>${groupOf(s).dataset.line}</b>`);
    else say(`Next: <b>${s.dataset.name}</b>`);
    live.textContent = `Next stop: ${s.dataset.name}`;
    const to = stopTop(s) - TOP;
    const dist = Math.abs(to - scrollY);
    const ms = clamp(dist * 0.9, 900, 2600);
    later(() => s.classList.add("arriving"), Math.max(0, ms - 700));
    glide(to, ms, () => arrive(s));
  }

  function arrive(s) {
    if (!auto.on || auto.paused) return;
    s.classList.remove("arriving", "departed");
    ride();
    if (auto.sound) chime([659, 784]);
    rp.state.textContent = "Now at";
    rp.name.textContent = s.dataset.name;
    panel.dataset.phase = "dwell";
    say("Doors opening", 1600);
    live.textContent = `Arriving at ${s.dataset.name}. Doors opening.`;
    dwell(s);
  }

  function dwell(s) {
    const total = readTime(s);
    const t0 = performance.now();
    const start = scrollY;
    // A tall stop pans slowly so the whole card can be read.
    const room = innerHeight - TOP - 96;
    const extra = Math.max(0, s.offsetHeight - room);
    auto.busy = false;
    (function step(now) {
      if (!auto.on || auto.paused) return;
      const k = clamp((now - t0) / total, 0, 1);
      progress(k);
      if (extra > 0 && !reduce) {
        const pan = clamp((k - 0.25) / 0.5, 0, 1);
        ownScroll = true;
        scrollTo(0, start + extra * (pan < 0.5 ? 2 * pan * pan : 1 - Math.pow(-2 * pan + 2, 2) / 2));
        requestAnimationFrame(() => (ownScroll = false));
      }
      const left = Math.ceil((1 - k) * total / 1000);
      if (left <= 3 && k < 1) say(`Departing in <b>${left}</b>`);
      if (k < 1) auto.raf = requestAnimationFrame(step);
      else depart(s);
    })(t0);
  }

  function depart(s) {
    if (!auto.on || auto.paused) return;
    say("Doors closing");
    live.textContent = "Doors closing.";
    if (!reduce) s.classList.add("departed");
    later(() => goTo(auto.i + 1), reduce ? 200 : 750);
  }

  function endOfLine() {
    rp.state.textContent = "Auto-ride";
    rp.name.textContent = "End of the line";
    panel.dataset.phase = "end";
    say("End of the line", 3000);
    progress(1);
    live.textContent = "End of the line. Thanks for riding.";
    later(() => exit(), 3200);
  }

  function nearestIndex() {
    const a = anchorY();
    let best = 0;
    stops.forEach((s, i) => {
      if (s.getBoundingClientRect().top + DOT <= a + 120) best = i;
    });
    return best;
  }

  function start() {
    clearAll();
    auto.on = true;
    auto.paused = false;
    doc.classList.add("auto-riding");
    panel.classList.add("show");
    rp.toggle.textContent = "Pause";
    stops.forEach((s) => s.classList.remove("departed"));
    const r = body.getBoundingClientRect();
    const before = r.top > innerHeight * 0.4;
    const i = before ? 0 : nearestIndex();
    auto.i = before ? -1 : i - 1;
    ride();
    goTo(i);
  }
  function pause() {
    if (!auto.on || auto.paused) return;
    auto.paused = true;
    clearAll();
    hush();
    stops.forEach((s) => s.classList.remove("departed", "arriving"));
    rp.toggle.textContent = "Resume";
    rp.state.textContent = "Paused";
    live.textContent = "Auto-ride paused.";
    ride();
  }
  function resume() {
    if (!auto.on) return start();
    auto.paused = false;
    rp.toggle.textContent = "Pause";
    const i = nearestIndex();
    auto.i = i - 1;
    goTo(i);
  }
  function exit() {
    clearAll();
    auto.on = false;
    auto.paused = false;
    hush();
    doc.classList.remove("auto-riding");
    panel.classList.remove("show");
    stops.forEach((s) => s.classList.remove("departed", "arriving"));
    ride();
  }

  $$("[data-autoride]").forEach((b) =>
    b.addEventListener("click", () => {
      if (!audio && auto.sound) chime([523]);
      start();
    }),
  );
  rp.toggle.addEventListener("click", () => (auto.paused ? resume() : pause()));
  rp.next.addEventListener("click", () => {
    if (!auto.on) return;
    if (auto.paused) auto.paused = false, (rp.toggle.textContent = "Pause");
    clearAll();
    stops.forEach((s) => s.classList.remove("arriving"));
    goTo(auto.i + 1);
  });
  rp.sound.addEventListener("click", () => {
    auto.sound = !auto.sound;
    store.set("ma-sound", auto.sound ? "on" : "off");
    paintSound();
    if (auto.sound) chime([784]);
  });
  rp.exit.addEventListener("click", exit);

  // The rider takes over: any manual scroll pauses the ride.
  const takeOver = () => auto.on && !auto.paused && pause();
  addEventListener("wheel", takeOver, { passive: true });
  addEventListener("touchstart", (e) => !panel.contains(e.target) && takeOver(), { passive: true });
  addEventListener("keydown", (e) => {
    if (!auto.on) return;
    if (e.key === "Escape") return exit();
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key) && !panel.contains(e.target)) takeOver();
  });
  addEventListener("scroll", () => {
    if (auto.on && !auto.paused && !ownScroll && !auto.busy) takeOver();
  }, { passive: true });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (a && auto.on) exit();
  });
  document.addEventListener("visibilitychange", () => document.hidden && takeOver());
  addEventListener("ma:modal", takeOver);

  /* ---------- Benchmark metric switch ---------- */
  const notes = {
    f1: "Best observed value per model. The sample sets are half vulnerable, so always answering “vulnerable” already scores 66.7% F1. Switch to MCC for a fairer view.",
    mcc: "Matthews correlation coefficient, from −1 to +1. Always answering “vulnerable” scores 0. Research-specific findings, not general model rankings.",
  };
  $$("[data-metric]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const m = btn.dataset.metric;
      $$("[data-metric]").forEach((x) => x.setAttribute("aria-pressed", String(x === btn)));
      const bars = $(".mini-bars");
      const labels = [];
      $$(".mini-bars > div").forEach((row) => {
        const b = $("b", row);
        const v = m === "mcc" ? parseFloat(b.dataset.mcc) : parseFloat(b.dataset.f1) / 100;
        $("i", row).style.setProperty("--v", v);
        b.textContent = b.dataset[m];
        labels.push(`${$("span", row).textContent} ${b.dataset[m]}`);
      });
      bars.setAttribute("aria-label", `Best observed ${m === "mcc" ? "MCC" : "F1"}: ${labels.join(", ")}`);
      $(".metric-note").textContent = notes[m];
    }),
  );

  /* ---------- Drawing pad ---------- */
  const pad = $(".pad canvas");
  if (pad) {
    const padMsg = $(".pad-msg");
    const ctx = pad.getContext("2d");
    let drawing = false;
    let strokes = 0;
    const pen = () => {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 22;
      ctx.strokeStyle = "#141414";
    };
    pen();
    const pt = (e) => {
      const b = pad.getBoundingClientRect();
      return [((e.clientX - b.left) / b.width) * pad.width, ((e.clientY - b.top) / b.height) * pad.height];
    };
    pad.addEventListener("pointerdown", (e) => {
      drawing = true;
      pad.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(...pt(e));
      ctx.lineTo(...pt(e));
      ctx.stroke();
    });
    pad.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      ctx.lineTo(...pt(e));
      ctx.stroke();
    });
    const lift = () => {
      if (!drawing) return;
      drawing = false;
      strokes++;
      padMsg.textContent =
        strokes === 1
          ? "In the app, a TensorFlow Lite model trained on MNIST reads that digit. This page just admires your handwriting."
          : "Still admiring. The real app also locks you out after too many wrong PINs.";
    };
    pad.addEventListener("pointerup", lift);
    pad.addEventListener("pointercancel", lift);
    $(".pad-clear").addEventListener("click", () => {
      ctx.clearRect(0, 0, pad.width, pad.height);
      pen();
      strokes = 0;
      padMsg.textContent = "Try it: draw a digit.";
    });
  }

  /* ---------- Split-flap departures ---------- */
  const flaps = $$(".board .flap");
  flaps.forEach((el) => {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.setAttribute("role", "text");
    el.innerHTML = text
      .split(" ")
      .map((w) => `<span class="w" aria-hidden="true">${Array.from(w).map((ch) => `<span class="c" data-ch="${ch.replace(/&/g, "&amp;")}">${ch.replace(/&/g, "&amp;")}</span>`).join("")}</span>`)
      .join("");
  });
  function flip() {
    if (reduce) return;
    let n = 0;
    $$(".board .flap .c").forEach((c) => {
      const final = c.dataset.ch;
      let left = 6 + Math.floor(Math.random() * 10);
      const delay = (n++ % 40) * 18 + Math.random() * 120;
      setTimeout(function go() {
        if (left-- <= 0) return (c.textContent = final);
        c.textContent = FLAP[Math.floor(Math.random() * FLAP.length)];
        setTimeout(go, 55);
      }, delay);
    });
  }
  const board = $(".board");
  if (board && "IntersectionObserver" in window) {
    new IntersectionObserver(
      (e, o) => {
        if (e[0].isIntersecting) {
          flip();
          o.disconnect();
        }
      },
      { threshold: 0.3 },
    ).observe(board);
  }

  /* ---------- Rider pass ---------- */
  const pass = $(".pass");
  if (pass) {
    pass.addEventListener("click", () => {
      const flipped = pass.classList.toggle("flipped");
      pass.setAttribute("aria-label", flipped ? "Rider pass, back: certifications and skills. Press to flip to the front." : "Rider pass for Mustafa Akpinar. Press to flip and see certifications and skills.");
    });
  }

  /* ---------- Request stop: a train pulls in and hands over a ticket ---------- */
  const stopBtn = $(".stop-btn");
  if (stopBtn) {
    const light = $(".stop-light");
    const hint = $(".stop-hint");
    const wrapEl = $(".stop-btn-wrap");
    const sec = $(".stop-sec");
    const train = $(".call-train");
    const bubble = $(".call-bubble");
    const fare = $(".fare");
    const askText = hint.textContent;
    const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
    let state = "idle"; // idle, coming, here, leaving
    let presses = 0;
    let bubbleTimer;

    // The door lines up with the middle of the ticket.
    const parkX = () => {
      const w = wrapEl.getBoundingClientRect();
      return w.left - sec.getBoundingClientRect().left + w.width / 2 - train.offsetWidth / 2;
    };
    const at = (x) => `translateX(${x}px)`;
    async function drive(from, to, ms, easing) {
      train.style.transform = at(to);
      if (reduce || !train.animate) return;
      await train.animate([{ transform: at(from) }, { transform: at(to) }], { duration: ms, easing }).finished.catch(() => {});
    }
    function say(text) {
      clearTimeout(bubbleTimer);
      bubble.textContent = text;
      bubbleTimer = setTimeout(() => (bubble.textContent = ""), 3200);
    }

    async function arrive() {
      state = "coming";
      wrapEl.classList.add("called");
      hint.textContent = "Stop requested";
      if (light) {
        light.textContent = "Stop requested";
        light.classList.add("on");
      }
      $(".stop-out").classList.add("lit");
      train.hidden = false;
      // Keep the track in view so the train is not missed.
      const below = sec.getBoundingClientRect().bottom - innerHeight;
      if (below > 0) scrollBy({ top: below, behavior: reduce ? "auto" : "smooth" });
      await drive(-train.offsetWidth - 40, parkX(), 1700, "cubic-bezier(0.16, 0.7, 0.2, 1)");
      train.style.transform = at(parkX());
      train.classList.add("open");
      chime([784, 659]);
      await wait(presses >= 5 ? 1500 : 260);
      const hadFocus = document.activeElement === stopBtn;
      bubble.textContent = "";
      fare.hidden = false;
      fare.classList.remove("in");
      fare.classList.add("out");
      wrapEl.classList.add("boarding");
      state = "here";
      if (hadFocus) $("#fare-title").focus({ preventScroll: true });
    }

    async function depart() {
      if (state !== "here") return;
      state = "leaving";
      const hadFocus = fare.contains(document.activeElement);
      fare.classList.remove("out");
      fare.classList.add("in");
      await wait(220);
      fare.hidden = true;
      wrapEl.classList.remove("boarding");
      hint.textContent = askText;
      if (light) {
        light.classList.remove("on");
        light.textContent = "";
      }
      $(".stop-out").classList.remove("lit");
      if (hadFocus) stopBtn.focus({ preventScroll: true });
      train.classList.remove("open");
      await wait(380);
      await drive(parkX(), sec.offsetWidth + 40, 1300, "cubic-bezier(0.6, 0, 0.9, 0.5)");
      train.hidden = true;
      wrapEl.classList.remove("called");
      state = "idle";
    }

    stopBtn.addEventListener("click", () => {
      stopBtn.classList.remove("pressed");
      void stopBtn.offsetWidth;
      stopBtn.classList.add("pressed");
      setTimeout(() => stopBtn.classList.remove("pressed"), 1900);
      chime();
      presses += 1;
      if (state === "idle") {
        presses = 1;
        arrive();
      } else if (presses === 5) {
        say("I heard you the first time.");
      }
    });
    $(".fare-close").addEventListener("click", depart);
    fare.addEventListener("keydown", (e) => e.key === "Escape" && depart());
    addEventListener("resize", () => {
      if (state === "here") train.style.transform = at(parkX());
    });
  }

  /* ---------- Header: mark the section in view; the underline glides, front edge first ---------- */
  const navLinks = $$(".sign-nav a");
  const ink = $(".nav-ink");
  function moveInk() {
    if (!ink) return;
    const a = navLinks.find((x) => x.classList.contains("on"));
    if (!a || !a.offsetWidth) {
      ink.style.opacity = "0";
      return;
    }
    const n = ink.parentElement.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    const left = r.left - n.left;
    const prev = parseFloat(ink.style.left);
    ink.classList.toggle("to-right", !isNaN(prev) && left > prev);
    ink.classList.toggle("to-left", !isNaN(prev) && left < prev);
    ink.style.left = `${left}px`;
    ink.style.right = `${n.right - r.right}px`;
    ink.style.opacity = "1";
    requestAnimationFrame(() => ink.classList.add("ready"));
  }
  addEventListener("resize", moveInk);
  if (navLinks.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          navLinks.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === `#${e.target.id}`));
          moveInk();
        }),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    ["top", "ride", "stations", "departures", "about", "contact"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }
})();
