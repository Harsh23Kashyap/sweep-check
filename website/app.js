import { extent } from "./engine.mjs";
const $ = (id) => document.getElementById(id),
  fmt = (n) =>
    n === 0
      ? "0"
      : Math.abs(n) < 0.001 || Math.abs(n) >= 1e4
        ? n.toExponential(3)
        : n.toFixed(6);
const expectedStudy =
    "4e0a2bd52ca0efe70775f9f7ef1211553349bd59dcb4d13fa7e1fefa3cb18a97",
  notes = new Map(),
  undoNotes = new Map();
let ready = false,
  epoch = 0,
  wanted = 0;
let data,
  row,
  arm = "adaptive-warm",
  tick = 0,
  timer = null;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function stop() {
  $("checkpoint-detail").setAttribute("aria-live", "polite");
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Play checkpoints";
}
function motionState() {
  stop();
  $("play").disabled =
    !ready || motion.matches || !row || row.arms[arm].history.length < 2;
  $("play").title = motion.matches
    ? "Reduced motion is enabled. Use Previous or Next."
    : "";
}
motion.addEventListener("change", motionState);
motionState();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) stop();
}).observe($("residual-chart"));
$("open").onclick = () => {
  $("desk").hidden = false;
  $("desk-title").focus();
  if (!data) load();
};
$("close").onclick = () => {
  stop();
  $("desk").hidden = true;
  $("open").focus();
};
function enabled(value) {
  ready = value;
  for (const id of [
    "case",
    "arm",
    "checkpoint",
    "previous",
    "next",
    "play",
    "cell",
    "note",
    "save",
    "clear",
    "undo",
    "export",
  ])
    $(id).disabled = !value;
}
function noteKey() {
  return `sweep-check:${row.case.id}`;
}
function restoreNote() {
  const key = noteKey();
  if (!notes.has(key)) {
    let text = "";
    try {
      text = localStorage.getItem(key) || "";
    } catch {}
    notes.set(key, text);
  }
  $("note").value = notes.get(key);
  $("undo").hidden = !undoNotes.has(key);
}
function syncURL() {
  if (!ready || !row) return;
  history.replaceState(
    null,
    "",
    location.pathname +
      "?" +
      new URLSearchParams({
        case: String(wanted + 1),
        method: arm,
        checkpoint: String(tick),
        cell: $("cell").value,
      }),
  );
}
async function load() {
  const token = ++epoch,
    retained = row
      ? { wanted, arm, tick, cell: Number($("cell").value) }
      : null;
  stop();
  enabled(false);
  $("loaded").hidden = true;
  $("retry").hidden = true;
  $("status").textContent = "Loading saved pressure evidence…";
  try {
    const response = await fetch("study.json", { cache: "no-store" });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const bytes = await response.arrayBuffer(),
      digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("");
    if (digest !== expectedStudy) throw Error("Saved evidence changed");
    const incoming = JSON.parse(new TextDecoder().decode(bytes));
    if (
      incoming.records.length !== 192 ||
      incoming.records.some((r) => Object.keys(r.arms).length !== 5)
    )
      throw Error("Unexpected study structure");
    if (token !== epoch) return;
    data = incoming;
    $("case").replaceChildren(
      ...data.records.map(
        (r, i) =>
          new Option(
            `${r.case.id} · N=${r.case.n} · κ=${r.case.kappa} · C=${r.case.density_contrast_parameter} · ${r.case.velocity} · phase ${r.case.phase_pi_over_4}π/4`,
            i,
          ),
      ),
    );
    const params = new URLSearchParams(location.search),
      integer = (key, low, high, fallback) => {
        const v = Number(params.get(key));
        return params.has(key) && Number.isInteger(v) && v >= low && v <= high
          ? v
          : fallback;
      };
    wanted = retained?.wanted ?? integer("case", 1, 192, 1) - 1;
    $("case").value = wanted;
    const method = retained?.arm ?? params.get("method");
    if ([...$("arm").options].some((o) => o.value === method))
      $("arm").value = method;
    $("loaded").hidden = false;
    enabled(true);
    $("status").textContent =
      "192 saved snapshots · 960 method records · verified saved evidence";
    select({
      tick: retained?.tick ?? integer("checkpoint", 0, 100, 0),
      cell: retained?.cell ?? integer("cell", 0, 127, 0),
    });
    $("desk-title").focus({ preventScroll: true });
  } catch (e) {
    if (token !== epoch) return;
    $("status").textContent =
      `Could not load or verify evidence (${e.message}).`;
    $("retry").hidden = false;
  }
}
$("retry").onclick = load;
function select(restore = null) {
  if (!ready || !data) return;
  stop();
  const same = row === data.records[Number($("case").value)],
    previousCell = Number($("cell").value),
    previousTick = tick;
  wanted = Number($("case").value);
  row = data.records[Number($("case").value)];
  arm = $("arm").value;
  tick = restore?.tick ?? (same ? previousTick : 0);
  $("feedback").textContent = "";
  const c = row.case,
    a = row.arms[arm];
  $("case-description").textContent =
    `${c.n} cells; α/h²=${c.kappa}; ${c.velocity}; sampled density ratio ${fmt(row.sampled_density_ratio)}. Warm start: prescribed quarter-cell shift, not an evolved time step.`;
  $("metrics").replaceChildren();
  for (const [label, value] of [
    ["Observed pressure error", fmt(a.pressure_error_inf)],
    ["Residual pressure bound", fmt(a.pressure_error_bound)],
    ["Bound ≤ 10⁻⁶?", a.tolerance_met ? "Yes" : "No"],
  ]) {
    const d = document.createElement("div"),
      s = document.createElement("strong");
    s.textContent = value;
    d.append(s, document.createTextNode(label));
    $("metrics").append(d);
  }
  $("cost").textContent =
    arm === "direct"
      ? "Direct cyclic tridiagonal reference. GS sweep counts do not describe this method."
      : `${a.sweeps} sweeps · ${a.coordinate_updates.toLocaleString()} coordinate updates · ${a.residual_evaluations.toLocaleString()} residual evaluations${a.censored ? " · Cap reached; not converged" : ""}. Residual checking adds work.`;
  $("decision").textContent = a.tolerance_met
    ? "This saved discrete pressure solve meets the registered bound. That does not certify a fluid simulation."
    : "This saved solve does not meet the registered pressure bound. Inspect its residual or compare with the direct reference.";
  restoreNote();
  $("cell").max = c.n - 1;
  $("cell").value = Math.min(
    c.n - 1,
    restore?.cell ?? (same ? previousCell : 0),
  );
  drawPressure();
  drawFields();
  $("checkpoint").max = Math.max(0, a.history.length - 1);
  tick = Math.min(Math.max(0, a.history.length - 1), tick);
  $("checkpoint").value = tick;
  $("checkpoint").disabled = !a.history.length;
  drawHistory();
  cell();
  syncURL();
}
$("case").onchange = () => select();
$("arm").onchange = () => select();
function svg(tag, attrs, text) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}
function lineChart(id, series, width, height, caption) {
  const chart = $(id);
  width = Math.max(540, chart.parentElement.clientWidth);
  chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  chart.style.width = width + "px";
  chart.replaceChildren();
  const [lo, hi] = extent(series.flatMap((s) => s.values)),
    pad = 90;
  const X = (i) =>
      pad + (i * (width - 2 * pad)) / (series[0].values.length - 1),
    Y = (y) => height - pad - ((y - lo) * (height - 2 * pad)) / (hi - lo);
  chart.append(
    svg("path", {
      d: `M${pad} ${pad}V${height - pad}H${width - pad}`,
      fill: "none",
      stroke: "#75919a",
    }),
  );
  for (const s of series)
    chart.append(
      svg("polyline", {
        points: s.values.map((v, i) => `${X(i)},${Y(v)}`).join(" "),
        fill: "none",
        stroke: s.color,
        "stroke-width": 2.5,
        "stroke-dasharray": s.dash || "",
      }),
    );
  for (const [x, y, text] of [
    [8, pad + 5, fmt(hi)],
    [8, height - pad, fmt(lo)],
    [pad, height - 12, "First cell"],
    [width - pad - 40, height - 12, "Last cell"],
  ])
    chart.append(svg("text", { x, y, fill: "#20343d", "font-size": 14 }, text));
  if (caption) chart.append(svg("title", {}, caption));
}
function drawPressure() {
  const a = row.arms[arm];
  lineChart(
    "pressure-chart",
    [
      { values: row.reference, color: "#0e575b" },
      { values: a.pressure, color: "#a43523", dash: "6 4" },
    ],
    900,
    310,
  );
  $("pressure-caption").textContent =
    `Selected maximum pressure error ${fmt(a.pressure_error_inf)}; gradient error ${fmt(a.gradient_error_inf)}. Same nondimensional pressure scale. Dashed red is the selected method.`;
}
function drawFields() {
  const r = extent(row.rho),
    u = extent(row.velocity);
  lineChart(
    "fields-chart",
    [
      {
        values: row.rho.map((v) => (v - r[0]) / (r[1] - r[0])),
        color: "#0e575b",
      },
      {
        values: row.velocity.map((v) => (v - u[0]) / (u[1] - u[0])),
        color: "#a43523",
        dash: "5 3",
      },
    ],
    500,
    280,
  );
  $("field-caption").textContent =
    `Teal density: ${fmt(Math.min(...row.rho))} to ${fmt(Math.max(...row.rho))}. Dashed red velocity: ${fmt(Math.min(...row.velocity))} to ${fmt(Math.max(...row.velocity))}. Each field uses its own normalized scale; amplitudes cannot be compared across the lines.`;
}
function drawHistory() {
  if (!ready || !row) return;
  const h = row.arms[arm].history,
    chart = $("residual-chart");
  chart.replaceChildren();
  const width = Math.max(540, chart.parentElement.clientWidth);
  chart.setAttribute("viewBox", `0 0 ${width} 290`);
  chart.style.width = width + "px";
  $("history-rows").replaceChildren(
    ...h.map((v) => {
      const tr = document.createElement("tr");
      for (const value of [v.sweep, v.pressure_error_bound, v.residual_inf]) {
        const td = document.createElement("td");
        td.textContent = String(value);
        tr.append(td);
      }
      return tr;
    }),
  );
  $("previous").disabled = !h.length || tick === 0;
  $("next").disabled = !h.length || tick === h.length - 1;
  $("play").disabled = motion.matches || h.length < 2;
  if (!h.length) {
    $("checkpoint-detail").textContent =
      "Direct reference: no GS iteration history.";
    return;
  }
  const logs = h.map((v) =>
      Math.log10(Math.max(v.pressure_error_bound, 1e-16)),
    ),
    [low, high] = extent([...logs, -6]);
  const X = (v) => 90 + (v.sweep / Math.max(1, h.at(-1).sweep)) * (width - 120),
    Y = (v) => 240 - ((v - low) / (high - low)) * 205;
  chart.append(
    svg("path", {
      d: `M90 30V240H${width - 30}`,
      fill: "none",
      stroke: "#75919a",
    }),
  );
  chart.append(
    svg("line", {
      x1: 90,
      x2: width - 30,
      y1: Y(-6),
      y2: Y(-6),
      stroke: "#a43523",
      "stroke-dasharray": "5 4",
    }),
  );
  chart.append(
    svg("polyline", {
      points: h.map((v, i) => `${X(v)},${Y(logs[i])}`).join(" "),
      fill: "none",
      stroke: "#0e575b",
      "stroke-width": 2,
    }),
  );
  h.forEach((v, i) =>
    chart.append(
      svg("circle", {
        cx: X(v),
        cy: Y(logs[i]),
        r: i === tick ? 7 : 3,
        fill: i === tick ? "#a43523" : "#0e575b",
      }),
    ),
  );
  for (const [x, y, text] of [
    [3, 35, `10^${high.toFixed(1)}`],
    [3, 240, `10^${low.toFixed(1)}`],
    [90, 270, "Sweep 0"],
    [width - 90, 270, String(h.at(-1).sweep)],
  ])
    chart.append(svg("text", { x, y, fill: "#20343d", "font-size": 14 }, text));
  const point = h[tick];
  $("checkpoint").value = tick;
  $("checkpoint-detail").textContent =
    `Checkpoint ${tick + 1}/${h.length}: sweep ${point.sweep}; pressure bound ${fmt(point.pressure_error_bound)}; residual ${fmt(point.residual_inf)}. Threshold 1e−6.`;
}
$("checkpoint").oninput = () => {
  stop();
  tick = Number($("checkpoint").value);
  drawHistory();
  syncURL();
};
$("previous").onclick = () => {
  if (!ready || !row || tick <= 0) return;
  stop();
  tick--;
  drawHistory();
  syncURL();
};
$("next").onclick = () => {
  if (!ready || !row || tick >= row.arms[arm].history.length - 1) return;
  stop();
  tick++;
  drawHistory();
  syncURL();
};
$("play").onclick = () => {
  if (!ready || !row || motion.matches || row.arms[arm].history.length < 2)
    return;
  if (timer) {
    stop();
    return;
  }
  tick = 0;
  drawHistory();
  $("play").textContent = "Stop checkpoints";
  $("checkpoint-detail").setAttribute("aria-live", "off");
  timer = setInterval(() => {
    if (tick >= row.arms[arm].history.length - 1) {
      stop();
      return;
    }
    tick++;
    drawHistory();
    syncURL();
  }, 400);
};
function cell() {
  if (!ready || !row) return;
  const i = Number($("cell").value),
    a = row.arms[arm];
  $("cell-detail").textContent =
    `Cell ${i} at x=${((i + 0.5) / row.case.n).toFixed(6)}: ρ=${fmt(row.rho[i])}; u=${fmt(row.velocity[i])}; selected Σ=${fmt(a.pressure[i])}; direct Σ=${fmt(row.reference[i])}; RHS=${fmt(row.rhs[i])}.`;
}
$("cell").oninput = () => {
  if (!ready) return;
  stop();
  cell();
  syncURL();
};
$("note").onfocus = stop;
$("note").oninput = () => {
  if (ready && row) {
    notes.set(noteKey(), $("note").value);
    $("feedback").textContent =
      "Note kept in this tab. Save or export it to retain a copy.";
  }
};
$("save").onclick = () => {
  if (!ready || !row) return;
  notes.set(noteKey(), $("note").value);
  try {
    localStorage.setItem(noteKey(), $("note").value);
    $("feedback").textContent = "Note saved on this device.";
  } catch {
    $("feedback").textContent =
      "Storage unavailable; this tab keeps your note. Export the review to retain a copy.";
  }
};
$("clear").onclick = () => {
  if (!ready || !row) return;
  undoNotes.set(noteKey(), $("note").value);
  notes.set(noteKey(), "");
  $("note").value = "";
  try {
    localStorage.removeItem(noteKey());
  } catch {}
  $("undo").hidden = false;
  $("feedback").textContent =
    "Note cleared. Undo is available for this snapshot.";
};
$("undo").onclick = () => {
  if (!ready || !row || !undoNotes.has(noteKey())) return;
  $("note").value = undoNotes.get(noteKey());
  notes.set(noteKey(), $("note").value);
  undoNotes.delete(noteKey());
  try {
    localStorage.setItem(noteKey(), $("note").value);
  } catch {}
  $("undo").hidden = true;
  $("feedback").textContent = "Cleared note restored.";
};
$("export").onclick = () => {
  if (!ready || !row) return;
  const content = {
    study: "Sweep Check",
    saved_snapshot: row,
    selected_method: arm,
    selected_cell: Number($("cell").value),
    selected_checkpoint: tick,
    private_note: $("note").value,
    scope:
      "Authored discrete inner pressure solve; not an evolved fluid simulation or interval certificate.",
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `sweep-check-${row.case.id}-${arm}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("feedback").textContent = "Pressure review download requested.";
};

new ResizeObserver(() => {
  if (ready && row) {
    drawPressure();
    drawFields();
    drawHistory();
  }
}).observe($("desk"));
enabled(false);
if (new URLSearchParams(location.search).has("case")) {
  $("desk").hidden = false;
  load();
}
