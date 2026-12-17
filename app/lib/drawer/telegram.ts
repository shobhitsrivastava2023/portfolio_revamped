import { createDrawerItem, upsertDrawerGroupItem } from "./db";
import { newObjectKey, publicUrl, putObject } from "./r2";
import { extractTags, stripTrailingTags, type DrawerItem, type DrawerKind, type DrawerMedia } from "./types";
import { SITE_URL } from "../site";
import { stripArticleTag } from "./article";
import { logDrink } from "../drink";
import { logActivity, parseDid } from "../activity";

/** Telegram's bot API only lets bots download files up to 20 MB. */
const MAX_BOT_FILE_BYTES = 20 * 1024 * 1024;

function token(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return t;
}

export async function telegramApi<T = unknown>(method: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description}`);
  return json.result;
}

async function reply(chatId: number, messageId: number, text: string) {
  await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    // Still answer if the original message was deleted in the meantime.
    reply_parameters: { message_id: messageId, allow_sending_without_reply: true },
    link_preview_options: { is_disabled: true },
  });
}

/* The parts of Telegram's Update/Message objects we use. */
type TgFile = { file_id: string; file_size?: number; mime_type?: string; file_name?: string };
type TgMessage = {
  message_id: number;
  chat: { id: number };
  from?: { id: number };
  media_group_id?: string;
  text?: string;
  caption?: string;
  photo?: (TgFile & { width: number; height: number })[];
  video?: TgFile & { width: number; height: number; duration: number };
  animation?: TgFile & { width: number; height: number; duration: number };
  video_note?: TgFile & { length: number; duration: number };
  audio?: TgFile & { duration: number; title?: string; performer?: string };
  voice?: TgFile & { duration: number };
  document?: TgFile;
};
export type TgUpdate = { message?: TgMessage };

type Incoming = { kind: DrawerKind; file: TgFile; mime: string; meta: Omit<DrawerMedia, "key" | "url" | "mime"> };

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  flac: "audio/flac",
};

function mimeFromName(name?: string): string | undefined {
  return MIME_BY_EXTENSION[name?.split(".").pop()?.toLowerCase() ?? ""];
}

/** Work out what kind of drawer item a message is, and which file to fetch. */
function classify(m: TgMessage): Incoming | null {
  if (m.photo?.length) {
    const p = m.photo[m.photo.length - 1]; // largest size
    return { kind: "photo", file: p, mime: "image/jpeg", meta: { width: p.width, height: p.height } };
  }
  const video = m.video ?? m.animation;
  if (video) {
    return {
      kind: "video",
      file: video,
      mime: video.mime_type ?? "video/mp4",
      meta: { width: video.width, height: video.height, duration: video.duration },
    };
  }
  if (m.video_note) {
    const v = m.video_note;
    return { kind: "video", file: v, mime: "video/mp4", meta: { width: v.length, height: v.length, duration: v.duration } };
  }
  if (m.audio) {
    const a = m.audio;
    const title = [a.performer, a.title].filter(Boolean).join(" - ") || a.file_name?.replace(/\.[^.]+$/, "");
    return { kind: "audio", file: a, mime: a.mime_type ?? "audio/mpeg", meta: { duration: a.duration, title } };
  }
  if (m.voice) {
    return { kind: "audio", file: m.voice, mime: m.voice.mime_type ?? "audio/ogg", meta: { duration: m.voice.duration, title: "voice note" } };
  }
  // Files sent "as file" (uncompressed photos, .wav songs, original-quality videos).
  // Telegram doesn't always label them, so fall back to the file extension.
  const d = m.document;
  const mime = d && (d.mime_type && d.mime_type !== "application/octet-stream" ? d.mime_type : mimeFromName(d.file_name));
  if (d && mime) {
    const kind: DrawerKind | null = mime.startsWith("image/")
      ? "photo"
      : mime.startsWith("video/")
        ? "video"
        : mime.startsWith("audio/")
          ? "audio"
          : null;
    if (kind) {
      const title = kind === "audio" ? d.file_name?.replace(/\.[^.]+$/, "") : undefined;
      return { kind, file: d, mime, meta: { title } };
    }
  }
  return null;
}

/** Copy a Telegram file into R2 and describe it as drawer media. */
async function storeFile(incoming: Incoming): Promise<DrawerMedia> {
  const { file_path } = await telegramApi<{ file_path: string }>("getFile", { file_id: incoming.file.file_id });
  const res = await fetch(`https://api.telegram.org/file/bot${token()}/${file_path}`);
  if (!res.ok) throw new Error(`Telegram file download failed: ${res.status}`);
  const key = newObjectKey(incoming.mime, incoming.file.file_name ?? file_path);
  await putObject(key, await res.arrayBuffer(), incoming.mime);
  return { key, url: publicUrl(key), mime: incoming.mime, ...incoming.meta };
}

function itemLink(item: DrawerItem) {
  return `${SITE_URL}/drawer/${item.id}`;
}

