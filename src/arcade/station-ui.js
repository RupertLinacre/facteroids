import { defaultYear, years } from "./questions.js";

const yearKey = "factoroids:base-difficulty";
const yearParam = "base-difficulty";

function parseYear(value) {
  const n = Number(/^year([2-8])$/.exec(value)?.[1]);
  return Object.hasOwn(years, n) ? n : undefined;
}

export function selectedYear() {
  const linked = parseYear(new URL(location.href).searchParams.get(yearParam));
  if (linked) return linked;
  try {
    return parseYear(localStorage.getItem(yearKey)) ?? defaultYear;
  } catch {
    return defaultYear;
  }
}

export function bindYearMenu(root, year, onChange) {
  const select = root.querySelector("#base-difficulty");
  const hint = root.querySelector("#year-hint");
  select.value = "year" + year;
  hint.textContent = years[year];
  select.addEventListener("change", () => {
    const next = parseYear(select.value);
    if (!next) return;
    hint.textContent = years[next];
    onChange(next);
    const url = new URL(location.href);
    url.searchParams.set(yearParam, select.value);
    history.replaceState(history.state, "", url);
    try {
      localStorage.setItem(yearKey, select.value);
    } catch {
      /* The URL still carries the selection when storage is unavailable. */
    }
  });
}
const paceOptions = {
  speed: { slow: 0.7, normal: 1, fast: 1.4 },
  "spawn-rate": { low: 0.65, normal: 1, high: 1.5 },
};

export function bindPaceMenu(root) {
  const settings = {};
  const url = new URL(location.href);
  for (const [name, options] of Object.entries(paceOptions)) {
    const select = root.querySelector("#" + name);
    let saved;
    try {
      saved = localStorage.getItem("factoroids:" + name);
    } catch {}
    const linked = url.searchParams.get(name);
    const value = Object.hasOwn(options, linked)
      ? linked
      : Object.hasOwn(options, saved)
        ? saved
        : "normal";
    select.value = value;
    settings[name] = options[value];
    select.addEventListener("change", () => {
      settings[name] = options[select.value];
      const current = new URL(location.href);
      current.searchParams.set(name, select.value);
      history.replaceState(history.state, "", current);
      try {
        localStorage.setItem("factoroids:" + name, select.value);
      } catch {}
    });
  }
  return settings;
}
export function bindAnnouncerMenu(root, onChange) {
  const select = root.querySelector("#announcer");
  const url = new URL(location.href);
  let saved;
  try {
    saved = localStorage.getItem("factoroids:announcer");
  } catch {}
  const linked = url.searchParams.get("announcer");
  const value =
    linked === "on" || linked === "off"
      ? linked
      : saved === "on" || saved === "off"
        ? saved
        : "off";
  select.value = value;
  select.addEventListener("change", () => {
    const enabled = select.value === "on";
    onChange(enabled);
    const current = new URL(location.href);
    if (enabled) current.searchParams.set("announcer", "on");
    else current.searchParams.delete("announcer");
    history.replaceState(history.state, "", current);
    try {
      localStorage.setItem("factoroids:announcer", select.value);
    } catch {}
  });
  return value === "on";
}
const keys = [
  "1",
  "2",
  "3",
  "×",
  "4",
  "5",
  "6",
  "^",
  "7",
  "8",
  "9",
  "⌫",
  "0",
  "Clear",
];
const keyNames = { "×": "Multiply", "^": "Power", "⌫": "Backspace" };

