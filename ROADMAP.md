# Roadmap

Each phase ships something usable on its own. Do not start a phase until the
one before it is live and you have used it for a week.

## Phase 1 - the reader (DONE)

Static site. Complete Arabic text, English translation, transliteration,
verse-by-verse recitation from twelve reciters, search, bookmarks, light and
dark themes, flowing-page and verse-by-verse layouts.

No server, no API keys, no database. Hosts free on Vercel.

**Remaining work before you call it finished:**

- [ ] Deploy it and use it daily for a week
- [ ] Buy a domain
- [ ] Have two or three people read on it and tell you what annoys them
- [ ] Fix those things
- [ ] Add an About page saying who made it and where the text comes from

## Phase 2 - depth

Needs the Quran Foundation API (free). Create an app in their Developer
Console to get a Client ID and Secret:

    https://api-docs.quran.foundation

Choose the **Backend/server app** type. Creating the app gives you pre-live
testing credentials and production read access to content straight away.
Search is a separate permission you request in the Console when you want it.

This phase means moving from a static folder to Next.js, because the API
secret has to live on a server rather than in the browser. The official
starter scaffolds that for you:

    npx @quranjs/create-app@latest my-quran-app --template next

What it buys you:

- [ ] Tafsir (classical commentary) under each verse
- [ ] Multiple vetted translations the reader can switch between
- [ ] Word-by-word Arabic with grammar
- [ ] Proper search across the whole Quran
- [ ] Juz, page and ruku navigation

## Phase 3 - people

- [ ] Quran ID sign-in, so bookmarks and reading progress follow the reader
      between your site and every other app built on the same API
- [ ] Reading streaks and goals
- [ ] Notes on verses

## Phase 4 - reach

- [ ] More interface languages
- [ ] Offline support, so it works without a connection
- [ ] Install-to-home-screen
- [ ] Submit to the Quran App Store directory on quran.com/apps

## Things to decide before Phase 2

- Do you want accounts at all? A site with no sign-in is far less work to
  run, and most readers never create an account anyway.
- Who is this for? "Everyone" makes every design decision harder. A clear
  answer makes them easy.
