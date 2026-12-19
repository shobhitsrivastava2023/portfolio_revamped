/**
 * UI copy for the site. English only: everything here is written by hand,
 * so keep it in one language instead of machine-translating it.
 */
export const STRINGS = {
  // Nav
  "nav.home": "Home",
  "nav.blogs": "Blogs",
  "nav.drawer": "Drawer",
  "nav.philosophy": "Philosophy",
  "nav.openMenu": "Open menu",
  "nav.closeMenu": "Close menu",
  // Hero
  "hero.intro": "i'm shobhit. i build backends, full-stack apps and AI systems.",
  "hero.cta": "graduated in 2026, looking for my next full-time role.",
  // Status card (right column, next to experience)
  "status.badge": "status",
  "status.text": "open to full-time frontend, full-stack and AI roles.",
  "status.where": "remote, or anywhere in india",
  "status.cta": "say hi",
  // Cards
  "cards.inAHurry": "in a hurry?",
  "cards.downloadResume": "download resume",
  "cards.experience": "Experience",
  // Shown inside the Experience card while it's open
  "cards.experienceAi": "AI Engineering",
  "cards.experienceFullStack": "FullStack Development",
  "cards.experienceDistributed": "Distributed Systems",
  "cards.projects": "Projects",
  // Project tiles (inside the open Projects card)
  "projects.details": "details",
  "projects.lessDetails": "less",
  "projects.readWriteup": "read the write-up",
  "cards.competitive": "Competitive profile",
  "competitive.rating": "contest rating",
  "competitive.ofContestants": "of contestants",
  "competitive.solved": "problems solved",
  "competitive.contests": "contests",
  "cards.contact": "Contact",
  "cards.gmail": "gmail",
  "cards.github": "github",
  "cards.twitter": "twitter",
  "cards.linkedin": "linkedin",
  // Drawer (personal feed at /drawer)
  "drawer.title": "drawer",
  "drawer.intro": "thoughts, photos, clips and songs. unfiltered, newest first.",
  "drawer.empty": "nothing in the drawer yet.",
  "drawer.open": "open the drawer",
  "drawer.tagline": "where my thoughts, photos, clips and songs end up, straight from my phone.",
  "drawer.pinned": "pinned",
  "drawer.share": "share",
  "drawer.copied": "link copied",
  "drawer.story": "share as story",
  "drawer.storyBusy": "making the card...",
  "drawer.more": "more in the drawer",
  "drawer.untitled": "untitled",
  // Beyond Code
  "beyondCode.title": "BEYOND CODE",
  // Listening / Drinking
  "listening.title": "Currently listening",
  "listening.lastPlayed": "Last played",
  "listening.loading": "tuning in…",
  "listening.notListening": "Not listening right now",
  "listening.openIn": "Listen on",
  "listening.openMenu": "Open this song in a music app",
  "listening.fuelledBy": "fuelled by",
  "listening.drink": "Caramel Macchiato",
  // Now slides (next to the Spotify card)
  "now.localTime": "local time",
  "now.onRepeat": "on repeat lately",
  "now.showTime": "Show local time",
  "now.showOnRepeat": "Show what's on repeat",
  // Proof of Work
  "pow.title": "Showing Up",
  "pow.summary": "Last {limit} events · {count} shown · older lives in Calendar",
  "pow.activity": "{count} active days in the last {weeks} weeks",
  "pow.legend.github": "github",
  "pow.legend.client": "client work",
  "pow.legend.freelance": "freelance",
  "pow.legend.software": "software",
  "pow.legend.leetcode": "leetcode",
  "pow.legend.goals": "goals",
  "pow.legend.drawer": "drawer",
  "pow.openCalendar": "open calendar",
  "pow.calendarUrl": "/api/pow/calendar",
  "pow.empty":
    "No events yet. Once GitHub webhooks are connected, you’ll see commits/PRs/CI here in near real time.",
  // Philosophy
  "philosophy.title": "philosophy",
  "philosophy.intro": "this part is raw. it's where i think out loud.",
  "philosophy.belief": "genuine struggle always outlasts luck.",
  // Paragraphs are separated by a blank line.
  "philosophy.body":
    "my journey hasn't been easy, and i still have a lot to learn. i've watched people around me land places they never prepared for, purely on luck, and for a while that got to me. it made the work feel optional.\n\nit isn't. luck can get you through a door, but it can't make you good at what's on the other side. the hours you put in when nobody is watching compound: into skill, into judgement, into the kind of confidence nobody can hand you.\n\nso that's the bet i'm making, and i want to prove it, to them and to myself: showing up every day still wins. this site is part of that proof.",
  // Music Production
  "music.title": "Music Production",
  "music.body":
    "Given that i am a human, therefore i have hobbies, this one was a really expensive one. But the creativity and innovation it brought to my overall being is immense. and although i didnt make big here, i have learnt something that i am extremely proud of. checkout my pages.",
  "music.spotify": "spotify",
  // Blogs
  "blogs.title": "Blogs",
  // Footer
  "footer.philosophy": "Philosophy",
  "footer.blogs": "Blogs",
  "footer.contact": "Contact",
  // Back
  "back.label": "Back to home",
  // Project detail
  "project.github": "GITHUB",
  "project.live": "LIVE",
  "project.demo": "DEMO",
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(key: StringKey): string {
  return STRINGS[key];
}
