const example = `WEBVTT

intro
00:00:00.000 --> 00:00:01.300
Place the paper flat on the cutting mat.

fold
00:00:03.500 --> 00:00:05.500
Fold it in half.

crease
00:00:05.800 --> 00:00:07.000
Press the crease with the side of your thumb.

turn
00:00:07.650 --> 00:00:09.500
Turn the sheet over.
`;
const byId = id => document.getElementById(id);
let original = [], current = [], title = "";
function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
function status(message) { byId("status").textContent = message; }
function loadTrack(source, name) {
  try {
    const parsed = CueMargin.parse(source);
    original = parsed;
    current = parsed.map(c => ({...c}));
    title = name;
    byId("raw").value = source;
    render();
    status("Loaded " + title + ".");
  } catch (error) {
    status(error.message + " The current review is still available.");
  }
}
function render(focusIndex) {
  const target = Number(byId("pace").value);
  const results = CueMargin.review(current, target, Number(byId("gap").value));
  const edited = current.filter((c,i) => c.end !== original[i].end).length;
  byId("metrics").textContent = results.filter(r => r.rate > target).length + " above target · " +
    edited + (edited === 1 ? " timing edit" : " timing edits");
  byId("track").textContent = title + " · " + current.length + " cues";
  byId("reset").disabled = edited === 0;
  const list = byId("rows");
  list.replaceChildren();
  current.forEach((cue,i) => {
    const r = results[i], fast = r.rate > target;
    const row = document.createElement("article");
    const heading = node("h3", "Cue " + (i + 1));
    heading.tabIndex = -1;
    const meta = node("div", "");
    meta.append(heading, node("div", CueMargin.format(cue.start), "time"));
    const copy = node("div", "");
    copy.append(node("p", cue.text, "caption"));
    copy.append(node("p", "End " + CueMargin.format(cue.end) + " · " + r.rate.toFixed(1) + " chars/s", "sub"));
    const action = node("div", "");
    action.append(node("p", fast ? "Above target" : "Within target", fast ? "flag" : "ok"));
    if (r.proposed > cue.end) {
      const button = node("button", "Extend " + ((r.proposed - cue.end)/1000).toFixed(3) + " s", "fix");
      button.setAttribute("aria-label", button.textContent + " for cue " + (i + 1));
      button.onclick = () => {
        cue.end = r.proposed;
        render(i);
        status("Cue " + (i + 1) + " now ends at " + CueMargin.format(cue.end) + ".");
      };
      action.append(button);
    } else if (fast) {
      action.append(node("p", i === current.length - 1 ? "Last cue. Check the media end." : "No spare time. Review the wording.", "sub"));
    }
    row.append(meta,copy,action);
    list.append(row);
    if (i === focusIndex) heading.focus();
  });
}
byId("example").onclick = () => loadTrack(example, "Paper fold example");
byId("load").onclick = () => loadTrack(byId("raw").value, "Pasted track");
byId("file").onchange = async event => {
  const input = event.target, file = input.files[0];
  if (!file) return;
  try { loadTrack(await file.text(), file.name); }
  catch { status("Could not read this file."); }
  input.value = "";
};
for (const id of ["pace", "gap"]) byId(id).onchange = () => render();
byId("reset").onclick = () => {
  current = original.map(c => ({...c}));
  render(); status("Original cue times restored."); byId("save").focus();
};
byId("save").onclick = () => {
  const url = URL.createObjectURL(new Blob([CueMargin.serialize(current)], {type:"text/vtt;charset=utf-8"}));
  const a = document.createElement("a"); a.href = url;
  a.download = "reviewed-captions.vtt"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status("Prepared reviewed-captions.vtt for download.");
};
loadTrack(example, "Paper fold example");
