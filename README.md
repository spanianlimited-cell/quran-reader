# The Qur’an reader

A quiet Quran reader. The complete Arabic Uthmani text of all 114 surahs with
English translation, transliteration and verse-by-verse recitation.

No build step, no framework, no API keys, no server code. It is one HTML page,
one stylesheet, one script, and the Quran as JSON files.

## Run it on your own machine

The page loads its data with `fetch()`, which browsers block when you open a
file directly from disk. So run a small local server instead:

    cd quran-site
    npm run dev

Then open <http://localhost:8000>. (`npm run dev` just calls Python's built-in
server. If you have no Python, use `npm run dev:node` instead.)

## Put it on the internet, free

1. Make a GitHub account and create a new, empty repository.
2. Upload this whole folder to it. GitHub's web uploader handles this - you do
   not need to learn git commands yet.
3. Go to <https://vercel.com>, sign in with GitHub, choose **Add New Project**,
   pick your repository, and press **Deploy**. Change no settings: Vercel
   serves static files without configuration.

You get a live URL in about a minute. Every time you change the repository,
Vercel rebuilds the site by itself.

For your own domain, buy one (Namecheap or Cloudflare, roughly ten pounds a
year) and add it under the project's **Domains** settings in Vercel.

## What is in here

    index.html        page structure only - no styling, no logic
    css/app.css       every colour, font and rule. Section 1 holds the tokens.
    js/app.js         all behaviour, in nine commented sections
    data/index.json   the 114 surahs with names, verse counts, metadata
    data/1..114.json  one file per surah: Arabic, translation, transliteration
    ROADMAP.md        what to build next, in order

## Changing how it looks

Open `css/app.css`. The first section holds every colour as a named token, for
the light theme and then the dark one. Changing `--paper`, `--ink` and `--gold`
restyles the entire site.

Script sizes, fonts and spacing live in the same file, grouped by the part of
the page they affect.

If you work with an AI coding assistant, open the whole folder in it and
describe what you want in plain English. Change one thing at a time and look at
the result before moving on.

## Recitation

Audio streams per verse from the Al Quran Cloud CDN at `cdn.islamic.network`.
Twelve reciters are wired up; the list is at the top of `js/app.js`.

The player supports play-from-any-verse, whole-surah playback, seeking, speed,
repeat (verse or surah), follow-along scrolling, and rolling on into the next
surah. It also registers lock-screen controls where the browser allows it.

Audio needs a real connection to that CDN. It will not play inside a sandboxed
preview frame - that is the frame's restriction, not a fault in the site.

## Where the text comes from

- **Arabic (Uthmani):** The Noble Qur'an Encyclopedia, <https://quranenc.com>
- **English transliteration:** Tanzil, <https://tanzil.net>
- Both packaged by the `quran-json` dataset, licensed **CC BY-SA 4.0**

CC BY-SA 4.0 is a share-alike licence. If you redistribute this text you must
keep the attribution and license your version on the same terms. The credits
are shown in the settings panel - leave them there.

Recitations come from the Al Quran Cloud CDN, <https://alquran.cloud/cdn>.
Read their terms before doing anything commercial.

## A note on Quranic text

Browser auto-translation is switched off across the page, with a `notranslate`
meta tag and `translate="no"` on every Arabic element. Letting a browser
re-translate an already vetted translation can introduce serious errors of
meaning. Keep those attributes if you edit the markup.
