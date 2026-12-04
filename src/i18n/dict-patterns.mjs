/**
 * Antigravity Studio — Dynamic Pattern Translators (100% JSON-serializable)
 * Supports {{DUR:...}} markers resolved by i18n-engine.mjs for English duration phrases.
 */

export const DYNAMIC_PATTERNS = [
  // Subscription & Quota messages
  [/^Your plan:\s*(.+)$/i, '当前套餐：$1'],
  [/^Configure what the agent can do in local and (.+) conversations\.$/i, '配置智能体在本地与 $1 对话中可执行的操作。'],
  [/^Controls permissions for (.+) conversations\.$/i, '控制 $1 对话中的智能体操作权限。'],
  [/^Inherits your Global Permissions when working (.+)\.$/i, '在 $1 工作时继承你的全局权限设置。'],
  [
    /^You have used some of your weekly limit,\s*it will fully refresh in\s+(.+?)\.?$/i,
    '已使用部分本周配额，将在 {{DUR:$1}} 后完全刷新。',
  ],
  [
    /^You have used some of your 5-hour limit,\s*it will fully refresh in\s+(.+?)\.?$/i,
    '已使用部分 5 小时配额，将在 {{DUR:$1}} 后完全刷新。',
  ],
  [
    /^You have used all of your weekly limit,\s*it will refresh in\s+(.+?)\.?$/i,
    '本周配额已用尽，将在 {{DUR:$1}} 后刷新。',
  ],
  [
    /^You have used all of your 5-hour limit,\s*it will refresh in\s+(.+?)\.?$/i,
    '5 小时配额已用尽，将在 {{DUR:$1}} 后刷新。',
  ],
  [/^Refreshes in\s+(.+?)\.?$/i, '{{DUR:$1}} 后刷新'],
  [/^(\d+)%\s+left$/i, '剩余 $1%'],
  [/^Resets in\s+(\d+)d\s*(\d+)h$/i, '$1 天 $2 小时后重置'],
  [/^Resets in\s+(\d+)h\s*(\d+)m$/i, '$1 小时 $2 分钟后重置'],
  [/^Resets in\s+(\d+)m\s*(\d+)s$/i, '$1 分 $2 秒后重置'],
  [/^Resets in\s+(\d+)d$/i, '$1 天后重置'],
  [/^Resets in\s+(\d+)h$/i, '$1 小时后重置'],
  [/^Resets in\s+(\d+)m$/i, '$1 分钟后重置'],
  [/^Resets in\s+(.+?)\.?$/i, '{{DUR:$1}} 后重置'],

  // Agent & Task counts
  [/^No agents running$/i, '暂无运行中的智能体'],
  [/^1 agent running$/i, '1 个智能体运行中'],
  [/^(\d+)\s+agents?\s+running$/i, '$1 个智能体运行中'],
  [/^(\d+)\s+tasks?\s+running$/i, '$1 个任务运行中'],
  [/^(\d+)\s+running$/i, '$1 个运行中'],
  [/^(\d+)\s+active$/i, '$1 个进行中'],
  [/^(\d+)\s+pending$/i, '$1 个等待中'],
  [/^(\d+)\s+completed$/i, '$1 个已完成'],
  [/^(\d+)\s+failed$/i, '$1 个失败'],

  // Sidebar expand / show more
  [/^Show\s+(\d+)\s+More$/i, '展开其余 $1 条'],
  [/^Show\s+(\d+)\s+Less$/i, '收起 $1 条'],
  [/^(\d+)\s+more$/i, '其余 $1 项'],

  // File, step & diff counts
  [/^(\d+)\s+files?\s+changed$/i, '共变更 $1 个文件'],
  [/^(\d+)\s+files?\s+edited$/i, '已编辑 $1 个文件'],
  [/^(\d+)\s+changes?$/i, '$1 处变更'],
  [/^(\d+)\s+comments?$/i, '$1 条评论'],
  [/^(\d+)\s+matches?$/i, '$1 处匹配'],
  [/^(\d+)\s+results?$/i, '$1 条结果'],
  [/^(\d+)\s+items?$/i, '$1 项'],
  [/^(\d+)\s+selected$/i, '已选 $1 项'],
  [/^(\d+)\s+queued$/i, '$1 条排队中'],
  [/^(\d+)\/(\d+)\s+steps?$/i, '第 $1/$2 步'],
  [/^(\d+)\s+steps?$/i, '$1 个步骤'],
  [/^Step\s+(\d+)\s+of\s+(\d+)$/i, '第 $1 / $2 步'],
  [/^Restore\s+(\d+)\s+cleared$/i, '恢复 $1 条已清除项'],

  // Thought & Worked durations
  [/^Thought for\s+(\d+(?:\.\d+)?)\s*s(?:econds?)?$/i, '已思考 $1 秒'],
  [/^Thought for\s+(\d+)\s*m(?:in(?:ute)?s?)?\s+(\d+)\s*s$/i, '已思考 $1 分 $2 秒'],
  [/^Thought for\s+(\d+)\s*m(?:in(?:ute)?s?)?$/i, '已思考 $1 分钟'],
  [/^Worked for\s+(\d+(?:\.\d+)?)\s*s(?:econds?)?$/i, '已处理 $1 秒'],
  [/^Worked for\s+(\d+)\s*m(?:in(?:ute)?s?)?\s+(\d+)\s*s$/i, '已处理 $1 分 $2 秒'],
  [/^Worked for\s+(\d+)\s*m(?:in(?:ute)?s?)?$/i, '已处理 $1 分钟'],
  [/^Worked for\s+(\d+)\s*h(?:(?:ou)?rs?)?\s+(\d+)\s*m$/i, '已处理 $1 小时 $2 分'],
  [/^Worked for\s+(\d+)\s*h(?:(?:ou)?rs?)?$/i, '已处理 $1 小时'],

  // Relative timestamps (full & compact sidebar badges)
  [/^(\d+)\s*s(?:ec(?:ond)?s?)?\s+ago$/i, '$1 秒前'],
  [/^(\d+)\s*m(?:in(?:ute)?s?)?\s+ago$/i, '$1 分钟前'],
  [/^(\d+)\s*h(?:(?:ou)?rs?)?\s+ago$/i, '$1 小时前'],
  [/^(\d+)\s*d(?:ays?)?\s+ago$/i, '$1 天前'],
  [/^(\d+)\s*w(?:eeks?)?\s+ago$/i, '$1 周前'],
  [/^(\d+)\s*mo(?:nth)?s?\s+ago$/i, '$1 个月前'],
  [/^in\s+(\d+)\s*m(?:in(?:ute)?s?)?$/i, '$1 分钟后'],
  [/^in\s+(\d+)\s*h(?:(?:ou)?rs?)?$/i, '$1 小时后'],
  [/^in\s+(\d+)\s*d(?:ays?)?$/i, '$1 天后'],
  [/^(\d+)m$/, '$1分钟'],
  [/^(\d+)h$/, '$1小时'],
  [/^(\d+)d$/, '$1天'],
  [/^(\d+)w$/, '$1周'],

  // Tool / action verbs in status headers
  [/^Reading\s+(.+)$/, '正在读取 $1'],
  [/^Editing\s+(.+)$/, '正在编辑 $1'],
  [/^Writing\s+(.+)$/, '正在写入 $1'],
  [/^Creating\s+(.+)$/, '正在创建 $1'],
  [/^Deleting\s+(.+)$/, '正在删除 $1'],
  [/^Searching\s+(.+)$/, '正在搜索 $1'],
  [/^Running\s+(.+)$/, '正在运行 $1'],
  [/^Analyzed\s+(.+)$/, '已分析 $1'],
  [/^Edited\s+(.+)$/, '已编辑 $1'],
  [/^Created\s+(.+)$/, '已创建 $1'],
  [/^Deleted\s+(.+)$/, '已删除 $1'],
  [/^Read\s+(.+)$/, '已读取 $1'],
];
