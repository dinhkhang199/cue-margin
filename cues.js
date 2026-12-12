const CueMargin = (() => {
  const vttTime = "(?:\\d{2,}:)?[0-5]\\d:[0-5]\\d\\.\\d{3}";
  const srtTime = "\\d{2,}:[0-5]\\d:[0-5]\\d,\\d{3}";
  const timingLine = pattern => new RegExp("^(" + pattern + ")[ \\t]+-->[ \\t]+(" + pattern + ")[ \\t]*$");
  const timing = {vtt: timingLine(vttTime), srt: timingLine(srtTime)};
  const segmenter = new Intl.Segmenter(undefined, {granularity: "grapheme"});

  // Directional marks affect display order but add no readable characters.
  function readingText(text) {
    return text.replace(/\p{Bidi_Control}/gu, "").trim();
  }

  function milliseconds(text) {
    const parts = text.split(/[:.,]/).map(Number);
    const fraction = parts.pop();
    return parts.reduce((sum, part) => sum * 60 + part, 0) * 1000 + fraction;
  }
  function format(ms) {
    const pad = (n, digits) => String(n).padStart(digits, "0");
    return pad(Math.floor(ms / 3600000), 2) + ":" + pad(Math.floor(ms / 60000) % 60, 2) + ":" +
      pad(Math.floor(ms / 1000) % 60, 2) + "." + pad(ms % 1000, 3);
  }
  function parseTrack(input) {
    const lines = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
    while (lines.length && /^[ \t]*$/.test(lines[lines.length - 1])) lines.pop();
    const blocks = lines.join("\n").split(/\n(?:[ \t]*\n)+/);
    const firstBlock = blocks[0].replace(/^WEBVTT[ \t]+$/, "WEBVTT");
    const type = /^WEBVTT(?:[ \t][^\r\n\0]*)?$/u.test(firstBlock) && !firstBlock.includes("-->") ? "vtt" : "srt";
    if (type === "vtt") blocks.shift();
    else if (!/^\d+\n/.test(blocks[0])) throw Error("Use a WEBVTT header or numbered SubRip cues with comma timestamps.");
    if (!blocks.length) throw Error("Add at least one caption.");
    let previousEnd = 0;
    const cues = blocks.map((block, index) => {
      const lines = block.split("\n");
      const first = lines.shift();
      const id = first.includes("-->") ? "" : first;
      const fail = msg => {throw Error("Block " + (index + 1) + ": " + msg);};
      if (type === "srt" && !/^\d+$/.test(id)) fail("add a numeric SubRip cue identifier.");
      const match = timing[type].exec(id ? lines.shift() || "" : first);
      if (!match || (id && /^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(id))) {
        fail("use plain cue timings without positioning or metadata.");
      }
      const start = milliseconds(match[1]), end = milliseconds(match[2]);
      if (![start, end].every(Number.isSafeInteger) || end <= start || start < previousEnd) {
        fail("check that times increase and cues do not overlap.");
      }
      previousEnd = end;
      const text = lines.join("\n");
      if (!readingText(text) || /<|-->|&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(text)) {
        fail("use plain caption text without tags or encoded entities.");
      }
      return {id, start, end, text};
    });
    return {format: type, header: type === "vtt" ? firstBlock : "", cues};
  }
  function parse(input) { return parseTrack(input).cues; }
  function review(cues, target, gap) {
    if (!Number.isFinite(target) || target <= 0 || !Number.isSafeInteger(gap) || gap < 0) {
      throw Error("Choose a positive reading pace and a nonnegative gap.");
    }
    return cues.map((cue, i) => {
      const length = Array.from(segmenter.segment(readingText(cue.text).replace(/\n/g, " "))).length;
      const desired = cue.start + Math.ceil(length * 1000 / target);
      const next = cues[i+1];
      const proposed = next ? Math.max(cue.end, Math.min(desired, next.start - gap)) : cue.end;
      return {length, rate: length * 1000 / (cue.end - cue.start), desired, proposed};
    });
  }
  function serialize(cues, type = "vtt", header = "WEBVTT") {
    if (type !== "vtt" && type !== "srt") throw Error("Unknown caption format.");
    const stamp = ms => type === "vtt" ? format(ms) : format(ms).replace(".", ",");
    const body = cues.map((c,i) => {
      const id = type === "srt" ? (/^\d+$/.test(c.id) ? c.id : String(i+1)) : c.id;
      return (id ? id + "\n" : "") + stamp(c.start) + " --> " + stamp(c.end) + "\n" + c.text;
    }).join("\n\n");
    return (type === "vtt" ? header + "\n\n" : "") + body + "\n";
  }
  return {parse, parseTrack, format, review, serialize};
})();
if (typeof module !== "undefined") module.exports = CueMargin;