/** Handle one webhook update. Only messages from TELEGRAM_OWNER_ID are posted. */
export async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  const m = update.message;
  if (!m?.from) return;

  const owner = process.env.TELEGRAM_OWNER_ID;
  if (!owner) {
    await reply(m.chat.id, m.message_id, `Your Telegram id is ${m.from.id}. Set TELEGRAM_OWNER_ID=${m.from.id} to start posting.`);
    return;
  }
  if (String(m.from.id) !== owner) return; // strangers get silence

  const text = m.text ?? m.caption ?? null;
  if (text?.trim() === "/start" || text?.trim() === "/help") {
    await reply(
      m.chat.id,
      m.message_id,
      [
        "Send me a thought, photo, video or song (mp3/wav) and it goes into your drawer. Add #tags at the end of the caption.",
        "Articles: add #article. Lines starting with -> are headings, ('image link') on its own line is an image, every other line is a paragraph. Longer than one message? Send it as a .txt file.",
        "Files over 20 MB: use /drawer/admin.",
        "/drink <name> sets what the homepage says you're drinking. /drink on its own logs another cup of the same.",
        "/did marks a day on the homepage activity grid: /did gym (a goal), /did client acme dashboard, /did freelance logo site, /did software cli tool.",
        "Backfill real past work by ending with a date or range: /did client acme yesterday, /did freelance shop 2026-11-03, /did client acme 2026-11-01..2026-11-20 weekdays.",
      ].join("\n\n")
    );
    return;
  }

  const didCommand = text?.trim().match(/^\/did(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  if (didCommand) {
    const parsed = parseDid(didCommand[1] ?? "");
    if ("error" in parsed) {
      await reply(m.chat.id, m.message_id, parsed.error);
      return;
    }
    try {
      const n = await logActivity(parsed.kind, parsed.note, parsed.days);
      const when = n === 1 ? parsed.days[0] : `${n} days (${parsed.days[0]} → ${parsed.days.at(-1)})`;
      await reply(m.chat.id, m.message_id, `logged ${parsed.kind}: ${parsed.note} · ${when}`);
    } catch (err) {
      console.error("drawer telegram: logging activity failed", err);
      await reply(m.chat.id, m.message_id, `Couldn't log that: ${(err as Error).message.slice(0, 200)}`).catch(() => {});
    }
    return;
  }

  const drinkCommand = text?.trim().match(/^\/drink(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  if (drinkCommand) {
    try {
      const drink = await logDrink(drinkCommand[1]);
      await reply(m.chat.id, m.message_id, drink ? `now drinking: ${drink}` : "Nothing to repeat yet. Try /drink chai.");
    } catch (err) {
      console.error("drawer telegram: logging drink failed", err);
      await reply(m.chat.id, m.message_id, `Couldn't log that drink: ${(err as Error).message.slice(0, 200)}`).catch(() => {});
    }
    return;
  }

  try {
    await saveMessage(m, text);
  } catch (err) {
    // Never fail silently: tell the sender what went wrong.
    console.error("drawer telegram: saving failed", err);
    await reply(m.chat.id, m.message_id, `Couldn't save that: ${(err as Error).message.slice(0, 200)}`).catch(() => {});
  }
}

/** Text content of a .txt/.md file sent to the bot. */
async function downloadText(file: TgFile): Promise<string> {
  const { file_path } = await telegramApi<{ file_path: string }>("getFile", { file_id: file.file_id });
  const res = await fetch(`https://api.telegram.org/file/bot${token()}/${file_path}`);
  if (!res.ok) throw new Error(`Telegram file download failed: ${res.status}`);
  return res.text();
}

async function saveMessage(m: TgMessage, text: string | null): Promise<void> {
  const body = stripTrailingTags(text);
  const tags = extractTags(text);
  const incoming = classify(m);

  // Articles: text marked #article, or a .txt/.md file (for anything past Telegram's 4096-character message limit).
  const textFile = m.document && /\.(txt|md)$/i.test(m.document.file_name ?? "") ? m.document : null;
  if (textFile || (!incoming && tags.includes("article"))) {
    const source = textFile ? await downloadText(textFile) : (text ?? "");
    const articleBody = stripTrailingTags(stripArticleTag(source));
    if (!articleBody) {
      await reply(m.chat.id, m.message_id, "That article is empty.");
      return;
    }
    const articleTags = [...new Set([...tags, ...extractTags(source)])].filter((t) => t !== "article");
    const item = await createDrawerItem({ kind: "article", body: articleBody, media: [], tags: articleTags, source: "telegram" });
    await reply(m.chat.id, m.message_id, `article in the drawer → ${itemLink(item)}`);
    return;
  }

  if (!incoming) {
    if (!body) {
      await reply(m.chat.id, m.message_id, "I can't put that in the drawer. Send text, a photo, a video, or an audio file.");
      return;
    }
    const item = await createDrawerItem({ kind: "thought", body, media: [], tags, source: "telegram" });
    await reply(m.chat.id, m.message_id, `in the drawer → ${itemLink(item)}`);
    return;
  }

  if ((incoming.file.file_size ?? 0) > MAX_BOT_FILE_BYTES) {
    await reply(m.chat.id, m.message_id, "That file is over Telegram's 20 MB bot limit. Upload it from /drawer/admin instead.");
    return;
  }

  const media = await storeFile(incoming);
  const newItem = { kind: incoming.kind, body, media: [media], tags, source: "telegram" as const };

  if (m.media_group_id) {
    const { item, created } = await upsertDrawerGroupItem(`tg:${m.media_group_id}`, newItem);
    if (created) await reply(m.chat.id, m.message_id, `in the drawer → ${itemLink(item)}`);
    return;
  }

  const item = await createDrawerItem(newItem);
  const note = item.kind === "audio" ? " (open /drawer/admin once to draw its waveform)" : "";
  await reply(m.chat.id, m.message_id, `in the drawer → ${itemLink(item)}${note}`);
}
