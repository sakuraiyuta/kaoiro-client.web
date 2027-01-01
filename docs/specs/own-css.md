---
title: Custom CSS
description: A person's own CSS for this browser, where it is written, when it is applied, and how to open the page without it.
status: accepted
last_updated: 2027-01-01
related_adrs: []
related_specs: [places, phone-layout, moving-around, connection]
---

# Custom CSS

A person can change how the client looks with CSS that they write themselves
([issue 27](https://github.com/sakuraiyuta/kaoiro-client.web/issues/27)). It is kept in this browser and applies here
only. **Nothing is promised about names**: classes, custom properties and the structure of the page may change with any
release, and an own style may stop working.

The client has no themes, no colour picker, no promise about custom properties and no style for one desk or one agent.
The server does not change.

## Applying

- The text is applied as a constructed style sheet (`document.adoptedStyleSheets`). The content security policy of
  the page does not change.
- It is there from the first drawing of the page, also before the login: a classic script in the head of the page
  applies it. That script is built with the client into a file under `assets/` with a hash of its content in the name,
  and is read after the policy of the page and before the script of the client.
- **For the same element and the same property, a normal declaration that the person writes outside any layer wins
  over the normal declaration of the client**, whatever the two selectors. All the CSS of the client is in one cascade
  layer for this, keeps its order and has no `!important`. Nothing is promised for a text that writes into the layer
  of the client, about animations and transitions, or against a value that is set directly on an element, such as the
  height of a face.
- A mistake in the CSS is not reported: the browser skips what it does not understand.
- What a style can load is decided by the [content security policy](../guides/deployment.md#host) of the client: with
  it, no font file at all, not even one of the client's own origin; an image from the client's own origin or one that
  the page made itself (`blob:`); no `data:` URL and nothing from another site. `@import` in the text is ignored. Fonts
  that are installed on the device can be named.

## The place to write

- One button "Custom CSS" at the very bottom of every page, below all that the page has, for everybody, also before
  the login. It has the form of a link and is at least 40 pixels high. The bar and its menu have none.
- It opens a dialog with a field for the CSS, "Apply", "Use the default look" and Close, the notes below, and the
  address that opens the page without the style.
- The field shows what was written on this page and not applied, or else the kept text. Escape, Close or a
  [click outside](moving-around.md#closing-by-a-click-outside) loses nothing.
- The focus afterwards goes back to that button, by
  [where the focus goes](moving-around.md#where-the-focus-goes).
- **Apply** keeps the text and applies it. An empty text keeps nothing.
- **Use the default look** removes the kept text and takes the style off. The text stays in the field and counts from
  then on as written and not applied: closing does not lose it, a change in another tab does not replace it, and "Apply"
  brings it back.
- **Refused**, with the reason, and then nothing changes: a text of more than 100,000 characters (UTF-16 code units);
  a change that the browser cannot keep (storage full or not allowed), also an empty "Apply" or "Use the default look"
  that cannot remove the text; and "Apply" in a browser without constructed style sheets.
- If the browser cannot read its storage, or has no constructed style sheets, the client opens with its own look.

## How long it lasts

- The kept text is in a key of its own in the storage of the browser. A logout does not remove it: it belongs to the
  browser, like the language, and whoever uses this browser next gets it.
- What is written and not applied lasts as long as the document of the page: through a login, a logout and a new
  connection, until a reload.
- If nothing is written and not applied, the field reads the kept text when the dialog opens. A change in another tab
  while it is open does not replace it.
- Another open tab keeps its look until it is loaded again. The last "Apply" wins.

## The address that opens without it

- Put `?own-css=off` before the `#`. The separate-origin address is
  `https://desk.example.org/?own-css=off`. For the server bundle, use
  `/web/index.html?own-css=off` on the server origin. The redirect from
  `/web/?own-css=off` drops the query, so opening it leaves any saved
  CSS applied. The dialog shows the address for the current build.
  Use that address if a style makes the page unusable.
- The mark is read when the page loads and holds as long as that document, also at a desk and in a conversation. A
  reload with it stays without the style. The kept text stays kept.
- While a text is kept, a line right below the bar, in the ordinary flow of the page, says that the style is off and
  how to correct it.
- When "Apply" or "Use the default look" succeeds, the mark goes out of the current history entry, and its state, the
  rest of the query and the `#` stay. When it is refused, the mark stays.
- Going back to an older entry that has the mark changes nothing in the document; a reload there opens without the
  style again.

## Words

| Where | English | Japanese |
|-------|---------|----------|
| Button at the bottom of the page and title | Custom CSS | カスタム CSS |
| Field | CSS for this browser | このブラウザの CSS |
| Buttons | Apply / Use the default look | 適用 / 元の見た目に戻す |
| Note | An update of this client may change names and structure, and your CSS may stop working. | このクライアントを更新すると名前や構造が変わり、書いた CSS が効かなくなる事があります。 |
| Note | Do not paste CSS from a source you do not trust. It can hide or relabel buttons, also those for permissions and deleting. | 信用できない所の CSS は貼らないでください。許可や削除のボタンを隠したり、表示を変えたりできます。 |
| Note | Files of fonts, images of other sites and @import are not loaded. | フォントのファイル、ほかのサイトの画像、@import は読み込まれません。 |
| Note, before the address | If the page becomes unusable, open this address. It leaves your CSS out: | 画面が使えなくなった時は、次のアドレスを開いてください。CSS を外して開きます: |
| After Apply | Applied. | 適用しました。 |
| After an empty Apply or "Use the default look" | Removed. The page has the default look. | 削除しました。元の見た目です。 |
| Too long | Not applied: N characters, and the limit is 100,000. | 適用していません。N 文字あり、上限は 100,000 文字です。 |
| Cannot be kept or removed | Nothing changed: this browser could not keep the change. | 変更していません。このブラウザに保存できませんでした。 |
| No constructed style sheets | Nothing changed: this browser cannot apply custom CSS. | 変更していません。このブラウザはカスタム CSS に対応していません。 |
| Line below the bar with the mark | Your CSS is off for this visit and stays kept. Correct it in "Custom CSS" and apply. | この表示では CSS を外しています。CSS は残っています。「カスタム CSS」で直して適用してください。 |

## Reasons

- **A script in the head**: applied by the main bundle, the own look comes only once that has loaded. With the bundle
  held back for 1.5 seconds, the client's look showed all that time in Chrome, Firefox and WebKit. `blocking="render"`
  on the bundle did not prevent this in Firefox.
- **A layer**: without it, `header {}`, `button {}` and `.btn {}` of a person lose to the more specific rules of the
  client, and only custom properties on `:root` take effect.
- **Only before the `#`**: a change after the `#` does not load the page again, so a mark added there to the page in
  front of the person would do nothing.
- **At the bottom of the page**: the bar had no room for one more button when this was decided. At 1440 pixels, in English
  and with a kept login, it fell into a second row and pushed the desks down. The controls of the bar were not yet
  in its menu then.
- **100,000**: a browser keeps about 5 million characters for one origin, and the login is kept there too.

## Checks

| Try | Expect | It must not |
|-----|--------|-------------|
| A kept text; the page loaded before and after the login, with the main bundle held back, and then only the script in the head; Chrome, Firefox and WebKit | The own look from the first drawing | Show the client's look first |
| For `header`, `button`, `.btn` and a property on `:root`, a normal declaration outside any layer that competes with one of the client | The declaration of the person wins | Need `!important` |
| Every CSS file of the build, also those loaded later; one rule of the client moved out of the layer on purpose | All style rules are in the layer, in their order, none `!important`; the moved rule is found | Look at one file only |
| The client without an own style, with and without the layer: pictures of representative screens at 360 and 1440 pixels, light and dark, and representative elements with a focus ring, in an open popover and under a media condition | The same pictures, and the same computed style of those elements | Move or recolour anything |
| Apply, reload; then apply an empty text, reload | The text applies; then nothing is kept and nothing applies | — |
| "Use the default look", close and open the dialog, then "Apply" | The default look, the text still in the field, then the text applied again | Lose the text on the first press |
| 100,000 and 100,001 characters | The first applies; the second is refused as too long, with its number of characters; the kept text, the look and the mark in the address are as before | Say "Applied" for the second |
| With the mark and a kept text, a storage that refuses to write and to remove: "Apply", an empty "Apply", "Use the default look" | Each is refused because the browser could not keep the change; the kept text, the look and the mark in the address are as before | Say "Applied" or "Removed" |
| With the mark and a kept text, a browser without constructed style sheets: "Apply" | Refused because the browser cannot apply custom CSS; the kept text, the look and the mark in the address are as before | Say "Applied" |
| A style that hides the page, then the address with the mark | The page loads without the style and the text can be corrected | — |
| With the mark: a desk, a conversation, back and forward, a reload; an "Apply" that is refused, then one that succeeds | The style stays off; the mark stays after the refusal and goes after the success, with the history state, the rest of the query and the `#` as before | Lose the history state; keep the mark after success |
| With the mark: a desk, "Apply" succeeds, back to the older entry that has the mark, then a reload there | Going back keeps the style applied, without the line; after the reload the page is without the style and the text is kept | Take the style off before the reload |
| An image of another site, a `data:` image, a font file of the client's origin and of another site, `@import` of a style sheet, and an image of the client's origin, all with valid content and used by an element, behind the headers of the host | The rest applies; the host records the request for its image and none for its font; the `data:` image is not drawn; the applied sheet has no `@import` rule; the other site records nothing, and a direct request to it is recorded | Throw or report |
| Broken declarations among good ones in one text | The good ones apply | Throw, report or refuse the text |
| An unapplied text, then a login, a logout, a new connection and a reload | It stays until the reload; the kept text stays after all of them | — |
| Another tab applies while the dialog is open | The field is not replaced; this tab keeps its look until it is loaded again | — |
| Close with Escape, outside and "Close", also after a change of width; 360 and 1440 pixels, both languages; before the login, and separately as a viewer | The focus is on "Custom CSS" at the bottom of the page; the text is there on opening again; nothing overflows sideways | Lose the text or the focus |
| A person who writes no CSS, beside the client without this function, at 360 and 1440 pixels, light and dark, both languages, also with a kept login; a reload at the end of the list and of a desk; a conversation opened and closed | All above the footer is where it was, the bar as high as before, and the reload comes back as before; the footer text has a contrast of 4.5 to 1 | Move anything that was there |

Size of the implementation: 234 net added lines in `src/`, of which 38 are words, and 38 in `vite.config.ts` for the
layer and the script in the head.

## Not included

Themes, a colour picker, a promise about names, a style for one desk or one agent, a mark after the `#`, applying a
change to other open tabs at once, reporting mistakes in the CSS, and the same style on all devices of a person
([kaoiro issue 2160](https://github.com/sakuraiyuta/kaoiro/issues/2160)).
