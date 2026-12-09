const CueMargin = (() => {
  const timestamp = "(?:\\d{2,}:)?[0-5]\\d:[0-5]\\d\\.\\d{3}";
  const timing = new RegExp("^(" + timestamp + ")[ \\t]+-->[ \\t]+(" + timestamp + ")$");
  const segmenter = new Intl.Segmenter(undefined, {granularity: "grapheme"});

  function milliseconds(text) {
    const parts = text.split(/[:.]/).map(Number);
    const fraction = parts.pop();
    return parts.reduce((sum, part) => sum * 60 + part, 0) * 1000 + fraction;
  }

  function format(ms) {
    const pad = (n, digits) => String(n).padStart(digits, "0");
    return pad(Math.floor(ms / 3600000), 2) + ":" + pad(Math.floor(ms / 60000) % 60, 2) + ":" +
      pad(Math.floor(ms / 1000) % 60, 2) + "." + pad(ms % 1000, 3);
  }

  function parse(input) {
    const blocks = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimEnd().split(/\n[ \t]*\n+/);
    if (blocks.shift() !== "WEBVTT") throw Error("Start with WEBVTT followed by a blank line.");
    if (!blocks.length) throw Error("Add at least one caption.");
    let previousEnd = 0;
    return blocks.map((block, index) => {
      const lines = block.split("\n");
      const first = lines.shift();
      const id = first.includes("-->") ? "" : first;
      const match = timing.exec(id ? lines.shift() || "" : first);
      const fail = (msg) => {throw Error("Block " + (index + 1) + ": " + msg);};
      if (!match || (id && /^(NOTE(?:\s|$)|STYLE$|REGION$)/.test(id))) {
        fail("use a plain cue with optional identifier and no positioning or metadata.");
      }
      const start = milliseconds(match[1]), end = milliseconds(match[2]);
      if (![start, end].every(Number.isSafeInteger) || end <= start || start < previousEnd) {
        fail("check that times increase and cues do not overlap.");
      }
      previousEnd = end;
      const text = lines.join("\n");
      if (!text.trim() || /[<>]|&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(text)) {
        fail("use plain caption text without tags or encoded entities.");
      }
      return {id, start, end, text};
    });
  }

  function review(cues, target, gap) {
    if (!Number.isFinite(target) || target <= 0 || !Number.isSafeInteger(gap) || gap < 0) {
      throw Error("Choose a positive reading pace and a nonnegative gap.");
    }
    return cues.map((cue, i) => {
      const length = Array.from(segmenter.segment(cue.text.trim().replace(/\s+/gu, " "))).length;
      const desired = cue.start + Math.ceil(length * 1000 / target);
      const next = cues[i+1];
      const proposed = next ? Math.max(cue.end, Math.min(desired, next.start - gap)) : cue.end;
      return {length, rate: length * 1000 / (cue.end - cue.start), desired, proposed};
    });
  }

  function serialize(cues) {
    return "WEBVTT\n\n" + cues.map(c => (c.id ? c.id + "\n" : "") +
      format(c.start) + " --> " + format(c.end) + "\n" + c.text).join("\n\n") + "\n";
  }

  return {parse, format, review, serialize};
})();
if (typeof module !== "undefined") module.exports = CueMargin;
