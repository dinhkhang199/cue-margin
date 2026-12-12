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
const el = id => document.getElementById(id);
const video = el("video");
const seek = el("seek");
const pageSize = 8;
let original = [], current = [], results = [], title = "", format = "vtt", header = "WEBVTT", demo = true;
let editTextIndex = -1;
let wordingDrafts = new WeakMap();
let lastExport = null;
let importedSource = "";
const raw = el("raw");
const changedPaste = () => raw.value !== importedSource;
raw.oninput = refreshDraftNotice;
el("find-paste").onclick = () => {
  stop();
  el("paste").open = true;
  raw.focus();
};
el("return-source").onclick = () => {
  if (!changedPaste() || !window.confirm("Discard pasted changes and restore the imported source text?")) return;
  raw.value = importedSource;
  refreshDraftNotice();
  raw.focus();
  status("Restored the source text in the paste box. The active track is unchanged.");
};
let page = 0, selected = 0, originalMode = false, playing = false;
let position = 0, anchor = 0, frame = 0, videoUrl = "", fileRequest = 0;

function node(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}
function status(text, error = false) {
  el("status").textContent = text;
  el("status").classList.toggle("error", error);
}
function duration() {
  if (videoUrl && Number.isFinite(video.duration) && video.duration > 0) return Math.round(video.duration * 1000);
  return current.length ? current[current.length - 1].end : 0;
}
function trackStatus(message) {
  if (duration() < current[current.length-1].end) {
    message += " Some cue times exceed the attached video's duration.";
  }
  status(message);
}
function cueAt(cues, time) {
  let left = 0, right = cues.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (cues[middle].start <= time) left = middle + 1;
    else right = middle;
  }
  return left - 1;
}
function paint() {
  const cues = originalMode ? original : current;
  const i = cueAt(cues, position);
  const active = i >= 0 && position < cues[i].end;
  const line = active ? cues[i].text : "";
  if (el("subtitle").textContent !== line) el("subtitle").textContent = line;
  const step = Math.max(1,i+1);
  el("screen").dataset.step = String(step);
  el("step").textContent = demo && !videoUrl ? "Step " + step + " / " + cues.length : "";
  el("clock").textContent = CueMargin.format(position).replace(/^00:/,"");
  seek.max = String(duration());
  seek.value = String(position);
  seek.setAttribute("aria-valuetext", CueMargin.format(position));
}
function setPlaying(value) {
  playing = value;
  el("play").firstElementChild.textContent = value ? "Ⅱ" : "▶";
  el("play").setAttribute("aria-label",value ? "Pause preview" : "Play preview");
  cancelAnimationFrame(frame);
}
let playbackRequest = 0;
function stop() {
  ++playbackRequest;
  setPlaying(false);
  if (videoUrl) video.pause();
}
function go(time) {
  position = Math.max(0,Math.min(duration(),Math.round(time)));
  anchor = performance.now() - position;
  if (videoUrl && video.readyState >= 1) video.currentTime = position / 1000;
  paint();
}
function tick(now) {
  if (!playing) return;
  position = Math.max(0,Math.min(duration(),Math.round(videoUrl ? video.currentTime * 1000 : now-anchor)));
  paint();
  if (position >= duration()) stop();
  else frame = requestAnimationFrame(tick);
}
el("play").onclick = async () => {
  if (playing) { stop(); return; }
  if (position >= duration()) go(0);
  if (videoUrl && video.readyState < 1) { status("Wait for the video to load.",true); return; }
  const request = ++playbackRequest;
  setPlaying(true);
  if (videoUrl) {
    try { await video.play(); }
    catch {
      if (request === playbackRequest) {
        stop();
        status("This video could not play. Try a browser-supported MP4 or WebM.",true);
      }
      return;
    }
    if (request !== playbackRequest) return;
  }
  anchor = performance.now() - position;
  frame = requestAnimationFrame(tick);
};
seek.oninput = () => go(Number(seek.value));
video.onended = () => { stop(); position=duration(); paint(); };
function detach() {
  stop();
  const old = videoUrl;
  videoUrl = "";
  video.removeAttribute("src"); video.load();
  if (old) URL.revokeObjectURL(old);
  video.hidden = true;
  el("mediaInfo").hidden = true;
  el("screen").classList.remove("has-video");
  go(position);
}
el("detach").onclick = () => { detach(); el("media").focus(); status("Video removed. Caption timing is unchanged."); };
el("media").onchange = event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  detach();
  const url = URL.createObjectURL(file);
  videoUrl = url;
  el("mediaName").textContent = file.name;
  el("mediaInfo").hidden = false;
  video.onloadedmetadata = () => {
    if (videoUrl !== url) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      detach(); status("The video has no usable duration. Choose another file.",true); return;
    }
    video.hidden = false; el("screen").classList.add("has-video"); go(0);
    trackStatus("Video attached for local preview.");
  };
  video.onerror = () => {
    if (videoUrl === url) { detach(); status("This video format could not be opened. Your captions are intact.",true); }
  };
  video.src = url;
};
function previewMode(value) {
  originalMode = value;
  el("sourceMode").setAttribute("aria-pressed",String(value));
  el("editMode").setAttribute("aria-pressed",String(!value));
  paint();
}
el("sourceMode").onclick = () => previewMode(true);
el("editMode").onclick = () => previewMode(false);
function pendingWording() {
  let count = 0, first = 0;
  current.forEach((cue,i)=>{
    if (wordingDrafts.has(cue) && wordingDrafts.get(cue) !== cue.text) {
      if (!count) first = i+1;
      count++;
    }
  });
  if (!count) return "";
  return count === 1 ? "Cue "+first+" has unsaved wording." :
    "There are unsaved changes to "+count+" cues, starting with Cue "+first+".";
}
function hasUnexportedEdits() {
  const matches = track => current.every((cue,i) =>
    cue.end === track[i].end && cue.text === track[i].text);
  return !matches(original) && !(lastExport && matches(lastExport));
}
function warnOnExit(event) {
  event.preventDefault();
  event.returnValue = true;
}
function refreshDraftNotice() {
  const pending = pendingWording();
  const edited = hasUnexportedEdits();
  const note = el("changes");
  const pasted = changedPaste();
  el("find-paste").hidden = el("return-source").hidden = !pasted;
  note.hidden = !(pending || edited || pasted);
  el("draft-message").textContent = [
    pasted && "Pasted changes are outside the active track. Use Load text to import them.",
    pending && pending + " Save wording before exporting.",
    edited && "Export your edits before leaving."
  ].filter(Boolean).join(" ");
  el("find-draft").hidden = !pending;
  if (note.hidden) window.removeEventListener("beforeunload", warnOnExit);
  else window.addEventListener("beforeunload", warnOnExit);
}
el("find-draft").onclick = () => {
  const i = current.findIndex(cue =>
    wordingDrafts.has(cue) && wordingDrafts.get(cue) !== cue.text);
  if (i === -1) return;
  stop();
  el("onlyFast").checked = false;
  editTextIndex = selected = i;
  page = Math.floor(i / pageSize);
  go(current[i].start);
  render("wording-input");
};
function discardWording(action, changingTrack = false, loadPaste = false) {
  const pending = pendingWording();
  const edited = changingTrack && hasUnexportedEdits();
  const replacesPaste = changingTrack && !loadPaste && changedPaste();
  if (!pending && !edited && !replacesPaste) return true;
  const warnings = [pending, replacesPaste && "You have pasted changes waiting to be loaded.", edited ? "Caption changes have not been exported." : ""];
  if (window.confirm(warnings.filter(Boolean).join(" ")+" "+action+" and discard these changes?")) return true;
  status("Kept your current track and edits.");
  return false;
}
function loadTrack(text,name,isDemo = false,loadPaste = false) {
  try {
    const parsed = CueMargin.parseTrack(text);
    if (!discardWording("Load another track", true, loadPaste)) return;
    stop();
    lastExport = null;
    wordingDrafts = new WeakMap();
    original = parsed.cues;
    current = original.map(cue => ({...cue}));
    format = parsed.format; header = parsed.header; title = name; demo = isDemo;
    editTextIndex = -1;
    selected = page = position = 0;
    raw.value = text;
    importedSource = raw.value;
    el("onlyFast").checked = false;
    el("screen").classList.toggle("user-track",!demo);
    el("visualTitle").textContent = demo ? "Paper fold" : "Caption preview";
    if (isDemo && videoUrl) detach();
    previewMode(false);
    go(0);
    render();
    trackStatus("Loaded " + name + ".");
  } catch (error) { status(error.message + " Your current track is intact.",true); }
}
function render(focusId) {
  refreshDraftNotice();
  const target = Number(el("pace").value);
  results = CueMargin.review(current,target,Number(el("gap").value));
  const fastCount = results.filter(r => r.rate > target).length;
  const timingEdits = current.filter((c,i) => c.end !== original[i].end).length;
  const wordingEdits = current.filter((c,i) => c.text !== original[i].text).length;
  const edits = current.filter((c,i) => c.end !== original[i].end || c.text !== original[i].text).length;
  el("track").textContent = title + " · " + format.toUpperCase();
  el("metrics").textContent = current.length + " cues · " + fastCount + " above target · " + edits + (edits===1?" edit":" edits");
  el("reset").disabled = timingEdits === 0;
  el("resetWords").hidden = wordingEdits === 0;
  const indices = current.map((c,i)=>i).filter(i=>!el("onlyFast").checked || results[i].rate>target);
  page = Math.max(0,Math.min(page,Math.ceil(indices.length/pageSize)-1));
  const start = page*pageSize;
  const list = el("rows");
  list.replaceChildren();
  for (const i of indices.slice(start,start+pageSize)) {
    const cue=current[i], r=results[i], fast=r.rate>target;
    const row=node("article","",selected===i?"selected":"");
    row.setAttribute("aria-label","Cue "+(i+1)); row.dataset.index=String(i);
    const jump=node("button",String(i+1).padStart(2,"0"),"cuejump");
    jump.id="jump-"+i; jump.setAttribute("aria-label","Preview cue "+(i+1));
    jump.onclick=()=>{
      stop();selected=i;go(cue.start);
      render(jump.id);
      status(cue.start>=duration() ? "This cue starts beyond the end of the attached video." : "Preview positioned at cue "+(i+1)+".");
    };
    const body=node("div","");
    const text=node("p",cue.text,"caption");text.dir="auto";
    body.append(text,node("div",CueMargin.format(cue.start)+" – "+CueMargin.format(cue.end),"time"));
    const change=node("button","Edit wording","link wording");
    change.id="word-"+i;
    change.setAttribute("aria-label","Edit wording for cue "+(i+1));
    change.onclick=()=>{stop();editTextIndex=i;render();el("wording-input").focus();};
    if (editTextIndex !== i) body.append(change);
    else {
      const form=node("form","","wordform");
      const label=node("label","Wording for cue "+(i+1));
      label.htmlFor="wording-input";
      const input=node("textarea","");input.id=label.htmlFor;input.value=wordingDrafts.get(cue) ?? cue.text;input.rows=2;input.dir="auto";
      input.oninput=()=>{
        const wasDirty = wordingDrafts.has(cue);
        if (input.value === cue.text) wordingDrafts.delete(cue);
        else wordingDrafts.set(cue,input.value);
        if (wasDirty !== wordingDrafts.has(cue)) refreshDraftNotice();
      };
      const save=node("button","Save wording");save.type="submit";
      const cancel=node("button","Cancel");cancel.type="button";
      const msg=node("p","","sub");
      msg.setAttribute("role","alert");
      cancel.onclick=()=>{wordingDrafts.delete(cue);editTextIndex=-1;render(change.id);};
      form.onsubmit=event=>{
        event.preventDefault();
        const candidate=input.value.replace(/\r\n?/g,"\n");
        try {
          const checked=CueMargin.parseTrack(CueMargin.serialize([{...cue,text:candidate}],format)).cues;
          if (checked.length!==1 || checked[0].text!==candidate || !candidate.trim()) throw Error();
        } catch {
          msg.textContent="Use nonempty plain text. Remove blank lines, tags or encoded entities.";
          input.focus();return;
        }
        wordingDrafts.delete(cue);
        cue.text=candidate;selected=i;editTextIndex=-1;previewMode(false);go(cue.start);
        render(change.id);status("Saved wording for cue "+(i+1)+". Original keeps the imported wording.");
      };
      form.append(label,input,save,cancel,msg);body.append(form);
    }
    const reading=node("div","","reading");
    reading.append(node("div",fast?"Above target":"Within target",fast?"flag":"ok"),node("div",r.rate.toFixed(1)+" chars/s","sub"));
    const meter=node("div","",fast?"meter fast":"meter");
    meter.setAttribute("aria-hidden","true");
    const bar=node("i","");bar.style.width=Math.min(100,50*r.rate/target)+"%";meter.append(bar);reading.append(meter);
    const action=node("div","","adjust");
    if (r.proposed>cue.end) {
      const fix=node("button","Extend "+((r.proposed-cue.end)/1000).toFixed(3)+" s","fix");
      fix.setAttribute("aria-label",fix.textContent+" for cue "+(i+1));
      fix.onclick=()=>{
        const old=cue.end;
        stop();selected=i;cue.end=r.proposed;previewMode(false);go(Math.min(old,cue.end-1));
        render("jump-"+i);status("Cue "+(i+1)+" extended. Switch between Original and Edited to compare at this time.");
      }; action.append(fix);
    } else if (fast && cue.end === original[i].end) action.append(node("p",i===current.length-1?"Last cue · review wording":"No spare time","sub"));
    if (cue.end !== original[i].end) {
      const undo=node("button","Undo cue","link");
      undo.setAttribute("aria-label","Undo edit to cue "+(i+1));
      undo.onclick=()=>{cue.end=original[i].end;render("jump-"+i);paint();status("Cue "+(i+1)+" restored.");};
      action.append(undo);
    }
    row.append(jump,body,reading,action);list.append(row);
  }
  if (!indices.length) list.append(node("p","No cues above the selected pace.","empty"));
  el("pages").hidden=indices.length<=pageSize;
  el("range").textContent=(start+1)+"–"+Math.min(start+pageSize,indices.length)+" of "+indices.length;
  el("prev").disabled=page===0;el("next").disabled=start+pageSize>=indices.length;
  if (focusId) (el(focusId) || list.querySelector("button") || el("onlyFast")).focus();
}
el("load").onclick=()=>{++fileRequest;loadTrack(raw.value,"Pasted track",false,true);};
el("example").onclick=()=>{++fileRequest;loadTrack(example,"Paper fold",true);};
el("file").onchange=async event=>{
  const file=event.target.files[0];event.target.value="";
  if (!file) return;
  const request=++fileRequest;
  try {
    const bytes = await file.arrayBuffer();
    if (request !== fileRequest) return;
    const source = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    loadTrack(source, file.name);
  } catch {
    if (request === fileRequest) status("Could not read this file as UTF-8. Your current track is intact.", true);
  }
};
for (const id of ["pace","gap","onlyFast"]) el(id).onchange=()=>{page=0;render();};
el("prev").onclick=()=>{page--;render();el("rows").focus();};
el("next").onclick=()=>{page++;render();el("rows").focus();};
el("reset").onclick=()=>{
  current.forEach((cue,i)=>{cue.end=original[i].end;});render();paint();status("Original timings restored.");el("save").focus();
};
el("resetWords").onclick=()=>{
  if (!discardWording("Restore all original wording")) return;
  wordingDrafts=new WeakMap();
  current.forEach((cue,i)=>{cue.text=original[i].text;});editTextIndex=-1;
  render();paint();status("Original wording restored.");el("save").focus();
};
el("save").onclick=()=>{
  const url=URL.createObjectURL(new Blob([CueMargin.serialize(current,format,header)],{type:format==="srt"?"application/x-subrip":"text/vtt;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="reviewed-captions."+format;a.click();
  lastExport = current.map(({end,text})=>({end,text}));
  refreshDraftNotice();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  const pending = pendingWording();
  let message = "Download requested for "+a.download+". Check the downloaded file.";
  if (pending) message += " "+pending+" Use Save wording and export again to include those changes.";
  if (changedPaste()) message += " Unloaded pasted changes are excluded.";
  trackStatus(message);
};
loadTrack(example,"Paper fold",true);
