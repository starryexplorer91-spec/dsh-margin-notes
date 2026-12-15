export const zh = {
  docMarkdown: '批注 · Markdown', docSource: '批注 · 源码',
  docReadOnly: '尚未确认文件来源，暂时只能阅读。',
  docProse: 'Markdown 正文', docCode: '源码正文',
  docRange: '请在已加载的正文内分段划选。',
  docMissing: '原文待重新定位：', docLoading: '加载后继续核验：',
  docNote: '批注 {n}', docOpen: '打开批注 {n}', docUnread: '{n} 条未读回复',
  docPending: '待提交', docResolved: '已解决',
}

export const en = {
  docMarkdown: 'Notes · Markdown', docSource: 'Notes · Source',
  docReadOnly: 'Read only until the file location is confirmed.',
  docProse: 'Markdown document', docCode: 'Source text',
  docRange: 'Select one passage at a time within the loaded text.',
  docMissing: 'Source not found: ', docLoading: 'Checking as more text loads: ',
  docNote: 'Note {n}', docOpen: 'Open note {n}', docUnread: 'Unread replies: {n}',
  docPending: 'Pending', docResolved: 'Resolved',
}

export const defaultLabel = (key, params) => zh[key].replace('{n}', params?.n ?? '')
