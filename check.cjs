const assert = require("node:assert/strict");
const {parse, review, serialize, format} = require("./cues.js");
const source = "WEBVTT\n\nfirst\n00:00.000 --> 00:01.000\n" + "a".repeat(40) +
  "\n\n00:03.000 --> 00:04.000\nA\u0301 and 👩‍🔬\n";
const cues = parse("\uFEFF" + source.replaceAll("\n","\r\n"));
assert.deepEqual(parse(serialize(cues)), cues);
assert.equal(format(360000000), "100:00:00.000");
assert.equal(review(cues, 16, 100)[0].proposed, 2500);
assert.equal(review(cues, 10, 250)[0].proposed, 2750);
assert.equal(review(cues, 10, 250)[1].length, 7);
assert.equal(review(cues, 1, 0)[1].proposed, cues[1].end);
for (const bad of [
  source.replace("00:03.000", "00:00.999"), source.replace("00:01.000","00:00.000"),
  source.replace("first","NOTE hello"), source.replace("00:01.000","00:01.000 align:start"),
  source.replace("A\u0301","<b>A</b>"),source.replace("A\u0301","&amp;"), "WEBVTT\n"
]) assert.throws(() => parse(bad));
for (const target of [1,12,16,20,100]) {
  for (let gap = 0; gap <= 3000; gap += 10) {
    const r = review(cues,target,gap)[0];
    assert.ok(r.proposed >= cues[0].end && r.proposed <= cues[1].start);
    if (r.proposed > cues[0].end) assert.ok(r.proposed <= cues[1].start-gap && r.proposed <= r.desired);
  }
}
console.log("WebVTT parsing, Unicode, boundary checks and 1,505 timing combinations passed.");
const {parseTrack} = require("./cues.js");
const srt = "12\r\n00:00:00,100 --> 00:00:01,500\r\nA\u00a0\u00a0B\r\nline  \r\n\r\n19\r\n00:00:02,000 --> 00:00:03,000\r\nC  \r\n";
const subrip = parseTrack("\uFEFF" + srt);
assert.deepEqual(parseTrack(srt.replace("\r\n\r\n19", "\r\n \r\n\t\r\n19") + "\t\r\n "), subrip);
assert.deepEqual(parseTrack(source.replaceAll("\n\n", "\n \n\t\n") + " \n\t"), parseTrack(source));
for (const padding of [" ", "\t", " \t"]) {
  assert.deepEqual(parseTrack(source.replace("WEBVTT", "WEBVTT" + padding)), parseTrack(source));
  assert.deepEqual(parseTrack(source.replace("00:01.000", "00:01.000" + padding)), parseTrack(source));
  assert.deepEqual(parseTrack(srt.replace("00:00:01,500", "00:00:01,500" + padding)), subrip);
}
assert.equal(subrip.format, "srt");
assert.equal(subrip.cues[1].text, "C  ");
assert.equal(review(subrip.cues,16,100)[0].length, 9);
const mixedDirection = "السعر \u20661234\u2069 يورو";
for (const type of ["srt", "vtt"]) {
  const cue = {id: "1", start: 0, end: 1000, text: mixedDirection};
  const track = parseTrack(serialize([cue], type));
  assert.deepEqual(track.cues, [cue]);
  assert.equal(review(track.cues, 16, 100)[0].rate, 15);
  assert.throws(() => parseTrack(serialize([{...cue, text: "\u200f \u200e"}], type)));
}
assert.deepEqual(parseTrack(serialize(subrip.cues, "srt")),subrip);
assert.deepEqual(parseTrack(serialize(parse(source))).format, "vtt");
for (const invalid of [srt.replace("19\r\n","cue\r\n"),srt.replace(",100",".100"),srt.replace("C  "," \t "),srt.replace("00:00:02,000","00:00:01,499")]) assert.throws(()=>parseTrack(invalid));
assert.throws(()=>serialize(cues,"txt"));
console.log("SubRip, preserved whitespace, mixed-format and overlap regressions passed.");

for (const header of ["WEBVTT - English", "WEBVTT\tBản tiếng Việt  "]) {
  const track = parseTrack(source.replace("WEBVTT", header));
  assert.equal(track.header, header);
  assert.equal(serialize(track.cues, track.format, track.header).split("\n")[0], header);
}
for (const header of ["WEBVTTbad", "WEBVTT has --> arrow", "WEBVTT note\nMetadata: x"]) {
  assert.throws(() => parse(source.replace("WEBVTT", header)));
}

for (const space of ["\u00a0", "\u2007", "\u202f", "\u3000"]) {
  const identifier = "NOTE" + space + "intro";
  const imported = parse(source.replace("first", identifier));
  assert.equal(imported[0].id, identifier);
  assert.equal(parse(serialize(imported))[0].id, identifier);
}
for (const reserved of ["NOTE", "NOTE comment", "NOTE\tcomment"]) {
  assert.throws(() => parse(source.replace("first", reserved)));
}

for (const type of ["srt", "vtt"]) {
  const track = text => serialize([{id: "1", start: 0, end: 2000, text}], type);
  for (const text of ["x > 0", "Settings > Audio", "a >> 2"]) {
    assert.equal(parse(track(text))[0].text, text);
  }
  for (const text of ["a --> b", "<b>hello</b>", "&gt;"]) {
    assert.throws(() => parse(track(text)));
  }
}
