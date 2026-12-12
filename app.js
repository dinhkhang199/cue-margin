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
    status(duration() < current[current.length-1].end ? "Video attached. Some cue times exceed its duration." : "Video attached for local preview.");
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
function loadTrack(text,name,isDemo = false) {
  try {
    const parsed = CueMargin.parseTrack(text);
    stop();
    original = parsed.cues;
    current = original.map(cue => ({...cue}));
    format = parsed.format; header = parsed.header; title = name; demo = isDemo;
    editTextIndex = -1;
    selected = page = position = 0;
    el("raw").value = text;
    el("onlyFast").checked = false;
    el("screen").classList.toggle("user-track",!demo);
    el("visualTitle").textContent = demo ? "Paper fold" : "Caption preview";
    if (isDemo && videoUrl) detach();
    previewMode(false);
    go(0);
    render();
    status("Loaded " + name + ".");
  } catch (error) { status(error.message + " Your current track is intact.",true); }
}
function render(focusId) {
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
      input.oninput=()=>wordingDrafts.set(cue,input.value);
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
el("load").onclick=()=>{++fileRequest;loadTrack(el("raw").value,"Pasted track");};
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
  wordingDrafts=new WeakMap();
  current.forEach((cue,i)=>{cue.text=original[i].text;});editTextIndex=-1;
  render();paint();status("Original wording restored.");el("save").focus();
};
el("save").onclick=()=>{
  const url=URL.createObjectURL(new Blob([CueMargin.serialize(current,format,header)],{type:format==="srt"?"application/x-subrip":"text/vtt;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="reviewed-captions."+format;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);status("Exported "+a.download+".");
};
loadTrack(example,"Paper fold",true);
