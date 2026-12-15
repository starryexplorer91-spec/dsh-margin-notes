# Margin Notes guide

**English** · [简体中文](guide.zh.md) · [日本語](guide.ja.md) · [Español](guide.es.md) · [Français](guide.fr.md) · [Deutsch](guide.de.md) · [Português](guide.pt.md) · [Русский](guide.ru.md)

[Back to installation and first steps](../README.md)

## Common questions

### What if this computer can’t connect to GitHub?

[Download the ZIP](https://github.com/starryexplorer91-spec/dsh-margin-notes/archive/refs/heads/main.zip) on another device, then copy it to the computer that runs DSH.

Unzip it and move `dsh-margin-notes-main` somewhere permanent. Open **Plugins → Add plugin** in DSH. Enter the full path to the folder in **Plugin package name**, then choose **Install → Enable now**. Don’t use the ZIP path. Keep the folder in place after installation.

For a `.tgz` archive, extract it and select the `package` folder inside. Neither method requires a build.

### Why don’t I see Comment after selecting text?

- **Document:** In the preview menu on the right, choose **Notes · Markdown** or **Notes · Source** and select a passage in the body. Markdown, plain text and common source files work. PDFs, Word documents and images do not.
- **Chat:** Start inside one of your messages or a completed agent reply. Reasoning, tool output and attachments are excluded.
- **Neither:** Check that **Margin Notes** is enabled in **Plugins**. If DSH asks you to restart, quit and reopen it. Refreshing the page isn’t enough.

### How do I ask about several messages at once?

Open **Notes → Select messages** in the top bar. Check individual messages or click **Start range** and **End range**, then uncheck any messages you don’t want to share. To include only part of a message, click **Expand** and highlight the passage.

The selected messages form one quote. For separate replies, write a note on each passage, click **Add to review** each time, then choose a recipient in **In review** and send the batch. Each batch belongs to one document or one chat.

### Where did my unfinished note go?

Closing a nonempty editor saves a draft. Look above the document or at the bottom of the **Notes** inbox for a chat draft. Drafts and notes in **In review** have not been sent.

Drafts, replies and read status are stored in this browser, not synced across devices. Switching browsers or Web ports, or clearing site data, can make them inaccessible.

### I haven’t received a reply. Should I send the note again?

First check the recipient chat. The agent may still be working or may have posted a single summary there. Open the discussion and choose **Refresh replies**. A batch summary is not copied onto every note.

If delivery was interrupted, confirm that the recipient didn’t get your review before choosing **In review → Revoke sharing and restore drafts**. The plugin never resends automatically.

### How can another agent follow up?

For example, the first agent suggested changing “west gate” to “south gate”. In that discussion, click **Reply**, ask “Please update the event notice with that change”, then choose a chat that can edit the file.

Click **Review sharing** to check the recipient and the earlier questions and answers. Then click **Confirm send**. To leave them out, uncheck **Include this discussion** and explain your request in the new note. Changing agents does not forward the entire conversation.

### Does Resolve change the source?

No. It only marks the discussion as handled. Choose **Reopen** under **Resolved** to continue later. You’ll still be notified of new replies.

### Can I find a passage after it changes?

Click the quote in the inbox. The plugin looks for the original text first. For a Git-tracked file, it can also try to locate the edit. Old notes retain the original passage. Select the updated text to review the new version.

Expand **Git diff** to see lines added or removed near the quote since the last commit. This includes everyone’s staged and unstaged changes and doesn’t tell you who made them. The plugin does not initialize a repository, stage changes or commit anything.

The comparison is only available for readable, tracked files in a regular local Git repository. It stays hidden if there is no relevant change, the match is uncertain, or either file version or the diff exceeds 1 MiB.

## What gets shared?

Before you send a note, the draft stays local. Sending shares the selection, your comment, the source name and location, and your review brief with the recipient. It does not automatically include the whole file, nearby paragraphs, unrelated drafts or the Git diff.

- **An existing agent** retains its chat context and tool permissions. Selecting a passage limits what the plugin sends, not what the agent can access.
- **Temporary reviewer** starts a new read-only chat. It can read the review you share and post replies but cannot open other files or run commands. The chat is not deleted automatically.
- **Follow-ups** can include previous questions and answers in this discussion, not other items in the batch or the old review brief. These exchanges give context, not permission. Expired or revoked exchanges are excluded. Click **Preview** to check the text before sending.

### How can I stop sharing?

Open the relevant note and choose **More actions → Revoke review access**. This stops further reads and replies through the plugin for **all notes in that batch**. Access lasts at most 30 days.

Revoking access cannot recall delivered messages. If you shared the same exchanges again, revoke each review separately. Resolving a discussion, deleting the file or clearing browser data does not revoke access.

### What are the limits?

| Content | Limit |
| --- | --- |
| Review | 80 notes, approximately 1.5 MiB total |
| Single quote | 1 MiB |
| Note or review brief | 6,000 UTF-16 code units each |
| Earlier exchanges per follow-up | Most recent 32 complete exchanges, up to 128 KiB total |

Long quotes are read in parts. If you want every part checked, say so in your note and check the progress in the discussion. Split larger reviews into batches.

## Language

Margin Notes follows the language selected in DSH. English is the fallback. Switching languages does not translate your original text, notes or replies.

## Development and testing

Normal installation needs none of the steps below. The plugin targets the DSH 0.3.0-rc.2 APIs. Developers need Node.js 22 or later and npm.

```sh
npm ci
npm test
npm run build && npm pack
```

The repository includes the prebuilt client. Rebuild and commit it whenever you change client code or translations.

Optional tests use isolated data, not personal chats:

```sh
# Extra integration tests with the corresponding DSH SDK
DSH_NOTE_MODULES="/path/to/dsh/node_modules/@deepseek-ai" npm test

# Interaction tests with local Chrome
CHROME_BIN="/path/to/chrome" npm run test:browser
```

These tests do not verify replies in a live chat. After installation, send one short note and check for a matching reply in the inbox. See [third-party notices](../NOTICE.md).
