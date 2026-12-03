// VIETNAMESE LETTERS THE FACE DOES NOT HOLD (Moukden and Kirin, 3 December 2026: "un-diacriticize the Vietnamese letters",
// display only). Avium Sans (src/theme.css) has Latin and Latin Extended but no Vietnamese, so ạ, ư, ệ, ầ and their kin
// came from another face a letter at a time. On screen each of those letters is drawn as its plain letter (ạ a, ư u, ệ e,
// ầ a, ờ o, so Trường is Truong); a letter the face does hold (à, ô, ă, Đ) is left as it is. The records keep every name as
// written, so whatever finds a man by his name still finds him. Inputs are left alone.
const IN = "\u01A0\u01A1\u01AF\u01B0\u1EA0-\u1EF1";
const ONE = new RegExp(`[${IN}]`), ALL = new RegExp(`[${IN}]`, "g");
const memo = new Map();
const fold1 = (ch) => ch.normalize("NFD").replace(/[\u0300-\u036F]/g, "");
export const vietFold = (s) => s.replace(ALL, (ch) => { let v = memo.get(ch); if (v == null) memo.set(ch, (v = fold1(ch))); return v; });

const skip = (n) => !!n.parentElement?.closest("textarea, [contenteditable]");
const fixText = (n) => { const t = n.data; if (ONE.test(t) && !skip(n)) { const f = vietFold(t); if (f !== t) n.data = f; } };
const fixTree = (root) => {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1 || !ONE.test(root.textContent || "")) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) fixText(n);
};
// Every text the page draws, now and as it changes. A fold is itself a change, which reads clean and stops there.
export function vietWatch(root = document.body) {
  fixTree(root);
  new MutationObserver((ms) => {
    for (const m of ms) { if (m.type === "characterData") fixText(m.target); else for (const n of m.addedNodes) fixTree(n); }
  }).observe(root, { subtree: true, childList: true, characterData: true });
}
