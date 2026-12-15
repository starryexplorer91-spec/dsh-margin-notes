# 选区评审

在 DeepSeek Harness（DSH）里读文档、看代码、翻聊天记录时，**选中哪句，就问哪句**。每条回复都和原文放在一起。

![DSH 操作截图：选中 6 月 18 日，写下「这个日期准确吗？」并加入评审。Agent 对照排班表，指出另一处写的是 6 月 19 日。](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.png)

**开放日是 18 日还是 19 日？** 分别给通知和排班表里的日期加批注，再点文档上方的 **待提交 → 提交评审**，让 Agent 对照两处原文，指出冲突。

*上图为 DSH 分步截图，使用虚构的活动通知。已隐藏会话名，另加中文标注。*

## 安装

打开 DSH 的 **插件 → 添加插件**，把下面这行粘贴到 **插件包名** 输入框：

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

点 **安装**，再点 **立即启用**。如果提示重启，完全退出 DSH 后再打开。

## 先在聊天里试一条

1. 等 Agent 回答完，选中回复里的一句话，点旁边的 **批注**。
2. 写下「能举个例子吗？」然后点 **提交单条**。
3. 点顶栏的 **批注** 打开收件箱，点开刚才那条讨论看回答。想继续问就点 **回复**，处理完了就点 **解决**。

## 一篇文档有好几处要改？

在 DSH 右侧打开文档，选中文字，点 **批注**。如果没看到按钮，在预览菜单里切到 **批注 · Markdown** 或 **批注 · 源码**。

- 每处写完点 **加入评审**。这一步只是攒起来，还没发给 Agent。
- 全部标完，点文档上方的 **待提交**，选好接收人，再点 **提交评审**。
- 收到回复后，在收件箱点对应的引文，就能跳回原文。

**只想听建议？** 选 **临时评审 Agent**，它不能改文件。想让 Agent 直接修改，就选有编辑权限的会话，写清楚要改哪个文件。

[常见问题](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.md) · [共享了哪些内容](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.md#共享了哪些内容) · [开发与测试](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.md#开发与测试)
