import { otpInput } from "./otp.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DEF = { label: "Enter the code we sent to your phone", note: "Try 123456. Any other code shakes." };
const RIGHT = "12345678";   // the right code on this page: its first 4 to 8 digits

let uid = 0;
const field = (variant, c, len = 6) => {
  const id = "otp-" + ++uid;
  return `<div class="ui-otp" data-demo data-variant="${variant}"><label class="ui-otp__label" for="${id}">${esc(c.label)}</label>` +
    `<input class="ui-otp__input" id="${id}" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${len}">` +
    (c.note ? `<p class="ui-otp__note">${esc(c.note)}</p>` : "") + `</div>`;
};
const demos = (c, len) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v, c, len)}</div>`).join("");

// The settings as the library page holds them, turned into what otpInput() takes.
const toArgs = (opts) => {
  const { length = 6, group, ...rest } = opts;
  return { ...rest, ...(group ? { group: Math.ceil(length / 2) } : {}) };
};

let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
  (live.get(stage) || []).forEach((c) => c.destroy());
  live.set(stage, [...stage.querySelectorAll(".ui-otp__input")].map((el) => {
    const c = otpInput(el, {
      ...toArgs(settings),
            onComplete: (code) => setTimeout(() => {
        if (code === RIGHT.slice(0, code.length)) { c.success(); setTimeout(() => { c.reset(); c.clear(); }, 1800); }
        else c.error();
      }, 260),
    });
    return c;
  }));
}

const asset = {
  id: "otp",
  num: "23",
  category: "Forms",
  name: "OTP Code Input",
  status: "New",
  lead: "The boxes for a one-time code. A liquid ring slides to the next box as you type, each number drops into place, and a wrong code shakes. It is one real input underneath, so codes from a text message fill in by themselves and pasting works.",
  summary: "Code boxes with a liquid ring that slides to the next box.",
  words: "otp one time code verification 2fa pin passcode sms login sign in boxes digits verify",
  demo: demos(DEF),
  barNote: `<p class="count">Type 123456, or paste it. Type anything else to see it shake.<br>Backspace goes back one box.</p>`,

  setup({ stage }) { start(stage); },
  tune: {
    name: "otp",
    plain: ["otp.css", "otp.js"],
    embed: true,
    content: [
      { key: "label", label: "Label", type: "text", def: DEF.label, max: 60 },
      { key: "note", label: "Note under the boxes", type: "text", def: DEF.note, max: 80 },
    ],
    options: [
      { key: "length", label: "Number of boxes", min: 4, max: 8, step: 1, def: 6 },
      { key: "group", label: "Split into two groups", toggle: true, def: false },
      { key: "stretch", label: "How far the ring stretches", min: 0, max: 1.5, step: 0.1, def: 1 },
    ],
    fill(next, { stage }) {
      content = { ...DEF, ...next };
      const inner = stage.querySelector(".stage-in");
      if (inner) inner.innerHTML = demos(content, settings.length || 6);
      start(stage);
    },
    rebuild(opts, { stage }) {
      settings = { ...opts };
      const inner = stage.querySelector(".stage-in");
      if (inner) inner.innerHTML = demos(content, settings.length || 6);
      start(stage);
    },
    code({ variant, size, shape, opts }) {
      const len = opts.length || 6;
      const args = toArgs(opts);
      delete args.length;
      const obj = Object.entries(args).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const fieldHTML = (extra, id) => `<div ${extra ? extra + " " : ""}class="ui-otp" ${attrs}>
  <label class="ui-otp__label" for="${id}">${esc(content.label)}</label>
  <input class="ui-otp__input" id="${id}" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${len}">${content.note ? `
  <p class="ui-otp__note">${esc(content.note)}</p>` : ""}
</div>`;
      const html = `${fieldHTML("", "code")}

<script type="module">
  import { otpInput } from "./otp.js";

  // The boxes and the liquid ring. Without this line it is still a working code field.
  const code = otpInput(document.querySelector("#code"), {${obj ? ` ${obj},` : ""}
    onComplete: async (value) => {
      const res = await fetch("/api/verify", { method: "POST", body: value });
      res.ok ? code.success() : code.error();
    },
  });
</script>`;
      const props = [`length={${len}}`, `variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        args.group && `group={${args.group}}`, args.stretch !== undefined && args.stretch !== 1 && `stretch={${args.stretch}}`].filter(Boolean);
      const react = `"use client";

import { useRef } from "react";
import { OtpInput, type OtpHandle } from "@/components/ux/otp/OtpInput";

export function VerifyCode() {
  const code = useRef<OtpHandle>(null);

  async function verify(value: string) {
    const res = await fetch("/api/verify", { method: "POST", body: value });
    res.ok ? code.current?.success() : code.current?.error();
  }

  return (
    <OtpInput
      ref={code}
      label="${esc(content.label)}"
      onComplete={verify}
      ${props.join("\n      ")}
    />
  );
}`;
      const markup = (extra = "") => fieldHTML(extra, ((extra.match(/id="([^"]+)"/) || [])[1] || "code") + "-field");
      return { html, react, markup, init: (el) => `otpInput(${el}.querySelector("input")${obj ? `, { ${obj} }` : ""});` };
    },
  },
  // The card: a code is typed in, box by box, and accepted. Then again.
  preview(el, play) {
    el.innerHTML = `<div class="ui-otp" data-variant="filled" data-size="sm"><input class="ui-otp__input" aria-label="Code" maxlength="6"></div>`;
    const input = el.querySelector("input");
    const c = otpInput(input);
    play((i) => {
      const step = i % 9;
      if (step < 6) { input.value += "418207"[step]; input.dispatchEvent(new Event("input", { bubbles: true })); }
      else if (step === 6) c.success();
      else if (step === 8) { c.reset(); c.clear(); }
    }, 420);
  },

  notes: {
    problem: [
      "Six separate inputs break paste, autofill from a text message and password managers.",
      "It is hard to see which box the next number goes into.",
      "A wrong code often just clears the boxes with no sign of what happened.",
    ],
    pattern: [
      "One real input underneath, so autofill, paste and forms work, and it works without any script.",
      "A liquid ring shows the next box. Its leading edge moves first and the rest follows, so it stretches as it slides.",
      "Each number drops into its box. When the last one lands, the ring wraps the whole code for a moment.",
      "Paste a code anywhere and every box fills at once. Spaces and dashes are ignored.",
      "A wrong code shakes and clears, ready to try again. A right code fills the boxes in, one after another.",
      "Optional gap in the middle, as in 123 456. Digits only, or letters and digits.",
      "With reduced motion there is no stretch, drop or shake.",
    ],
    limits: [
      "Passwords or anything people choose themselves. Use a password field.",
      "Codes longer than about 8 characters. Use a normal text field.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/otp/example.html" },
    { tab: "CSS", name: "otp.css", path: "components/otp/otp.css" },
    { tab: "JavaScript", name: "otp.js", path: "components/otp/otp.js" },
    { tab: "React", name: "OtpInput.tsx", path: "components/otp/OtpInput.tsx" },
  ],
  codeNote: "No dependencies. Without the script it is one plain code field; the script adds the boxes and the ring. It also needs the shared tokens file.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "White boxes that float, or boxes drawn with a 1px line."],
    ["data-size", "<code>md</code>", "<code>sm</code>, <code>md</code> or <code>lg</code>."],
    ["maxlength", "<code>6</code>", "On the input: how many boxes."],
    ["chars", "<code>digits</code>", "<code>letters</code> allows letters and digits, shown in capitals."],
    ["group", "<code>0</code>", "Put a small gap after this many boxes, as in 123 456."],
    ["stretch", "<code>1</code>", "How much the ring stretches as it moves, from 0 to 1.5."],
    ["onComplete", "none", "Called once every box is filled. Call <code>success()</code> or <code>error()</code> on the result."],
  ],
  checklist: [
    [1, "Filled and Bordered variants, three sizes."],
    [1, "Light and dark themes."],
    [1, "Typing, Backspace, paste of a whole code, and a gap in the middle."],
    [1, "Works as a plain field without the script, and submits with a form."],
    [1, "Reduced-motion version."],
    [0, "Autofill from a text message on a real iPhone and Android phone."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
  ],
};
export default asset;
