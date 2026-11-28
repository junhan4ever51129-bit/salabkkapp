import React, { useMemo, useState } from 'react';
import {
  AppDatabaseState,
  ChineseLessonPlan,
  CurriculumPlanItem,
  Language,
  TeacherMonthlyTaskReport,
  WeeklyLessonLogItem,
  WeeklyLogSignatureMeta,
} from '../types';
import {
  addDaysToDdMmYyyy,
  calculateModelSchoolChecklistStats,
  cleanClassDisplayCode,
  convertIsoDateToKhmerSignature,
  ddMmYyyyToIso,
  deriveTeacherDutyReportFromLiveRecords,
  formatNumeral,
  isoToDdMmYyyy,
  normalizeTeacherDutyReport,
  syncCurriculumFromLessonPlans,
  syncDailyHomeworkFromWeeklyLogs,
  syncLessonPlansFromCurriculum,
  syncWeeklyLogsFromDailyHomework,
} from '../utils/calculations';
import {
  DEFAULT_WEEK1_WEEKLY_LOG_META,
  DEFAULT_WEEK2_WEEKLY_LOG_META,
  DEFAULT_WEEK3_WEEKLY_LOG_META,
  DEFAULT_WEEK4_WEEKLY_LOG_META,
  DEFAULT_WEEK5_WEEKLY_LOG_META,
  DEFAULT_WEEK3_WEEKLY_LOGS,
  DEFAULT_WEEK4_WEEKLY_LOGS,
  LESSON_7_VOCAB_CONTENT_DETAILS,
  buildWeek5WeeklyLogs,
  generateDefaultDailyHomeworkRecords,
  generateWeek2DailyHomeworkRecords,
  generateWeek3And4DailyHomeworkRecords,
  generateWeek5DailyHomeworkRecords,
} from '../data/defaultData';
import { AiGeneratorBar } from './AiGeneratorBar';
import { MarkdownCopyBar } from './MarkdownDocumentView';
import { SignatureDateEditor } from './SignatureDateEditor';
import {
  AlertTriangle,
  BookMarked,
  Calendar,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  ClipboardPaste,
  Copy,
  FileCheck2,
  Link2,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

interface Props {
  state: AppDatabaseState;
  lang: Language;
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  selectedMonthId: string;
  onSelectMonthId: (id: string) => void;
  onUpdateState: (updater: (prev: AppDatabaseState) => AppDatabaseState) => void;
}

type DocTab = 'curriculum' | 'weekly_log' | 'homework_duty' | 'lesson_plan';

const WEEKLY_8_CLASS_TEMPLATE: {
  dayOffset: number;
  weekdayKh: string;
  timeRange: string;
  classId: string;
  defaultUnit: string;
  defaultLesson: string;
  defaultContent: string;
}[] = [
  {
    dayOffset: 0,
    weekdayKh: 'ចន្ទ',
    timeRange: '13:00-14:30',
    classId: '9A',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
  {
    dayOffset: 0,
    weekdayKh: 'ចន្ទ',
    timeRange: '15:00-16:30',
    classId: '9C',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
  {
    dayOffset: 1,
    weekdayKh: 'អង្គារ',
    timeRange: '13:00-14:30',
    classId: '8C',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
  {
    dayOffset: 1,
    weekdayKh: 'អង្គារ',
    timeRange: '15:00-16:30',
    classId: '8A',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
  {
    dayOffset: 2,
    weekdayKh: 'ពុធ',
    timeRange: '13:00-14:30',
    classId: '10A',
    defaultUnit: '第一单元 我和朋友',
    defaultLesson: '第一课 他是谁 · មេរៀនទី១ តើគាត់គឺជានរណា',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ ①姓 ②名字 ③多 ④朋友 ⑤谁 ⑥欢迎 ⑦地方 ⑧国家 ⑨号码\n2. 句型 ទម្រង់ល្បះ៖ ①你姓什么？ ②叫什么名字？ ③我姓马，我叫马丽丽。 ④他是谁？',
  },
  {
    dayOffset: 2,
    weekdayKh: 'ពុធ',
    timeRange: '15:00-16:30',
    classId: '10C',
    defaultUnit: '第一单元 我和朋友',
    defaultLesson: '第一课 他是谁 · មេរៀនទី១ តើគាត់គឺជានរណា',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ ①姓 ②名字 ③多 ④朋友 ⑤谁 ⑥欢迎 ⑦地方 ⑧国家 ⑨号码\n2. 句型 ទម្រង់ល្បះ៖ ①你姓什么？ ②叫什么名字？ ③我姓马，我叫马丽丽。 ④他是谁？',
  },
  {
    dayOffset: 3,
    weekdayKh: 'ព្រហស្បតិ៍',
    timeRange: '13:00-14:30',
    classId: '9B',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
  {
    dayOffset: 3,
    weekdayKh: 'ព្រហស្បតិ៍',
    timeRange: '15:00-16:30',
    classId: '8B',
    defaultUnit: '第一单元 你和我',
    defaultLesson: '第一课 你好 · មេរៀនទី១ សួស្តី',
    defaultContent:
      '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
  },
];

export const GeipPlanModule: React.FC<Props> = ({
  state,
  selectedClassId,
  onSelectClassId,
  selectedMonthId,
  onSelectMonthId,
  onUpdateState,
}) => {
  const [docTab, setDocTab] = useState<DocTab>('curriculum');
  const [selectedLessonPlanId, setSelectedLessonPlanId] = useState<string>(
    state.lessonPlans[0]?.id || 'lp-0'
  );
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<
    'week5' | 'week4' | 'week3' | 'week2' | 'week1' | 'all'
  >('week5');
  const [weekMondayDateInput, setWeekMondayDateInput] = useState('30/11/2026');
  const [pendingDeleteLessonPlan, setPendingDeleteLessonPlan] = useState<{
    id: string;
    linkedCurriculumId?: string;
    index: number;
    title: string;
  } | null>(null);
  const [copiedWeeklyLogClip, setCopiedWeeklyLogClip] = useState<{
    sourceClassId: string;
    unitTitle: string;
    lessonTitle: string;
    contentDetails: string;
  } | null>(null);
  const [autoPropagateWeeklyLogs, setAutoPropagateWeeklyLogs] = useState<boolean>(true);
  const [weeklySyncNotice, setWeeklySyncNotice] = useState<string | null>(null);

  const activeClass =
    state.classes.find((c) => c.id === selectedClassId) || state.classes[0];

  const enabledMonths = useMemo(
    () => state.months.filter((m) => m.enabled && !m.isSemesterExam),
    [state.months]
  );

  const activeMonth =
    enabledMonths.find((m) => m.id === selectedMonthId) ||
    enabledMonths.find((m) => m.id === 'nov') ||
    enabledMonths[0] ||
    state.months[0];

  // Bidirectional 1-to-1 synced lesson plans from curriculumPlan
  const effectiveLessonPlans = useMemo(
    () =>
      syncLessonPlansFromCurriculum(state.curriculumPlan, state.lessonPlans),
    [state.curriculumPlan, state.lessonPlans]
  );

  const activeLessonPlan =
    effectiveLessonPlans.find((lp) => lp.id === selectedLessonPlanId) ||
    effectiveLessonPlans[0];

  // Sequential weekly logs synced with active term classes & daily homework/lesson records
  const allWeeklyLogs = useMemo(
    () =>
      syncWeeklyLogsFromDailyHomework(
        state.classes,
        state.dailyHomeworkRecords || [],
        state.weeklyLogs
      ),
    [state.classes, state.dailyHomeworkRecords, state.weeklyLogs]
  );

  const displayedWeeklyLogs = useMemo(() => {
    const toIso = (dateStr?: string): string => {
      if (!dateStr) return '';
      const iso = ddMmYyyyToIso(dateStr);
      return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : '';
    };

    if (selectedWeekFilter === 'week5') {
      const w5 = allWeeklyLogs.filter((w) => {
        const iso = toIso(w.dateStr);
        return (
          w.weekLabel?.includes('សប្តាហ៍ទី៥') ||
          w.id.startsWith('wlog-w5-') ||
          w.id.startsWith('wlog-week5-') ||
          (iso >= '2026-11-30' && iso <= '2026-12-06')
        );
      });
      return w5.length > 0 ? w5 : allWeeklyLogs;
    }
    if (selectedWeekFilter === 'week4') {
      const w4 = allWeeklyLogs.filter((w) => {
        const iso = toIso(w.dateStr);
        return (
          w.weekLabel?.includes('សប្តាហ៍ទី៤') ||
          w.id.startsWith('wlog-w4-') ||
          w.id.startsWith('wlog-week4-') ||
          (iso >= '2026-11-23' && iso <= '2026-11-29')
        );
      });
      return w4.length > 0 ? w4 : allWeeklyLogs;
    }
    if (selectedWeekFilter === 'week3') {
      const w3 = allWeeklyLogs.filter((w) => {
        const iso = toIso(w.dateStr);
        return (
          w.weekLabel?.includes('សប្តាហ៍ទី៣') ||
          w.id.startsWith('wlog-w3-') ||
          w.id.startsWith('wlog-week3-') ||
          (iso >= '2026-11-16' && iso <= '2026-11-22')
        );
      });
      return w3.length > 0 ? w3 : allWeeklyLogs;
    }
    if (selectedWeekFilter === 'week2') {
      const w2 = allWeeklyLogs.filter((w) => {
        const iso = toIso(w.dateStr);
        return (
          w.weekLabel?.includes('សប្តាហ៍ទី២') ||
          w.id.startsWith('wlog-w2-') ||
          w.id.startsWith('wlog-week2-') ||
          (iso >= '2026-11-08' && iso <= '2026-11-15')
        );
      });
      return w2.length > 0 ? w2 : allWeeklyLogs;
    }
    if (selectedWeekFilter === 'week1') {
      const w1 = allWeeklyLogs.filter((w) => {
        const iso = toIso(w.dateStr);
        return (
          w.weekLabel?.includes('សប្តាហ៍ទី១') ||
          w.id.startsWith('wlog-w1-') ||
          w.id.startsWith('wlog-week1-') ||
          ['wlog-1', 'wlog-2', 'wlog-3', 'wlog-4', 'wlog-5', 'wlog-6', 'wlog-7', 'wlog-8'].includes(w.id) ||
          (iso >= '2026-11-01' && iso <= '2026-11-07') ||
          w.lessonTitle?.includes('拼音')
        );
      });
      return w1.length > 0 ? w1 : allWeeklyLogs;
    }
    return allWeeklyLogs;
  }, [allWeeklyLogs, selectedWeekFilter]);

  const weeklyMeta: WeeklyLogSignatureMeta = useMemo(() => {
    if (selectedWeekFilter === 'week1') {
      return DEFAULT_WEEK1_WEEKLY_LOG_META;
    }
    if (selectedWeekFilter === 'week2') {
      return state.weeklyLogMeta?.fridayDateStr === '13/11/2026'
        ? state.weeklyLogMeta
        : DEFAULT_WEEK2_WEEKLY_LOG_META;
    }
    if (selectedWeekFilter === 'week3') {
      return state.weeklyLogMeta?.fridayDateStr === '20/11/2026'
        ? state.weeklyLogMeta
        : DEFAULT_WEEK3_WEEKLY_LOG_META;
    }
    if (selectedWeekFilter === 'week4') {
      return state.weeklyLogMeta?.fridayDateStr === '27/11/2026'
        ? state.weeklyLogMeta
        : DEFAULT_WEEK4_WEEKLY_LOG_META;
    }
    if (selectedWeekFilter === 'week5') {
      return state.weeklyLogMeta?.fridayDateStr === '04/12/2026'
        ? state.weeklyLogMeta
        : DEFAULT_WEEK5_WEEKLY_LOG_META;
    }
    return state.weeklyLogMeta || DEFAULT_WEEK5_WEEKLY_LOG_META;
  }, [selectedWeekFilter, state.weeklyLogMeta]);

  const activeClassStudents = useMemo(
    () => state.students.filter((s) => s.classId === activeClass?.id),
    [state.students, activeClass?.id]
  );

  const checklistStats = useMemo(
    () =>
      calculateModelSchoolChecklistStats(
        activeClassStudents,
        state.standardEvaluations[activeClass?.id]?.[activeMonth?.id]
      ),
    [activeClassStudents, state.standardEvaluations, activeClass?.id, activeMonth?.id]
  );

  const liveDerivedDutyReport: TeacherMonthlyTaskReport = useMemo(
    () =>
      deriveTeacherDutyReportFromLiveRecords(
        {
          ...state,
          weeklyLogs: displayedWeeklyLogs,
        },
        activeClass?.id || '8A',
        activeMonth?.id || 'nov'
      ),
    [state, displayedWeeklyLogs, activeClass?.id, activeMonth?.id]
  );

  const currentTaskReport: TeacherMonthlyTaskReport = useMemo(() => {
    const saved = state.teacherTaskReports[activeClass?.id]?.[activeMonth?.id];
    return normalizeTeacherDutyReport(saved, liveDerivedDutyReport);
  }, [state.teacherTaskReports, activeClass?.id, activeMonth?.id, liveDerivedDutyReport]);

  const updateCurrentTaskReport = (
    patch: Partial<TeacherMonthlyTaskReport>
  ) => {
    const cId = activeClass.id;
    const mId = activeMonth.id;
    onUpdateState((prev) => ({
      ...prev,
      teacherTaskReports: {
        ...prev.teacherTaskReports,
        [cId]: {
          ...(prev.teacherTaskReports[cId] || {}),
          [mId]: {
            ...currentTaskReport,
            ...patch,
          },
        },
      },
    }));
  };

  const handleSyncDutyFromWeeklyAndDaily = () => {
    const cId = activeClass.id;
    const mId = activeMonth.id;
    const fresh = deriveTeacherDutyReportFromLiveRecords(
      { ...state, weeklyLogs: displayedWeeklyLogs },
      cId,
      mId
    );
    onUpdateState((prev) => ({
      ...prev,
      teacherTaskReports: {
        ...prev.teacherTaskReports,
        [cId]: {
          ...(prev.teacherTaskReports[cId] || {}),
          [mId]: fresh,
        },
      },
    }));
  };

  const handleSyncDutyAllClasses = () => {
    const mId = activeMonth.id;
    onUpdateState((prev) => {
      const nextReports = { ...prev.teacherTaskReports };
      for (const cls of prev.classes) {
        const fresh = deriveTeacherDutyReportFromLiveRecords(
          { ...prev, weeklyLogs: displayedWeeklyLogs },
          cls.id,
          mId
        );
        nextReports[cls.id] = {
          ...(nextReports[cls.id] || {}),
          [mId]: fresh,
        };
      }
      return {
        ...prev,
        teacherTaskReports: nextReports,
      };
    });
  };

  // --- Curriculum Handlers (Bidirectionally synced with Lesson Plans ៤. កិច្ចតែងការបង្រៀន) ---
  const handleAddCurriculumRow = () => {
    const newRow: CurriculumPlanItem = {
      id: `cur-${Date.now()}`,
      monthNameKh: 'សីហា',
      weekNumber: '៤',
      lessonContent: '复习与期末考试 · រំលឹកមេរៀន និងប្រឡងឆមាសទី២',
      pageNumber: '៧៨-៩០',
      hours: 1.5,
      note: '',
    };
    onUpdateState((prev) => {
      const nextCurriculum = [...prev.curriculumPlan, newRow];
      const nextLessonPlans = syncLessonPlansFromCurriculum(
        nextCurriculum,
        prev.lessonPlans
      );
      return {
        ...prev,
        curriculumPlan: nextCurriculum,
        lessonPlans: nextLessonPlans,
      };
    });
  };

  const handleCurriculumChange = (
    id: string,
    field: keyof CurriculumPlanItem,
    value: string | number
  ) => {
    onUpdateState((prev) => {
      const nextCurriculum = prev.curriculumPlan.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      );
      const nextLessonPlans = syncLessonPlansFromCurriculum(
        nextCurriculum,
        prev.lessonPlans
      );
      return {
        ...prev,
        curriculumPlan: nextCurriculum,
        lessonPlans: nextLessonPlans,
      };
    });
  };

  const handleDeleteCurriculumRow = (id: string) => {
    onUpdateState((prev) => {
      const nextCurriculum = prev.curriculumPlan.filter((item) => item.id !== id);
      const nextLessonPlans = syncLessonPlansFromCurriculum(
        nextCurriculum,
        prev.lessonPlans.filter((lp) => lp.linkedCurriculumId !== id)
      );
      return {
        ...prev,
        curriculumPlan: nextCurriculum,
        lessonPlans: nextLessonPlans,
      };
    });
  };

  // --- Weekly Log Handlers (Bidirectionally synced with កំណត់ត្រាមេរៀន និងកំណត់ត្រាកិច្ចការផ្ទះ) ---
  const handleWeeklyLogChange = (
    id: string,
    field: keyof WeeklyLessonLogItem,
    value: string
  ) => {
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const editedIdx = baseLogs.findIndex((w) => w.id === id);
      const isContentField =
        field === 'unitTitle' || field === 'lessonTitle' || field === 'contentDetails';

      const editedLog = baseLogs[editedIdx];

      const nextWeeklyLogs = baseLogs.map((w, idx) => {
        if (w.id === id) {
          if (field === 'dateStr') {
            let clean = value.trim();
            // Prevent 5+ digit year typos (e.g. 02/11/20262 -> 02/11/2026)
            clean = clean.replace(/^(\d{1,2}[\/\-\.])(\d{1,2}[\/\-\.])(\d{4})\d+$/, '$1$2$3');
            let autoWk = w.weekdayKh;
            if (clean.includes('/') || clean.includes('-')) {
              try {
                const iso = ddMmYyyyToIso(clean);
                if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
                  const conv = convertIsoDateToKhmerSignature(iso);
                  if (conv?.weekdayKh) {
                    autoWk = conv.weekdayKh;
                  }
                }
              } catch {
                // ignore
              }
            }
            return { ...w, dateStr: clean, weekdayKh: autoWk };
          }
          return { ...w, [field]: value };
        }
        // When autoPropagateWeeklyLogs is enabled, only propagate within the same week (and never overwrite Week 5 Thu 9B Lesson 7 from Mon-Wed pre-test)
        const sameWeek =
          editedLog?.weekLabel && w.weekLabel
            ? w.weekLabel === editedLog.weekLabel
            : true;
        const isProtectedWeek5Thu9B =
          w.dateStr === '03/12/2026' &&
          cleanClassDisplayCode(w.classId) === '9B' &&
          editedLog?.dateStr !== '03/12/2026';
        if (
          autoPropagateWeeklyLogs &&
          isContentField &&
          editedIdx >= 0 &&
          idx > editedIdx &&
          sameWeek &&
          !isProtectedWeek5Thu9B
        ) {
          return { ...w, [field]: value };
        }
        return w;
      });

      // If timeRange or weekdayKh was changed directly in the weekly log row, also update the matching class in prev.classes
      let nextClasses = prev.classes;
      if (editedLog && (field === 'timeRange' || field === 'weekdayKh')) {
        const targetCleanCode = cleanClassDisplayCode(editedLog.classId);
        if (targetCleanCode) {
          nextClasses = prev.classes.map((c) => {
            const cCode = cleanClassDisplayCode(c.name || c.id);
            if (cCode === targetCleanCode) {
              return {
                ...c,
                ...(field === 'timeRange' ? { scheduleTime: value.trim() } : {}),
                ...(field === 'weekdayKh'
                  ? {
                      scheduleDayKh: value.trim().startsWith('ថ្ងៃ')
                        ? value.trim()
                        : `ថ្ងៃ${value.trim()}`,
                    }
                  : {}),
              };
            }
            return c;
          });
        }
      }

      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        nextClasses,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        classes: nextClasses,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
  };

  const handleWeeklyLogDatePick = (
    id: string,
    pickedDate: string,
    explicitWeekdayKh?: string
  ) => {
    if (!pickedDate) return;
    let ddMmYyyy = pickedDate;
    let weekdayKh = explicitWeekdayKh || '';

    if (pickedDate.includes('-') && /^\d{4}-\d{2}-\d{2}$/.test(pickedDate)) {
      const converted = convertIsoDateToKhmerSignature(pickedDate);
      ddMmYyyy = converted.ddMmYyyy;
      if (!weekdayKh) weekdayKh = converted.weekdayKh;
    } else if (!weekdayKh && pickedDate.includes('/')) {
      try {
        const iso = ddMmYyyyToIso(pickedDate);
        const converted = convertIsoDateToKhmerSignature(iso);
        if (converted?.weekdayKh) weekdayKh = converted.weekdayKh;
      } catch {
        // ignore
      }
    }

    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const nextWeeklyLogs = baseLogs.map((w) =>
        w.id === id
          ? {
              ...w,
              dateStr: ddMmYyyy,
              weekdayKh: weekdayKh || w.weekdayKh || 'ចន្ទ',
            }
          : w
      );
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
  };

  const handleAutoFillWeekDatesByClassSchedule = () => {
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );

      const dayOffsetMap: Record<string, number> = {
        ចន្ទ: 0,
        អង្គារ: 1,
        ពុធ: 2,
        ព្រហស្បតិ៍: 3,
        សុក្រ: 4,
        សៅរ៍: 5,
      };

      const nextWeeklyLogs = baseLogs.map((w, idx) => {
        const cleanCode = cleanClassDisplayCode(w.classId);
        const matchedClass = prev.classes.find(
          (c) =>
            cleanClassDisplayCode(c.name || c.id) === cleanCode ||
            c.id === w.classId
        );
        const dayShort = (matchedClass?.scheduleDayKh || w.weekdayKh || 'ចន្ទ')
          .replace(/^ថ្ងៃ\s*/g, '')
          .trim();
        const offset = dayOffsetMap[dayShort] ?? Math.min(idx, 4);
        const resolvedDate = addDaysToDdMmYyyy(weekMondayDateInput, offset);

        return {
          ...w,
          dateStr: resolvedDate,
          weekdayKh: dayShort,
        };
      });

      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );

      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });

    setWeeklySyncNotice(
      '✓ បានផ្គូផ្គង និងបំពេញកាលបរិច្ឆេទសប្តាហ៍ស្វ័យប្រវត្តិតាមថ្ងៃបង្រៀនរបស់ថ្នាក់នីមួយៗរួចរាល់! (已按各班排课日期自动填充整周日期)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5000);
  };

  const handleCopyWeeklyLogRow = (log: WeeklyLessonLogItem, rowIndex?: number) => {
    const clip = {
      sourceClassId: log.classId,
      unitTitle: log.unitTitle || '',
      lessonTitle: log.lessonTitle || '',
      contentDetails: log.contentDetails || '',
    };
    setCopiedWeeklyLogClip(clip);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(`${clip.unitTitle}\n${clip.lessonTitle}\n${clip.contentDetails}`)
        .catch(() => {});
    }

    // If copying from the last row (or if there is only 1 row), automatically create a blank next row below so the user has a space to click Paste!
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const isLastRow =
        rowIndex === undefined || rowIndex >= baseLogs.length - 1;
      if (!isLastRow) {
        return prev;
      }
      const nextTimeRange =
        log.timeRange === '13:00-14:30' ? '15:00-16:30' : '13:00-14:30';
      const newBlankRow: WeeklyLessonLogItem = {
        id: `wlog-manual-${Date.now()}`,
        dateStr: log.dateStr || weekMondayDateInput,
        weekdayKh: log.weekdayKh || 'ពុធ',
        timeRange: nextTimeRange,
        classId: '',
        unitTitle: '',
        lessonTitle: '',
        contentDetails: '',
      };
      return {
        ...prev,
        weeklyLogs: [...baseLogs, newBlankRow],
      };
    });

    setWeeklySyncNotice(
      `✓ បានចម្លងមេរៀនពីថ្នាក់ ${clip.sourceClassId} និងបង្កើតជួរថ្មីខាងក្រោមរួចរាល់! សូមចុច «បិទភ្ជាប់ (粘贴)» នៅជួរខាងក្រោម។ (已复制并在下方自动留出新行空间，请点击下方「粘贴」)`
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5000);
  };

  const handleInsertBlankRowBelow = (afterIndex: number, autoPaste = false) => {
    const source =
      copiedWeeklyLogClip ||
      (displayedWeeklyLogs[afterIndex]
        ? {
            sourceClassId: displayedWeeklyLogs[afterIndex].classId,
            unitTitle: displayedWeeklyLogs[afterIndex].unitTitle,
            lessonTitle: displayedWeeklyLogs[afterIndex].lessonTitle,
            contentDetails: displayedWeeklyLogs[afterIndex].contentDetails,
          }
        : null);

    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const refRow = baseLogs[afterIndex] || baseLogs[baseLogs.length - 1];
      const nextTimeRange =
        refRow?.timeRange === '13:00-14:30' ? '15:00-16:30' : '13:00-14:30';
      const newRow: WeeklyLessonLogItem = {
        id: `wlog-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dateStr: refRow?.dateStr || weekMondayDateInput,
        weekdayKh: refRow?.weekdayKh || 'ពុធ',
        timeRange: nextTimeRange,
        classId: '',
        unitTitle: autoPaste && source ? source.unitTitle : '',
        lessonTitle: autoPaste && source ? source.lessonTitle : '',
        contentDetails: autoPaste && source ? source.contentDetails : '',
      };
      const nextWeeklyLogs = [...baseLogs];
      nextWeeklyLogs.splice(afterIndex + 1, 0, newRow);
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });

    setWeeklySyncNotice(
      autoPaste
        ? `✓ បានបន្ថែមជួរថ្មីខាងក្រោម និងបិទភ្ជាប់មេរៀនរួចរាល់! (已在下一行新增并粘贴课程内容)`
        : `✓ បានបន្ថែមជួរទទេខាងក្រោមរួចរាល់! អ្នកអាចចុច «បិទភ្ជាប់ (粘贴)» បាន។ (已在下一行留出空白行，可点击粘贴)`
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 4000);
  };

  const handlePasteWeeklyLogRow = (targetLogId: string) => {
    const source =
      copiedWeeklyLogClip ||
      (displayedWeeklyLogs[0]
        ? {
            sourceClassId: displayedWeeklyLogs[0].classId,
            unitTitle: displayedWeeklyLogs[0].unitTitle,
            lessonTitle: displayedWeeklyLogs[0].lessonTitle,
            contentDetails: displayedWeeklyLogs[0].contentDetails,
          }
        : null);
    if (!source) return;

    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const nextWeeklyLogs = baseLogs.map((w) =>
        w.id === targetLogId
          ? {
              ...w,
              unitTitle: source.unitTitle,
              lessonTitle: source.lessonTitle,
              contentDetails: source.contentDetails,
            }
          : w
      );
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
    setWeeklySyncNotice(`✓ បានបិទភ្ជាប់មេរៀនពីថ្នាក់ ${source.sourceClassId} រួចរាល់! (已成功粘贴课程内容到本行)`);
    window.setTimeout(() => setWeeklySyncNotice(null), 3500);
  };

  const handlePropagateWeeklyLogToSubsequent = (fromIndex = 0) => {
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const displayedIds = new Set(displayedWeeklyLogs.map((d) => d.id));
      const targetLogs = displayedWeeklyLogs.length > 0 ? displayedWeeklyLogs : baseLogs;
      const sourceRow = targetLogs[fromIndex] || targetLogs[0];
      if (!sourceRow) return prev;

      const clip =
        copiedWeeklyLogClip && fromIndex === 0
          ? copiedWeeklyLogClip
          : {
              sourceClassId: sourceRow.classId,
              unitTitle: sourceRow.unitTitle,
              lessonTitle: sourceRow.lessonTitle,
              contentDetails: sourceRow.contentDetails,
            };

      const targetIdsToUpdate = new Set(
        targetLogs
          .slice(fromIndex)
          .filter(
            (w) =>
              !(
                w.dateStr === '03/12/2026' &&
                cleanClassDisplayCode(w.classId) === '9B' &&
                sourceRow.dateStr !== '03/12/2026'
              )
          )
          .map((w) => w.id)
      );

      const nextWeeklyLogs = baseLogs.map((w) =>
        displayedIds.has(w.id) && targetIdsToUpdate.has(w.id)
          ? {
              ...w,
              unitTitle: clip.unitTitle,
              lessonTitle: clip.lessonTitle,
              contentDetails: clip.contentDetails,
            }
          : w
      );
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
    setWeeklySyncNotice(
      `✓ បានបំពេញ និងចម្លងមេរៀនបន្តបន្ទាប់គ្នាទៅគ្រប់ថ្នាក់រួចរាល់! (已连续复制并生成到后续所有班级)`
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 4000);
  };

  const handleGenerateWeek3Lesson7VocabDictation = () => {
    onUpdateState((prev) => {
      const week3Logs: WeeklyLessonLogItem[] = DEFAULT_WEEK3_WEEKLY_LOGS.map((item) => ({ ...item }));
      const otherLogs = (prev.weeklyLogs || []).filter(
        (w) =>
          !w.weekLabel?.includes('សប្តាហ៍ទី៣') &&
          !w.id.startsWith('wlog-w3-') &&
          !w.id.startsWith('wlog-week3-') &&
          w.dateStr !== '17/11/2026' &&
          w.dateStr !== '19/11/2026'
      );

      const week3And4Hw = generateWeek3And4DailyHomeworkRecords(prev.classes, prev.students);
      const week3Hw = week3And4Hw.filter(
        (r) => r.date === '2026-11-17' || r.date === '2026-11-19'
      );
      const otherHw = (prev.dailyHomeworkRecords || []).filter(
        (r) => r.date !== '2026-11-17' && r.date !== '2026-11-19'
      );

      return {
        ...prev,
        weeklyLogs: [...week3Logs, ...otherLogs],
        dailyHomeworkRecords: [...week3Hw, ...otherHw],
        weeklyLogMeta: DEFAULT_WEEK3_WEEKLY_LOG_META,
      };
    });
    setWeekMondayDateInput('16/11/2026');
    setSelectedWeekFilter('week3');
    setWeeklySyncNotice(
      '✓ បានបង្កើតសប្តាហ៍ទី៣ (១៦-២០ វិច្ឆិកា) ៖ ថ្ងៃអង្គារ ១៧/១១ (9C 13:00-14:30) និងថ្ងៃព្រហស្បតិ៍ ១៩/១១ (10A 13:00-14:30 · 9B 15:00-16:30) មេរៀនទី៧ 生词 & 听写生词 រួចរាល់! (已生成第3周周志：周二17日9C、周四10A/9B第七课生词与听写)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5000);
  };

  const handleGenerateWeek5Logs = () => {
    onUpdateState((prev) => {
      const nextClasses = prev.classes.map((cls) => {
        const cleanCode = cleanClassDisplayCode(cls.name || cls.id);
        if (cleanCode === '10A') {
          return {
            ...cls,
            scheduleDayKh: 'ថ្ងៃពុធ',
            scheduleTime: '13:00-14:30',
          };
        }
        return cls;
      });

      const currentTerm = prev.currentTermId || 'term-2026-2027';
      const termClasses = nextClasses.filter(
        (c) => (c.termId || 'term-2025-2026') === currentTerm
      );
      const targetClasses = termClasses.length > 0 ? termClasses : nextClasses;
      const week5Logs = buildWeek5WeeklyLogs(targetClasses);

      const otherLogs = (prev.weeklyLogs || []).filter(
        (w) =>
          !w.weekLabel?.includes('សប្តាហ៍ទី៥') &&
          !w.id.startsWith('wlog-w5-') &&
          !w.id.startsWith('wlog-week5-') &&
          w.dateStr !== '30/11/2026' &&
          w.dateStr !== '01/12/2026' &&
          w.dateStr !== '02/12/2026' &&
          w.dateStr !== '03/12/2026'
      );

      const week5Hw = generateWeek5DailyHomeworkRecords(targetClasses, prev.students);
      const otherHw = (prev.dailyHomeworkRecords || []).filter(
        (r) =>
          r.date !== '2026-11-30' &&
          r.date !== '2026-12-01' &&
          r.date !== '2026-12-02' &&
          r.date !== '2026-12-03'
      );

      return {
        ...prev,
        classes: nextClasses,
        weeklyLogs: [...week5Logs, ...otherLogs],
        dailyHomeworkRecords: [...week5Hw, ...otherHw],
        weeklyLogMeta: DEFAULT_WEEK5_WEEKLY_LOG_META,
      };
    });
    setWeekMondayDateInput('30/11/2026');
    setSelectedWeekFilter('week5');
    setWeeklySyncNotice(
      '✓ បានបង្កើតសប្តាហ៍ទី៥ (៣០ វិច្ឆិកា - ០៤ ធ្នូ) ៖ ថ្ងៃចន្ទ-ពុធ គ្រប់ថ្នាក់ប្រឡងតេស្តដើមឆ្នាំ · ថ្ងៃព្រហស្បតិ៍ ០៣/១២ ថ្នាក់ទី 9B មេរៀនទី៧ (句型与对话) រួចរាល់! (已生成第5周周志：周一至周三所有班级学前考试，周四9B班第七课句型与对话)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5500);
  };

  const handleGenerateWeek4ExamAndSwapSchedule = () => {
    onUpdateState((prev) => {
      // Swap 10A from Thursday Period 1 to Wednesday Period 1 (so Thursday only has 9B)
      const nextClasses = prev.classes.map((cls) => {
        const cleanCode = cleanClassDisplayCode(cls.name || cls.id);
        if (cleanCode === '10A') {
          return {
            ...cls,
            scheduleDayKh: 'ថ្ងៃពុធ',
            scheduleTime: '13:00-14:30',
          };
        }
        return cls;
      });

      const cls9B = nextClasses.find(
        (c) => cleanClassDisplayCode(c.name || c.id) === '9B' || c.id === '9B'
      );
      const week4Logs: WeeklyLessonLogItem[] = DEFAULT_WEEK4_WEEKLY_LOGS.map((item) => ({
        ...item,
        timeRange: cls9B?.scheduleTime?.trim() || item.timeRange || '15:00-16:30',
      }));

      const otherLogs = (prev.weeklyLogs || []).filter(
        (w) =>
          !w.weekLabel?.includes('សប្តាហ៍ទី៤') &&
          !w.id.startsWith('wlog-w4-') &&
          !w.id.startsWith('wlog-week4-') &&
          w.dateStr !== '26/11/2026'
      );

      const week3And4Hw = generateWeek3And4DailyHomeworkRecords(nextClasses, prev.students);
      const week4Hw = week3And4Hw.filter((r) => r.date === '2026-11-26');
      const otherHw = (prev.dailyHomeworkRecords || []).filter(
        (r) => r.date !== '2026-11-26'
      );

      return {
        ...prev,
        classes: nextClasses,
        weeklyLogs: [...week4Logs, ...otherLogs],
        dailyHomeworkRecords: [...week4Hw, ...otherHw],
        weeklyLogMeta: DEFAULT_WEEK4_WEEKLY_LOG_META,
      };
    });
    setWeekMondayDateInput('23/11/2026');
    setSelectedWeekFilter('week4');
    setWeeklySyncNotice(
      '✓ បានប្តូរកាលវិភាគ (10A → ថ្ងៃពុធ ១៣:០០-១៤:៣០) និងបង្កើតសប្តាហ៍ទី៤ (២៣-២៧ វិច្ឆិកា) ៖ ថ្ងៃព្រហស្បតិ៍ ២៦/១១ ថ្នាក់ទី 9B ប្រឡងតេស្តដើមឆ្នាំ រួចរាល់! (已把10A换到周三第一节并生成第4周周四9B班តេស្តដើមឆ្នាំ考试)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5500);
  };

  const handleGenerateWeek2Lesson7Vocab = () => {
    onUpdateState((prev) => {
      const currentTerm = prev.currentTermId || 'term-2026-2027';
      const termClasses = prev.classes.filter(
        (c) => (c.termId || 'term-2025-2026') === currentTerm
      );
      const targetClasses = termClasses.length > 0 ? termClasses : prev.classes;

      const dayOffsetMap: Record<string, number> = {
        ចន្ទ: 0,
        អង្គារ: 1,
        ពុធ: 2,
        ព្រហស្បតិ៍: 3,
        សុក្រ: 4,
        សៅរ៍: 5,
      };

      const updatedWeek2Logs: WeeklyLessonLogItem[] = targetClasses.map((cls, idx) => {
        const cleanCode = cleanClassDisplayCode(cls.name || cls.id) || cls.name || cls.id;
        const dayShort = (cls.scheduleDayKh || 'ចន្ទ').replace(/^ថ្ងៃ\s*/g, '').trim();
        // Monday 09/11/2026 is Independence Day holiday, shift Monday classes directly to Tuesday 10/11/2026
        const isMondayClass = dayShort === 'ចន្ទ' || cleanCode === '10C' || cleanCode === '10B';
        const offset = isMondayClass ? 1 : (dayOffsetMap[dayShort] ?? Math.min(idx, 3));
        const resolvedDate = addDaysToDdMmYyyy('09/11/2026', offset);
        const resolvedDayShort = isMondayClass ? 'អង្គារ' : dayShort;
        return {
          id: `wlog-week2-${cls.id || cleanCode}-${idx}`,
          weekLabel: 'សប្តាហ៍ទី២ (០៩-១៣ វិច្ឆិកា ២០២៦)',
          dateStr: resolvedDate,
          weekdayKh: resolvedDayShort,
          timeRange: cls.scheduleTime?.trim() || (idx % 2 === 0 ? '13:00-14:30' : '15:00-16:30'),
          classId: cleanCode,
          unitTitle: '第三单元 购物 · ជំពូកទី៣ ការទិញទំនិញ',
          lessonTitle: '第七课 你买什么？ · មេរៀនទី៧ តើអ្នកទិញអ្វី？ (生词)',
          contentDetails: LESSON_7_VOCAB_CONTENT_DETAILS,
        };
      });

      // Keep week 1 logs so they are never lost
      const otherLogs = (prev.weeklyLogs || []).filter(
        (w) =>
          !w.weekLabel?.includes('សប្តាហ៍ទី២') &&
          !w.id.startsWith('wlog-week2-') &&
          !w.id.startsWith('wlog-w2-')
      );

      const week2Homework = generateWeek2DailyHomeworkRecords(
        prev.classes,
        prev.students
      );
      const existingOtherHw = (prev.dailyHomeworkRecords || []).filter(
        (r) =>
          r.date !== '2026-11-09' &&
          r.date !== '2026-11-10' &&
          r.date !== '2026-11-11' &&
          r.date !== '2026-11-12' &&
          r.date !== '2026-11-13'
      );

      return {
        ...prev,
        weeklyLogs: [...updatedWeek2Logs, ...otherLogs],
        dailyHomeworkRecords: [...week2Homework, ...existingOtherHw],
        weeklyLogMeta: DEFAULT_WEEK2_WEEKLY_LOG_META,
      };
    });
    setWeekMondayDateInput('09/11/2026');
    setSelectedWeekFilter('week2');
    setWeeklySyncNotice(
      '✓ បានកំណត់សប្តាហ៍ទី២ (០៩-១៣ វិច្ឆិកា) មេរៀនទី៧ អ្នកទិញអ្វី？ (ពាក្យថ្មីទាំង ១១ ពាក្យ) និងកិច្ចការផ្ទះចម្លង ៥ដង សម្រាប់គ្រប់ថ្នាក់រួចរាល់! (已一键生成第2周所有班级第七课生词周志与作业)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5000);
  };

  const handleGenerateWeek1PinyinReview = () => {
    onUpdateState((prev) => {
      const currentTerm = prev.currentTermId || 'term-2026-2027';
      const termClasses = prev.classes.filter(
        (c) => (c.termId || 'term-2025-2026') === currentTerm
      );
      const targetClasses = termClasses.length > 0 ? termClasses : prev.classes;

      const pinyinContent =
        '1. រំលឹកព្យញ្ជនៈទាំង ២៣ (២៣ 声母) ៖ b, p, m, f, d, t, n, l, g, k, h, j, q, x, zh, ch, sh, r, z, c, s, y, w\n2. រំលឹកស្រៈទាំង ២៤ (២៤ 韵母) ៖ a, o, e, i, u, ü, ai, ei, ui, ao, ou, iu, ie, üe, er, an, en, in, un, ün, ang, eng, ing, ong\n3. ហាត់អាន បញ្ចេញសំឡេង និងសរសេរឱ្យបានត្រឹមត្រូវ (会读会记 会正确拼读与书写)\nកិច្ចការផ្ទះ (作业) ៖ ចម្លងព្យញ្ជនៈ (声母) ២៣ និង ស្រៈ (韵母) ២៤ ចំនួន ៥ដង ប្រគល់នៅសប្តាហ៍ក្រោយ។ (抄写声母和韵母各5遍，下周交)';

      const dayOffsetMap: Record<string, number> = {
        ចន្ទ: 0,
        អង្គារ: 1,
        ពុធ: 2,
        ព្រហស្បតិ៍: 3,
        សុក្រ: 4,
        សៅរ៍: 5,
      };

      const updatedWeeklyLogs: WeeklyLessonLogItem[] = targetClasses.map((cls, idx) => {
        const cleanCode = cleanClassDisplayCode(cls.name || cls.id) || cls.name || cls.id;
        const dayShort = (cls.scheduleDayKh || 'ចន្ទ').replace(/^ថ្ងៃ\s*/g, '').trim();
        const offset = dayOffsetMap[dayShort] ?? Math.min(idx, 3);
        const resolvedDate = addDaysToDdMmYyyy('02/11/2026', offset);
        return {
          id: `wlog-week1-${cls.id || cleanCode}-${idx}`,
          weekLabel: 'សប្តាហ៍ទី១ (០២-០៦ វិច្ឆិកា ២០២៦)',
          dateStr: resolvedDate,
          weekdayKh: dayShort,
          timeRange: cls.scheduleTime?.trim() || (idx % 2 === 0 ? '13:00-14:30' : '15:00-16:30'),
          classId: cleanCode,
          unitTitle: '汉语基础（复习）· មូលដ្ឋានគ្រឹះភាសាចិន (រំលឹកមេរៀន)',
          lessonTitle: '复习拼音：声母与韵母 · រំលឹកភីនអ៊ីន (ព្យញ្ជនៈ ២៣ និង ស្រៈ ២៤)',
          contentDetails: pinyinContent,
        };
      });

      // Keep week 2 logs so they are never lost
      const otherLogs = (prev.weeklyLogs || []).filter(
        (w) =>
          !w.weekLabel?.includes('សប្តាហ៍ទី១') &&
          !w.id.startsWith('wlog-week1-') &&
          !w.id.startsWith('wlog-w1-') &&
          w.id !== 'wlog-1' &&
          w.id !== 'wlog-2' &&
          w.id !== 'wlog-3' &&
          w.id !== 'wlog-4' &&
          w.id !== 'wlog-5' &&
          w.id !== 'wlog-6' &&
          w.id !== 'wlog-7' &&
          w.id !== 'wlog-8'
      );

      const updatedDailyRecords = generateDefaultDailyHomeworkRecords(
        prev.classes,
        prev.students
      );

      return {
        ...prev,
        weeklyLogs: [...otherLogs, ...updatedWeeklyLogs],
        dailyHomeworkRecords: updatedDailyRecords,
        weeklyLogMeta: DEFAULT_WEEK1_WEEKLY_LOG_META,
      };
    });
    setWeekMondayDateInput('02/11/2026');
    setSelectedWeekFilter('week1');
    setWeeklySyncNotice(
      '✓ បានកំណត់សប្តាហ៍ទី១ (ចន្ទ ដល់ ព្រហស្បតិ៍) រំលឹកភីនអ៊ីន (声母២៣ & 韵母២៤) និងកិច្ចការផ្ទះចម្លង ៥ដង សម្រាប់គ្រប់ថ្នាក់រួចរាល់! (已一键按真实课程时间生成第1周所有班级拼音复习与作业)'
    );
    window.setTimeout(() => setWeeklySyncNotice(null), 5000);
  };

  const handleConfirmDeleteLessonPlan = () => {
    if (!pendingDeleteLessonPlan) return;
    const { id, linkedCurriculumId, index } = pendingDeleteLessonPlan;
    onUpdateState((prev) => {
      const basePlans = syncLessonPlansFromCurriculum(
        prev.curriculumPlan,
        prev.lessonPlans
      );
      const nextLessonPlans = basePlans.filter(
        (lp, idx) => lp.id !== id && idx !== index
      );
      const nextCurriculum = prev.curriculumPlan.filter((c, idx) => {
        if (linkedCurriculumId && c.id === linkedCurriculumId) return false;
        if (c.linkedLessonPlanId && c.linkedLessonPlanId === id) return false;
        if (idx === index && prev.curriculumPlan.length === basePlans.length) return false;
        return true;
      });
      if (selectedLessonPlanId === id && nextLessonPlans.length > 0) {
        const nextSel =
          nextLessonPlans[Math.min(index, nextLessonPlans.length - 1)] ||
          nextLessonPlans[0];
        setSelectedLessonPlanId(nextSel.id);
      }
      return {
        ...prev,
        lessonPlans: nextLessonPlans,
        curriculumPlan: nextCurriculum,
      };
    });
    setPendingDeleteLessonPlan(null);
  };

  const handleDeleteWeeklyLog = (id: string) => {
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      return {
        ...prev,
        weeklyLogs: baseLogs.filter((w) => w.id !== id),
      };
    });
  };

  const handleAddSingleWeeklyLog = () => {
    const newItem: WeeklyLessonLogItem = {
      id: `wlog-manual-${Date.now()}`,
      dateStr: weekMondayDateInput,
      weekdayKh: (activeClass?.scheduleDayKh || 'ពុធ').replace(/^ថ្ងៃ\s*/g, ''),
      timeRange: activeClass?.scheduleTime || '15:00-16:30',
      classId: '',
      unitTitle: copiedWeeklyLogClip?.unitTitle || '',
      lessonTitle: copiedWeeklyLogClip?.lessonTitle || '',
      contentDetails: copiedWeeklyLogClip?.contentDetails || '',
    };
    onUpdateState((prev) => {
      const baseLogs = syncWeeklyLogsFromDailyHomework(
        prev.classes,
        prev.dailyHomeworkRecords || [],
        prev.weeklyLogs
      );
      const nextWeeklyLogs = [...baseLogs, newItem];
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
  };

  const addDaysToDdMmYyyy = (baseStr: string, offsetDays: number): string => {
    const parts = baseStr.split('/');
    if (parts.length === 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const y = parseInt(parts[2], 10);
      const dt = new Date(y, m, d + offsetDays);
      if (!Number.isNaN(dt.getTime())) {
        const dd = String(dt.getDate()).padStart(2, '0');
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const yyyy = dt.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    }
    return baseStr;
  };

  const handleGenerateFull8ClassWeek = () => {
    if (weekMondayDateInput === '30/11/2026' || selectedWeekFilter === 'week5') {
      handleGenerateWeek5Logs();
      return;
    }
    if (weekMondayDateInput === '23/11/2026' || selectedWeekFilter === 'week4') {
      handleGenerateWeek4ExamAndSwapSchedule();
      return;
    }
    if (weekMondayDateInput === '16/11/2026' || selectedWeekFilter === 'week3') {
      handleGenerateWeek3Lesson7VocabDictation();
      return;
    }
    if (weekMondayDateInput === '09/11/2026' || selectedWeekFilter === 'week2') {
      handleGenerateWeek2Lesson7Vocab();
      return;
    }
    if (weekMondayDateInput === '02/11/2026' || selectedWeekFilter === 'week1') {
      handleGenerateWeek1PinyinReview();
      return;
    }
    onUpdateState((prev) => {
      const generated: WeeklyLessonLogItem[] =
        prev.classes.length > 0
          ? prev.classes.map((cls, idx) => {
              const cleanCode = cleanClassDisplayCode(cls.name || cls.id);
              const dayShort = (cls.scheduleDayKh || 'ចន្ទ')
                .replace(/^ថ្ងៃ\s*/g, '')
                .trim();
              const dayOffsetMap: Record<string, number> = {
                ចន្ទ: 0,
                អង្គារ: 1,
                ពុធ: 2,
                ព្រហស្បតិ៍: 3,
                សុក្រ: 4,
                សៅរ៍: 5,
              };
              const offset = dayOffsetMap[dayShort] ?? Math.min(idx, 4);
              const existingRec = (prev.dailyHomeworkRecords || []).find(
                (r) => r.classId === cls.id
              );
              return {
                id: `wlog-week-${cls.id}-${Date.now()}-${idx}`,
                dateStr: addDaysToDdMmYyyy(weekMondayDateInput, offset),
                weekdayKh: dayShort,
                timeRange:
                  cls.scheduleTime ||
                  (idx % 2 === 0 ? '13:00-14:30' : '15:00-16:30'),
                classId: cleanCode,
                unitTitle:
                  existingRec?.lessonUnitTitle ||
                  (cls.gradeLevel >= 10 ? '第一单元 我和朋友' : '第一单元 你和我'),
                lessonTitle:
                  existingRec?.lessonTitle ||
                  (cls.gradeLevel >= 10
                    ? '第一课 他是谁 · មេរៀនទី១ តើគាត់គឺជានរណា'
                    : '第一课 你好 · មេរៀនទី១ សួស្តី'),
                contentDetails:
                  existingRec?.lessonContentDetails ||
                  '1. 生词 ពាក្យថ្មី៖ 你、好、吗、我、很\n2. 句型 ទម្រង់ល្បះ៖ ①你好！ ②你好吗？ ③我很好。',
              };
            })
          : WEEKLY_8_CLASS_TEMPLATE.map((tpl, idx) => ({
              id: `wlog-week-${Date.now()}-${idx}`,
              dateStr: addDaysToDdMmYyyy(weekMondayDateInput, tpl.dayOffset),
              weekdayKh: tpl.weekdayKh,
              timeRange: tpl.timeRange,
              classId: tpl.classId,
              unitTitle: tpl.defaultUnit,
              lessonTitle: tpl.defaultLesson,
              contentDetails: tpl.defaultContent,
            }));

      const fridayStr = addDaysToDdMmYyyy(weekMondayDateInput, 4);
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        generated,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: generated,
        dailyHomeworkRecords: nextDailyRecords,
        weeklyLogMeta: {
          ...(prev.weeklyLogMeta || weeklyMeta),
          fridayDateStr: fridayStr,
        },
      };
    });
  };

  const updateWeeklyMeta = (patch: Partial<WeeklyLogSignatureMeta>) => {
    onUpdateState((prev) => ({
      ...prev,
      weeklyLogMeta: {
        ...weeklyMeta,
        ...patch,
      },
    }));
  };

  // --- Lesson Plan Inline Editing Handlers (Bidirectionally synced with ១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ) ---
  const updateActiveLessonPlan = (patch: Partial<ChineseLessonPlan>) => {
    if (!activeLessonPlan) return;
    onUpdateState((prev) => {
      const basePlans = syncLessonPlansFromCurriculum(
        prev.curriculumPlan,
        prev.lessonPlans
      );
      const nextLessonPlans = basePlans.map((lp) =>
        lp.id === activeLessonPlan.id ? { ...lp, ...patch } : lp
      );
      const nextCurriculum = syncCurriculumFromLessonPlans(
        nextLessonPlans,
        prev.curriculumPlan
      );
      return {
        ...prev,
        lessonPlans: nextLessonPlans,
        curriculumPlan: nextCurriculum,
      };
    });
  };

  const handleAddLessonPlan = () => {
    const newId = `lp-${Date.now()}`;
    const newCurId = `cur-auto-${Date.now()}`;
    const newLp: ChineseLessonPlan = {
      id: newId,
      linkedCurriculumId: newCurId,
      chapterTitle: 'ជំពូកទី៣ ការទិញទំនិញ (第三单元 购物)',
      lessonTitle: 'មេរៀនថ្មី (新课)',
      durationLabel: '១.៥ ម៉ោងសិក្សា (១ម៉ោងសិក្សា មាន៩០នាទី)',
      pagesLabel: 'ទំព័រទី... ដល់ ទំព័រទី...',
      textbookSource: 'សៀវភៅសិក្សាគោល ភាសាចិនរីករាយ 快乐汉语',
      knowledgeObjective:
        'សិស្សប្រើប្រាស់ត្រឹមត្រូវក្នុងការប្រាស្រ័យទាក់ទងគ្នាជាភាសាចិន...',
      skillObjective:
        'សិស្សចេះអាន និងសរសេរពាក្យថ្មី និងគំនូសអក្សរចិន...',
      attitudeObjective:
        'សិស្សមានវិន័យល្អក្នុងការចូលរួម សហការណ៍ ក្នុងសកម្មភាពសិក្សា។',
      teachingMaterialsTeacher:
        'សៀវភៅសម្រាប់គ្រូ កិច្ចតែងការបង្រៀន ប័ណ្ណអក្សររូបភាព',
      teachingMaterialsStudent: 'សៀវភៅគោលសម្រាប់សិស្ស សៀវភៅលំហាត់',
      dateWeekday: '',
      dateDay: '',
      dateMonth: '',
      dateYear: '២០២៦',
      sessions: [
        {
          sessionTitle: 'ម៉ោងសិក្សាទី១ — ពាក្យថ្មី និងទម្រង់ល្បះ',
          steps: [
            {
              stepTitle: 'ជំហានទី១ លំនឹងថ្នាក់ (៥នាទី)',
              teacherActivity: 'ត្រួតពិនិត្យអនាម័យ សណ្តាប់ធ្នាប់ និងវត្តមានសិស្ស',
              lessonContent: 'ពង្រឹងវិន័យ និងពិនិត្យវត្តមាន',
              studentActivity: 'ប្រធានថ្នាក់រាយការណ៍វត្តមានសិស្ស',
            },
            {
              stepTitle: 'ជំហានទី២ រំលឹកមេរៀនចាស់ (១០នាទី)',
              teacherActivity: 'សួរសំណួររំលឹកពាក្យ និងល្បះមេរៀនមុន',
              lessonContent: 'រំលឹកមេរៀនចាស់',
              studentActivity: 'សិស្សឆ្លើយសំណួរគ្រូ',
            },
            {
              stepTitle: 'ជំហានទី៣ ខ្លឹមសារមេរៀន (៦០នាទី)',
              teacherActivity:
                'សរសេរចំណងជើង និងបង្រៀនពាក្យថ្មី ព្រមទាំងទម្រង់ល្បះ',
              lessonContent:
                '一. 生词 ពាក្យថ្មី៖ ...\n二. 句型 ទម្រង់ល្បះ៖ ...',
              studentActivity:
                'សិស្សអានតាមគ្រូ ចាប់គូសន្ទនា និងកត់ត្រាចូលសៀវភៅ',
            },
            {
              stepTitle: 'ជំហានទី៤ ពង្រឹងពុទ្ធិ (១០នាទី)',
              teacherActivity: 'ហៅសិស្សឡើងអាន និងបកប្រែល្បះ',
              lessonContent: 'ហ្វឹកហាត់អាន និងឆ្លើយសំណួរ',
              studentActivity: 'សិស្សឡើងអាន និងឆ្លើយសំណួរ',
            },
            {
              stepTitle: 'ជំហានទី៥ បណ្តាំផ្ញើ (៥នាទី)',
              teacherActivity: 'ដាក់កិច្ចការផ្ទះ និងណែនាំឱ្យសិស្សស្វ័យសិក្សា',
              lessonContent:
                '作业 កិច្ចការផ្ទះ៖ ហាត់សរសេរពាក្យថ្មី និងទម្រង់ល្បះ',
              studentActivity: 'សិស្សកត់ត្រាកិច្ចការផ្ទះ',
            },
          ],
        },
      ],
    };
    onUpdateState((prev) => {
      const basePlans = syncLessonPlansFromCurriculum(
        prev.curriculumPlan,
        prev.lessonPlans
      );
      const nextLessonPlans = [...basePlans, newLp];
      const nextCurriculum = syncCurriculumFromLessonPlans(
        nextLessonPlans,
        prev.curriculumPlan
      );
      return {
        ...prev,
        lessonPlans: nextLessonPlans,
        curriculumPlan: nextCurriculum,
      };
    });
    setSelectedLessonPlanId(newLp.id);
  };

  // --- AI Generation Result Callbacks ---
  const handleAiCurriculumResult = (data: unknown, mode: 'replace' | 'append') => {
    if (!data || typeof data !== 'object') return;
    const rawItems = (data as { items?: Partial<CurriculumPlanItem>[] }).items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) return;

    const built: CurriculumPlanItem[] = rawItems.map((it, idx) => ({
      id: `cur-ai-${Date.now()}-${idx}`,
      monthNameKh: it.monthNameKh || 'វិច្ឆិកា',
      weekNumber: it.weekNumber || '១',
      lessonContent: it.lessonContent || '',
      pageNumber: it.pageNumber || '-',
      hours: typeof it.hours === 'number' ? it.hours : 1.5,
      note: it.note || '',
    }));

    onUpdateState((prev) => {
      const nextCurriculum =
        mode === 'replace' ? built : [...prev.curriculumPlan, ...built];
      const nextLessonPlans = syncLessonPlansFromCurriculum(
        nextCurriculum,
        mode === 'replace' ? [] : prev.lessonPlans
      );
      return {
        ...prev,
        curriculumPlan: nextCurriculum,
        lessonPlans: nextLessonPlans,
      };
    });
  };

  const handleAiWeeklyLogResult = (data: unknown, mode: 'replace' | 'append') => {
    if (!data || typeof data !== 'object') return;
    const rawLogs = (data as { logs?: Partial<WeeklyLessonLogItem>[] }).logs;
    if (!Array.isArray(rawLogs) || rawLogs.length === 0) return;

    const built: WeeklyLessonLogItem[] = rawLogs.map((lg, idx) => ({
      id: `wlog-ai-${Date.now()}-${idx}`,
      dateStr: lg.dateStr || weekMondayDateInput,
      weekdayKh: lg.weekdayKh || 'ចន្ទ',
      timeRange: lg.timeRange || '13:00-14:30',
      classId: lg.classId || '9A',
      unitTitle: lg.unitTitle || '',
      lessonTitle: lg.lessonTitle || '',
      contentDetails: lg.contentDetails || '',
    }));

    onUpdateState((prev) => {
      const nextWeeklyLogs =
        mode === 'replace' ? built : [...displayedWeeklyLogs, ...built];
      const nextDailyRecords = syncDailyHomeworkFromWeeklyLogs(
        nextWeeklyLogs,
        prev.classes,
        prev.dailyHomeworkRecords || []
      );
      return {
        ...prev,
        weeklyLogs: nextWeeklyLogs,
        dailyHomeworkRecords: nextDailyRecords,
      };
    });
  };

  const handleAiHomeworkDutyResult = (data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const d = data as Partial<TeacherMonthlyTaskReport>;
    updateCurrentTaskReport({
      monthTitleKh: d.monthTitleKh || currentTaskReport.monthTitleKh,
      preStudyAssignedCount:
        typeof d.preStudyAssignedCount === 'number'
          ? d.preStudyAssignedCount
          : currentTaskReport.preStudyAssignedCount,
      preStudyDetails:
        Array.isArray(d.preStudyDetails) && d.preStudyDetails.length > 0
          ? d.preStudyDetails
          : currentTaskReport.preStudyDetails,
      projectAssignedCount:
        typeof d.projectAssignedCount === 'number'
          ? d.projectAssignedCount
          : currentTaskReport.projectAssignedCount,
      projectDetails:
        Array.isArray(d.projectDetails) && d.projectDetails.length > 0
          ? d.projectDetails
          : currentTaskReport.projectDetails,
      homeworkAssignedCount:
        typeof d.homeworkAssignedCount === 'number'
          ? d.homeworkAssignedCount
          : currentTaskReport.homeworkAssignedCount,
      homeworkDetails:
        Array.isArray(d.homeworkDetails) && d.homeworkDetails.length > 0
          ? d.homeworkDetails
          : currentTaskReport.homeworkDetails,
      homeworkGradedCount:
        typeof d.homeworkGradedCount === 'number'
          ? d.homeworkGradedCount
          : currentTaskReport.homeworkGradedCount,
      vulnerableStudentsNote:
        d.vulnerableStudentsNote || currentTaskReport.vulnerableStudentsNote,
    });
  };

  const handleAiLessonPlanResult = (data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const d = data as Partial<ChineseLessonPlan>;
    const created: ChineseLessonPlan = {
      id: `lp-ai-${Date.now()}`,
      chapterTitle: d.chapterTitle || 'ជំពូកទី១ ខ្ញុំ និង អ្នក (第一单元)',
      lessonTitle: d.lessonTitle || 'មេរៀនថ្មី',
      durationLabel: d.durationLabel || '១.៥ ម៉ោងសិក្សា (១ម៉ោងសិក្សា មាន៩០នាទី)',
      pagesLabel: d.pagesLabel || 'ទំព័រទី១ ដល់ ទំព័រទី៥',
      textbookSource:
        d.textbookSource ||
        'សៀវភៅសិក្សាគោល ភាសាចិនរីករាយ 快乐汉语 (第一册/第二册)',
      knowledgeObjective: d.knowledgeObjective || '',
      skillObjective: d.skillObjective || '',
      attitudeObjective: d.attitudeObjective || '',
      teachingMaterialsTeacher:
        d.teachingMaterialsTeacher ||
        'សៀវភៅសម្រាប់គ្រូ កិច្ចតែងការបង្រៀន ប័ណ្ណអក្សររូបភាព',
      teachingMaterialsStudent:
        d.teachingMaterialsStudent || 'សៀវភៅគោលសម្រាប់សិស្ស សៀវភៅលំហាត់',
      dateWeekday: activeLessonPlan?.dateWeekday || '',
      dateDay: activeLessonPlan?.dateDay || '',
      dateMonth: activeLessonPlan?.dateMonth || '',
      dateYear: activeLessonPlan?.dateYear || '២០២៦',
      sessions:
        Array.isArray(d.sessions) && d.sessions.length > 0
          ? d.sessions
          : activeLessonPlan?.sessions || [],
    };
    onUpdateState((prev) => {
      const basePlans = syncLessonPlansFromCurriculum(
        prev.curriculumPlan,
        prev.lessonPlans
      );
      const nextLessonPlans = [...basePlans, created];
      const nextCurriculum = syncCurriculumFromLessonPlans(
        nextLessonPlans,
        prev.curriculumPlan
      );
      return {
        ...prev,
        lessonPlans: nextLessonPlans,
        curriculumPlan: nextCurriculum,
      };
    });
    setSelectedLessonPlanId(created.id);
  };

  const totalCurriculumHours = useMemo(
    () =>
      state.curriculumPlan.reduce(
        (acc, item) => acc + (Number(item.hours) || 0),
        0
      ),
    [state.curriculumPlan]
  );

  // Resolved student counts for Teacher Monthly Duty Report (supports manual override OR auto-sync)
  const resolvedScoredSkillCount =
    currentTaskReport.scoredSkillAttitudeCountOverride !== undefined &&
    currentTaskReport.scoredSkillAttitudeCountOverride !== null
      ? currentTaskReport.scoredSkillAttitudeCountOverride
      : checklistStats.scoredSkillAttitudeCount;

  const resolvedPreStudyStudentCount =
    currentTaskReport.studentPreStudyCountOverride !== undefined &&
    currentTaskReport.studentPreStudyCountOverride !== null
      ? currentTaskReport.studentPreStudyCountOverride
      : checklistStats.preStudyCount;

  const resolvedProjectStudentCount =
    currentTaskReport.studentProjectCountOverride !== undefined &&
    currentTaskReport.studentProjectCountOverride !== null
      ? currentTaskReport.studentProjectCountOverride
      : checklistStats.completedTasksCount;

  const resolvedHomeworkStudentCount =
    currentTaskReport.studentHomeworkCountOverride !== undefined &&
    currentTaskReport.studentHomeworkCountOverride !== null
      ? currentTaskReport.studentHomeworkCountOverride
      : checklistStats.homeworkCount;

  const resolvedStudyPlanStudentCount =
    currentTaskReport.studentStudyPlanCountOverride !== undefined &&
    currentTaskReport.studentStudyPlanCountOverride !== null
      ? currentTaskReport.studentStudyPlanCountOverride
      : checklistStats.studyPlanCount;

  return (
    <div className="space-y-4">
      {/* Top Toolbar (Hidden when printing) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-2xs no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setDocTab('curriculum')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                docTab === 'curriculum'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ ({totalCurriculumHours}ម៉)</span>
            </button>
            <button
              type="button"
              onClick={() => setDocTab('weekly_log')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                docTab === 'weekly_log'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>២. សម្រង់អត្ថបទប្រចាំសប្តាហ៍</span>
            </button>
            <button
              type="button"
              onClick={() => setDocTab('homework_duty')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                docTab === 'homework_duty'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>៣. ភារកិច្ចគ្រូបង្រៀន (ថ្នាក់ {activeClass?.name})</span>
            </button>
            <button
              type="button"
              onClick={() => setDocTab('lesson_plan')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                docTab === 'lesson_plan'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>៤. កិច្ចតែងការបង្រៀន</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {docTab === 'curriculum' && (
              <button
                type="button"
                onClick={handleAddCurriculumRow}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>បន្ថែមសប្តាហ៍</span>
              </button>
            )}
            {docTab === 'weekly_log' && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-700" />
                  <span className="text-slate-700">ថ្ងៃចន្ទ៖</span>
                  <input
                    type="date"
                    value={ddMmYyyyToIso(weekMondayDateInput)}
                    onChange={(e) => {
                      const picked = e.target.value;
                      if (!picked) return;
                      setWeekMondayDateInput(isoToDdMmYyyy(picked));
                    }}
                    className="px-2 py-0.5 bg-white border border-slate-300 rounded font-bold text-xs cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateFull8ClassWeek}
                    className="flex items-center gap-1 px-2.5 py-1 bg-indigo-600 text-white rounded font-medium hover:bg-indigo-700 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>បង្កើតសប្តាហ៍ថ្មី</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAddSingleWeeklyLog}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>បន្ថែមជួរ</span>
                </button>
              </>
            )}
            {docTab === 'lesson_plan' && (
              <button
                type="button"
                onClick={handleAddLessonPlan}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>បន្ថែមកិច្ចតែងការថ្មី</span>
              </button>
            )}
            <MarkdownCopyBar
              state={
                docTab === 'weekly_log'
                  ? {
                      ...state,
                      weeklyLogs: displayedWeeklyLogs,
                      weeklyLogMeta: weeklyMeta,
                    }
                  : state
              }
              section={
                docTab === 'curriculum'
                  ? 'curriculum'
                  : docTab === 'weekly_log'
                  ? 'weekly_log'
                  : docTab === 'homework_duty'
                  ? 'model_school_duty'
                  : 'lesson_plan'
              }
              selectedClassId={activeClass?.id || '8A'}
              selectedMonthId={activeMonth?.id || 'feb'}
            />
          </div>
        </div>

        {/* Month selector for Homework Duty */}
        {docTab === 'homework_duty' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <span className="font-bold text-slate-600 mr-1">ជ្រើសរើសខែ៖</span>
            {enabledMonths.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMonthId(m.id)}
                className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                  activeMonth?.id === m.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                ខែ{m.nameKh}
              </button>
            ))}
          </div>
        )}

        {docTab === 'lesson_plan' && (
          <div className="space-y-2 pt-2.5 border-t border-slate-100 text-xs">
            {/* Quick jump for Lesson 7 weeks */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
              <span className="text-[11px] font-bold text-indigo-900 shrink-0">
                មេរៀនទី៧ 你买什么？ (ខែវិច្ឆិកា) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី២ (09/11 生词)', curId: 'cur-2', planId: 'lp-week2-shopping' },
                { label: 'សប្តាហ៍ទី៣ (16/11 句型)', curId: 'cur-3', planId: 'lp-week3-shopping-sentences' },
                { label: 'សប្តាហ៍ទី៤ (23/11 对话)', curId: 'cur-4', planId: 'lp-week4-shopping-dialogues' },
                { label: 'សប្តាហ៍ទី៥ (30/11 练习)', curId: 'cur-5', planId: 'lp-week5-shopping-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-300'
                        : 'bg-white text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 8 weeks (December) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <span className="text-[11px] font-bold text-emerald-900 shrink-0">
                មេរៀនទី៨ 苹果多少钱一斤？ (ខែធ្នូ) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (07/12 生词)', curId: 'cur-6', planId: 'lp-week6-apple-vocab' },
                { label: 'សប្តាហ៍ទី២ (14/12 句型)', curId: 'cur-7', planId: 'lp-week7-apple-sentences' },
                { label: 'សប្តាហ៍ទី៣ (21/12 对话)', curId: 'cur-8', planId: 'lp-week8-apple-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (28/12 练习)', curId: 'cur-9', planId: 'lp-week9-apple-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300'
                        : 'bg-white text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 9 weeks (January 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-sky-50/80 border border-sky-150">
              <span className="text-[11px] font-bold text-sky-950 shrink-0">
                មេរៀនទី៩ 这件衣服比那件贵一点儿 (ខែមករា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (04/01 生词)', curId: 'cur-10', planId: 'lp-week10-clothes-vocab' },
                { label: 'សប្តាហ៍ទី២ (11/01 句型)', curId: 'cur-11', planId: 'lp-week11-clothes-sentences' },
                { label: 'សប្តាហ៍ទី៣ (18/01 对话)', curId: 'cur-12', planId: 'lp-week12-clothes-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (25/01 练习)', curId: 'cur-13', planId: 'lp-week13-clothes-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-sky-600 text-white shadow-xs ring-2 ring-sky-300'
                        : 'bg-white text-sky-800 hover:bg-sky-100 border border-sky-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 10 weeks (February 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-violet-50/80 border border-violet-200">
              <span className="text-[11px] font-bold text-violet-950 shrink-0">
                មេរៀនទី១០ 你今天上了什么课 (ខែកុម្ភៈ ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (01/02 生词)', curId: 'cur-14', planId: 'lp-week14-schedule-vocab' },
                { label: 'សប្តាហ៍ទី២ (08/02 句型)', curId: 'cur-15', planId: 'lp-week15-schedule-sentences' },
                { label: 'សប្តាហ៍ទី៣ (15/02 对话)', curId: 'cur-16', planId: 'lp-week16-schedule-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (22/02 练习)', curId: 'cur-17', planId: 'lp-week17-schedule-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-violet-600 text-white shadow-xs ring-2 ring-violet-300'
                        : 'bg-white text-violet-800 hover:bg-violet-100 border border-violet-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 11 weeks (March 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-rose-50/80 border border-rose-200">
              <span className="text-[11px] font-bold text-rose-950 shrink-0">
                មេរៀនទី១១ 汉语难不难 (ខែមីនា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (01/03 生词)', curId: 'cur-18', planId: 'lp-week18-hard-vocab' },
                { label: 'សប្តាហ៍ទី២ (08/03 句型)', curId: 'cur-19', planId: 'lp-week19-hard-sentences' },
                { label: 'សប្តាហ៍ទី៣ (15/03 对话)', curId: 'cur-20', planId: 'lp-week20-hard-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (22/03 练习)', curId: 'cur-21', planId: 'lp-week21-hard-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-300'
                        : 'bg-white text-rose-800 hover:bg-rose-100 border border-rose-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 12 weeks (March 29 - May 3, 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-amber-50/80 border border-amber-200">
              <span className="text-[11px] font-bold text-amber-950 shrink-0">
                មេរៀនទី១២ 来打乒乓球吧 (មីនា–ឧសភា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (29/03 生词)', curId: 'cur-22', planId: 'lp-week22-pingpong-vocab' },
                { label: 'សប្តាហ៍ទី២ (19/04 句型)', curId: 'cur-23', planId: 'lp-week23-pingpong-sentences' },
                { label: 'សប្តាហ៍ទី៣ (26/04 对话)', curId: 'cur-24', planId: 'lp-week24-pingpong-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (03/05 练习)', curId: 'cur-25', planId: 'lp-week25-pingpong-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300'
                        : 'bg-white text-amber-800 hover:bg-amber-100 border border-amber-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 13 weeks (May 10 - May 31, 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-cyan-50/80 border border-cyan-200">
              <span className="text-[11px] font-bold text-cyan-950 shrink-0">
                មេរៀនទី១៣ 明天有小雨 (ខែឧសភា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (10/05 生词)', curId: 'cur-26', planId: 'lp-week26-weather-vocab' },
                { label: 'សប្តាហ៍ទី២ (17/05 句型)', curId: 'cur-27', planId: 'lp-week27-weather-sentences' },
                { label: 'សប្តាហ៍ទី៣ (24/05 对话)', curId: 'cur-28', planId: 'lp-week28-weather-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (31/05 练习)', curId: 'cur-29', planId: 'lp-week29-weather-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-cyan-600 text-white shadow-xs ring-2 ring-cyan-300'
                        : 'bg-white text-cyan-800 hover:bg-cyan-100 border border-cyan-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 14 weeks (June 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-teal-50/80 border border-teal-200">
              <span className="text-[11px] font-bold text-teal-950 shrink-0">
                មេរៀនទី១៤ 在公园里 (ខែមិថុនា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (07/06 生词)', curId: 'cur-30', planId: 'lp-week30-park-vocab' },
                { label: 'សប្តាហ៍ទី២ (14/06 句型)', curId: 'cur-31', planId: 'lp-week31-park-sentences' },
                { label: 'សប្តាហ៍ទី៣ (21/06 对话)', curId: 'cur-32', planId: 'lp-week32-park-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (28/06 练习)', curId: 'cur-33', planId: 'lp-week33-park-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-teal-600 text-white shadow-xs ring-2 ring-teal-300'
                        : 'bg-white text-teal-800 hover:bg-teal-100 border border-teal-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            {/* Quick jump for Lesson 15 weeks (July 2027) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-fuchsia-50/80 border border-fuchsia-200">
              <span className="text-[11px] font-bold text-fuchsia-950 shrink-0">
                មេរៀនទី១៥ 我感冒了 (ខែកក្កដា ២០២៧) ៖
              </span>
              {[
                { label: 'សប្តាហ៍ទី១ (05/07 生词)', curId: 'cur-34', planId: 'lp-week34-sick-vocab' },
                { label: 'សប្តាហ៍ទី២ (12/07 句型)', curId: 'cur-35', planId: 'lp-week35-sick-sentences' },
                { label: 'សប្តាហ៍ទី៣ (19/07 对话)', curId: 'cur-36', planId: 'lp-week36-sick-dialogues' },
                { label: 'សប្តាហ៍ទី៤ (26/07 练习)', curId: 'cur-37', planId: 'lp-week37-sick-exercises' },
              ].map((wItem) => {
                const targetPlan = effectiveLessonPlans.find(
                  (p) => p.id === wItem.planId || p.linkedCurriculumId === wItem.curId
                );
                if (!targetPlan) return null;
                const isCurActive = activeLessonPlan?.id === targetPlan.id;
                return (
                  <button
                    key={wItem.curId}
                    type="button"
                    onClick={() => setSelectedLessonPlanId(targetPlan.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                      isCurActive
                        ? 'bg-fuchsia-600 text-white shadow-xs ring-2 ring-fuchsia-300'
                        : 'bg-white text-fuchsia-800 hover:bg-fuchsia-100 border border-fuchsia-200'
                    }`}
                  >
                    {wItem.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500 font-medium">មេរៀនទាំងអស់ ({effectiveLessonPlans.length})៖</span>
              {effectiveLessonPlans.map((lp, idx) => {
                const isSelected = activeLessonPlan?.id === lp.id;
                const dateDisplay = lp.dateDay && lp.dateMonth
                  ? `${lp.dateDay}/${lp.dateMonth}`
                  : lp.isoDate
                  ? lp.isoDate.slice(5)
                  : '';
                return (
                  <div
                    key={lp.id}
                    className={`inline-flex items-center rounded-md font-medium transition-colors border ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedLessonPlanId(lp.id)}
                      className="px-2.5 py-1.5 cursor-pointer text-left flex items-center gap-1.5"
                    >
                      <span className="font-bold">{idx + 1}.</span>
                      {dateDisplay && (
                        <span
                          className={`px-1 py-0.2 rounded text-[10px] font-mono ${
                            isSelected
                              ? 'bg-indigo-700 text-indigo-100'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {dateDisplay}
                        </span>
                      )}
                      <span className="max-w-[200px] truncate">{lp.lessonTitle}</span>
                    </button>
                    {effectiveLessonPlans.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeleteLessonPlan({
                            id: lp.id,
                            linkedCurriculumId: lp.linkedCurriculumId,
                            index: idx,
                            title: `${idx + 1}. ${lp.lessonTitle}`,
                          });
                        }}
                        className={`px-1.5 py-1.5 mr-0.5 rounded-r-md transition-colors cursor-pointer ${
                          isSelected
                            ? 'text-indigo-100 hover:bg-indigo-700 hover:text-white'
                            : 'text-slate-400 hover:bg-rose-100 hover:text-rose-600'
                        }`}
                        title="លុបមេរៀននេះ (删除此课程)"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: ANNUAL CHINESE CURRICULUM PLAN (កម្មវិធីសិក្សាភាសាចិន កំរិត២) */}
      {docTab === 'curriculum' && (
        <div className="space-y-4">
          <div className="bg-indigo-50/80 border border-indigo-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 no-print">
            <div className="flex items-center gap-2 font-bold">
              <Link2 className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                ១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ និង ៤. កិច្ចតែងការបង្រៀន ភ្ជាប់គ្នាស្វ័យប្រវត្តិ (年度教学计划与教案内容双向互通，填其中一个另一个自动生成，日期可自行调整)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDocTab('lesson_plan')}
              className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold hover:bg-indigo-700 cursor-pointer"
            >
              មើល ៤. កិច្ចតែងការបង្រៀន ({effectiveLessonPlans.length}) →
            </button>
          </div>

          <AiGeneratorBar
            taskType="curriculum"
            titleKh="AI បង្កើត ឬបង្ហោះឯកសារកម្មវិធីសិក្សាភាសាចិន (កម្មវិធីសិក្សា ៥៧ ម៉ោង)"
            placeholderKh="ឧ. បង្កើតកម្មវិធីសិក្សាភាសាចិន កំរិត២ 快乐汉语（第二册）ពីខែវិច្ឆិកាដល់ខែសីហា ឬបង្ហោះឯកសារ PDF/រូបភាព..."
            defaultPrompt="Generate the annual Chinese curriculum plan (កម្មវិធីសិក្សាភាសាចិន កំរិត២, 快乐汉语 第二册) from November to August (1.5 hours/week, 57 hours total) in bilingual Chinese and Khmer."
            onResult={handleAiCurriculumResult}
          />

          <div className="bg-white border border-slate-300 rounded-lg p-8 max-w-[210mm] mx-auto print-container space-y-4 font-khmer-battambang text-slate-950">
            <div className="grid grid-cols-2 gap-4 items-start text-xs">
              <div className="space-y-1">
                <div className="font-khmer-moul text-xs text-slate-950">
                  {state.schoolInfo.departmentKh}
                </div>
                <div className="font-khmer-battambang text-xs text-slate-900">
                  {state.schoolInfo.officeKh}
                </div>
                <div className="font-khmer-moul text-xs text-slate-950">
                  {state.schoolInfo.schoolNameKh}
                </div>
              </div>
              <div className="text-center space-y-1">
                <div className="font-khmer-moul text-sm">ព្រះរាជាណាចក្រកម្ពុជា</div>
                <div className="font-khmer-moul text-xs">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
              </div>
            </div>

            <div className="text-center space-y-1 pt-2">
              <h2 className="font-khmer-moul text-base text-slate-950">
                កម្មវិធីសិក្សាភាសាចិន កំរិត២
              </h2>
              <div className="font-khmer-battambang font-bold text-xs text-slate-900">
                ឆ្នាំសិក្សា {formatNumeral(state.schoolInfo.academicYear, true)}
              </div>
            </div>

            <div className="text-xs space-y-1 font-khmer-battambang">
              <div>
                គ្រូមុខវិជ្ជា ៖ <strong>{state.schoolInfo.teacherName}</strong>
              </div>
              <div>ម៉ោងសិក្សា ៖ ១ម៉ ៣០ន/ សប្តាហ៍</div>
              <div>
                សៀវភៅគោល ៖ <strong>快乐汉语（第二册）ភាសាចិនរីករាយ (កំរិត២)</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-900 text-xs font-khmer-battambang">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-bold">
                    <th className="border border-slate-900 py-2 px-2 text-center w-24">ឈ្មោះខែ</th>
                    <th className="border border-slate-900 py-2 px-2 text-center w-16">សប្តាហ៍</th>
                    <th className="border border-slate-900 py-2 px-3">ខ្លឹមសារមេរៀន</th>
                    <th className="border border-slate-900 py-2 px-2 text-center w-28">ទំព័រ</th>
                    <th className="border border-slate-900 py-2 px-2 text-center w-16">ចំ.ម៉ោង</th>
                    <th className="border border-slate-900 py-2 px-2 text-center w-24">ផ្សេងៗ</th>
                  </tr>
                </thead>
                <tbody>
                  {state.curriculumPlan.map((item) => (
                    <tr key={item.id} className="align-top group">
                      <td className="border border-slate-900 py-1.5 px-1.5 text-center font-bold">
                        <input
                          type="text"
                          value={item.monthNameKh}
                          onChange={(e) =>
                            handleCurriculumChange(item.id, 'monthNameKh', e.target.value)
                          }
                          className="w-full text-center font-bold bg-transparent focus:outline-none focus:bg-indigo-50/40"
                        />
                      </td>
                      <td className="border border-slate-900 py-1.5 px-1.5 text-center">
                        <input
                          type="text"
                          value={item.weekNumber}
                          onChange={(e) =>
                            handleCurriculumChange(item.id, 'weekNumber', e.target.value)
                          }
                          className="w-full text-center bg-transparent focus:outline-none focus:bg-indigo-50/40"
                        />
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2.5 whitespace-pre-line leading-relaxed">
                        <textarea
                          rows={3}
                          value={item.lessonContent}
                          onChange={(e) =>
                            handleCurriculumChange(item.id, 'lessonContent', e.target.value)
                          }
                          className="w-full bg-transparent focus:outline-none focus:bg-indigo-50/40 resize-y"
                        />
                      </td>
                      <td className="border border-slate-900 py-1.5 px-1.5 text-center">
                        <input
                          type="text"
                          value={item.pageNumber}
                          onChange={(e) =>
                            handleCurriculumChange(item.id, 'pageNumber', e.target.value)
                          }
                          className="w-full text-center bg-transparent focus:outline-none focus:bg-indigo-50/40"
                        />
                      </td>
                      <td className="border border-slate-900 py-1.5 px-1.5 text-center">
                        <input
                          type="number"
                          step="0.5"
                          value={item.hours}
                          onChange={(e) =>
                            handleCurriculumChange(
                              item.id,
                              'hours',
                              parseFloat(e.target.value) || 1.5
                            )
                          }
                          className="w-full text-center font-mono bg-transparent focus:outline-none focus:bg-indigo-50/40"
                        />
                      </td>
                      <td className="border border-slate-900 py-1.5 px-1.5 text-center relative">
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) =>
                            handleCurriculumChange(item.id, 'note', e.target.value)
                          }
                          className="w-full text-center bg-transparent focus:outline-none focus:bg-indigo-50/40"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteCurriculumRow(item.id)}
                          className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 text-slate-300 hover:text-rose-600 no-print"
                          title="លុបជួរនេះ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-right font-bold text-xs">
              ចំនួនម៉ោង {formatNumeral(totalCurriculumHours, true)} ម៉ោង
            </div>

            <SignatureDateEditor
              state={state}
              onUpdateState={onUpdateState}
              showPrincipalLeft={true}
              sheetKey="geip_curriculum_plan"
            />
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY LESSON LOG FOR ALL CLASSES (សម្រង់អត្ថបទប្រចាំសប្តាហ៍ — PDF 2 STYLE) */}
      {docTab === 'weekly_log' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/90 border border-emerald-300 rounded-lg p-3 space-y-2.5 text-xs text-emerald-950 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  សម្រង់អត្ថបទប្រចាំសប្តាហ៍ ភ្ជាប់ស្វ័យប្រវត្តិជាមួយ «កំណត់ត្រាមេរៀន និងកំណត់ត្រាកិច្ចការផ្ទះ» តាមលំដាប់ថ្នាក់បង្រៀន (ឧ. 10C ម៉ោងទី១ → 10B ម៉ោងទី២ បន្តបន្ទាប់គ្នា)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-emerald-300 text-emerald-900 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPropagateWeeklyLogs}
                    onChange={(e) => setAutoPropagateWeeklyLogs(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>ភ្ជាប់បន្តគ្រប់ថ្នាក់ស្វ័យប្រវត្តិ (改第1节自动连续同步后续班)</span>
                </label>
                <button
                  type="button"
                  onClick={handleGenerateWeek5Logs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-600 text-white font-bold hover:bg-teal-700 shadow-2xs cursor-pointer ring-2 ring-teal-200"
                  title="បង្កើតសប្តាហ៍ទី៥ (៣០ វិច្ឆិកា - ០៤ ធ្នូ) ៖ ថ្ងៃចន្ទ-ពុធ គ្រប់ថ្នាក់ប្រឡងតេស្តដើមឆ្នាំ · ថ្ងៃព្រហស្បតិ៍ 9B មេរៀនទី៧ 句型与对话"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>+ បង្កើតសប្តាហ៍ទី៥ (ចន្ទ-ពុធ តេស្តដើមឆ្នាំ · ព្រហ 9B 句型与对话)</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWeek4ExamAndSwapSchedule}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600 text-white font-bold hover:bg-rose-700 shadow-2xs cursor-pointer ring-2 ring-rose-200"
                  title="ប្តូរកាលវិភាគ 10A ពីថ្ងៃព្រហស្បតិ៍ ម៉ោងទី១ ទៅថ្ងៃពុធ ម៉ោងទី១ និងបង្កើតសប្តាហ៍ទី៤ (២៣-២៧ វិច្ឆិកា) 9B ប្រឡងតេស្តដើមឆ្នាំ"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>+ បង្កើតសប្តាហ៍ទី៤ (9B តេស្តដើមឆ្នាំ & ប្តូរ 10A→ពុធ)</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWeek3Lesson7VocabDictation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-violet-600 text-white font-bold hover:bg-violet-700 shadow-2xs cursor-pointer ring-2 ring-violet-200"
                  title="បង្កើតសប្តាហ៍ទី៣ (១៦-២០ វិច្ឆិកា) ៖ ថ្ងៃអង្គារ ១៧/១១ 9C (13:00-14:30) និងថ្ងៃព្រហស្បតិ៍ ១៩/១១ (10A ម៉ោងទី១, 9B ម៉ោងទី២) មេរៀនទី៧ 生词 & 听写生词"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>+ បង្កើតសប្តាហ៍ទី៣ (9C/10A/9B មេរៀនទី៧ 生词 & 听写)</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWeek2Lesson7Vocab}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-2xs cursor-pointer"
                  title="កំណត់សប្តាហ៍ទី២ (០៩-១៣ វិច្ឆិកា) មេរៀនទី៧ អ្នកទិញអ្វី？ (ពាក្យថ្មី ១១ពាក្យ) និងកិច្ចការផ្ទះចម្លង ៥ដង (ថ្ងៃចន្ទឈប់សម្រាក បង្កើតនៅថ្ងៃអង្គារ)"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>+ បំពេញសប្តាហ៍ទី២ មេរៀនទី៧ ពាក្យថ្មី (一键生成第2周第七课生词周志)</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWeek1PinyinReview}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 text-white font-bold hover:bg-amber-700 shadow-2xs cursor-pointer"
                  title="កំណត់សប្តាហ៍ទី១ (ចន្ទ-ព្រហស្បតិ៍) រំលឹកភីនអ៊ីន ២៣聲母 & ២៤韻母 និងកិច្ចការផ្ទះចម្លង ៥ដង"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>កំណត់សប្តាហ៍ទី១ រំលឹកភីនអ៊ីន (一键生成第1周全周拼音复习)</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutoFillWeekDatesByClassSchedule}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-2xs cursor-pointer"
                  title="ផ្គូផ្គង និងបំពេញកាលបរិច្ឆេទសប្តាហ៍ស្វ័យប្រវត្តិតាមថ្ងៃបង្រៀនរបស់ថ្នាក់នីមួយៗ (按各班排课日期自动填充整周日期)"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>បំពេញកាលបរិច្ឆេទតាមម៉ោងបង្រៀន (一键按班级排课自动填充日期)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePropagateWeeklyLogToSubsequent(0)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-2xs cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>បំពេញមេរៀនបន្តគ្នាគ្រប់ថ្នាក់ (一键按第1节连续复制生成所有班)</span>
                </button>
              </div>
            </div>
            {weeklySyncNotice && (
              <div className="px-3 py-1.5 rounded bg-emerald-600 text-white font-bold text-xs flex items-center justify-between">
                <span>{weeklySyncNotice}</span>
                <button
                  type="button"
                  onClick={() => setWeeklySyncNotice(null)}
                  className="text-emerald-100 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Week Selector & Holiday Notice Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-300 rounded-lg p-3 text-xs shadow-2xs no-print">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-800">ជ្រើសរើសសប្តាហ៍ (选择教学周) ៖</span>
              <div className="inline-flex flex-wrap rounded-lg p-0.5 bg-slate-100 border border-slate-200 gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekFilter('week5');
                    setWeekMondayDateInput('30/11/2026');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'week5'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-teal-800'
                  }`}
                >
                  ⭐ សប្តាហ៍ទី៥ (៣០ វិច្ឆិកា - ០៤ ធ្នូ · តេស្តដើមឆ្នាំ & 9B 句型与对话)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekFilter('week4');
                    setWeekMondayDateInput('23/11/2026');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'week4'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-rose-800'
                  }`}
                >
                  ⭐ សប្តាហ៍ទី៤ (២៣-២៧ វិច្ឆិកា · 9B តេស្តដើមឆ្នាំ)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekFilter('week3');
                    setWeekMondayDateInput('16/11/2026');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'week3'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-violet-800'
                  }`}
                >
                  ⭐ សប្តាហ៍ទី៣ (១៦-២០ វិច្ឆិកា · មេរៀនទី៧ 生词 & 听写)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekFilter('week2');
                    setWeekMondayDateInput('09/11/2026');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'week2'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-indigo-800'
                  }`}
                >
                  សប្តាហ៍ទី២ (០៩-១៣ វិច្ឆិកា · មេរៀនទី៧ 生词)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekFilter('week1');
                    setWeekMondayDateInput('02/11/2026');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'week1'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-amber-800'
                  }`}
                >
                  សប្តាហ៍ទី១ (០២-០៦ វិច្ឆិកា · រំលឹកភីនអ៊ីន)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedWeekFilter('all')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    selectedWeekFilter === 'all'
                      ? 'bg-slate-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  បង្ហាញទាំងអស់ ({allWeeklyLogs.length} ជួរ)
                </button>
              </div>
            </div>

            {selectedWeekFilter === 'week5' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-300 text-teal-900 font-bold text-[11px]">
                <span>📝 សប្តាហ៍ទី៥ (៣០ វិច្ឆិកា - ០៤ ធ្នូ) ៖ ថ្ងៃចន្ទ-ពុធ គ្រប់ថ្នាក់ប្រឡងតេស្តដើមឆ្នាំ (រួមទាំង 10A ថ្ងៃពុធ ម៉ោងទី១) · ថ្ងៃព្រហស្បតិ៍ ០៣/១២ ថ្នាក់ទី 9B បន្តមេរៀនទី៧ (句型与对话)</span>
              </div>
            )}
            {selectedWeekFilter === 'week4' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-50 border border-rose-300 text-rose-900 font-bold text-[11px]">
                <span>🔄 សប្តាហ៍ទី៤ (២៣-២៧ វិច្ឆិកា) ៖ ថ្ងៃចន្ទ-ពុធ មិនមានម៉ោងបង្រៀន · បានប្តូរ 10A ពីថ្ងៃព្រហស្បតិ៍ ម៉ោងទី១ ទៅថ្ងៃពុធ ម៉ោងទី១ ដូច្នេះថ្ងៃព្រហស្បតិ៍ ២៦/១១ បង្រៀនតែថ្នាក់ទី 9B (ប្រឡងតេស្តដើមឆ្នាំ)</span>
              </div>
            )}
            {selectedWeekFilter === 'week3' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-50 border border-violet-300 text-violet-900 font-bold text-[11px]">
                <span>📅 សប្តាហ៍ទី៣ (១៦-២០ វិច្ឆិកា) ៖ បង្រៀនថ្ងៃអង្គារ ១៧/១១ (9C 13:00-14:30) · ថ្ងៃពុធមិនមានម៉ោង · ថ្ងៃព្រហស្បតិ៍ ១៩/១១ (ម៉ោងទី១ 10A · ម៉ោងទី២ 9B) — មេរៀនទី៧ 生词 & 听写生词</span>
              </div>
            )}
            {selectedWeekFilter === 'week2' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-bold text-[11px]">
                <span>🎉 ថ្ងៃចន្ទ ០៩/១១ បុណ្យឯករាជ្យជាតិ (សាលាឈប់សម្រាក) ៖ ថ្នាក់ ១០C និង ១០B បង្កើតនៅថ្ងៃអង្គារ ១០/១១/២០២៦ (周一放假，周一班级直接在周二生成)</span>
              </div>
            )}
          </div>

          <AiGeneratorBar
            taskType="weekly_log"
            titleKh="AI បង្កើត ឬបង្ហោះឯកសារសម្រង់អត្ថបទប្រចាំសប្តាហ៍"
            placeholderKh="ឧ. បង្កើតសម្រង់អត្ថបទប្រចាំសប្តាហ៍ មេរៀនទី២ នាងខ្ពស់ជាងខ្ញុំ សម្រាប់គ្រប់ថ្នាក់ ឬបង្ហោះ PDF/រូបភាព..."
            defaultPrompt={`Generate a complete weekly teaching log (សម្រង់អត្ថបទប្រចាំសប្តាហ៍) starting Monday ${weekMondayDateInput} for classes ${state.classes.map((c) => cleanClassDisplayCode(c.name || c.id)).join(', ') || '10C, 10B'}.`}
            onResult={handleAiWeeklyLogResult}
          />

          <div className="bg-white border border-slate-300 rounded-lg p-8 max-w-[210mm] mx-auto print-container space-y-4 font-khmer-battambang text-slate-950">
            <div className="grid grid-cols-2 gap-4 items-start text-xs">
              <div className="space-y-1">
                <div className="font-khmer-moul text-xs text-slate-950">
                  {state.schoolInfo.departmentKh}
                </div>
                <div className="font-khmer-moul text-xs text-slate-950">
                  {state.schoolInfo.schoolNameKh}
                </div>
              </div>
              <div className="text-center space-y-1">
                <div className="font-khmer-moul text-sm">ព្រះរាជាណាចក្រកម្ពុជា</div>
                <div className="font-khmer-moul text-xs">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h2 className="font-khmer-moul text-base text-slate-950">
                សម្រង់អត្ថបទប្រចាំសប្តាហ៍
              </h2>
              <div className="font-khmer-battambang font-bold text-xs text-slate-900">
                ឆ្នាំសិក្សា {formatNumeral(state.schoolInfo.academicYear, true)}
              </div>
            </div>

            <div className="text-xs space-y-1 font-khmer-battambang">
              <div>
                គ្រូមុខវិជ្ជា ៖ <strong>{state.schoolInfo.teacherName}</strong>
              </div>
              <div>ម៉ោងសិក្សា ៖ ១ម៉ ៣០ន/ សប្តាហ៍</div>
              <div className="flex items-center gap-1">
                <span>សៀវភៅគោល ៖</span>
                <input
                  type="text"
                  value={weeklyMeta.textbookTitle}
                  onChange={(e) => updateWeeklyMeta({ textbookTitle: e.target.value })}
                  className="font-bold bg-transparent border-b border-transparent focus:border-indigo-400 focus:outline-none flex-1"
                />
              </div>
            </div>

            <table className="w-full text-left border-collapse border border-slate-900 text-xs font-khmer-battambang">
              <thead>
                <tr className="bg-slate-100 text-slate-950 font-bold">
                  <th className="border border-slate-900 py-2 px-1 text-center w-36">
                    កាលបរិច្ឆេទ
                  </th>
                  <th className="border border-slate-900 py-2 px-2 text-center w-24">ម៉ោង</th>
                  <th className="border border-slate-900 py-2 px-2 text-center w-16">ថ្នាក់</th>
                  <th className="border border-slate-900 py-2 px-3 text-center">ខ្លឹមសារមេរៀន</th>
                </tr>
              </thead>
              <tbody>
                {displayedWeeklyLogs.map((log, logIdx) => (
                  <tr key={log.id} className="align-top group">
                    <td className="border border-slate-900 py-2 px-1.5 text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        {/* Date Input with Pull-down dropdown and calendar picker */}
                        <div className="relative flex items-center justify-center w-full">
                          <input
                            type="text"
                            value={log.dateStr}
                            placeholder="DD/MM/YYYY"
                            onChange={(e) =>
                              handleWeeklyLogChange(log.id, 'dateStr', e.target.value)
                            }
                            className="w-full text-center font-mono text-xs py-1 px-1 pr-12 rounded bg-slate-50 border border-slate-200 hover:border-indigo-300 focus:border-indigo-500 focus:bg-white focus:outline-none transition-colors"
                            title="អ្នកអាចវាយបញ្ចូលកាលបរិច្ឆេទដោយផ្ទាល់ (可直接手动输入日期，如 02/11/2026)"
                          />

                          {/* Pull-down Dropdown (拉下自动点击填充) */}
                          <div className="absolute right-6 flex items-center no-print">
                            <label
                              className="cursor-pointer p-0.5 text-slate-400 hover:text-indigo-600 transition-colors"
                              title="ចុចទាញចុះជ្រើសរើសកាលបរិច្ឆេទ (下拉点击填充日期)"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                              <select
                                value=""
                                onChange={(e) => {
                                  if (!e.target.value) return;
                                  const [dStr, wkKh] = e.target.value.split('|');
                                  handleWeeklyLogDatePick(log.id, dStr, wkKh);
                                }}
                                className="sr-only"
                                tabIndex={-1}
                              >
                                <option value="">-- ជ្រើសរើសកាលបរិច្ឆេទ (下拉选择日期) --</option>
                                <optgroup label="📅 សប្តាហ៍ទី១ (第1周 02/11 ~ 06/11)">
                                  <option value="02/11/2026|ចន្ទ">02/11/2026 (ចន្ទ · 星期一)</option>
                                  <option value="03/11/2026|អង្គារ">03/11/2026 (អង្គារ · 星期二)</option>
                                  <option value="04/11/2026|ពុធ">04/11/2026 (ពុធ · 星期三)</option>
                                  <option value="05/11/2026|ព្រហស្បតិ៍">05/11/2026 (ព្រហស្បតិ៍ · 星期四)</option>
                                  <option value="06/11/2026|សុក្រ">06/11/2026 (សុក្រ · 星期五)</option>
                                </optgroup>
                                <optgroup label="📅 សប្តាហ៍ទី២ (第2周 09/11 ~ 13/11)">
                                  <option value="09/11/2026|ចន្ទ">09/11/2026 (ចន្ទ · 星期一)</option>
                                  <option value="10/11/2026|អង្គារ">10/11/2026 (អង្គារ · 星期二)</option>
                                  <option value="11/11/2026|ពុធ">11/11/2026 (ពុធ · 星期三)</option>
                                  <option value="12/11/2026|ព្រហស្បតិ៍">12/11/2026 (ព្រហស្បតិ៍ · 星期四)</option>
                                  <option value="13/11/2026|សុក្រ">13/11/2026 (សុក្រ · 星期五)</option>
                                </optgroup>
                                <optgroup label="📅 សប្តាហ៍ទី៣ (第3周 16/11 ~ 20/11)">
                                  <option value="16/11/2026|ចន្ទ">16/11/2026 (ចន្ទ · 星期一)</option>
                                  <option value="17/11/2026|អង្គារ">17/11/2026 (អង្គារ · 星期二)</option>
                                  <option value="18/11/2026|ពុធ">18/11/2026 (ពុធ · 星期三)</option>
                                  <option value="19/11/2026|ព្រហស្បតិ៍">19/11/2026 (ព្រហស្បតិ៍ · 星期四)</option>
                                  <option value="20/11/2026|សុក្រ">20/11/2026 (សុក្រ · 星期五)</option>
                                </optgroup>
                                <optgroup label="📅 សប្តាហ៍ទី៤ (第4周 23/11 ~ 27/11)">
                                  <option value="23/11/2026|ចន្ទ">23/11/2026 (ចន្ទ · 星期一)</option>
                                  <option value="24/11/2026|អង្គារ">24/11/2026 (អង្គារ · 星期二)</option>
                                  <option value="25/11/2026|ពុធ">25/11/2026 (ពុធ · 星期三)</option>
                                  <option value="26/11/2026|ព្រហស្បតិ៍">26/11/2026 (ព្រហស្បតិ៍ · 星期四)</option>
                                  <option value="27/11/2026|សុក្រ">27/11/2026 (សុក្រ · 星期五)</option>
                                </optgroup>
                                <optgroup label="📅 សប្តាហ៍ទី៥ (第5周 30/11 ~ 04/12)">
                                  <option value="30/11/2026|ចន្ទ">30/11/2026 (ចន្ទ · 星期一)</option>
                                  <option value="01/12/2026|អង្គារ">01/12/2026 (អង្គារ · 星期二)</option>
                                  <option value="02/12/2026|ពុធ">02/12/2026 (ពុធ · 星期三)</option>
                                  <option value="03/12/2026|ព្រហស្បតិ៍">03/12/2026 (ព្រហស្បតិ៍ · 星期四)</option>
                                  <option value="04/12/2026|សុក្រ">04/12/2026 (សុក្រ · 星期五)</option>
                                </optgroup>
                              </select>
                            </label>
                          </div>

                          {/* Calendar Icon Button */}
                          <label
                            className="absolute right-1 cursor-pointer text-slate-400 hover:text-indigo-600 no-print p-0.5"
                            title="ចុចជ្រើសរើសពីប្រតិទិន (点击日历选择)"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <input
                              type="date"
                              value={ddMmYyyyToIso(log.dateStr)}
                              onChange={(e) =>
                                handleWeeklyLogDatePick(log.id, e.target.value)
                              }
                              className="sr-only"
                              tabIndex={-1}
                            />
                          </label>
                        </div>

                        {/* Quick-click Chips for Current Week (自动点击填充快捷按钮) */}
                        <div className="flex flex-wrap items-center justify-center gap-0.5 no-print text-[9px] font-sans">
                          {[
                            { offset: 0, dayKh: 'ចន្ទ' },
                            { offset: 1, dayKh: 'អង្គារ' },
                            { offset: 2, dayKh: 'ពុធ' },
                            { offset: 3, dayKh: 'ព្រហ', dayKhFull: 'ព្រហស្បតិ៍' },
                            { offset: 4, dayKh: 'សុក្រ' },
                          ].map((item) => {
                            const itemDate = addDaysToDdMmYyyy(weekMondayDateInput, item.offset);
                            const dayNum = itemDate.slice(0, 2);
                            const isHoliday = weekMondayDateInput === '09/11/2026' && item.offset === 0;
                            const chipLabel = isHoliday ? `ចន្ទ ${dayNum} (សម្រាក)` : `${item.dayKh} ${dayNum}`;
                            const isActive = log.dateStr === itemDate;
                            return (
                              <button
                                key={item.offset}
                                type="button"
                                onClick={() =>
                                  handleWeeklyLogDatePick(
                                    log.id,
                                    itemDate,
                                    item.dayKhFull || item.dayKh
                                  )
                                }
                                className={`px-1 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
                                  isActive
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : isHoliday
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                                    : 'bg-slate-100 text-slate-700 hover:bg-indigo-100 hover:text-indigo-900 border border-slate-200'
                                }`}
                                title={
                                  isHoliday
                                    ? `${itemDate} បុណ្យឯករាជ្យជាតិ (សាលាឈប់សម្រាក) — ថ្នាក់ចន្ទចូលរៀនថ្ងៃអង្គារ`
                                    : `ចុចដើម្បីបំពេញ ${itemDate} (${item.dayKhFull || item.dayKh}) ស្វ័យប្រវត្តិ`
                                }
                              >
                                {chipLabel}
                              </button>
                            );
                          })}
                        </div>

                        {/* Weekday Input with quick datalist suggestions */}
                        <div className="w-full">
                          <input
                            type="text"
                            value={log.weekdayKh}
                            placeholder="ថ្ងៃ"
                            list={`weekday-list-${log.id}`}
                            onChange={(e) =>
                              handleWeeklyLogChange(log.id, 'weekdayKh', e.target.value)
                            }
                            className="w-full text-center font-khmer-battambang text-xs font-bold text-slate-800 bg-transparent hover:bg-slate-100/70 focus:bg-indigo-50/50 rounded py-0.5 focus:outline-none"
                            title="ថ្ងៃនៃសប្តាហ៍ (可手动修改，如 ព្រហស្បតិ៍)"
                          />
                          <datalist id={`weekday-list-${log.id}`}>
                            <option value="ចន្ទ">ចន្ទ (星期一)</option>
                            <option value="អង្គារ">អង្គារ (星期二)</option>
                            <option value="ពុធ">ពុធ (星期三)</option>
                            <option value="ព្រហស្បតិ៍">ព្រហស្បតិ៍ (星期四)</option>
                            <option value="សុក្រ">សុក្រ (星期五)</option>
                            <option value="សៅរ៍">សៅរ៍ (星期六)</option>
                          </datalist>
                        </div>
                      </div>
                    </td>
                    <td className="border border-slate-900 py-2 px-2 text-center">
                      <input
                        type="text"
                        value={log.timeRange}
                        onChange={(e) =>
                          handleWeeklyLogChange(log.id, 'timeRange', e.target.value)
                        }
                        className="w-full text-center font-mono text-xs bg-transparent focus:outline-none focus:bg-indigo-50/40"
                      />
                    </td>
                    <td className="border border-slate-900 py-2 px-1.5 text-center font-bold">
                      <input
                        type="text"
                        value={log.classId}
                        placeholder="ថ្នាក់ (如 10B)"
                        onChange={(e) =>
                          handleWeeklyLogChange(log.id, 'classId', e.target.value)
                        }
                        className="w-full text-center font-mono font-bold text-xs bg-transparent placeholder:text-[10px] placeholder:text-slate-400 focus:outline-none focus:bg-indigo-50/40"
                      />
                    </td>
                    <td className="border border-slate-900 py-2 px-3 space-y-1 relative">
                      <div className="flex flex-wrap items-center justify-end gap-1 mb-1 no-print">
                        <button
                          type="button"
                          onClick={() => handleCopyWeeklyLogRow(log, logIdx)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                          title="ចម្លងមេរៀនថ្នាក់នេះ (复制本行，若在最后一行会自动在下方新增空白行供粘贴)"
                        >
                          <Copy className="w-3 h-3" />
                          <span>ចម្លង (复制)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePasteWeeklyLogRow(log.id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                            copiedWeeklyLogClip && !log.lessonTitle
                              ? 'bg-emerald-600 border-emerald-700 text-white shadow-2xs animate-pulse'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                          title="បិទភ្ជាប់មេរៀនមកជួរនេះ (粘贴课程内容到本行)"
                        >
                          <ClipboardPaste className="w-3 h-3" />
                          <span>បិទភ្ជាប់ (粘贴)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInsertBlankRowBelow(logIdx, false)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-bold text-sky-700 hover:bg-sky-100 cursor-pointer"
                          title="បន្ថែមជួរទទេខាងក្រោមដើម្បីបិទភ្ជាប់ (在下方新增一行空白空间)"
                        >
                          <Plus className="w-3 h-3" />
                          <span>+បន្ថែមជួរខាងក្រោម (+下一行空间)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInsertBlankRowBelow(logIdx, true)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                          title="បន្ថែមជួរថ្មីខាងក្រោម និងបិទភ្ជាប់ភ្លាមៗ (直接在下一行新增并粘贴)"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>ចម្លងទៅជួរបន្ទាប់ (复制到下一行)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWeeklyLog(log.id)}
                          className="inline-flex items-center p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="លុបជួរនេះ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={log.unitTitle}
                        placeholder="ជំពូក (Unit) — ចុច «បិទភ្ជាប់ (粘贴)» ខាងលើដើម្បីបិទភ្ជាប់..."
                        onChange={(e) =>
                          handleWeeklyLogChange(log.id, 'unitTitle', e.target.value)
                        }
                        className="w-full text-center font-bold text-slate-950 bg-transparent placeholder:text-slate-300 placeholder:font-normal focus:outline-none focus:bg-indigo-50/40"
                      />
                      <input
                        type="text"
                        value={log.lessonTitle}
                        placeholder="ចំណងជើងមេរៀន (Lesson)..."
                        onChange={(e) =>
                          handleWeeklyLogChange(log.id, 'lessonTitle', e.target.value)
                        }
                        className="w-full text-center font-bold text-indigo-950 bg-transparent placeholder:text-slate-300 placeholder:font-normal focus:outline-none focus:bg-indigo-50/40"
                      />
                      <textarea
                        rows={3}
                        value={log.contentDetails}
                        placeholder="ខ្លឹមសារមេរៀន (點擊上方「បិទភ្ជាប់ (粘贴)」即可粘贴刚复制的内容)..."
                        onChange={(e) =>
                          handleWeeklyLogChange(log.id, 'contentDetails', e.target.value)
                        }
                        className="w-full whitespace-pre-line leading-relaxed pt-1 text-slate-900 bg-transparent placeholder:text-slate-300 focus:outline-none focus:bg-indigo-50/40 resize-y"
                      />
                    </td>
                  </tr>
                ))}

                {/* Interactive Add Next Row / Paste Row inside table (No-Print) */}
                <tr className="no-print bg-emerald-50/50">
                  <td colSpan={4} className="border border-slate-900 py-2 px-3 text-center">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleInsertBlankRowBelow(displayedWeeklyLogs.length - 1, false)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-indigo-300 text-indigo-700 font-bold text-xs hover:bg-indigo-50 shadow-2xs cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ បន្ថែមជួរថ្មីខាងក្រោម (+ 在下一行添加空白空间让我粘贴)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleInsertBlankRowBelow(displayedWeeklyLogs.length - 1, true)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-2xs cursor-pointer"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>+ បន្ថែមជួរថ្មី & បិទភ្ជាប់មេរៀនភ្លាមៗ (+ 新增下一行并直接粘贴课程内容)</span>
                      </button>
                    </div>
                  </td>
                </tr>

                {/* Friday Signature Row matching 2សម្រង់អត្ថបទ2025-2026.pdf */}
                <tr className="align-top">
                  <td className="border border-slate-900 py-3 px-1.5 text-center">
                    <input
                      type="date"
                      value={ddMmYyyyToIso(weeklyMeta.fridayDateStr)}
                      onChange={(e) => {
                        const picked = e.target.value;
                        if (!picked) return;
                        const converted = convertIsoDateToKhmerSignature(picked);
                        onUpdateState((prev) => ({
                          ...prev,
                          weeklyLogMeta: {
                            ...weeklyMeta,
                            fridayDateStr: converted.ddMmYyyy,
                            lunarDate: converted.fullLunarString,
                            gregorianDate: converted.fullGregorianString,
                          },
                          signatureDate: {
                            lunarDay: converted.lunarDay,
                            lunarMonth: converted.lunarMonth,
                            lunarYearEra: converted.lunarYearEra,
                            gregorianLocation: converted.gregorianLocation,
                            gregorianDay: converted.gregorianDay,
                            gregorianMonth: converted.gregorianMonth,
                            gregorianYear: converted.gregorianYear,
                          },
                        }));
                      }}
                      className="w-full px-1 py-0.5 mb-0.5 bg-slate-50 border border-slate-300 rounded text-[10px] font-bold cursor-pointer no-print"
                      title="ចុចជ្រើសរើសថ្ងៃសុក្រពីប្រតិទិន"
                    />
                    <input
                      type="text"
                      value={weeklyMeta.fridayDateStr}
                      onChange={(e) =>
                        updateWeeklyMeta({ fridayDateStr: e.target.value })
                      }
                      className="w-full text-center font-mono text-xs bg-transparent focus:outline-none"
                    />
                    <div className="mt-1">សុក្រ</div>
                  </td>
                  <td className="border border-slate-900 py-3 px-2" />
                  <td className="border border-slate-900 py-3 px-2" />
                  <td className="border border-slate-900 py-3 px-3">
                    <SignatureDateEditor
                      state={state}
                      onUpdateState={onUpdateState}
                      showPrincipalLeft={false}
                      compact={true}
                      sheetKey="geip_weekly_log"
                    />
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="pt-2 text-center w-56 text-xs">
              <div>បានឃើញ និង ឯកភាព</div>
              <div className="text-xs font-bold mt-1">ជ.នាយកវិទ្យាល័យ</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HOMEWORK RECORDS & AUTO-GENERATED MODEL SCHOOL TEACHER MONTHLY DUTIES (ភារកិច្ចគ្រូបង្រៀន ស្តង់ដាសាលាគំរូ) */}
      {docTab === 'homework_duty' && (
        <div className="space-y-4">
          {/* Direct Auto-Sync Bar from Weekly Lesson Logs & Daily Homework Records */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 no-print text-xs">
            <div className="space-y-1">
              <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-emerald-700" />
                <span>
                  ភ្ជាប់ទិន្នន័យពិតពី «សម្រង់អត្ថបទប្រចាំសប្តាហ៍» និង «កំណត់ត្រាកិច្ចការផ្ទះ និងកំណត់ត្រាមេរៀនប្រចាំថ្ងៃ» (ថ្នាក់ទី {activeClass.name})
                </span>
              </div>
              <div className="text-[11px] text-emerald-800">
                មេរៀនប្រចាំសប្តាហ៍៖{' '}
                <strong>
                  {liveDerivedDutyReport.preStudyDetails[0] || '-'}
                </strong>{' '}
                · កិច្ចការផ្ទះ៖{' '}
                <strong>
                  {liveDerivedDutyReport.homeworkDetails[0] || '-'}
                </strong>{' '}
                · សិស្សប្រគល់កិច្ចការផ្ទះ៖{' '}
                <strong>
                  {liveDerivedDutyReport.studentHomeworkCountOverride ?? 0}/
                  {checklistStats.activeCount} នាក់
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncDutyFromWeeklyAndDaily}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white font-medium rounded-md hover:bg-emerald-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                បង្កើតផ្ទាល់ពីទិន្នន័យថ្នាក់ {activeClass.name} (根据真实记录直接生成)
              </button>
              <button
                type="button"
                onClick={handleSyncDutyAllClasses}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 text-emerald-900 font-medium rounded-md hover:bg-emerald-100 cursor-pointer"
              >
                ធ្វើបច្ចុប្បន្នភាពគ្រប់ ៨ ថ្នាក់ (同步全部8个班)
              </button>
            </div>
          </div>

          <AiGeneratorBar
            taskType="homework_duty"
            allowAppend={false}
            titleKh="AI បង្កើតកំណត់ត្រាកិច្ចការសិស្ស និងភារកិច្ចគ្រូបង្រៀន ស្តង់ដាសាលាគំរូ"
            placeholderKh="ឧ. បង្កើតភារកិច្ចគ្រូបង្រៀនប្រចាំខែតាមសម្រង់អត្ថបទប្រចាំសប្តាហ៍ និងកំណត់ត្រាកិច្ចការផ្ទះ ឬបង្ហោះរូបភាព/PDF..."
            defaultPrompt={`Generate the monthly homework records and Model School teacher monthly duty report (ភារកិច្ចគ្រូបង្រៀន ស្តង់ដាសាលាគំរូ) for class ${activeClass.id} in month ${
              currentTaskReport.monthTitleKh || activeMonth.nameKh
            } strictly based on the real Weekly Lesson Logs and Daily Homework Records.`}
            contextData={{
              classId: activeClass.id,
              monthNameKh: currentTaskReport.monthTitleKh || activeMonth.nameKh,
              weeklyLogsForClass: state.weeklyLogs.filter((w) => w.classId === activeClass.id),
              dailyHomeworkForClass: (state.dailyHomeworkRecords || []).filter(
                (r) => r.classId === activeClass.id
              ),
              liveDerivedDutyReport,
            }}
            onResult={handleAiHomeworkDutyResult}
          />

          {/* Official Editable A4 Teacher Monthly Duties Sheet matching User Prompt & PDF 8 */}
          <div className="bg-white border border-slate-300 rounded-lg p-8 max-w-[210mm] mx-auto print-container space-y-4 text-xs leading-relaxed font-khmer-battambang text-slate-950">
            <div className="text-center space-y-1">
              <div className="font-khmer-moul text-sm">ព្រះរាជាណាចក្រកម្ពុជា</div>
              <div className="font-khmer-moul text-xs">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>
            </div>

            <div className="space-y-1">
              <div className="font-khmer-moul text-xs">{state.schoolInfo.departmentKh}</div>
              <div className="font-khmer-battambang text-xs">{state.schoolInfo.officeKh}</div>
              <div className="font-khmer-moul text-xs">{state.schoolInfo.schoolNameKh}</div>
            </div>

            <div className="text-center space-y-1">
              <h2 className="font-khmer-moul text-sm underline">
                ភារកិច្ចគ្រូបង្រៀន ស្តង់ដាសាលាគំរូ
              </h2>
              <div className="font-bold">ឆ្នាំសិក្សា ២០២៥ - ២០២៦</div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-3">
              <div>
                លោក - លោកស្រី ៖ <strong>{state.schoolInfo.teacherName}</strong>
              </div>
              <div>
                បង្រៀនមុខវិជ្ជា ៖ <strong>{state.schoolInfo.subjectNameKh}</strong>
              </div>
              <div>
                ថ្នាក់ទី ៖ <strong>{activeClass?.id}</strong>
              </div>
              <div>
                សិស្សសរុប ៖{' '}
                <strong className="underline px-1">
                  {formatNumeral(checklistStats.activeCount, true)}
                </strong>{' '}
                នាក់ / ស្រី{' '}
                <strong className="underline px-1">
                  {formatNumeral(checklistStats.femaleCount, true)}
                </strong>{' '}
                នាក់
              </div>
            </div>

            {/* Section I: I. គ្រូត្រូវធ្វើប្រចាំខែ ... */}
            <div className="space-y-3">
              <div className="font-bold text-sm text-slate-950 flex items-center gap-1.5">
                <span>I. គ្រូត្រូវធ្វើប្រចាំខែ</span>
                <input
                  type="text"
                  value={currentTaskReport.monthTitleKh ?? activeMonth.nameKh}
                  onChange={(e) =>
                    updateCurrentTaskReport({ monthTitleKh: e.target.value })
                  }
                  className="font-bold text-sm border-b border-dotted border-slate-500 bg-transparent focus:outline-none w-28 text-center"
                />
              </div>

              <div className="pl-3 space-y-3">
                {/* 1. Pre-study tasks */}
                <div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span>
                      - គ្រូបង្រៀនបានដាក់កិច្ចការឱ្យសិស្សស្វ័យសិក្សាមុនពេលមកជួបគ្រូចំនួន៖
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={currentTaskReport.preStudyAssignedCount}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          preStudyAssignedCount: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                    />
                    <span>ដងក្នុង១ខែ</span>
                  </div>
                  <div className="pl-5 mt-1">
                    <textarea
                      rows={2}
                      value={currentTaskReport.preStudyDetails.join('\n')}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          preStudyDetails: e.target.value.split('\n'),
                        })
                      }
                      className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 rounded p-1 focus:outline-none resize-y"
                    />
                  </div>
                </div>

                {/* 2. Project / Workbook research tasks */}
                <div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span>
                      - គ្រូបង្រៀនបានដាក់កិច្ចការ ជាគម្រោង/ចំណោទ/លំហាត់ឱ្យសិស្សស្រាវជ្រាវចំនួន៖
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={currentTaskReport.projectAssignedCount}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          projectAssignedCount: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                    />
                    <span>ដងក្នុង១ខែ</span>
                  </div>
                  <div className="pl-5 mt-1">
                    <textarea
                      rows={2}
                      value={currentTaskReport.projectDetails.join('\n')}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          projectDetails: e.target.value.split('\n'),
                        })
                      }
                      className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 rounded p-1 focus:outline-none resize-y"
                    />
                  </div>
                </div>

                {/* 3. Homework assigned */}
                <div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span>- គ្រូបង្រៀនបានដាក់កិច្ចការផ្ទះចំនួន៖</span>
                    <input
                      type="number"
                      min="0"
                      value={currentTaskReport.homeworkAssignedCount}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          homeworkAssignedCount: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                    />
                    <span>ដងក្នុង១ខែ</span>
                  </div>
                  <div className="pl-5 mt-1">
                    <textarea
                      rows={2}
                      value={currentTaskReport.homeworkDetails.join('\n')}
                      onChange={(e) =>
                        updateCurrentTaskReport({
                          homeworkDetails: e.target.value.split('\n'),
                        })
                      }
                      className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 rounded p-1 focus:outline-none resize-y"
                    />
                  </div>
                </div>

                {/* 4. Homework graded count */}
                <div className="flex flex-wrap items-center gap-1">
                  <span>- គ្រូបង្រៀនបានកែកិច្ចការសិស្សចំនួន៖</span>
                  <input
                    type="number"
                    min="0"
                    value={currentTaskReport.homeworkGradedCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        homeworkGradedCount: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>ដងក្នុង១ខែ (ភ្ជាប់សន្លឹកកិច្ចការមកជាមួយ)</span>
                </div>

                {/* 5. Skill & Attitude scored count */}
                <div className="flex flex-wrap items-center gap-1">
                  <span>
                    - គ្រូបង្រៀនបានដាក់ពិន្ទុឱ្យសិស្សផ្នែកបំណិនសម្បទា និងចរិយាសម្បទារៀងរាល់ខែចំនួន៖
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={resolvedScoredSkillCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        scoredSkillAttitudeCountOverride:
                          e.target.value === '' ? null : parseInt(e.target.value, 10),
                      })
                    }
                    className="w-14 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>នាក់ក្នុង១ខែ (ភ្ជាប់តារាងពិន្ទុ)</span>
                </div>
              </div>
            </div>

            {/* Section II: II. សិស្ស */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-950">II. សិស្ស</h3>
                <div className="flex items-center gap-2 no-print text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTaskReport({
                        studentPreStudyCountOverride: 0,
                        studentProjectCountOverride: 0,
                        studentHomeworkCountOverride: 0,
                        studentStudyPlanCountOverride: 0,
                      })
                    }
                    className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                  >
                    កំណត់ ០ នាក់ទាំងអស់
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTaskReport({
                        scoredSkillAttitudeCountOverride: null,
                        studentPreStudyCountOverride: null,
                        studentProjectCountOverride: null,
                        studentHomeworkCountOverride: null,
                        studentStudyPlanCountOverride: null,
                      })
                    }
                    className="px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 rounded text-indigo-700"
                  >
                    គណនាស្វ័យប្រវត្តិពីបញ្ជីសិស្ស ({checklistStats.preStudyCount} នាក់)
                  </button>
                </div>
              </div>

              <div className="pl-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span>- សិស្សបានស្វ័យសិក្សាមុនពេលមកជួបគ្រូបង្រៀនចំនួន៖</span>
                  <input
                    type="number"
                    min="0"
                    value={resolvedPreStudyStudentCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        studentPreStudyCountOverride:
                          e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                      })
                    }
                    className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>នាក់ក្នុង១ខែ</span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span>- សិស្សបានធ្វើកិច្ចការ ជាគម្រោង/ចំណោទ/លំហាត់ ស្រាវជ្រាវចំនួន៖</span>
                  <input
                    type="number"
                    min="0"
                    value={resolvedProjectStudentCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        studentProjectCountOverride:
                          e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                      })
                    }
                    className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>នាក់ក្នុង១ខែ</span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span>- សិស្សបានធ្វើកិច្ចការផ្ទះចំនួន៖</span>
                  <input
                    type="number"
                    min="0"
                    value={resolvedHomeworkStudentCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        studentHomeworkCountOverride:
                          e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                      })
                    }
                    className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>នាក់ក្នុង១ខែ</span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span>- សិស្សបានធ្វើផែនការសិក្សារៀនសូត្រចំនួន៖</span>
                  <input
                    type="number"
                    min="0"
                    value={resolvedStudyPlanStudentCount}
                    onChange={(e) =>
                      updateCurrentTaskReport({
                        studentStudyPlanCountOverride:
                          e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                      })
                    }
                    className="w-12 text-center font-bold underline border-b border-slate-400 bg-transparent focus:outline-none"
                  />
                  <span>នាក់ (១ឆ្នាំ)</span>
                </div>
              </div>
            </div>

            {/* Section III: III. គ្រូត្រូវធ្វើប្រចាំឆ្នាំ */}
            <div className="space-y-1.5">
              <h3 className="font-bold text-sm text-slate-950">III. គ្រូត្រូវធ្វើប្រចាំឆ្នាំ</h3>
              <div className="pl-3 flex items-start gap-1">
                <span className="shrink-0">- បញ្ជីឈ្មោះ៖</span>
                <textarea
                  rows={2}
                  value={currentTaskReport.vulnerableStudentsNote}
                  onChange={(e) =>
                    updateCurrentTaskReport({ vulnerableStudentsNote: e.target.value })
                  }
                  className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 rounded p-0.5 focus:outline-none resize-y"
                />
              </div>
            </div>

            <SignatureDateEditor
              state={state}
              onUpdateState={onUpdateState}
              showPrincipalLeft={true}
              sheetKey={`homework_duty_${activeClass?.id}_${activeMonth?.id}`}
            />
          </div>
        </div>
      )}

      {/* TAB 4: 5-STEP CHINESE LESSON PLANS (កិច្ចតែងការបង្រៀន) */}
      {docTab === 'lesson_plan' && activeLessonPlan && (
        <div className="space-y-4">
          <div className="bg-indigo-50/80 border border-indigo-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 no-print">
            <div className="flex items-center gap-2 font-bold">
              <Link2 className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                ៤. កិច្ចតែងការបង្រៀន និង ១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ ភ្ជាប់គ្នាស្វ័យប្រវត្តិ (កែប្រែមេរៀននៅទីនេះ នឹងធ្វើបច្ចុប្បន្នភាពទៅ ១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ ដោយរក្សាទុកកាលបរិច្ឆេទតាមការកំណត់ផ្ទាល់)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDocTab('curriculum')}
              className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold hover:bg-indigo-700 cursor-pointer"
            >
              ← មើល ១. កម្មវិធីសិក្សាប្រចាំឆ្នាំ
            </button>
          </div>

          <AiGeneratorBar
            taskType="lesson_plan"
            allowAppend={false}
            titleKh="AI បង្កើត ឬបង្ហោះឯកសារកិច្ចតែងការបង្រៀនភាសាចិន (៥ ជំហាន)"
            placeholderKh="ឧ. បង្កើតកិច្ចតែងការបង្រៀន មេរៀនទី៥ បន្ទប់ទទួលភ្ញៀវនៅទិសខាងត្បូង (第五课 客厅在南边) ឬបង្ហោះរូបភាព/PDF មេរៀន..."
            defaultPrompt="Generate a 5-step Cambodian MoEYS Chinese lesson plan (កិច្ចតែងការបង្រៀន) for Kuaile Hanyu with bilingual Chinese and Khmer objectives, materials, and step-by-step teacher/student activities."
            onResult={handleAiLessonPlanResult}
          />

          <div className="bg-white border border-slate-300 rounded-lg p-8 max-w-[210mm] mx-auto print-container space-y-5 text-xs leading-relaxed font-khmer-battambang text-slate-950">
            {/* Header with School Khmer Name in Khmer Muol (NO Chinese School Name) */}
            <div className="flex items-center justify-between border-b-2 border-emerald-700 pb-3">
              <div className="font-khmer-moul text-sm text-slate-950">
                {state.schoolInfo.schoolNameKh}
              </div>
              <input
                type="text"
                value={activeLessonPlan.chapterTitle}
                onChange={(e) =>
                  updateActiveLessonPlan({ chapterTitle: e.target.value })
                }
                className="text-right font-khmer-moul text-xs text-slate-900 bg-transparent focus:outline-none w-1/2"
              />
            </div>

            <div className="text-center space-y-1">
              <h2 className="font-khmer-moul text-base underline text-slate-950">
                កិច្ចតែងការបង្រៀន
              </h2>
              <input
                type="text"
                value={activeLessonPlan.lessonTitle}
                onChange={(e) =>
                  updateActiveLessonPlan({ lessonTitle: e.target.value })
                }
                className="font-khmer-moul text-sm text-indigo-950 pt-1 text-center w-full bg-transparent focus:outline-none"
              />
            </div>

            {/* Metadata Box */}
            <div className="border border-slate-800 p-3 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span>កាលបរិច្ឆេទ ៖ ថ្ងៃ</span>
                <input
                  type="text"
                  value={activeLessonPlan.dateWeekday ?? ''}
                  onChange={(e) =>
                    updateActiveLessonPlan({ dateWeekday: e.target.value })
                  }
                  placeholder="..............."
                  className="w-20 text-center border-b border-dotted border-slate-500 bg-transparent focus:outline-none"
                />
                <span>ទី</span>
                <input
                  type="text"
                  value={activeLessonPlan.dateDay ?? ''}
                  onChange={(e) =>
                    updateActiveLessonPlan({ dateDay: e.target.value })
                  }
                  placeholder="......."
                  className="w-12 text-center border-b border-dotted border-slate-500 bg-transparent focus:outline-none"
                />
                <span>ខែ</span>
                <input
                  type="text"
                  value={activeLessonPlan.dateMonth ?? ''}
                  onChange={(e) =>
                    updateActiveLessonPlan({ dateMonth: e.target.value })
                  }
                  placeholder="..............."
                  className="w-24 text-center border-b border-dotted border-slate-500 bg-transparent focus:outline-none"
                />
                <span>ឆ្នាំ</span>
                <input
                  type="text"
                  value={activeLessonPlan.dateYear ?? '២០២៦'}
                  onChange={(e) =>
                    updateActiveLessonPlan({ dateYear: e.target.value })
                  }
                  placeholder="២០២..."
                  className="w-16 text-center border-b border-dotted border-slate-500 bg-transparent focus:outline-none"
                />
                <div className="inline-flex items-center gap-1.5 ml-2 px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-semibold no-print">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-700" />
                  <span>ជ្រើសរើសថ្ងៃ/ខែ៖</span>
                  <input
                    type="date"
                    value={activeLessonPlan.isoDate || ''}
                    onChange={(e) => {
                      const picked = e.target.value;
                      if (!picked) return;
                      const conv = convertIsoDateToKhmerSignature(picked);
                      updateActiveLessonPlan({
                        isoDate: picked,
                        dateWeekday: conv.weekdayKh,
                        dateDay: conv.gregorianDay,
                        dateMonth: conv.gregorianMonth,
                        dateYear: conv.gregorianYear,
                      });
                    }}
                    className="bg-white px-2 py-0.5 rounded border border-slate-300 text-[11px] font-bold cursor-pointer"
                  />
                </div>
              </div>
              <div>
                ថ្នាក់ ៖{' '}
                {state.classes.length > 0
                  ? state.classes
                      .map((c) => cleanClassDisplayCode(c.name || c.id))
                      .join(' / ')
                  : '៨A / ៨B / ៨C / ៩A / ៩B / ៩C / ១០A / ១០C'}
              </div>
              <div>
                មុខវិជ្ជា ៖ <strong>{state.schoolInfo.subjectNameKh}</strong>
              </div>
              <div className="flex items-center gap-1">
                <span>មេរៀន ៖</span>
                <input
                  type="text"
                  value={activeLessonPlan.lessonTitle}
                  onChange={(e) =>
                    updateActiveLessonPlan({ lessonTitle: e.target.value })
                  }
                  className="font-bold flex-1 bg-transparent focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                <span>រយៈពេល ៖</span>
                <input
                  type="text"
                  value={activeLessonPlan.durationLabel}
                  onChange={(e) =>
                    updateActiveLessonPlan({ durationLabel: e.target.value })
                  }
                  className="flex-1 bg-transparent focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                <span>ទំព័រ ៖</span>
                <input
                  type="text"
                  value={activeLessonPlan.pagesLabel}
                  onChange={(e) =>
                    updateActiveLessonPlan({ pagesLabel: e.target.value })
                  }
                  className="flex-1 bg-transparent focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                <span>ដកស្រង់ពី ៖</span>
                <input
                  type="text"
                  value={activeLessonPlan.textbookSource}
                  onChange={(e) =>
                    updateActiveLessonPlan({ textbookSource: e.target.value })
                  }
                  className="flex-1 bg-transparent focus:outline-none"
                />
              </div>
            </div>

            {/* 1. Objectives */}
            <div className="space-y-2">
              <h4 className="font-khmer-moul text-xs underline text-slate-950">១. វត្ថុបំណង</h4>
              <div className="border border-slate-800 divide-y divide-slate-800">
                <div className="grid grid-cols-12 p-2.5 gap-2">
                  <div className="col-span-3 font-bold">• វិជ្ជាសម្បទា ៖</div>
                  <div className="col-span-9">
                    <textarea
                      rows={2}
                      value={activeLessonPlan.knowledgeObjective}
                      onChange={(e) =>
                        updateActiveLessonPlan({ knowledgeObjective: e.target.value })
                      }
                      className="w-full bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 p-2.5 gap-2">
                  <div className="col-span-3 font-bold">• បំណិនសម្បទា ៖</div>
                  <div className="col-span-9">
                    <textarea
                      rows={2}
                      value={activeLessonPlan.skillObjective}
                      onChange={(e) =>
                        updateActiveLessonPlan({ skillObjective: e.target.value })
                      }
                      className="w-full bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 p-2.5 gap-2">
                  <div className="col-span-3 font-bold">• ចរិយាសម្បទា ៖</div>
                  <div className="col-span-9">
                    <textarea
                      rows={2}
                      value={activeLessonPlan.attitudeObjective}
                      onChange={(e) =>
                        updateActiveLessonPlan({ attitudeObjective: e.target.value })
                      }
                      className="w-full bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Teaching Materials */}
            <div className="space-y-2">
              <h4 className="font-khmer-moul text-xs underline text-slate-950">
                ២. សម្ភារៈឧបទេស
              </h4>
              <div className="border border-slate-800 divide-y divide-slate-800">
                <div className="grid grid-cols-12 p-2 gap-2">
                  <div className="col-span-3 font-bold">• គោលវិធី ៖</div>
                  <div className="col-span-9">សិស្សមជ្ឈមណ្ឌល</div>
                </div>
                <div className="grid grid-cols-12 p-2 gap-2">
                  <div className="col-span-3 font-bold">• ចំពោះគ្រូ ៖</div>
                  <div className="col-span-9">
                    <input
                      type="text"
                      value={activeLessonPlan.teachingMaterialsTeacher}
                      onChange={(e) =>
                        updateActiveLessonPlan({
                          teachingMaterialsTeacher: e.target.value,
                        })
                      }
                      className="w-full bg-transparent focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 p-2 gap-2">
                  <div className="col-span-3 font-bold">• ចំពោះសិស្ស ៖</div>
                  <div className="col-span-9">
                    <input
                      type="text"
                      value={activeLessonPlan.teachingMaterialsStudent}
                      onChange={(e) =>
                        updateActiveLessonPlan({
                          teachingMaterialsStudent: e.target.value,
                        })
                      }
                      className="w-full bg-transparent focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Teaching Procedure Table (5 Steps) */}
            <div className="space-y-2">
              <h4 className="font-khmer-moul text-xs underline text-slate-950">
                ៣. ដំណើរការបង្រៀន
              </h4>
              {activeLessonPlan.sessions.map((ses, sIdx) => (
                <div key={sIdx} className="space-y-2">
                  <table className="w-full text-left border-collapse border border-slate-900 text-xs">
                    <thead>
                      <tr className="bg-emerald-50/70">
                        <th
                          colSpan={3}
                          className="border border-slate-900 py-1.5 px-3 text-center font-bold text-slate-950"
                        >
                          <input
                            type="text"
                            value={ses.sessionTitle}
                            onChange={(e) => {
                              const nextSessions = activeLessonPlan.sessions.map(
                                (item, idx) =>
                                  idx === sIdx
                                    ? { ...item, sessionTitle: e.target.value }
                                    : item
                              );
                              updateActiveLessonPlan({ sessions: nextSessions });
                            }}
                            className="w-full text-center font-bold bg-transparent focus:outline-none"
                          />
                        </th>
                      </tr>
                      <tr className="bg-slate-100 text-slate-950 font-bold">
                        <th className="border border-slate-900 py-1.5 px-2.5 text-center w-1/3">
                          សកម្មភាពគ្រូ
                        </th>
                        <th className="border border-slate-900 py-1.5 px-2.5 text-center w-1/3">
                          ខ្លឹមសារមេរៀន
                        </th>
                        <th className="border border-slate-900 py-1.5 px-2.5 text-center w-1/3">
                          សកម្មភាពសិស្ស
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ses.steps.map((st, stIdx) => (
                        <React.Fragment key={stIdx}>
                          <tr className="bg-slate-50">
                            <td
                              colSpan={3}
                              className="border border-slate-900 py-1 px-3 font-bold text-slate-950"
                            >
                              <input
                                type="text"
                                value={st.stepTitle}
                                onChange={(e) => {
                                  const nextSessions = activeLessonPlan.sessions.map(
                                    (sItem, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...sItem,
                                            steps: sItem.steps.map((stepItem, k) =>
                                              k === stIdx
                                                ? { ...stepItem, stepTitle: e.target.value }
                                                : stepItem
                                            ),
                                          }
                                        : sItem
                                  );
                                  updateActiveLessonPlan({ sessions: nextSessions });
                                }}
                                className="w-full font-bold bg-transparent focus:outline-none"
                              />
                            </td>
                          </tr>
                          <tr className="align-top">
                            <td className="border border-slate-900 py-2 px-2.5">
                              <textarea
                                rows={3}
                                value={st.teacherActivity}
                                onChange={(e) => {
                                  const nextSessions = activeLessonPlan.sessions.map(
                                    (sItem, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...sItem,
                                            steps: sItem.steps.map((stepItem, k) =>
                                              k === stIdx
                                                ? {
                                                    ...stepItem,
                                                    teacherActivity: e.target.value,
                                                  }
                                                : stepItem
                                            ),
                                          }
                                        : sItem
                                  );
                                  updateActiveLessonPlan({ sessions: nextSessions });
                                }}
                                className="w-full bg-transparent focus:outline-none resize-y"
                              />
                            </td>
                            <td className="border border-slate-900 py-2 px-2.5 font-medium text-indigo-950">
                              <textarea
                                rows={3}
                                value={st.lessonContent}
                                onChange={(e) => {
                                  const nextSessions = activeLessonPlan.sessions.map(
                                    (sItem, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...sItem,
                                            steps: sItem.steps.map((stepItem, k) =>
                                              k === stIdx
                                                ? {
                                                    ...stepItem,
                                                    lessonContent: e.target.value,
                                                  }
                                                : stepItem
                                            ),
                                          }
                                        : sItem
                                  );
                                  updateActiveLessonPlan({ sessions: nextSessions });
                                }}
                                className="w-full bg-transparent focus:outline-none resize-y"
                              />
                            </td>
                            <td className="border border-slate-900 py-2 px-2.5">
                              <textarea
                                rows={3}
                                value={st.studentActivity}
                                onChange={(e) => {
                                  const nextSessions = activeLessonPlan.sessions.map(
                                    (sItem, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...sItem,
                                            steps: sItem.steps.map((stepItem, k) =>
                                              k === stIdx
                                                ? {
                                                    ...stepItem,
                                                    studentActivity: e.target.value,
                                                  }
                                                : stepItem
                                            ),
                                          }
                                        : sItem
                                  );
                                  updateActiveLessonPlan({ sessions: nextSessions });
                                }}
                                className="w-full bg-transparent focus:outline-none resize-y"
                              />
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>

            {/* Footer matching PDF 4 */}
            <SignatureDateEditor
              state={state}
              onUpdateState={onUpdateState}
              showPrincipalLeft={true}
              sheetKey={`lesson_plan_${activeLessonPlan.id}`}
            />
            <div className="pt-4 border-t-2 border-emerald-700 flex items-center justify-between text-xs text-slate-800">
              <div>រៀបរៀង និង បង្រៀនដោយ អ្នកគ្រូ {state.schoolInfo.teacherName}</div>
              <div>មុខវិជ្ជា៖ ភាសាចិន</div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Deleting a Lesson Plan (图1) */}
      {pendingDeleteLessonPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  បញ្ជាក់ការលុបមេរៀន (确定删除这个内容吗？)
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  តើអ្នកពិតជាចង់លុបមេរៀន{' '}
                  <span className="font-bold text-rose-600">
                    «{pendingDeleteLessonPlan.title}»
                  </span>{' '}
                  មែនទេ?
                  <br />
                  您确定要删除课程「{pendingDeleteLessonPlan.title}」吗？删除后将无法恢复。
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingDeleteLessonPlan(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                បោះបង់ (取消)
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLessonPlan}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-2xs cursor-pointer"
              >
                បញ្ជាក់ការលុប (确定删除)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
