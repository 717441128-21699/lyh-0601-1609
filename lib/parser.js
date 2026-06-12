const dayjs = require('dayjs');

const SPEAKER_PATTERNS = [
  /^【([^】]+)】[：:]\s*/,
  /^\[([^\]]+)\][：:]\s*/,
  /^([^\s：:]{1,10})[：:]\s*/,
  /^发言人[：:]\s*([^\s：:]+)\s*[:：]\s*/,
];

const ACTION_STRONG = [
  '需要', '负责', '跟进', '推进', '安排', '落实', '提交',
  '修复', '待办', 'TODO', 'Action', 'action',
];
const ACTION_WEAK = [
  '完成', '确认', '优化', '实现', '开发', '测试', '部署', '发布', '审核', '审批',
];
const ACTION_CONTEXT = [
  '我来', '我来负责', '你去', '你去跟进', '需要你', '需要他',
  '本周', '下周', '月底', '之前', '截止', '限期',
];

function isActionItem(text) {
  if (ACTION_STRONG.some(kw => text.includes(kw))) return true;
  if (ACTION_WEAK.some(kw => text.includes(kw)) && ACTION_CONTEXT.some(kw => text.includes(kw))) return true;
  return false;
}

const DECISION_KEYWORDS = [
  '决定', '通过', '达成一致', '一致同意', '决议', '敲定',
  '批准', 'approved', 'decided',
];

const CONFIRM_KEYWORDS = [
  '待确认', 'TBC', 'tbc', '需确认', '未确认', '待定', '待核实', 'TODO:',
];

function parseTranscript(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  const segments = [];
  let currentSpeaker = '';
  let currentContent = [];

  for (const line of lines) {
    let matched = false;
    for (const pat of SPEAKER_PATTERNS) {
      const m = line.match(pat);
      if (m) {
        if (currentSpeaker && currentContent.length > 0) {
          segments.push({
            speaker: currentSpeaker,
            content: currentContent.join(' ').trim(),
          });
        }
        currentSpeaker = m[1].trim();
        currentContent = [line.replace(pat, '').trim()];
        matched = true;
        break;
      }
    }
    if (!matched) {
      if (currentSpeaker) {
        currentContent.push(line.trim());
      } else {
        currentSpeaker = '未知';
        currentContent.push(line.trim());
      }
    }
  }

  if (currentSpeaker && currentContent.length > 0) {
    segments.push({
      speaker: currentSpeaker,
      content: currentContent.join(' ').trim(),
    });
  }

  if (segments.length === 0 && text.trim()) {
    segments.push({ speaker: '未知', content: text.trim() });
  }

  return segments;
}

function groupBySpeaker(segments) {
  const map = new Map();
  for (const seg of segments) {
    if (!map.has(seg.speaker)) {
      map.set(seg.speaker, []);
    }
    map.get(seg.speaker).push(seg.content);
  }
  const result = [];
  for (const [speaker, contents] of map) {
    result.push({ speaker, contents });
  }
  return result;
}

function extractActionItems(segments) {
  const items = [];
  for (const seg of segments) {
    const sentences = seg.content.split(/[。！？；\n]/).filter(s => s.trim());
    for (const s of sentences) {
      const trimmed = s.trim();
      if (isActionItem(trimmed)) {
        items.push({
          id: '',
          content: trimmed,
          speaker: seg.speaker,
          assignee: '',
          dueDate: '',
          status: 'open',
          confirmed: CONFIRM_KEYWORDS.some(kw => trimmed.includes(kw)) ? false : true,
        });
      }
    }
  }
  return items;
}

function extractDecisions(segments) {
  const decisions = [];
  for (const seg of segments) {
    const sentences = seg.content.split(/[。！？；\n]/).filter(s => s.trim());
    for (const s of sentences) {
      const trimmed = s.trim();
      if (DECISION_KEYWORDS.some(kw => trimmed.includes(kw))) {
        decisions.push({
          content: trimmed,
          speaker: seg.speaker,
        });
      }
    }
  }
  return decisions;
}

function extractUnconfirmed(segments) {
  const items = [];
  for (const seg of segments) {
    const sentences = seg.content.split(/[。！？；\n]/).filter(s => s.trim());
    for (const s of sentences) {
      const trimmed = s.trim();
      if (CONFIRM_KEYWORDS.some(kw => trimmed.includes(kw))) {
        items.push({
          content: trimmed,
          speaker: seg.speaker,
        });
      }
    }
  }
  return items;
}

function searchKeyword(meetings, keyword) {
  const results = [];
  for (const meeting of meetings) {
    const matchedSegments = [];
    if (meeting.segments) {
      for (const seg of meeting.segments) {
        if (seg.content.includes(keyword)) {
          matchedSegments.push(seg);
        }
      }
    }
    const matchedDecisions = (meeting.decisions || []).filter(d => d.content.includes(keyword));
    const matchedActions = (meeting.actionItems || []).filter(a => a.content.includes(keyword));
    if (matchedSegments.length > 0 || matchedDecisions.length > 0 || matchedActions.length > 0) {
      results.push({
        meeting,
        matchedSegments,
        matchedDecisions,
        matchedActions,
      });
    }
  }
  return results;
}

function getOverdueTasks(tasks) {
  const today = dayjs().format('YYYY-MM-DD');
  return tasks.filter(t => t.dueDate && t.dueDate < today && t.status !== 'done');
}

function generateWeeklySnippet(meetings, weekStart) {
  const ws = dayjs(weekStart || dayjs().startOf('week').format('YYYY-MM-DD'));
  const we = ws.add(6, 'day');
  const weekMeetings = meetings.filter(m => {
    const d = dayjs(m.date);
    return (d.isSame(ws) || d.isAfter(ws)) && (d.isSame(we) || d.isBefore(we));
  });

  const allActions = [];
  const allDecisions = [];
  for (const m of weekMeetings) {
    allActions.push(...(m.actionItems || []));
    allDecisions.push(...(m.decisions || []));
  }

  return {
    weekRange: `${ws.format('YYYY-MM-DD')} ~ ${we.format('YYYY-MM-DD')}`,
    meetingCount: weekMeetings.length,
    meetings: weekMeetings.map(m => m.title || m.date),
    actions: allActions,
    decisions: allDecisions,
  };
}

function mergeMeetings(meetingIds, meetings) {
  const selected = meetings.filter(m => meetingIds.includes(m.id));
  if (selected.length < 2) return null;

  const allSegments = [];
  const allActions = [];
  const allDecisions = [];
  const allUnconfirmed = [];
  const dates = [];

  for (const m of selected) {
    allSegments.push(...(m.segments || []));
    allActions.push(...(m.actionItems || []));
    allDecisions.push(...(m.decisions || []));
    allUnconfirmed.push(...(m.unconfirmed || []));
    dates.push(m.date);
  }

  dates.sort();
  return {
    id: '',
    title: `合并会议 (${dates.join(', ')})`,
    date: dates[0],
    segments: allSegments,
    groupedBySpeaker: groupBySpeaker(allSegments),
    actionItems: allActions,
    decisions: allDecisions,
    unconfirmed: allUnconfirmed,
    sourceIds: meetingIds,
  };
}

module.exports = {
  parseTranscript,
  groupBySpeaker,
  extractActionItems,
  extractDecisions,
  extractUnconfirmed,
  searchKeyword,
  getOverdueTasks,
  generateWeeklySnippet,
  mergeMeetings,
};
