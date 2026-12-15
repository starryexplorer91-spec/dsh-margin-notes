# 余白ノート

[English](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.md) · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · **日本語** · [Español](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.es.md) · [Français](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.fr.md) · [Deutsch](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.de.md) · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · [Русский](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ru.md)

DeepSeek Harness（DSH）で文書やコード、チャットの一文を選んで、**その場で質問**できます。返信は質問した箇所に紐づくので、後から読み返すときも迷いません。

![6月18日を選択し、「この日付で合っていますか？」とレビューに追加。エージェントがボランティアの予定表で6月19日という日付を見つけます。](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.ja.png)

**6月18日、それとも19日？** お知らせと予定表からそれぞれ日付を選び、同じレビューに追加します。文書の上にある **送信待ち → レビューを送信** を選ぶと、エージェントは日付を推測せず、食い違いを指摘します。

*架空の中国語のイベント案内を使った実際の DSH 画面です。セッション名を隠し、手順の説明を加えています。*

## インストール

DSH の **プラグイン → プラグインを追加** を開き、**プラグインパッケージ名** に次のアドレスを貼り付けます。

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

**インストール** を選び、続いて **今すぐ有効化** を押します。再起動を求められたら、DSH を完全に終了してから開き直してください。

## チャットで試す

1. エージェントの返信が完了したら、一文を選んで **コメント** を押します。
2. 「例を挙げてもらえますか？」と入力し、**コメントを送信** を押します。
3. 上部バーの **ノート** を開いて返信を確認します。続けるときは **返信**、終わったら **解決** を選びます。画面が狭いときは受信トレイのアイコンが目印です。

## 文書をレビューする

右側でファイルを開き、テキストを選択します。**コメント** が表示されない場合は、プレビューを **ノート · Markdown** または **ノート · ソース** に切り替えてください。

- 気になる箇所ごとに **レビューに追加** を押します。この時点ではまだ送信されません。
- **送信待ち** を開き、送信先を選んで **レビューを送信** を押します。
- 受信箱で引用文を押すと、文書の該当箇所に戻れます。

**意見だけ聞きたいときは？** ファイルを編集できない **一時レビュアー** を選びます。修正を頼む場合は、書き込み権限のあるチャットを選び、ファイル名を明記してください。

プラグインの表示言語は DSH の設定に従います。未対応の言語では英語で表示されます。ユーザーのコンテンツは翻訳しません。

[使い方、プライバシー、トラブルシューティング](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.ja.md)

## プロジェクト

[変更履歴](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [開発への参加](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [セキュリティ問題を非公開で報告](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

本プロジェクト独自のコードは [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE) で提供されます。同梱の依存関係には[それぞれのライセンス](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md)が適用されます。