export function stationLayout() {
  const keypad = keys
    .map((key) =>
      key === "Clear"
        ? '<button type="button" class="send clear-answer">Clear</button>'
        : `<button type="button" data-key="${key}" aria-label="${keyNames[key] ?? key}">${key}</button>`,
    )
    .join("");
  return `<main class="station" aria-label="Factoroids">
    <div class="stage">
      <canvas class="flight-layer" aria-label="Factoroids orbital playfield"></canvas>
      <div class="planet-health" role="meter" aria-label="Planet health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><b id="health">100%</b><span aria-hidden="true">Health</span></div>
      <span class="targets sr-only"></span>
      <div class="wave-hud" aria-label="Wave progress">
        <div><strong>Wave <b id="wave">1</b></strong><span id="wave-progress"></span></div>
        <small>Answers <b id="wave-answers">0</b> this wave</small>
        <small><b id="session-answers">0</b> this session</small>
        <small id="team-score" hidden></small>
      </div>
      <div class="wave-banner" role="status" hidden></div>
      <div class="impact-hint" role="status" aria-live="polite" hidden></div>
      <div class="stage-tools">
        <div class="tools-hint" id="tools-hint" aria-hidden="true">
          <span>Settings, instructions and multiplayer</span>
          <svg class="tools-arrow" viewBox="0 0 40 20" width="40" height="20" aria-hidden="true">
            <path d="M3 13.5 C 10 5.5, 21 7.5, 31 10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            <path d="M37.2 11.5 L29.1 4.9 Q30.8 9.6 27.0 13.4 Z" fill="currentColor" stroke="currentColor" stroke-width="0.9" stroke-linejoin="round" />
          </svg>
        </div>
        <div class="tool-buttons">
          <button type="button" class="stage-tool" id="pause" aria-label="Pause and open settings" aria-controls="station-menu" aria-expanded="false" title="Settings">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
          <button type="button" class="stage-tool" id="help" aria-label="How to play" aria-controls="help-menu" title="Instructions">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="7.2" r="1.15" fill="currentColor" stroke="none" />
              <path d="M10.4 11.4 H12 V17.4" />
              <path d="M10 17.4 H14.2" />
            </svg>
          </button>
          <button type="button" class="stage-tool" id="team-link" aria-label="Multiplayer" aria-controls="team-menu" title="Multiplayer">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="9" cy="8.5" r="3" />
              <path d="M3.5 18.5c.3-2.9 2.6-4.7 5.5-4.7s5.2 1.8 5.5 4.7" />
              <circle cx="16.2" cy="9.5" r="2.3" />
              <path d="M15.6 14.3c2.3.3 4.3 1.8 4.7 4.2" />
            </svg>
          </button>
        </div>
      </div>
      <div class="overlay" hidden><section class="station-menu" id="station-menu"><h2></h2><p></p>
        <div class="menu-stats">Score <b id="score">0</b></div>
        <details id="wave-report" hidden><summary>Wave times</summary><ol id="wave-history"></ol></details>
        <div class="year-setting"><label for="base-difficulty">Maths level</label>
          <select id="base-difficulty" aria-describedby="year-hint year-applies">${Object.keys(
            years,
          )
            .map((y) => `<option value="year${y}">Year ${y}</option>`)
            .join("")}</select>
          <small id="year-hint"></small><small id="year-applies">Applies to new asteroids.</small></div>
        <div class="year-setting pace-settings">
          <label for="speed">Asteroid speed</label><select id="speed"><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select>
          <label for="spawn-rate">Spawn rate</label><select id="spawn-rate"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select>
          <label for="announcer">Announcer</label><select id="announcer"><option value="off">Off</option><option value="on">On</option></select>
        </div>
        <button type="button" class="action" id="resume">Resume</button>
        <div class="menu-tools"><button id="restart">Restart</button><button id="sound" aria-pressed="false">Mute</button></div>
      </section></div>
    </div>
    <form class="station-controls">
      <div class="answer-line"><input id="factors" aria-label="Your factors" aria-describedby="answer-feedback" inputmode="none" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Enter factors, e.g. 2 × 5"><button class="send desktop-send clear-answer" type="button">Clear</button></div>
      <p role="status" id="answer-feedback"></p>
      <fieldset class="station-keys" aria-label="Answer keypad">${keypad}</fieldset>
    </form>
    <dialog id="help-menu" aria-labelledby="help-title">
      <h2 id="help-title">How to play</h2>
      <ul class="help-list">
        <li><strong>Split asteroids:</strong> Type factors that multiply to an asteroid's number — e.g. <code>2 × 6</code> or <code>3 × 4</code> for <b>12</b>. Use a space, <code>*</code>, or <code>x</code> to multiply. Missiles fire automatically on a match.</li>
        <li><strong>Chain bigger weapons:</strong> Enter 3+ factors (<code>2 × 2 × 3</code>) or powers (<code>2^2 × 3</code>) for multi-stage sub-missile cascades.</li>
        <li><strong>Reduce to primes:</strong> Prime asteroids burn up safely in the atmosphere. Clear each wave before asteroids hit the planet.</li>
        <li><strong>Controls:</strong> Press <code>Esc</code> or click <b>Clear</b> to reset your input. Use the top-right buttons for settings or team multiplayer.</li>
      </ul>
      <div class="help-actions"><button type="button" id="help-close" class="team-primary">Got it</button></div>
    </dialog>
    <dialog id="team-menu" aria-labelledby="team-title">
      <h2 id="team-title">Play together</h2>
      <p id="team-notice" role="status"></p>
      <section id="team-choice">
        <p>Work together to defend the planet.</p>
        <div class="team-actions"><button id="team-create-choice" class="team-primary">Create a game</button><button id="team-join-choice">Join a game</button></div>
      </section>
      <section id="team-details" hidden>
        <label for="team-name">Your name</label><input id="team-name" maxlength="24" autocomplete="nickname" placeholder="Enter your name">
        <div id="team-code-entry" hidden><label for="team-input">Game code</label><input id="team-input" maxlength="4" placeholder="4-character code" autocomplete="off" autocapitalize="characters"></div>
        <div class="team-actions"><button id="team-connect" class="team-primary">Create game</button><button id="team-previous">Back</button></div>
      </section>
      <section id="team-lobby" hidden>
        <p>Game code <strong id="team-code"></strong></p>
        <p>You are <b id="team-self"></b></p><p id="team-roster"></p>
        <div class="team-actions"><button id="team-start" class="team-primary" hidden>Start team game</button><button id="team-leave">Leave game</button></div>
      </section>
      <button id="team-back" class="team-close">Close</button>
    </dialog>
  </main>`;
}

export function bindKeypad(form, input) {
  const pad = form.querySelector(".station-keys");
  pad.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) event.preventDefault();
  });
  pad.addEventListener("click", (event) => {
    const key = event.target.closest("[data-key]")?.dataset.key;
    if (!key || input.disabled) return;
    const end = input.selectionEnd;
    let start = input.selectionStart;
    const insert = key === "⌫" ? "" : key;
    if (!insert && start === end)
      start = Math.max(0, start - (input.value.slice(start - 3, start) === " × " ? 3 : 1));
    if (input.value.length - (end - start) + insert.length > input.maxLength)
      return;
    input.setRangeText(insert, start, end, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus({ preventScroll: true });
  });
}
