const store = require('./store');
const parser = require('./parser');
const chalk = require('chalk');
const dayjs = require('dayjs');

function init(projectName, options) {
  const workDir = options.dir || process.cwd();
  if (store.isStoreInitialized(workDir)) {
    console.log(chalk.yellow('会议纪要项目已存在于此目录。'));
    return;
  }
  const sp = store.ensureStore(workDir);
  if (projectName) {
    const config = store.loadConfig(workDir);
    config.project = projectName;
    store.saveConfig(config, workDir);
  }
  console.log(chalk.green('✔ 会议纪要项目初始化成功！'));
  console.log(chalk.gray(`  项目: ${projectName || '(未命名)'}`));
  console.log(chalk.gray(`  存储目录: ${sp}`));
}

function importTranscript(file, options) {
  const workDir = options.dir || process.cwd();
  if (!store.isStoreInitialized(workDir)) {
    console.log(chalk.red('请先运行 mm init 初始化项目。'));
    return;
  }

  const fs = require('fs-extra');
  if (!fs.existsSync(file)) {
    console.log(chalk.red(`文件不存在: ${file}`));
    return;
  }

  const text = fs.readFileSync(file, 'utf-8');
  const segments = parser.parseTranscript(text);
  const grouped = parser.groupBySpeaker(segments);
  const actions = parser.extractActionItems(segments);
  const decisions = parser.extractDecisions(segments);
  const unconfirmed = parser.extractUnconfirmed(segments);

  const meetingDate = options.date || dayjs().format('YYYY-MM-DD');
  const meetingTitle = options.title || `会议 ${meetingDate}`;

  const meeting = {
    id: store.generateId(),
    title: meetingTitle,
    date: meetingDate,
    project: options.project || '',
    segments,
    groupedBySpeaker: grouped,
    actionItems: actions.map(a => ({ ...a, id: store.generateId() })),
    decisions,
    unconfirmed,
    transcriptFile: file,
    createdAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  };

  const meetings = store.loadMeetings(workDir);
  meetings.push(meeting);
  store.saveMeetings(meetings, workDir);

  const tasks = store.loadTasks(workDir);
  for (const a of meeting.actionItems) {
    tasks.push({ ...a, meetingId: meeting.id });
  }
  store.saveTasks(tasks, workDir);

  console.log(chalk.green('✔ 录音转写文本导入成功！'));
  console.log(chalk.gray(`  会议ID: ${meeting.id}`));
  console.log(chalk.gray(`  标题: ${meetingTitle}`));
  console.log(chalk.gray(`  日期: ${meetingDate}`));
  console.log(chalk.gray(`  发言人: ${grouped.length} 位`));
  console.log(chalk.cyan(`  待办事项: ${actions.length} 条`));
  console.log(chalk.magenta(`  决策结论: ${decisions.length} 条`));
  console.log(chalk.yellow(`  待确认内容: ${unconfirmed.length} 条`));
}

