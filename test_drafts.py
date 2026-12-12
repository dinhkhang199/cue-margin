"""Exercise both caption formats offline with Playwright and Chromium."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright


def check(browser, width, fmt):
    context = browser.new_context(viewport={"width": width, "height": 800}, offline=True)
    page = context.new_page()
    errors = []
    dialogs = []
    accept = False

    def handle_dialog(dialog):
        dialogs.append(dialog.message)
        if accept:
            dialog.accept()
        else:
            dialog.dismiss()

    def guarded():
        return page.evaluate("() => !window.dispatchEvent(new Event('beforeunload', {cancelable: true}))")

    def press(selector):
        page.locator(selector).focus()
        page.keyboard.press("Enter")

    def upload():
        page.locator("#file").set_input_files({
            "name": "next." + fmt, "mimeType": "text/plain",
            "buffer": source.replace("mới", "khác").encode(),
        })

    page.set_default_timeout(6000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", handle_dialog)
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
    source = ("WEBVTT\n\n00:00.000 --> 00:02.000\nPhụ đề mới\n" if fmt == "vtt" else
              "1\n00:00:00,000 --> 00:00:02,000\nPhụ đề mới\n")
    raw = page.locator("#raw")
    press("#paste summary")
    original = raw.input_value()
    raw.fill(source)
    assert guarded()
    press("#example")
    assert raw.input_value() == source and len(dialogs) == 1
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    press("#paste summary")
    press("#find-paste")
    assert page.evaluate("document.activeElement.id") == "raw"
    upload()
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('Kept')")
    assert raw.input_value() == source and guarded()
    raw.fill("bad time")
    press("#load")
    assert raw.input_value() == "bad time" and guarded()
    press("#return-source")
    assert raw.input_value() == "bad time"
    accept = True
    press("#return-source")
    assert raw.input_value() == original and not guarded()
    accept = False
    raw.fill(source)
    with page.expect_download() as event:
        press("#save")
    assert "Phụ đề mới" not in event.value.path().read_text(encoding="utf8")
    assert guarded() and "pasted" in page.locator("#status").inner_text()
    count = len(dialogs)
    press("#load")
    assert len(dialogs) == count and "Phụ đề mới" in page.locator("#rows").inner_text()
    assert not guarded()
    press("#word-0")
    page.locator("#wording-input").fill("Nháp")
    raw.fill(source + " ")
    press("#example")
    assert len(dialogs) == count + 1 and guarded()
    assert "pasted" in dialogs[-1] and "unsaved" in dialogs[-1]
    assert page.locator("#wording-input").input_value() == "Nháp"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    accept = True
    upload()
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('Loaded next.')")
    assert "khác" in raw.input_value() and not guarded()
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome" if args.chrome else None)
        for size in [320, 390, 768, 1200]:
            for extension in ["vtt", "srt"]:
                check(browser, size, extension)
                print(extension, size, "passed")
        browser.close()
