"use strict";

const { Plugin } = require("obsidian");

// Anything with a URI scheme (https:, mailto:, obsidian:, ...) counts as external.
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
// URL characters, allowing balanced parentheses such as wiki/Foo_(bar).
const URL_BODY = String.raw`(?:[^\s<>()]|\([^\s<>()]*\))+`;
// [text](url "title") / [text](<url>) as written in the editor source.
const MD_LINK = new RegExp(
	String.raw`!?\[[^\]]*\]\(\s*(?:<([^>]*)>|(${URL_BODY}))(?:\s+["'][^"']*["'])?\s*\)`,
	"g",
);
// Bare or angle-bracketed URLs.
const BARE_URL = new RegExp(String.raw`<?((?:[a-z][a-z0-9+.-]*:\/\/|mailto:)${URL_BODY})>?`, "gi");

module.exports = class HoverShowUrlPlugin extends Plugin {
	onload() {
		this.tip = null;
		this.watch(window);
		this.registerEvent(this.app.workspace.on("window-open", (win) => this.watch(win.win)));
	}

	onunload() {
		this.tip?.remove();
	}

	watch(win) {
		const doc = win.document;
		this.registerDomEvent(doc, "mouseover", (evt) => this.onHover(evt));
		this.registerDomEvent(doc, "mousedown", () => this.hide(), true);
		this.registerDomEvent(doc, "scroll", () => this.hide(), true);
		this.registerDomEvent(doc.documentElement, "mouseleave", () => this.hide());
	}

	onHover(evt) {
		const el = evt.target;
		const url = el && typeof el.closest === "function" ? this.urlFor(el) : null;
		if (url) this.show(el, url);
		else this.hide();
	}

	urlFor(el) {
		// Reading view, rendered HTML, and anything else that is a real anchor.
		const a = el.closest("a");
		if (a && !a.classList.contains("internal-link")) {
			const href = a.getAttribute("href") ?? "";
			if (SCHEME.test(href)) return href;
		}

		// Live Preview / Source mode: links are styled spans, so read the source line.
		const span = el.closest(".cm-link, .cm-url, .external-link");
		if (!span || !span.closest(".cm-content")) return null;
		return this.urlFromEditor(span);
	}

	urlFromEditor(el) {
		const leaf = this.app.workspace
			.getLeavesOfType("markdown")
			.find((l) => l.view.containerEl.contains(el));
		const cm = leaf?.view?.editor?.cm;
		if (!cm) return null;

		let pos;
		try {
			pos = cm.posAtDOM(el);
		} catch {
			return null;
		}
		const line = cm.state.doc.lineAt(pos);
		const offset = pos - line.from;

		for (const re of [MD_LINK, BARE_URL]) {
			for (const m of line.text.matchAll(re)) {
				const url = m[1] ?? m[2];
				if (offset >= m.index && offset <= m.index + m[0].length && SCHEME.test(url)) {
					return url;
				}
			}
		}
		return null;
	}

	show(el, url) {
		const doc = el.ownerDocument;
		if (!this.tip || this.tip.ownerDocument !== doc) {
			this.tip?.remove();
			this.tip = doc.body.createDiv({ cls: "hover-show-url" });
		}

		const pane = el.closest(".workspace-leaf-content, .popover, .modal") ?? doc.body;
		const rect = pane.getBoundingClientRect();
		this.tip.setText(url);
		this.tip.setCssStyles({
			left: `${rect.left}px`,
			bottom: `${doc.documentElement.clientHeight - rect.bottom}px`,
			maxWidth: `${Math.max(rect.width - 16, 100)}px`,
		});
		this.tip.addClass("is-visible");
	}

	hide() {
		this.tip?.removeClass("is-visible");
	}
};
