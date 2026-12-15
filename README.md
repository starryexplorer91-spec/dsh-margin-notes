# Margin Notes

**English** · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · [日本語](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ja.md) · [Español](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.es.md) · [Français](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.fr.md) · [Deutsch](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.de.md) · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · [Русский](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ru.md)

Select a line in a DeepSeek Harness (DSH) document, code file or chat and **ask about it right there**. Replies stay with the passage they refer to.

![Select June 18, ask “Is this date correct?”, and add it to a review. The agent finds June 19 on the volunteer schedule.](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.en.png)

**June 18 or 19?** Add the date from the announcement and the date from the schedule to the same review. Above the document, choose **In review → Send review**. The agent flags the mismatch instead of guessing.

*Real DSH screenshots using a fictional Chinese event notice. Session names are hidden and the steps are annotated.*

## Install

Open **Plugins → Add plugin** in DSH and paste this address into **Plugin package name**:

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

Choose **Install**, then **Enable now**. If asked to restart, quit DSH completely and reopen it.

## Try it in a chat

1. Once the agent finishes replying, select a sentence and click **Comment**.
2. Ask “Can you give me an example?” and click **Send note**.
3. Open **Notes** in the top bar to see the reply. Choose **Reply** to continue or **Resolve** when you’re done. On narrow screens, look for the inbox icon.

## Review a document

Open a file on the right and select some text. If **Comment** is missing, switch the preview to **Notes · Markdown** or **Notes · Source**.

- Click **Add to review** at each passage. Nothing is sent yet.
- Open **In review**, choose a recipient, then click **Send review**.
- Click a quote in the inbox to jump back to the document.

**Just want feedback?** Choose **Temporary reviewer**. It can’t edit files. To request edits, choose a chat with write access and name the file.

The plugin follows the language selected in DSH and falls back to English. It does not translate your content.

[Usage, privacy and troubleshooting](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.md)

## Project

[Changes](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [Contribute](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [Report a security issue privately](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

Original work is licensed under [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE). Bundled dependencies keep their own [licenses](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md).