function showSummary(options) {
  const workDir = options.dir || process.cwd();
  if (!store.isStoreInitialized(workDir)) {
    console.log(chalk.red('请先运行 mm init 初始化项目。'));
    return;
  }

  const meetings = store.loadMeetings(workDir);
  const config = store.loadConfig(workDir);
  let filtered = meetings;

  if (options.project) {
    filtered = filtered.filter(m => m.project === options.project);
  }
  if (options.date) {
    filtered = filtered.filter(m => m.date === options.date);
  }
  if (options.id) {
    filtered = filtered.filter(m => m.id === options.id);
  }

  if (filtered.length === 0) {
    console.log(chalk.yellow('没有找到匹配的会议记录。'));
    return;
  }

  for (const meeting of filtered) {
    console.log('\n' + chalk.bold.blue('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
    console.log(chalk.bold(`📋 ${meeting.title}`));
    console.log(chalk.gray(`   日期: ${meeting.date}  |  ID: ${meeting.id}`));
    if (meeting.project) console.log(chalk.gray(`   项目: ${meeting.project}`));

    console.log('\n' + chalk.bold('👤 按发言人归并:'));
    for (const g of meeting.groupedBySpeaker || []) {
      console.log(chalk.cyan(`  ${g.speaker}:`));
      for (const c of g.contents) {
        console.log(chalk.white(`    - ${c}`));
      }
    }

    if (meeting.decisions && meeting.decisions.length > 0) {
      console.log('\n' + chalk.bold.magenta('✅ 决策结论:'));
      for (const d of meeting.decisions) {
        console.log(chalk.magenta(`  - ${d.content}`));
        console.log(chalk.gray(`    (发言人: ${d.speaker})`));
      }
    }

    if (meeting.actionItems && meeting.actionItems.length > 0) {
      console.log('\n' + chalk.bold.cyan('📌 待办事项:'));
      for (const a of meeting.actionItems) {
        const statusIcon = a.status === 'done' ? '✔' : a.status === 'overdue' ? '⚠' : '○';
        const assignee = a.assignee ? ` [${a.assignee}]` : '';
        const due = a.dueDate ? ` 截止:${a.dueDate}` : '';
        console.log(chalk.cyan(`  ${statusIcon} ${a.content}${assignee}${due}`));
      }
    }

    if (meeting.unconfirmed && meeting.unconfirmed.length > 0) {
      console.log('\n' + chalk.bold.yellow('❓ 待确认内容:'));
      for (const u of meeting.unconfirmed) {
        console.log(chalk.yellow(`  - ${u.content}`));
        console.log(chalk.gray(`    (发言人: ${u.speaker})`));
      }
    }
  }
}

function manageTasks(options) {
  const workDir = options.dir || process.cwd();
  if (!store.isStoreInitialized(workDir)) {
    console.log(chalk.red('请先运行 mm init 初始化项目。'));
    return;
  }

  const tasks = store.loadTasks(workDir);

  if (options.overdue) {
    const overdue = parser.getOverdueTasks(tasks);
    if (overdue.length === 0) {
      console.log(chalk.green('没有逾期事项。'));
      return;
    }
    console.log(chalk.bold.red(`⚠ 逾期事项 (${overdue.length} 条):`));
    for (const t of overdue) {
      console.log(chalk.red(`  - ${t.content}`));
      console.log(chalk.gray(`    负责人: ${t.assignee || '未指定'}  截止: ${t.dueDate}  会议: ${t.meetingId}`));
    }
    return;
  }

  if (options.search) {
    const keyword = options.search;
    const matched = tasks.filter(t => t.content.includes(keyword) || (t.assignee && t.assignee.includes(keyword)));
    if (matched.length === 0) {
      console.log(chalk.yellow(`没有找到包含 "${keyword}" 的事项。`));
      return;
    }
    console.log(chalk.bold.cyan(`🔍 检索结果 ("${keyword}", ${matched.length} 条):`));
    for (const t of matched) {
      const statusIcon = t.status === 'done' ? '✔' : '○';
      console.log(chalk.cyan(`  ${statusIcon} ${t.content}`));
      console.log(chalk.gray(`    负责人: ${t.assignee || '未指定'}  截止: ${t.dueDate || '未设置'}`));
    }
    return;
  }

  if (options.assign && options.assignee) {
    const taskId = options.assign;
    const task = tasks.find(t => t.id === taskId);
    if (!task) {
      console.log(chalk.red(`未找到事项ID: ${taskId}`));
      return;
    }
    task.assignee = options.assignee;
    if (options.due) task.dueDate = options.due;
    store.saveTasks(tasks, workDir);
    console.log(chalk.green(`✔ 已设置负责人: ${options.assignee}`));
    if (options.due) console.log(chalk.green(`✔ 已设置截止日期: ${options.due}`));
    return;
  }

  if (options.done) {
    const taskId = options.done;
    const task = tasks.find(t => t.id === taskId);
    if (!task) {
      console.log(chalk.red(`未找到事项ID: ${taskId}`));
      return;
    }
    task.status = 'done';
    store.saveTasks(tasks, workDir);
    console.log(chalk.green(`✔ 事项已完成: ${task.content}`));
    return;
  }

  console.log(chalk.bold.cyan(`📋 全部待办事项 (${tasks.length} 条):`));
  for (const t of tasks) {
    const statusIcon = t.status === 'done' ? '✔' : t.status === 'overdue' ? '⚠' : '○';
    const assignee = t.assignee ? ` [${t.assignee}]` : '';
    const due = t.dueDate ? ` 截止:${t.dueDate}` : '';
    const color = t.status === 'done' ? chalk.green : t.status === 'overdue' ? chalk.red : chalk.cyan;
    console.log(color(`  ${statusIcon} ${t.content}${assignee}${due}`));
    console.log(chalk.gray(`    ID: ${t.id}`));
  }
}

function exportData(options) {
  const workDir = options.dir || process.cwd();
  if (!store.isStoreInitialized(workDir)) {
    console.log(chalk.red('请先运行 mm init 初始化项目。'));
    return;
  }

  const meetings = store.loadMeetings(workDir);
  const tasks = store.loadTasks(workDir);
  const config = store.loadConfig(workDir);
  let filtered = meetings;

  if (options.project) {
    filtered = filtered.filter(m => m.project === options.project);
  }
  if (options.id) {
    filtered = filtered.filter(m => m.id === options.id);
  }

  if (options.weekly) {
    const snippet = parser.generateWeeklySnippet(meetings, options.weekly === true ? undefined : options.weekly);
    const output = formatWeeklySnippet(snippet, options.format === 'text' ? 'text' : 'markdown');
    const outFile = options.output || `周报_${snippet.weekRange}.md`;
    require('fs-extra').writeFileSync(outFile, output, 'utf-8');
    console.log(chalk.green(`✔ 周报片段已导出: ${outFile}`));
    return;
  }

  if (filtered.length === 0) {
    console.log(chalk.yellow('没有找到匹配的会议记录。'));
    return;
  }

  const format = options.format === 'text' ? 'text' : 'markdown';
  const output = formatMeetings(filtered, tasks, format);
  const ext = format === 'text' ? 'txt' : 'md';
  const outFile = options.output || `会议纪要_${dayjs().format('YYYYMMDD')}.${ext}`;
  require('fs-extra').writeFileSync(outFile, output, 'utf-8');
  console.log(chalk.green(`✔ 已导出: ${outFile}`));
}

function formatMeetings(meetings, tasks, format) {
  if (format === 'text') {
    return meetings.map(m => {
      let s = '';
      s += `${m.title}\n`;
      s += `日期: ${m.date}\n`;
      if (m.project) s += `项目: ${m.project}\n`;
      s += `${'='.repeat(40)}\n\n`;

      s += `按发言人归并:\n`;
      s += `${'-'.repeat(30)}\n`;
      for (const g of m.groupedBySpeaker || []) {
        s += `${g.speaker}:\n`;
        for (const c of g.contents) {
          s += `  - ${c}\n`;
        }
      }

      if (m.decisions && m.decisions.length > 0) {
        s += `\n决策结论:\n`;
        s += `${'-'.repeat(30)}\n`;
        for (const d of m.decisions) {
          s += `  - ${d.content} (发言人: ${d.speaker})\n`;
        }
      }

      const meetingTasks = tasks.filter(t => t.meetingId === m.id);
      if (meetingTasks.length > 0) {
        s += `\n待办事项:\n`;
        s += `${'-'.repeat(30)}\n`;
        for (const t of meetingTasks) {
          const assignee = t.assignee ? ` [${t.assignee}]` : '';
          const due = t.dueDate ? ` 截止:${t.dueDate}` : '';
          const status = t.status === 'done' ? '[完成]' : '[待办]';
          s += `  ${status} ${t.content}${assignee}${due}\n`;
        }
      }

      if (m.unconfirmed && m.unconfirmed.length > 0) {
        s += `\n待确认内容:\n`;
        s += `${'-'.repeat(30)}\n`;
        for (const u of m.unconfirmed) {
          s += `  - ${u.content} (发言人: ${u.speaker})\n`;
        }
      }

      return s;
    }).join('\n\n');
  }

  return meetings.map(m => {
    let s = '';
    s += `# ${m.title}\n\n`;
    s += `- **日期**: ${m.date}\n`;
    if (m.project) s += `- **项目**: ${m.project}\n`;
    s += `\n---\n\n`;

    s += `## 按发言人归并\n\n`;
    for (const g of m.groupedBySpeaker || []) {
      s += `### ${g.speaker}\n\n`;
      for (const c of g.contents) {
        s += `- ${c}\n`;
      }
      s += '\n';
    }

    if (m.decisions && m.decisions.length > 0) {
      s += `## 决策结论\n\n`;
      for (const d of m.decisions) {
        s += `- ${d.content} *(发言人: ${d.speaker})*\n`;
      }
      s += '\n';
    }

    const meetingTasks = tasks.filter(t => t.meetingId === m.id);
    if (meetingTasks.length > 0) {
      s += `## 待办事项\n\n`;
      s += `| 状态 | 内容 | 负责人 | 截止日期 |\n`;
      s += `|------|------|--------|----------|\n`;
      for (const t of meetingTasks) {
        const status = t.status === 'done' ? '✅ 完成' : '⬜ 待办';
        s += `| ${status} | ${t.content} | ${t.assignee || '-'} | ${t.dueDate || '-'} |\n`;
      }
      s += '\n';
    }

    if (m.unconfirmed && m.unconfirmed.length > 0) {
      s += `## 待确认内容\n\n`;
      for (const u of m.unconfirmed) {
        s += `- ❓ ${u.content} *(发言人: ${u.speaker})*\n`;
      }
      s += '\n';
    }

    return s;
  }).join('\n---\n\n');
}

function formatWeeklySnippet(snippet, format) {
  if (format === 'text') {
    let s = '';
    s += `周报 ${snippet.weekRange}\n`;
    s += `本周会议: ${snippet.meetingCount} 场\n`;
    for (const m of snippet.meetings) {
      s += `  - ${m}\n`;
    }
    s += `\n待办事项:\n`;
    for (const a of snippet.actions) {
      s += `  - ${a.content}\n`;
    }
    s += `\n决策结论:\n`;
    for (const d of snippet.decisions) {
      s += `  - ${d.content}\n`;
    }
    return s;
  }

  let s = '';
  s += `# 周报 ${snippet.weekRange}\n\n`;
  s += `本周共召开 **${snippet.meetingCount}** 场会议：\n\n`;
  for (const m of snippet.meetings) {
    s += `- ${m}\n`;
  }
  if (snippet.actions.length > 0) {
    s += `\n## 待办事项\n\n`;
    for (const a of snippet.actions) {
      s += `- ${a.content}\n`;
    }
  }
  if (snippet.decisions.length > 0) {
    s += `\n## 决策结论\n\n`;
    for (const d of snippet.decisions) {
      s += `- ${d.content}\n`;
    }
  }
  return s;
}

function reviewMeetings(options) {
  const workDir = options.dir || process.cwd();
  if (!store.isStoreInitialized(workDir)) {
    console.log(chalk.red('请先运行 mm init 初始化项目。'));
    return;
  }

  const meetings = store.loadMeetings(workDir);
  const tasks = store.loadTasks(workDir);

  if (options.merge) {
    const ids = options.merge.split(',');
    const merged = parser.mergeMeetings(ids, meetings);
    if (!merged) {
      console.log(chalk.red('合并需要至少2个有效的会议ID，用逗号分隔。'));
      return;
    }
    merged.id = store.generateId();
    meetings.push(merged);
    store.saveMeetings(meetings, workDir);
    console.log(chalk.green(`✔ 会议合并成功！新会议ID: ${merged.id}`));
    return;
  }

  if (options.unconfirmed) {
    const all = [];
    for (const m of meetings) {
      for (const u of m.unconfirmed || []) {
        all.push({ ...u, meetingTitle: m.title, meetingDate: m.date, meetingId: m.id });
      }
    }
    if (all.length === 0) {
      console.log(chalk.green('没有待确认内容。'));
      return;
    }
    console.log(chalk.bold.yellow(`❓ 待确认内容 (${all.length} 条):`));
    for (const u of all) {
      console.log(chalk.yellow(`  - ${u.content}`));
      console.log(chalk.gray(`    发言人: ${u.speaker}  会议: ${u.meetingTitle} (${u.meetingDate})`));
    }
    return;
  }

  let hasIssues = false;
  console.log(chalk.bold.blue('🔍 会议纪要审查报告\n'));

  const requiredFields = ['title', 'date', 'segments', 'groupedBySpeaker', 'actionItems', 'decisions'];
  for (const m of meetings) {
    const missing = [];
    for (const f of requiredFields) {
      if (!m[f] || (Array.isArray(m[f]) && m[f].length === 0)) {
        missing.push(f);
      }
    }

    const meetingTasks = tasks.filter(t => t.meetingId === m.id);
    const tasksNoAssignee = meetingTasks.filter(t => !t.assignee);
    const tasksNoDue = meetingTasks.filter(t => !t.dueDate && t.status !== 'done');

    if (missing.length > 0 || tasksNoAssignee.length > 0 || tasksNoDue.length > 0) {
      hasIssues = true;
      console.log(chalk.bold(`📋 ${m.title} (${m.date})`));

      if (missing.length > 0) {
        console.log(chalk.red(`  ⚠ 缺少字段: ${missing.join(', ')}`));
      }
      if (tasksNoAssignee.length > 0) {
        console.log(chalk.yellow(`  ⚠ ${tasksNoAssignee.length} 条待办未指定负责人`));
        for (const t of tasksNoAssignee) {
          console.log(chalk.gray(`    - ${t.content}`));
        }
      }
      if (tasksNoDue.length > 0) {
        console.log(chalk.yellow(`  ⚠ ${tasksNoDue.length} 条待办未设置截止日期`));
        for (const t of tasksNoDue) {
          console.log(chalk.gray(`    - ${t.content}`));
        }
      }
      console.log();
    }
  }

  const overdue = parser.getOverdueTasks(tasks);
  if (overdue.length > 0) {
    hasIssues = true;
    console.log(chalk.bold.red(`⚠ 逾期事项 (${overdue.length} 条):`));
    for (const t of overdue) {
      console.log(chalk.red(`  - ${t.content}`));
      console.log(chalk.gray(`    负责人: ${t.assignee || '未指定'}  截止: ${t.dueDate}`));
    }
    console.log();
  }

  if (!hasIssues) {
    console.log(chalk.green('✔ 所有会议纪要完整，无遗漏字段。'));
  }

  const totalMeetings = meetings.length;
  const totalTasks = tasks.length;
  const doneTasks = tasks.filter(t => t.status === 'done').length;
  const openTasks = tasks.filter(t => t.status !== 'done').length;

  console.log(chalk.bold.blue('\n📊 统计概览:'));
  console.log(chalk.gray(`  总会议数: ${totalMeetings}`));
  console.log(chalk.gray(`  总待办数: ${totalTasks} (完成: ${doneTasks}, 待办: ${openTasks})`));
}

module.exports = {
  init,
  importTranscript,
  showSummary,
  manageTasks,
  exportData,
  reviewMeetings,
};
