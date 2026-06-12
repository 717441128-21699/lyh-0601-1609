#!/usr/bin/env node

const { Command } = require('commander');
const commands = require('./lib/commands');

const program = new Command();

program
  .name('mm')
  .description('团队会议纪要命令行工具 - 供项目经理在终端快速整理会后事项')
  .version('1.0.0');

program
  .command('init')
  .description('初始化会议纪要项目')
  .argument('[name]', '项目名称')
  .option('-d, --dir <path>', '指定项目目录，默认为当前目录')
  .action(commands.init);

program
  .command('import')
  .description('导入录音转写文本')
  .argument('<file>', '转写文本文件路径')
  .option('-t, --title <title>', '会议标题')
  .option('-d, --date <date>', '会议日期 (YYYY-MM-DD)')
  .option('-p, --project <project>', '所属项目')
  .option('--dir <path>', '指定项目目录')
  .action(commands.importTranscript);

program
  .command('summary')
  .description('查看会议纪要摘要（按发言人归并、决策结论、待办事项）')
  .option('-i, --id <id>', '按会议ID筛选')
  .option('-d, --date <date>', '按日期筛选')
  .option('-p, --project <project>', '按项目筛选')
  .option('--dir <path>', '指定项目目录')
  .action(commands.showSummary);

program
  .command('task')
  .description('管理待办事项（提取、设置负责人/日期、列出逾期、检索）')
  .option('--overdue', '列出逾期事项')
  .option('-s, --search <keyword>', '按关键词检索事项')
  .option('-a, --assign <taskId>', '设置事项负责人')
  .option('--assignee <name>', '负责人姓名（配合 --assign 使用）')
  .option('--due <date>', '截止日期（配合 --assign 使用）')
  .option('--done <taskId>', '标记事项为已完成')
  .option('--dir <path>', '指定项目目录')
  .action(commands.manageTasks);

program
  .command('export')
  .description('导出会议纪要（Markdown 或纯文本）')
  .option('-f, --format <format>', '导出格式: markdown | text', 'markdown')
  .option('-o, --output <file>', '输出文件路径')
  .option('-p, --project <project>', '按项目筛选')
  .option('-i, --id <id>', '按会议ID筛选')
  .option('-w, --weekly [date]', '生成周报片段（可指定周起始日期）')
  .option('--dir <path>', '指定项目目录')
  .action(commands.exportData);

program
  .command('review')
  .description('审查会议纪要（检查遗漏字段、列出待确认内容、合并多场会议）')
  .option('-u, --unconfirmed', '列出所有待确认内容')
  .option('-m, --merge <ids>', '合并多场会议（ID用逗号分隔）')
  .option('--dir <path>', '指定项目目录')
  .action(commands.reviewMeetings);

program.parse();
