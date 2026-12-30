---
title: Custom CSS
description: A person's own CSS for this browser, where it is written, when it is applied, and how to open the page without it.
status: draft
last_updated: 2026-12-30
related_adrs: []
related_specs: [places, phone-layout, moving-around, connection]
---

# Custom CSS

A person can change how the client looks with CSS that they write themselves
([issue 27](https://github.com/sakuraiyuta/kaoiro-client-ng/issues/27)). It is kept in this browser and applies here
only. **Nothing is promised about names**: classes, custom properties and the structure of the page may change with any
release, and an own style may stop working.

The client has no themes, no colour picker, no promise about custom properties and no style for one desk or one agent.
The server does not change.

## Applying

- The text is applied as a constructed style sheet (`document.adoptedStyleSheets`). The content security policy of
  the page does not change.
- It is there from the first drawing of the page, also before the login: a classic script in the head of the page,
  built with the client and served from its origin, applies it.
- **Every rule of the person wins over every rule of the client**, whatever the selectors. All the CSS of the client
  is in one cascade layer for this, and it has no `!important`, so its own look is as without the layer. A size that
  a script of the client sets on a single element, such as the height of a face, gives way only to `!important`.
- A mistake in the CSS is not reported: the browser skips what it does not understand.
- A style can load nothing from another site and no `data:` URL: an image or a font has to be a file of the origin of
  the client, and `@import` is ignored.

## The place to write

- A button "Custom CSS" next to the language in the bar, for everybody, also before the login. In a narrow window it
  is in the menu.
- It opens a dialog with a field for the CSS, "Apply", "Use the default look" and Close, the notes below, and the
  address that opens the page without the style.
- The field shows the kept text, or what was written on this page and not applied. That stays while the page is open,
  so Escape or a [click outside](moving-around.md#closing-by-a-click-outside) loses nothing. The focus returns to the
  button.
- **Apply** keeps the text and applies it. An empty text keeps nothing.
- **Use the default look** removes the kept text and takes the style off. The field keeps the text, so "Apply" brings
  it back.
- A text of more than 100,000 characters (UTF-16 code units), or one that the browser cannot keep (storage full or
  not allowed), is **refused** with the reason, and nothing changes.
- Another open tab keeps its look until it is loaded again. The last "Apply" wins.
- The text stays after a logout. It belongs to the browser, like the language: whoever uses this browser next gets it.
- If the browser cannot read its storage, or has no constructed style sheets, the client opens with its own look.

## The address that opens without it

- `?own-css=off` before the `#`, such as `https://desk.example.org/?own-css=off`. At the end of an address with `#/...`
  it counts too, because that is where a person types it on a desk.
- The mark is read when the page loads and holds for that visit, also after going to other pages. The kept text is not
  applied, and stays kept. While a text is kept, a line below the bar says so and how to correct it.
- "Apply" and "Use the default look" end it and remove it from the address.

## Words

| Where | English | Japanese |
|-------|---------|----------|
| Button in the bar and title | Custom CSS | カスタム CSS |
| Field | CSS for this browser | このブラウザの CSS |
| Buttons | Apply / Use the default look | 適用 / 元の見た目に戻す |
| Note | An update of this client may change names and structure, and your CSS may stop working. | このクライアントを更新すると名前や構造が変わり、書いた CSS が効かなくなる事があります。 |
| Note | Do not paste CSS from a source you do not trust. It can hide or relabel buttons, also those for permissions and deleting. | 信用できない所の CSS は貼らないでください。許可や削除のボタンを隠したり、表示を変えたりできます。 |
| Note | Images, fonts and @import in it are not loaded. | 画像・フォント・@import は読み込まれません。 |
| Note, before the address | If the page becomes unusable, this address opens it without your CSS: | 画面が使えなくなった時は、次のアドレスで開くと CSS を外せます: |
| After Apply | Applied. | 適用しました。 |
| After an empty Apply or "Use the default look" | Removed. The page has the default look. | 削除しました。元の見た目です。 |
| Too long | Not applied: N characters, and the limit is 100,000. | 適用していません。N 文字あり、上限は 100,000 文字です。 |
| Cannot be kept | Not applied: this browser cannot keep it. | 適用していません。このブラウザに保存できませんでした。 |
| Line below the bar with the mark | Your CSS is off for this visit and stays kept. Correct it in "Custom CSS" and apply. | この表示では CSS を外しています。CSS は残っています。「カスタム CSS」で直して適用してください。 |

## Reasons

- **A script in the head**: applied by the main bundle, the own look comes only once that has loaded. With the bundle
  held back for 1.5 seconds, the client's look showed all that time in Chrome, Firefox and WebKit. `blocking="render"`
  on the bundle did not prevent this in Firefox.
- **A layer**: without it, `header {}`, `button {}` and `.btn {}` of a person lose to the more specific rules of the
  client, and only custom properties on `:root` take effect.
- **100,000**: a browser keeps about 5 million characters for one origin, and the login is kept there too.

## Checks

| Try | Expect | It must not |
|-----|--------|-------------|
| A kept text; the page loaded before and after the login, with the main bundle held back; Chrome, Firefox and WebKit | The own look from the first drawing | Show the client's look first |
| Rules for `header`, `button`, `.btn` and a property on `:root` | All four take effect | Need `!important` |
| The CSS of the built client | All of it in the layer, none `!important` | Leave a rule outside the layer |
| The client without an own style, with and without the layer, at 360 and 1440 pixels, light and dark | The same computed style and place of every element | Move or recolour anything |
| Apply, reload; then apply an empty text, reload | The text applies; then nothing is kept and nothing applies | — |
| "Use the default look", then "Apply" | The default look, then the text again | Lose the text on the first press |
| 100,000 and 100,001 characters; a storage that refuses the write | The first applies; the others give the reason | Change what is kept or applied |
| The mark before the `#` and at the end of `#/...`; going to other pages; "Apply" | The client's look, the line, the text in the field; after "Apply" the line and the mark are gone | Delete the text, apply it while the mark holds, keep the mark after "Apply" |
| A style that hides everything, then the mark | The page can be used and the style corrected | — |
| Broken CSS, `@import`, an image of another site and a `data:` image | The rest applies; the other site is asked for nothing | Throw or report |
| Two tabs, "Apply" in one | The other keeps its look until it is loaded again; its dialog shows the new text if nothing unapplied is there | — |
| Close with Escape and outside with unapplied text and open again; 360 pixels, both languages, a viewer, before the login | The text is there, the focus is on the button, nothing overflows sideways | Lose the text |

Estimate for implementation: about 150 to 175 net added lines in `src/`, of which about 30 are words, and about 40 in
`vite.config.ts` for the layer and the script in the head.

## Not included

Themes, a colour picker, a promise about names, a style for one desk or one agent, applying a change to other open
tabs at once, reporting mistakes in the CSS, and the same style on all devices of a person
([kaoiro issue 2160](https://github.com/sakuraiyuta/kaoiro/issues/2160)).
