import {
  AppDatabaseState,
  GradeLetter,
} from '../types';
import {
  calculateChineseGradeDistribution,
  calculateClassChineseResults,
  calculateClassMonthlyBreakdownRows,
  calculateModelSchoolChecklistStats,
  calculateScopeMonthlyPerformanceSummary,
  deriveTeacherDutyReportFromLiveRecords,
  formatNumeral,
  formatPaddedScore,
  getClassMaxScore,
  getResolvedAnnualClassroomPlan,
  getResolvedMonthlyScoreConfig,
  isExamOnlyScoringMonth,
  isoToDdMmYyyy,
  normalizeTeacherDutyReport,
  resolveStudentStandardEvaluation,
  sortStudentsByKhmerName,
  syncLessonPlansFromCurriculum,
  syncWeeklyLogsFromDailyHomework,
} from './calculations';
import { formatSignatureLinesMarkdown } from '../components/SignatureDateEditor';
import {
  generateDefaultDailyHomeworkRecords,
} from '../data/defaultData';

export type MarkdownDocSection =
  | 'all'
  | 'roster_schedule'
  | 'scores'
  | 'semester1_scores'
  | 'semester2_scores'
  | 'monthly_breakdown'
  | 'student_stats'
  | 'teacher_checklist'
  | 'annual_classroom_plan'
  | 'attendance'
  | 'homework_lesson'
  | 'curriculum'
  | 'weekly_log'
  | 'lesson_plan'
  | 'performance_reflection'
  | 'model_school_duty';

export function getOfficialHeaderMarkdown(state: AppDatabaseState): string {
  return [
    `<div class="a4-official-header">`,
    `  <div class="header-left">`,
    `    <div class="moul">${state.schoolInfo.departmentKh}</div>`,
    `    <div>${state.schoolInfo.officeKh}</div>`,
    `    <div class="moul">${state.schoolInfo.schoolNameKh}</div>`,
    `  </div>`,
    `  <div class="header-right">`,
    `    <div class="moul">ព្រះរាជាណាចក្រកម្ពុជា</div>`,
    `    <div class="moul">ជាតិ សាសនា ព្រះមហាក្សត្រ</div>`,
    `    <div class="tacteing">~~~•~~~</div>`,
    `  </div>`,
    `</div>`,
  ].join('\n');
}

export function getSignatureBlockMarkdown(
  state: AppDatabaseState,
  includePrincipal = true,
  customLunarDate?: string,
  customGregorianDate?: string,
  sheetKey?: string
): string {
  const specificSig =
    (sheetKey && state.sheetSignatureDates?.[sheetKey]) ||
    state.signatureDate;
  const sigLines = formatSignatureLinesMarkdown(
    specificSig,
    state.schoolInfo.teacherName
  );
  const lunarLine = customLunarDate || sigLines[0];
  const gregorianLine = customGregorianDate || sigLines[1];

  return [
    `<div class="a4-official-signature">`,
    `  <div class="sig-left">`,
    includePrincipal
      ? `    <div class="sig-bold">បានឃើញ និងឯកភាព</div>\n    <div class="moul">ជ.នាយកវិទ្យាល័យ</div>\n    <div class="sig-space"></div>`
      : ``,
    `  </div>`,
    `  <div class="sig-right">`,
    `    <div>${lunarLine}</div>`,
    `    <div>${gregorianLine}</div>`,
    `    <div class="sig-bold">គ្រូមុខវិជ្ជា</div>`,
    `    <div class="sig-space"></div>`,
    `    <div class="sig-bold">${state.schoolInfo.teacherName}</div>`,
    `  </div>`,
    `</div>`,
  ].join('\n');
}

export function generateRosterAndScheduleMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string
): string {
  const lines: string[] = [
    getOfficialHeaderMarkdown(state),
    ``,
    `# បញ្ជីឈ្មោះសិស្ស និងកាលវិភាគបង្រៀនភាសាចិន`,
    `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
    ``,
    `- **គ្រូមុខវិជ្ជា ៖** អ្នកគ្រូ **${state.schoolInfo.teacherName}**`,
    `- **មុខវិជ្ជា ៖** **${state.schoolInfo.subjectNameKh}**`,
    ``,
    `### ១. កាលវិភាគបង្រៀនមុខវិជ្ជាភាសាចិនទាំង ${formatNumeral(state.classes.length, state.useKhmerNumerals)} ថ្នាក់`,
    ``,
    `| ល.រ | ថ្នាក់ទី | កម្រិតថ្នាក់ | ថ្ងៃបង្រៀន | ម៉ោងបង្រៀន | ចំនួនម៉ោង/សប្តាហ៍ | សៀវភៅគោល | សិស្សសរុប (ស្រី) |`,
    `| :---: | :---: | :---: | :--- | :---: | :---: | :--- | :---: |`,
  ];

  state.classes.forEach((c, idx) => {
    const stus = state.students.filter((s) => s.classId === c.id);
    const fem = stus.filter((s) => s.gender === 'F').length;
    const cleanClassName = (c.name || c.id).replace(/^ថ្នាក់ទី\s*/g, '').trim();
    const cleanDayKh = (c.scheduleDayKh || '').replace(/^ថ្ងៃ\s*/g, '').trim();
    const cleanTime = (c.scheduleTime || '').replace(/\r?\n/g, ' ').trim();
    const cleanHours = (c.weeklyHoursLabel || '').replace(/\r?\n/g, ' ').trim();
    const cleanBook = (c.textbookName || '').replace(/\r?\n/g, ' ').trim();
    lines.push(
      `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${cleanClassName}** | ${c.gradeLevel} | ${cleanDayKh} | ${cleanTime} | ${cleanHours} | ${cleanBook} | **${stus.length} នាក់** (${fem}) |`
    );
  });

  state.classes.forEach((cls, cIdx) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const femaleCount = classStudents.filter((s) => s.gender === 'F').length;
    const sectionPrefix =
      state.classes.length > 1
        ? `២.${formatNumeral(cIdx + 1, state.useKhmerNumerals)}`
        : `២`;

    lines.push(
      ``,
      `### ${sectionPrefix}. បញ្ជីរាយនាមសិស្សថ្នាក់ទី ${cls.name} (សរុប ${classStudents.length} នាក់, ស្រី ${femaleCount} នាក់)`,
      ``,
      `- **ថ្ងៃបង្រៀន ៖** ${cls.scheduleDayKh} · **ម៉ោង ៖** ${cls.scheduleTime} (${cls.weeklyHoursLabel})`,
      `- **សៀវភៅគោល ៖** ${cls.textbookName}`,
      ``,
      `| ល.រ | អត្តលេខ | គោត្តនាម-នាម | ភេទ | ថ្ងៃខែឆ្នាំកំណើត | កំណត់សម្គាល់ |`,
      `| :---: | :---: | :--- | :---: | :---: | :--- |`
    );

    classStudents.forEach((stu, idx) => {
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | ${stu.studentCode} | **${stu.name}** | ${stu.gender === 'F' ? 'ស' : 'ប'} | ${stu.dob || '-'} | ${stu.note || '-'} |`
      );
    });
  });

  lines.push(
    getSignatureBlockMarkdown(state, true, undefined, undefined, 'roster_schedule')
  );
  return lines.join('\n');
}

export function generateScoresMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const enabledMonths = state.months.filter((m) => m.enabled);
  const monthIds = enabledMonths.map((m) => m.id);
  const activeMonth =
    enabledMonths.find((m) => m.id === selectedMonthId) || enabledMonths[0];

  const monthHeaders = enabledMonths
    .map((m) => m.nameKh.replace(/^ខែ\s*/g, '').trim())
    .join(' | ');
  const monthAligns = enabledMonths.map(() => ':---:').join(' | ');

  const classPages = state.classes.map((cls) => {
    const classMaxScore = getClassMaxScore(cls);
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const computedRows = calculateClassChineseResults(
      classStudents,
      state.scores[cls.id],
      monthIds,
      classMaxScore,
      state.gradeThresholds,
      true
    );
    const gradeDist = calculateChineseGradeDistribution(computedRows);

    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# បញ្ជីស្រង់ពិន្ទុសិស្សថ្នាក់ទី ${cls.name}`,
      `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
      ``,
      `- **គ្រូមុខវិជ្ជា ៖** អ្នកគ្រូ **${state.schoolInfo.teacherName}** · **មុខវិជ្ជា ៖** **${state.schoolInfo.subjectNameKh}** (ពិន្ទុពេញ **${classMaxScore}**)`,
      `- **សិស្សសរុប ៖** **${gradeDist.totalActive} នាក់** (ស្រី **${gradeDist.femaleActive} នាក់**)`,
      `- **សង្ខេបនិទ្ទេស ៖** A: **${gradeDist.grades.A.total}** · B: **${gradeDist.grades.B.total}** · C: **${gradeDist.grades.C.total}** · D: **${gradeDist.grades.D.total}** · E: **${gradeDist.grades.E.total}** · F: **${gradeDist.grades.F.total}**`,
      ``,
      `| ល.រ | គោត្តនាម-នាម | ភេទ | ${monthHeaders} | មធ្យមភាគ | ចំ.ថ្នាក់ | និទ្ទេស |`,
      `| :---: | :--- | :---: | ${monthAligns} | :---: | :---: | :---: |`,
    ];

    computedRows.forEach((row, idx) => {
      const mVals = enabledMonths
        .map((m) => {
          const v = row.monthScores[m.id];
          return v === null || v === undefined ? '-' : String(v);
        })
        .join(' | ');
      const avgStr =
        row.averageScore !== null
          ? formatPaddedScore(row.averageScore, state.useKhmerNumerals)
          : '-';
      const rankStr =
        row.rank !== null
          ? `${formatPaddedScore(row.rank, state.useKhmerNumerals)}${row.isTied ? '=' : ''}`
          : '-';
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${row.name}** | ${row.gender === 'F' ? 'ស' : 'ប'} | ${mVals} | **${avgStr}** | **${rankStr}** | **${row.grade}** |`
      );
    });

    lines.push(
      ``,
      `### សូចនាករស្តង់ដាសាលាមធ្យមសិក្សាទុតិយភូមិ · តារាងស្ថិតិសិស្សមកពីថ្នាក់ទី ${cls.name} (ខែ${activeMonth?.nameKh})`,
      `#### ការដាក់ពិន្ទុលើ បំណិនសម្បទា និង ចរិយាសម្បទា ( មួយមុខយកម្តង )`,
      ``,
      `| ល.រ | គោត្តនាម និង នាម | ភេទ | អាយុ | រៀនខ្សោយ | ឈប់ច្រើន | បំណិនសម្បទា | ចរិយាសម្បទា | ផ្សេងៗ |`,
      `| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`
    );

    classStudents.forEach((stu, idx) => {
      const ev = resolveStudentStandardEvaluation(
        state,
        cls.id,
        activeMonth?.id || 'nov',
        stu
      );
      const isFreqAbs = Boolean(
        ev.absentCount && ev.absentCount.trim() !== '' && ev.absentCount !== '0'
      );
      const skillStr =
        ev.skillScore !== null && ev.skillScore !== undefined
          ? `**${ev.skillScore}**`
          : '';
      const attStr =
        ev.attitudeScore !== null && ev.attitudeScore !== undefined
          ? `**${ev.attitudeScore}**`
          : '';
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${stu.name}** | ${stu.gender === 'F' ? 'ស' : 'ប'} | ${stu.dob || '-'} | ${ev.isWeakLearner ? '**✓**' : ''} | ${isFreqAbs ? '**✓**' : ''} | ${skillStr} | ${attStr} | ${ev.remark || ''} |`
      );
    });

    lines.push(
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `chinese_scores_${cls.id}_${activeMonth?.id}`
      )
    );
    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateStudentStatsMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const enabledMonths = state.months.filter((m) => m.enabled && !m.isSemesterExam);
  const activeMonth =
    enabledMonths.find((m) => m.id === selectedMonthId) ||
    enabledMonths.find((m) => m.id === 'nov') ||
    enabledMonths[0];
  const currentTerm =
    state.academicTerms?.find((t) => t.id === state.currentTermId)?.nameKh ||
    state.schoolInfo.academicYear ||
    '២០២៦ ~ ២០២៧';

  const classPages = state.classes.map((cls) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# សូចនាករស្តង់ដាសាលាមធ្យមសិក្សាទុតិយភូមិ`,
      `## តារាងស្ថិតិសិស្សមកពីថ្នាក់ទី ${cls.name}`,
      `### ឆ្នាំសិក្សា : ${currentTerm} · ខែ ${activeMonth?.nameKh || 'វិច្ឆិកា'} មុខវិជ្ជា ${state.schoolInfo.subjectNameKh}`,
      `#### ការដាក់ពិន្ទុលើ បំណិនសម្បទា និង ចរិយាសម្បទា ( មួយមុខយកម្តង )`,
      ``,
      `| ល.រ | គោត្តនាម និង នាម | ភេទ | អាយុ | រៀនខ្សោយ | ឈប់ច្រើន | បំណិនសម្បទា | ចរិយាសម្បទា | ផ្សេងៗ |`,
      `| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`,
    ];

    classStudents.forEach((stu, idx) => {
      const ev = resolveStudentStandardEvaluation(
        state,
        cls.id,
        activeMonth?.id || 'nov',
        stu
      );
      const isFreqAbs = Boolean(
        ev.absentCount && ev.absentCount.trim() !== '' && ev.absentCount !== '0'
      );
      const skillStr =
        ev.skillScore !== null && ev.skillScore !== undefined
          ? `**${ev.skillScore}**`
          : '';
      const attStr =
        ev.attitudeScore !== null && ev.attitudeScore !== undefined
          ? `**${ev.attitudeScore}**`
          : '';
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${stu.name}** | ${
          stu.gender === 'F' ? 'ស' : 'ប'
        } | ${stu.dob || '-'} | ${ev.isWeakLearner ? '**✓**' : ''} | ${
          isFreqAbs ? '**✓**' : ''
        } | ${skillStr} | ${attStr} | ${
          ev.remark || ''
        } |`
      );
    });

    lines.push(
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `skill_attitude_${cls.id}_${activeMonth?.id}`
      )
    );
    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateTeacherChecklistMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const enabledMonths = state.months.filter((m) => m.enabled && !m.isSemesterExam);
  const activeMonth =
    enabledMonths.find((m) => m.id === selectedMonthId) ||
    enabledMonths.find((m) => m.id === 'nov') ||
    enabledMonths[0];
  const currentTerm =
    state.academicTerms?.find((t) => t.id === state.currentTermId)?.nameKh ||
    state.schoolInfo.academicYear ||
    '២០២៦ ~ ២០២៧';

  const classPages = state.classes.map((cls) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# បញ្ជីរាយនាមសិស្សថ្នាក់ទី ${cls.name} (ខែ ${activeMonth?.nameKh || 'វិច្ឆិកា'}) សម្រាប់គ្រូបង្រៀន`,
      `## ឆ្នាំសិក្សា ${currentTerm} · មុខវិជ្ជា ${state.schoolInfo.subjectNameKh}`,
      ``,
      `| ល.រ | អត្តលេខ | គោត្តនាម និងនាម | ភេទ | ថ្ងៃ,ខែ ឆ្នាំកំណើត | បានទទួលកិច្ចការ | បានធ្វើកិច្ចការ | មានផែនការសិក្សា | មានសភគោល | ផ្សេងៗ |`,
      `| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`,
    ];

    classStudents.forEach((stu, idx) => {
      const ev = resolveStudentStandardEvaluation(
        state,
        cls.id,
        activeMonth?.id || 'nov',
        stu
      );
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | ${stu.studentCode} | **${stu.name}** | ${
          stu.gender === 'F' ? 'ស' : 'ប'
        } | ${stu.dob || '-'} | ${ev.receivedHomework ? '**✓**' : ''} | ${ev.completedTasks ? '**✓**' : ''} | ${
          ev.hasStudyPlan ? '**✓**' : ''
        } | ${ev.hasTextbook ? '**✓**' : ''} | ${ev.remark || ''} |`
      );
    });

    lines.push(
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `model_school_checklist_${cls.id}_${activeMonth?.id}`
      )
    );
    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateAnnualClassroomPlanMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string
): string {
  const GRADES: GradeLetter[] = ['A', 'B', 'C', 'D', 'E', 'F'];

  const classPages = state.classes.map((cls) => {
    const plan = getResolvedAnnualClassroomPlan(state, cls.id);
    const totalStus = plan.totalStudentsOverride || '0';
    const femStus = plan.femaleStudentsOverride || '0';

    const buildRowHtml = (rKey: GradeLetter | 'TOTAL', label: string) => {
      const r = plan.rows[rKey];
      const cols = [
        r?.baseline,
        r?.sem1Target,
        r?.sem1Actual,
        r?.sem2Target,
        r?.sem2Actual,
        r?.yearEndTarget,
        r?.yearEndActual,
      ];
      return `    <tr>\n      <td style="text-align:center;font-weight:700;">${label}</td>\n${cols
        .map(
          (c) =>
            `      <td style="text-align:center;">${c?.count || ''}</td>\n      <td style="text-align:center;">${c?.pct || ''}</td>`
        )
        .join('\n')}\n    </tr>`;
    };

    const tableHtml = [
      `<div class="annual-plan-table-wrap">`,
      `  <table class="a4-table" border="1" cellspacing="0" cellpadding="5">`,
      `    <thead>`,
      `      <tr>`,
      `        <th colspan="15" style="text-align:center;">ចំនួន និងភាគរយ មុខវិជ្ជា ភាសាចិន</th>`,
      `      </tr>`,
      `      <tr>`,
      `        <th rowspan="2" style="vertical-align:middle;width:60px;">និទ្ទេស</th>`,
      `        <th colspan="2">ទិន្ន័យមូលដ្ឋាន</th>`,
      `        <th colspan="2">គោលដៅឆមាសទី១</th>`,
      `        <th colspan="2">ផលសម្រេចឆមាសទី១</th>`,
      `        <th colspan="2">គោលដៅឆមាសទី២</th>`,
      `        <th colspan="2">ផលសម្រេចឆមាសទី២</th>`,
      `        <th colspan="2">គោលដៅបំណាច់ឆ្នាំ</th>`,
      `        <th colspan="2">ផលសម្រេចបំណាច់ឆ្នាំ</th>`,
      `      </tr>`,
      `      <tr>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `        <th>ចំនួន</th><th>%</th>`,
      `      </tr>`,
      `    </thead>`,
      `    <tbody>`,
      ...GRADES.map((g) => buildRowHtml(g, g)),
      buildRowHtml('TOTAL', 'សរុប'),
      `    </tbody>`,
      `  </table>`,
      `</div>`,
    ].join('\n');

    return [
      getOfficialHeaderMarkdown(state),
      ``,
      `# ផែនការបង្រៀន ១ឆ្នាំ ឬផែនការថ្នាក់រៀន ${plan.planTitleYearKh || '២០២៦ ~ ២០២៧'}`,
      ``,
      `- **ឈ្មោះសាលា ៖** **${state.schoolInfo.schoolNameKh}**`,
      `- **ថ្នាក់ទី ៖** **${cls.name}** · **ចំនួនសិស្សសរុប ៖** **${totalStus}** · **ស្រី ៖** **${femStus}**`,
      `- **ឈ្មោះគ្រូបន្ទុកថ្នាក់ ៖** ${plan.homeroomTeacherName || ''} · **លេខទូរសព្ទ ៖** ${plan.phoneNumber || ''}`,
      `- ${plan.scoreRange100Text || 'កម្រិតពិន្ទុ : Fក្រោម៥០ពិន្ទុ Eពី៥០ ទៅ ៥៩ពិន្ទុ Dពី៦០ ទៅ៦៩ពិន្ទុ Cពី៧០ ទៅ ៧៩ពិន្ទុ Bពី៨០ ទៅ៨៩ពិន្ទុ Aពី៩០ទៅ១០០ពិន្ទុ'}`,
      `- ${plan.scoreRange50Text || 'កម្រិតពិន្ទុ : Fក្រោមពិន្ទុ២៥ Eពី២៥ ទៅ២៩ពិន្ទុ Dពី៣០ ទៅ៣៤ពិន្ទុ Cពី៣៥ ទៅ៣៩ពិន្ទុ Bពី៤០ ទៅ ៤៤ពិន្ទុ Aពី៤៥ ទៅ ៥០ពិន្ទុ'}`,
      ``,
      tableHtml,
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `annual_classroom_plan_${cls.id}`
      ),
    ].join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

function resolveMonthNumberFromKhmerOrId(
  monthLabelKh: string,
  monthId: string
): string {
  const cleanKh = (monthLabelKh || '').replace(/^ខែ\s*/g, '').trim();
  const khMap: Record<string, string> = {
    មករា: '1',
    កុម្ភៈ: '2',
    មីនា: '3',
    មេសា: '4',
    ឧសភា: '5',
    មិថុនា: '6',
    កក្កដា: '7',
    សីហា: '8',
    កញ្ញា: '9',
    តុលា: '10',
    វិច្ឆិកា: '11',
    ធ្នូ: '12',
  };
  for (const [k, num] of Object.entries(khMap)) {
    if (cleanKh.includes(k)) return num;
  }
  const idLower = (monthId || '').toLowerCase();
  const idMap: Record<string, string> = {
    jan: '1',
    feb: '2',
    mar: '3',
    apr: '4',
    may: '5',
    jun: '6',
    jul: '7',
    aug: '8',
    sep: '9',
    oct: '10',
    nov: '11',
    dec: '12',
  };
  for (const [k, num] of Object.entries(idMap)) {
    if (idLower.startsWith(k)) return num;
  }
  return '11';
}

export function generateAttendanceMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const activeMonth =
    state.months.find((m) => m.id === selectedMonthId) || state.months[0];

  const classPages = state.classes.map((cls) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const femaleCount = classStudents.filter((s) => s.gender === 'F').length;
    const sheetCfg = state.attendanceSheetConfigs?.[cls.id]?.[activeMonth?.id] || {};
    const colCount = sheetCfg.columnCount || 10;
    const sessions = Array.from({ length: colCount }, (_, i) => i + 1);

    const sessionMonthLabels = state.sessionMonths?.[cls.id]?.[activeMonth?.id] || {};
    const sessionDateLabels = state.sessionDates?.[cls.id]?.[activeMonth?.id] || {};

    const sessionHeaderThs = sessions
      .map((sIdx) => {
        const mLbl = sessionMonthLabels[sIdx] || activeMonth?.nameKh || '';
        const monthNum = resolveMonthNumberFromKhmerOrId(
          mLbl,
          activeMonth?.id || 'nov'
        );
        const rawDateLbl = sessionDateLabels[sIdx] || String(sIdx);
        const dLbl = rawDateLbl.replace(/^ទី\s*/g, '').trim() || String(sIdx);
        const shortHeader = dLbl.includes('/') ? dLbl : `${dLbl}/${monthNum}`;
        return `      <th style="text-align:center;white-space:nowrap;">${shortHeader}</th>`;
      })
      .join('\n');

    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# បញ្ជីស្រង់វត្តមានសិស្សថ្នាក់ទី ${cls.name}`,
      `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
      ``,
      `- **គ្រូមុខវិជ្ជា ៖** **${state.schoolInfo.teacherName}** · **មុខវិជ្ជា ៖** **${state.schoolInfo.subjectNameKh}**`,
      `- **ថ្ងៃបង្រៀន ៖** **${cls.scheduleDayKh}** · **ម៉ោង ៖** **${cls.scheduleTime}** (${cls.weeklyHoursLabel})`,
      `- **សិស្សសរុប ៖** **${classStudents.length} នាក់** (ស្រី **${femaleCount} នាក់**)`,
      ``,
      `<table class="a4-table a4-singleline-table" border="1" cellspacing="0" cellpadding="3">`,
      `  <thead>`,
      `    <tr>`,
      `      <th style="text-align:center;white-space:nowrap;">ល.រ</th>`,
      `      <th style="text-align:center;white-space:nowrap;">គោត្តនាម-នាម</th>`,
      `      <th style="text-align:center;white-space:nowrap;">ភេទ</th>`,
      sessionHeaderThs,
      `      <th style="text-align:center;white-space:nowrap;">ផ្សេងៗ</th>`,
      `    </tr>`,
      `  </thead>`,
      `  <tbody>`,
    ];

    classStudents.forEach((stu, idx) => {
      const stuAtt = state.attendance?.[cls.id]?.[activeMonth?.id]?.[stu.id] || {};
      const cellTds = sessions
        .map((sIdx) => {
          const st = stuAtt[sIdx] || 'P';
          let lbl = '✓';
          if (st === 'P') lbl = '✓';
          else if (st === 'E') lbl = 'P(ច្បាប់)';
          else if (st === 'U') lbl = 'A(អត់ច្បាប់)';
          else if (st === 'L') lbl = 'L(យឺត)';
          return `      <td style="text-align:center;white-space:nowrap;">${lbl}</td>`;
        })
        .join('\n');
      lines.push(
        `    <tr>`,
        `      <td style="text-align:center;white-space:nowrap;">${formatNumeral(idx + 1, state.useKhmerNumerals)}</td>`,
        `      <td style="white-space:nowrap;font-weight:700;">${stu.name}</td>`,
        `      <td style="text-align:center;white-space:nowrap;">${stu.gender === 'F' ? 'ស' : 'ប'}</td>`,
        cellTds,
        `      <td style="white-space:nowrap;">${stu.note || ''}</td>`,
        `    </tr>`
      );
    });

    lines.push(
      `  </tbody>`,
      `</table>`,
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `attendance_${cls.id}_${activeMonth?.id}`
      )
    );
    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateHomeworkAndLessonMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string
): string {
  const defaultRecords = generateDefaultDailyHomeworkRecords(
    state.classes,
    state.students
  );
  const existingRecords = state.dailyHomeworkRecords || [];
  const records = state.classes.map(
    (c) =>
      existingRecords.find((r) => r.classId === c.id) ||
      defaultRecords.find((r) => r.classId === c.id) ||
      defaultRecords[0]
  );

  const firstRec = records[0];

  const lines: string[] = [
    getOfficialHeaderMarkdown(state),
    ``,
    `# កំណត់ត្រាកិច្ចការផ្ទះ និងកំណត់ត្រាមេរៀនប្រចាំថ្ងៃ`,
    `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
    ``,
    `### ១. ស្ថានភាពការដាក់កិច្ចការផ្ទះ និងកំណត់ត្រាមេរៀនតាមថ្នាក់ថ្ងៃនេះ (${firstRec?.date || new Date().toISOString().slice(0, 10)})`,
    ``,
    `| ល.រ | ថ្នាក់ទី | ថ្ងៃ និងម៉ោង | កំណត់ត្រាមេរៀន (ជំពូក និងមេរៀន) | ខ្លឹមសារកិច្ចការផ្ទះ | សិស្សប្រគល់ / សរុប |`,
    `| :---: | :---: | :--- | :--- | :--- | :---: |`,
  ];

  state.classes.forEach((c, idx) => {
    const rec = records.find((r) => r?.classId === c.id) || firstRec;
    const stus = state.students.filter((s) => s.classId === c.id && s.status === 'active');
    const subCnt = stus.filter((s) => rec?.submissions?.[s.id] === 'submitted').length;
    const cleanClassName = (c.name || c.id).replace(/^ថ្នាក់ទី\s*/g, '').trim();
    lines.push(
      `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${cleanClassName}** | ${c.scheduleDayKh} (${c.scheduleTime}) | **${rec?.lessonTitle || '-'}**<br/>${rec?.lessonContentDetails || ''} | **${
        rec?.homeworkTitle || '-'
      }**<br/>${rec?.homeworkDetail || ''} | **${subCnt}/${stus.length} នាក់** |`
    );
  });

  state.classes.forEach((cls, cIdx) => {
    const currentRec = records.find((r) => r?.classId === cls.id) || firstRec;
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id && s.status === 'active')
    );
    const submittedStudents = classStudents.filter(
      (s) => (currentRec?.submissions?.[s.id] || 'missing') === 'submitted'
    );
    const missingStudents = classStudents.filter(
      (s) => (currentRec?.submissions?.[s.id] || 'missing') !== 'submitted'
    );
    const sectionPrefix =
      state.classes.length > 1
        ? `២.${formatNumeral(cIdx + 1, state.useKhmerNumerals)}`
        : `២`;

    lines.push(
      ``,
      `### ${sectionPrefix}. កំណត់ត្រាមេរៀន និងកិច្ចការផ្ទះថ្នាក់ទី ${cls.name}`,
      ``,
      `- **ជំពូក / 单元 ៖** **${currentRec?.lessonUnitTitle || '-'}**`,
      `- **ចំណងជើងមេរៀន / 课题 ៖** **${currentRec?.lessonTitle || '-'}**`,
      `- **ខ្លឹមសារមេរៀនលម្អិត (កំណត់ត្រាមេរៀន) ៖** ${currentRec?.lessonContentDetails || '-'}`,
      `- **ប្រធានបទកិច្ចការផ្ទះ ៖** **${currentRec?.homeworkTitle || '-'}**`,
      `- **ខ្លឹមសារកិច្ចការផ្ទះ ៖** ${currentRec?.homeworkDetail || '-'}`,
      `- **ថ្ងៃកំណត់ប្រគល់ ៖** ${currentRec?.dueDate || '-'}`,
      `- **សិស្សបានប្រគល់កិច្ចការ ៖** **${submittedStudents.length} នាក់** · **មិនទាន់ប្រគល់ ៖** **${missingStudents.length} នាក់**`,
      ``,
      `#### តារាងរាយនាមសិស្សប្រគល់ និងមិនទាន់ប្រគល់កិច្ចការផ្ទះ ថ្នាក់ទី ${cls.name}`,
      ``,
      `| ល.រ | គោត្តនាម-នាម | ភេទ | ស្ថានភាពប្រគល់កិច្ចការ | កំណត់សម្គាល់ |`,
      `| :---: | :--- | :---: | :---: | :--- |`
    );

    classStudents.forEach((stu, idx) => {
      const isSub = (currentRec?.submissions?.[stu.id] || 'missing') === 'submitted';
      lines.push(
        `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | **${stu.name}** | ${
          stu.gender === 'F' ? 'ស' : 'ប'
        } | ${
          isSub ? '**✓ បានប្រគល់កិច្ចការ**' : '**✗ មិនទាន់ប្រគល់**'
        } | ${currentRec?.notes?.[stu.id] || ''} |`
      );
    });
  });

  lines.push(
    getSignatureBlockMarkdown(
      state,
      true,
      undefined,
      undefined,
      `homework_${_selectedClassId || records[0]?.classId || ''}_${firstRec?.date || ''}`
    )
  );
  return lines.join('\n');
}

export function generateCurriculumMarkdown(state: AppDatabaseState): string {
  const totalHours = state.curriculumPlan.reduce(
    (acc, item) => acc + (Number(item.hours) || 0),
    0
  );
  const lines: string[] = [
    getOfficialHeaderMarkdown(state),
    ``,
    `# កម្មវិធីសិក្សាភាសាចិន កំរិត២`,
    `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear} (សរុប ${totalHours} ម៉ោង)`,
    ``,
    `- **គ្រូមុខវិជ្ជា ៖** **${state.schoolInfo.teacherName}**`,
    `- **សៀវភៅគោល ៖** 快乐汉语（第二册） ភាសាចិនរីករាយ (កំរិត២)`,
    ``,
    `| ល.រ | ខែ | សប្តាហ៍ | ខ្លឹមសារមេរៀន (教学内容) | ទំព័រ | ចំនួនម៉ោង | ផ្សេងៗ |`,
    `| :---: | :---: | :---: | :--- | :---: | :---: | :--- |`,
  ];

  let lastMonthKey = '';
  state.curriculumPlan.forEach((item, idx) => {
    const cleanMonth = (item.monthNameKh || '').replace(/^ខែ\s*/g, '').trim();
    const monthCell =
      cleanMonth && cleanMonth !== lastMonthKey ? `**${cleanMonth}**` : '';
    if (cleanMonth) {
      lastMonthKey = cleanMonth;
    }

    const rawWeek = String(item.weekNumber || '')
      .replace(/^សប្តាហ៍ទី\s*/g, '')
      .replace(/^សប្តាហ៍\s*/g, '')
      .replace(/[០-៩]/g, (ch) => String('០១២៣៤៥៦៧៨៩'.indexOf(ch)))
      .trim();
    const weekCell = rawWeek
      ? formatNumeral(rawWeek, state.useKhmerNumerals)
      : '';

    const cleanContent = item.lessonContent.replace(/\r?\n/g, '<br/>');
    lines.push(
      `| ${formatNumeral(idx + 1, state.useKhmerNumerals)} | ${monthCell} | ${weekCell} | ${cleanContent} | ${item.pageNumber} | **${item.hours}** | |`
    );
  });

  lines.push(
    getSignatureBlockMarkdown(
      state,
      true,
      undefined,
      undefined,
      'geip_curriculum_plan'
    )
  );
  return lines.join('\n');
}

export function generateWeeklyLogMarkdown(state: AppDatabaseState): string {
  const weeklyMeta = state.weeklyLogMeta || {
    fridayDateStr: '14/11/2025',
    lunarDate: 'ថ្ងៃសុក្រ ៩រោច ខែកត្តិក ឆ្នាំម្សាញ់ សប្តស័ក ព.ស.២៥៦៩',
    gregorianDate: 'រាជធានីភ្នំពេញ, ថ្ងៃទី១៤ ខែវិច្ឆិកា ឆ្នាំ២០២៥',
    textbookTitle: '快乐汉语（第二册）ភាសាចិនរីករាយ (កំរិត២)',
  };

  const lines: string[] = [
    getOfficialHeaderMarkdown(state),
    ``,
    `# សម្រង់អត្ថបទប្រចាំសប្តាហ៍`,
    `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
    ``,
    `- **គ្រូមុខវិជ្ជា ៖** ${state.schoolInfo.teacherName}`,
    `- **ម៉ោងសិក្សា ៖** ១ម៉ោង ៣០នាទី/សប្តាហ៍`,
    `- **សៀវភៅគោល ៖** ${weeklyMeta.textbookTitle}`,
    ``,
    `| កាលបរិច្ឆេទ | ម៉ោង | ថ្នាក់ | ខ្លឹមសារមេរៀន |`,
    `| :---: | :---: | :---: | :--- |`,
  ];

  // Sync weeklyLogs sequentially from state.classes and dailyHomeworkRecords
  const allLogs = syncWeeklyLogsFromDailyHomework(
    state.classes,
    state.dailyHomeworkRecords || [],
    state.weeklyLogs
  );

  let lastDateKey = '';
  allLogs.forEach((log) => {
    const dateKey = `${log.dateStr} ${log.weekdayKh}`;
    const dayLabel = log.weekdayKh.startsWith('ថ្ងៃ')
      ? log.weekdayKh
      : `ថ្ងៃ${log.weekdayKh}`;
    const dateCell =
      dateKey === lastDateKey ? '' : `${dayLabel}<br/>**${log.dateStr}**`;
    lastDateKey = dateKey;
    const cleanTimeRange = (log.timeRange || '').replace(/\r?\n/g, '').trim();
    const cleanDetails = log.contentDetails.replace(/\r?\n/g, '<br/>');
    lines.push(
      `| ${dateCell} | ${cleanTimeRange} | **${log.classId}** | **${log.unitTitle}** — **${log.lessonTitle}**<br/>${cleanDetails} |`
    );
  });

  lines.push(
    getSignatureBlockMarkdown(
      state,
      true,
      weeklyMeta.lunarDate,
      weeklyMeta.gregorianDate,
      'geip_weekly_log'
    )
  );
  return lines.join('\n');
}

export function generateLessonPlanMarkdown(state: AppDatabaseState): string {
  const syncedPlans = syncLessonPlansFromCurriculum(
    state.curriculumPlan,
    state.lessonPlans
  );
  const lessonPages = syncedPlans.map((lp, lpIdx) => {
    const dateLine =
      lp.dateWeekday || lp.dateDay || lp.dateMonth || lp.dateYear
        ? `- **កាលបរិច្ឆេទ ៖** ថ្ងៃ${lp.dateWeekday || '...............'} ទី${lp.dateDay || '.......'} ខែ${lp.dateMonth || '...............'} ឆ្នាំ${lp.dateYear || '២០២៦'}`
        : `- **កាលបរិច្ឆេទ ៖** ថ្ងៃ............... ទី....... ខែ............... ឆ្នាំ២០២៦`;
    const pageLines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# កិច្ចតែងការបង្រៀនមុខវិជ្ជាភាសាចិន`,
      `## ឆ្នាំសិក្សា ${state.schoolInfo.academicYear}`,
      ``,
      `### មេរៀនទី ${lpIdx + 1}៖ ${lp.lessonTitle}`,
      ``,
      dateLine,
      `- **ជំពូក ៖** **${lp.chapterTitle}**`,
      `- **ចំណងជើងមេរៀន ៖** **${lp.lessonTitle}**`,
      `- **រយៈពេល ៖** ${lp.durationLabel} · **ទំព័រ ៖** ${lp.pagesLabel}`,
      `- **ដកស្រង់ចេញពី ៖** ${lp.textbookSource}`,
      ``,
      `#### ១. វត្ថុបំណង (教学目标)`,
      `- **វិជ្ជាសម្បទា ៖** ${lp.knowledgeObjective.replace(/\r?\n/g, ' ')}`,
      `- **បំណិនសម្បទា ៖** ${lp.skillObjective.replace(/\r?\n/g, ' ')}`,
      `- **ចរិយាសម្បទា ៖** ${lp.attitudeObjective.replace(/\r?\n/g, ' ')}`,
      ``,
      `#### ២. សម្ភារៈឧបទេស (教学材料)`,
      `- **ចំពោះគ្រូ ៖** ${lp.teachingMaterialsTeacher}`,
      `- **ចំពោះសិស្ស ៖** ${lp.teachingMaterialsStudent}`,
    ];

    lp.sessions.forEach((sess) => {
      pageLines.push(
        ``,
        `#### ${sess.sessionTitle}`,
        ``,
        `| ជំហាននៃការបង្រៀន | សកម្មភាពគ្រូ | ខ្លឹមសារមេរៀន | សកម្មភាពសិស្ស |`,
        `| :--- | :--- | :--- | :--- |`
      );
      sess.steps.forEach((st) => {
        pageLines.push(
          `| **${st.stepTitle}** | ${st.teacherActivity.replace(/\r?\n/g, '<br/>')} | ${st.lessonContent.replace(/\r?\n/g, '<br/>')} | ${st.studentActivity.replace(/\r?\n/g, '<br/>')} |`
        );
      });
    });

    pageLines.push(
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `lesson_plan_${lp.id}`
      )
    );
    return pageLines.join('\n');
  });

  return lessonPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generatePerformanceAndReflectionMarkdown(
  state: AppDatabaseState
): string {
  const GRADES: GradeLetter[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  const summaryMap = calculateScopeMonthlyPerformanceSummary(state);
  const meta = state.performanceAgreementMeta || {
    mainHeadingKh: 'វត្ថុបំណងបំពេញការងារ',
    agreementTitleKh: 'កិច្ចព្រមព្រៀងលទ្ធផល ប្រចាំឆ្នាំ២០២៥ របស់គ្រូបង្រៀន',
    academicPeriodKh: 'ប្រចាំឆ្នាំសិក្សា ២០២៥ - ២០២៦ ចាប់ពីខែ មករា ដល់ ខែ តុលា ឆ្នាំ២០២៦',
    reviewSubtitleKh:
      'ការកំណត់វត្ថុបំណង និងលក្ខណៈវិនិច្ឆ័យបំពេញការងារ សម្រាប់ ការពិនិត្យឡើងវិញ ការអនុវត្តការងារមន្ត្រីឆ្នាំ ២០២៥-២០២៦',
    objective1TitleKh:
      'វត្ថុបំណងទី១៖ លទ្ធផលសិក្សារៀនសូត្ររបស់សិស្សមុខវិជ្ជា ( ភាសាចិន ) ថ្នាក់ទី ៨ ទី៩ និងទី១០',
  };

  const lines: string[] = [
    getOfficialHeaderMarkdown(state),
    ``,
    `# ${meta.mainHeadingKh}`,
    `## ${meta.agreementTitleKh}`,
    `### ${meta.academicPeriodKh}`,
    `- ${meta.reviewSubtitleKh}`,
    ``,
    `### ${meta.objective1TitleKh}`,
  ];

  // Combine existing performanceTargets with any newly added classes in state.classes
  const dynamicTargets = [...state.performanceTargets];
  state.classes.forEach((cls) => {
    const exists = dynamicTargets.some(
      (t) => t.scopeId.toUpperCase() === cls.id.toUpperCase()
    );
    if (!exists) {
      const emptyGradeMap = {
        A: { pct: 0, count: 0 },
        B: { pct: 0, count: 0 },
        C: { pct: 0, count: 0 },
        D: { pct: 0, count: 0 },
        E: { pct: 0, count: 0 },
        F: { pct: 0, count: 0 },
      };
      dynamicTargets.push({
        scopeId: cls.id,
        labelKh: `${formatNumeral(dynamicTargets.length, state.useKhmerNumerals)}) ថ្នាក់ទី ${cls.name}`,
        totalStudents: state.students.filter((s) => s.classId === cls.id).length,
        femaleStudents: state.students.filter(
          (s) => s.classId === cls.id && s.gender === 'F'
        ).length,
        baselineGrades: emptyGradeMap,
        targetGrades: emptyGradeMap,
        studentLearningStatus: '',
        teacherReflection: '',
      });
    }
  });

  dynamicTargets.forEach((target) => {
    const s = summaryMap[target.scopeId];
    const totalStudents = s ? s.totalActive : target.totalStudents;
    const femaleStudents = s ? s.femaleActive : target.femaleStudents;
    const baselineGrades = s ? s.baselineGrades : target.baselineGrades;
    const targetGrades = s ? s.targetGrades : target.targetGrades;
    const actualGrades = s ? s.actualGrades : target.targetGrades;

    lines.push(
      ``,
      `#### ${target.labelKh} (សរុប ${totalStudents} នាក់, ស្រី ${femaleStudents} នាក់)`,
      ``,
      `| និទ្ទេស | A | B | C | D | E | F |`,
      `| :--- | :---: | :---: | :---: | :---: | :---: | :---: |`,
      `| **ដើមឆ្នាំ** | ${GRADES.map((g) => `${baselineGrades[g].pct}% = ${baselineGrades[g].count}នាក់`).join(' | ')} |`,
      `| **គ្រោងចុងឆ្នាំ** | ${GRADES.map((g) => `**${targetGrades[g].pct}% = ${targetGrades[g].count}នាក់**`).join(' | ')} |`,
      `| **សម្រេចចុងឆ្នាំ** | ${GRADES.map((g) => `**${actualGrades[g].pct}% = ${actualGrades[g].count}នាក់**`).join(' | ')} |`
    );
  });

  lines.push(
    getSignatureBlockMarkdown(
      state,
      true,
      undefined,
      undefined,
      `report_reflection_${state.months[0]?.id || 'nov'}`
    )
  );
  return lines.join('\n');
}

export function generateModelSchoolDutyMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const activeMonth =
    state.months.find((m) => m.id === selectedMonthId) || state.months[0];

  const classPages = state.classes.map((cls) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const checklistStats = calculateModelSchoolChecklistStats(
      classStudents,
      state.standardEvaluations[cls.id]?.[activeMonth?.id]
    );
    const liveDerived = deriveTeacherDutyReportFromLiveRecords(
      state,
      cls.id || '8A',
      activeMonth?.id || 'jul'
    );
    const savedReport = state.teacherTaskReports[cls.id]?.[activeMonth?.id];
    const taskReport = normalizeTeacherDutyReport(savedReport, liveDerived);

    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# ភារកិច្ចគ្រូបង្រៀន ស្តង់ដាសាលាគំរូ`,
      `## ថ្នាក់ទី ${cls.name} · ខែ${taskReport.monthTitleKh || activeMonth?.nameKh} (${state.schoolInfo.academicYear})`,
      ``,
      `- **លោក - លោកស្រី ៖** **${state.schoolInfo.teacherName}**`,
      `- **បង្រៀនមុខវិជ្ជា ៖** **${state.schoolInfo.subjectNameKh}** · **ថ្នាក់ទី ៖** **${cls.name}**`,
      `- **សិស្សសរុប ៖** **${checklistStats.activeCount} នាក់** / ស្រី **${checklistStats.femaleCount} នាក់**`,
      ``,
      `### I. គ្រូត្រូវធ្វើប្រចាំខែ ${taskReport.monthTitleKh || activeMonth?.nameKh}`,
      `1. **គ្រូបង្រៀនបានដាក់កិច្ចការឱ្យសិស្សស្វ័យសិក្សាមុនពេលមកជួបគ្រូចំនួន ៖** **${taskReport.preStudyAssignedCount}** ដងក្នុង១ខែ`,
      ...taskReport.preStudyDetails.map((d) => `- ${d}`),
      `2. **គ្រូដាក់កិច្ចការគម្រោង ឬប្រធានបទឱ្យសិស្សធ្វើចំនួន ៖** **${taskReport.projectAssignedCount}** ដងក្នុង១ខែ`,
      ...taskReport.projectDetails.map((d) => `- ${d}`),
      `3. **គ្រូដាក់កិច្ចការផ្ទះឱ្យសិស្សធ្វើចំនួន ៖** **${taskReport.homeworkAssignedCount}** ដងក្នុង១ខែ`,
      ...taskReport.homeworkDetails.map((d) => `- ${d}`),
      `4. **គ្រូកែកិច្ចការផ្ទះសិស្សបានចំនួន ៖** **${taskReport.homeworkGradedCount}** ដងក្នុង១ខែ`,
      `5. **គ្រូដាក់ពិន្ទុបំណិនសម្បទា និងចរិយាសម្បទាសិស្សបានចំនួន ៖** **${taskReport.scoredSkillAttitudeCountOverride ?? checklistStats.scoredSkillAttitudeCount}** នាក់ក្នុង១ខែ`,
      ``,
      `### II. សិស្សត្រូវធ្វើប្រចាំខែ`,
      `- **សិស្សបានស្វ័យសិក្សាមុនពេលមកជួបគ្រូបង្រៀនចំនួន ៖** **${taskReport.studentPreStudyCountOverride ?? checklistStats.preStudyCount}** នាក់ក្នុង១ខែ`,
      `- **សិស្សបានធ្វើកិច្ចការ ជាគម្រោង/ចំណោទ/លំហាត់ ស្រាវជ្រាវចំនួន ៖** **${taskReport.studentProjectCountOverride ?? checklistStats.completedTasksCount}** នាក់ក្នុង១ខែ`,
      `- **សិស្សបានធ្វើកិច្ចការផ្ទះចំនួន ៖** **${taskReport.studentHomeworkCountOverride ?? checklistStats.homeworkCount}** នាក់ក្នុង១ខែ`,
      `- **សិស្សបានធ្វើផែនការសិក្សារៀនសូត្រចំនួន ៖** **${taskReport.studentStudyPlanCountOverride ?? checklistStats.studyPlanCount}** នាក់ (១ឆ្នាំ)`,
      `- **កំណត់សម្គាល់សិស្សជួបការលំបាក ៖** ${taskReport.vulnerableStudentsNote}`,
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `report_model_school_duty_${cls.id}_${activeMonth?.id}`
      ),
    ];

    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateMonthlyBreakdownAndPerformanceMarkdown(
  state: AppDatabaseState,
  _selectedClassId: string,
  selectedMonthId: string
): string {
  const enabledMonths = state.months.filter((m) => m.enabled && !m.isSemesterExam);
  const activeMonth =
    enabledMonths.find((m) => m.id === selectedMonthId) ||
    enabledMonths.find((m) => m.id === 'nov') ||
    enabledMonths[0] ||
    state.months[0];

  const isExamOnlyMode = isExamOnlyScoringMonth(activeMonth.id);

  const classPages = state.classes.map((cls) => {
    const cfg = getResolvedMonthlyScoreConfig(state, cls.id, activeMonth.id);
    const maxTotal = cfg.examMax + cfg.attendanceMax + cfg.performanceMax + cfg.homeworkMax;
    const rows = calculateClassMonthlyBreakdownRows(state, cls.id, activeMonth.id);
    const femaleCount = rows.filter((r) => r.gender === 'F').length;
    const fallbackMonthNum = resolveMonthNumberFromKhmerOrId(
      activeMonth.nameKh,
      activeMonth.id
    ).padStart(2, '0');
    const examOnlyPage =
      isExamOnlyMode ||
      (cfg.attendanceMax === 0 && cfg.performanceMax === 0 && cfg.homeworkMax === 0);

    const sessionIndices = Array.from({ length: cfg.sessionCount }, (_, i) => i + 1);
    const sessionHeaders = sessionIndices.map((s) => {
      const iso = cfg.sessionDates[s] || '';
      const defaultDay = String((s - 1) * 7 + 2).padStart(2, '0');
      const shortDate = iso
        ? isoToDdMmYyyy(iso).slice(0, 5)
        : `${defaultDay}/${fallbackMonthNum}`;
      return shortDate;
    });

    const hasPerfCols = cfg.sessionCount > 0;
    const hRowSpan = hasPerfCols ? 2 : 1;

    const formulaText = examOnlyPage
      ? `មុខវិជ្ជា ៖ ${state.schoolInfo.subjectNameKh} (ពិន្ទុពេញ ${formatNumeral(maxTotal, state.useKhmerNumerals)}៖ ប្រឡង ${formatNumeral(cfg.examMax, state.useKhmerNumerals)} ពិន្ទុផ្ទាល់ · សកម្មភាព/វត្តមាន/កិច្ចការផ្ទះ កត់ត្រាតែចំនួនដង)`
      : `មុខវិជ្ជា ៖ ${state.schoolInfo.subjectNameKh} (ពិន្ទុពេញ ${maxTotal}៖ ប្រឡង ${cfg.examMax} + វត្តមាន ${cfg.attendanceMax} + សកម្មភាពក្នុងថ្នាក់ ${cfg.performanceMax} + កិច្ចការផ្ទះ ${cfg.homeworkMax})`;

    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# តារាងពិន្ទុប្រចាំខែលម្អិត និង សកម្មភាពក្នុងថ្នាក់រៀន`,
      `## ថ្នាក់ទី ${cls.name} · ខែ ${activeMonth.nameKh} · ឆ្នាំសិក្សា : ${state.schoolInfo.academicYear}`,
      `<div style="display:flex;justify-content:space-between;font-weight:700;margin:6px 0;"><div>${formulaText}</div><div>ថ្ងៃបញ្ចប់ការគណនាពិន្ទុ ៖ ${isoToDdMmYyyy(cfg.scoringEndDate)}</div></div>`,
      `<div style="font-size:9pt;margin-bottom:6px;">សញ្ញាសកម្មភាពក្នុងថ្នាក់៖ <strong>✓</strong> = ល្អ · <strong>○</strong> = មធ្យម/ល្អពាក់កណ្តាល · <strong>✗</strong> = ខ្សោយ | សិស្សសរុប ${rows.length} នាក់ (ស្រី ${femaleCount} នាក់)</div>`,
      `<table class="a4-table a4-singleline-table" border="1" cellspacing="0" cellpadding="3">`,
      `  <thead>`,
      `    <tr>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ល.រ</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ឈ្មោះ</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ភេទ</th>`,
      ...(hasPerfCols
        ? [
            `      <th colspan="${cfg.sessionCount}" style="text-align:center;white-space:nowrap;">សកម្មភាពក្នុងថ្នាក់រៀន</th>`,
          ]
        : []),
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">${examOnlyPage ? 'សកម្មភាព (ចំនួនដង)' : `សកម្មភាព (${cfg.performanceMax})`}</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">${examOnlyPage ? 'វត្តមាន (ចំនួនដង)' : `វត្តមាន (${cfg.attendanceMax})`}</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">${examOnlyPage ? 'កិច្ចការផ្ទះ (ចំនួនដង)' : `កិច្ចការផ្ទះ (${cfg.homeworkMax})`}</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ប្រឡង (${cfg.examMax})</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ពិន្ទុសរុប (${maxTotal})</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">ចំ.ថ្នាក់</th>`,
      `      <th rowspan="${hRowSpan}" style="text-align:center;white-space:nowrap;">និទ្ទេស</th>`,
      `    </tr>`,
      ...(hasPerfCols
        ? [
            `    <tr>`,
            ...sessionHeaders.map(
              (h) => `      <th style="text-align:center;font-size:8.5pt;white-space:nowrap;">${h}</th>`
            ),
            `    </tr>`,
          ]
        : []),
      `  </thead>`,
      `  <tbody>`,
    ];

    rows.forEach((r, idx) => {
      const markCells = sessionIndices
        .map((s) => {
          const m = r.performanceMarks[s];
          const sym = m === 'good' ? '✓' : m === 'half' ? '○' : m === 'bad' ? '✗' : '';
          return `      <td style="text-align:center;font-weight:700;white-space:nowrap;">${sym}</td>`;
        })
        .join('\n');

      const perfCellText = examOnlyPage
        ? `${formatNumeral(r.performanceGoodCount, state.useKhmerNumerals)}/${formatNumeral(r.activeSessionsCount, state.useKhmerNumerals)} ដង`
        : formatNumeral(r.performanceScore, state.useKhmerNumerals);
      const attCellText = examOnlyPage
        ? `${formatNumeral(r.attendancePresentCount + r.attendanceLateCount, state.useKhmerNumerals)}/${formatNumeral(r.attendanceRecordedCount || r.activeSessionsCount, state.useKhmerNumerals)} ដង`
        : formatNumeral(r.attendanceScore, state.useKhmerNumerals);
      const hwCellText = examOnlyPage
        ? `${formatNumeral(r.homeworkSubmittedCount, state.useKhmerNumerals)}/${formatNumeral(r.homeworkTotalCount, state.useKhmerNumerals)} ដង`
        : formatNumeral(r.homeworkScore, state.useKhmerNumerals);

      lines.push(
        `    <tr>`,
        `      <td style="text-align:center;white-space:nowrap;">${formatNumeral(idx + 1, state.useKhmerNumerals)}</td>`,
        `      <td style="white-space:nowrap;">${r.name}</td>`,
        `      <td style="text-align:center;white-space:nowrap;">${r.gender === 'F' ? 'ស' : 'ប'}</td>`,
        ...(markCells ? [markCells] : []),
        `      <td style="text-align:center;white-space:nowrap;">${perfCellText}</td>`,
        `      <td style="text-align:center;white-space:nowrap;">${attCellText}</td>`,
        `      <td style="text-align:center;white-space:nowrap;">${hwCellText}</td>`,
        `      <td style="text-align:center;white-space:nowrap;">${r.examScore === null ? '-' : formatNumeral(r.examScore, state.useKhmerNumerals)}</td>`,
        `      <td style="text-align:center;font-weight:700;white-space:nowrap;">${r.totalScore === null ? '-' : formatNumeral(r.totalScore, state.useKhmerNumerals)}</td>`,
        `      <td style="text-align:center;font-weight:700;white-space:nowrap;">${r.rank !== null ? formatNumeral(r.rank, state.useKhmerNumerals) : '-'}</td>`,
        `      <td style="text-align:center;font-weight:700;white-space:nowrap;">${r.grade}</td>`,
        `    </tr>`
      );
    });

    lines.push(
      `  </tbody>`,
      `</table>`,
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `monthly_breakdown_${cls.id}_${activeMonth.id}`
      )
    );

    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export interface SemesterScoreSheetColumn {
  id: string;
  labelKh: string;
}

export function getSemesterScoreSheetColumns(
  state: AppDatabaseState,
  semester: 1 | 2
): SemesterScoreSheetColumn[] {
  if (semester === 1) {
    const sem1Defaults: SemesterScoreSheetColumn[] = [
      { id: 'dec', labelKh: 'ធ្នូ' },
      { id: 'jan', labelKh: 'មករា' },
      { id: 'feb', labelKh: 'កុម្ភៈ' },
      { id: 'mar', labelKh: 'មីនា' },
      { id: 'sem1', labelKh: 'ឆមាសទី១' },
    ];
    return sem1Defaults.map((def) => {
      const matched = state.months.find((m) => m.id === def.id);
      const cleanName = matched
        ? matched.nameKh.replace(/^ខែ\s*/g, '').trim()
        : def.labelKh;
      return { id: def.id, labelKh: cleanName || def.labelKh };
    });
  }

  const sem2Defaults: SemesterScoreSheetColumn[] = [
    { id: 'may', labelKh: 'ឧសភា' },
    { id: 'jun', labelKh: 'មិថុនា' },
    { id: 'jul', labelKh: 'កក្កដា' },
    { id: 'aug', labelKh: 'សីហា' },
    { id: 'sem2', labelKh: 'ឆមាសទី២' },
  ];
  const enabledSem2 = state.months.filter((m) => m.enabled && m.semester === 2);
  if (enabledSem2.length > 0) {
    return enabledSem2.map((m) => ({
      id: m.id,
      labelKh: m.nameKh.replace(/^ខែ\s*/g, '').trim(),
    }));
  }
  return sem2Defaults;
}

function escapeHtmlText(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateSemesterScoreSheetMarkdown(
  state: AppDatabaseState,
  selectedClassId: string,
  semester: 1 | 2,
  onlySelectedClass = false
): string {
  const columns = getSemesterScoreSheetColumns(state, semester);
  const semKey = semester === 1 ? 'sem1' : 'sem2';
  const titleKh =
    semester === 1
      ? 'បញ្ជីស្រង់ពិន្ទុសិស្សឆមាសទី១'
      : 'បញ្ជីស្រង់ពិន្ទុសិស្សឆមាសទី២';
  const currentTerm =
    state.academicTerms?.find((t) => t.id === state.currentTermId)?.nameKh ||
    state.schoolInfo.academicYear ||
    '២០២៦ ~ ២០២៧';

  const targetClasses =
    onlySelectedClass && selectedClassId && selectedClassId !== 'ALL'
      ? state.classes.filter((c) => c.id === selectedClassId)
      : state.classes;

  const classesToRender = targetClasses.length > 0 ? targetClasses : state.classes;

  const classPages = classesToRender.map((cls) => {
    const classStudents = sortStudentsByKhmerName(
      state.students.filter((s) => s.classId === cls.id)
    );
    const femaleCount = classStudents.filter((s) => s.gender === 'F').length;
    const manualClassData = state.manualSemesterScoreSheets?.[cls.id]?.[semKey] || {};

    const periodHeadersRow1 = columns
      .map(
        (col) =>
          `      <th colspan="2" style="text-align:center;vertical-align:middle;">${escapeHtmlText(
            col.labelKh
          )}</th>`
      )
      .join('\n');

    const periodHeadersRow2 = columns
      .map(
        () =>
          `      <th class="sem-sub-col" style="text-align:center;vertical-align:middle;">ពិន្ទុ</th>\n      <th class="sem-sub-col" style="text-align:center;vertical-align:middle;">និទ្ទេស</th>`
      )
      .join('\n');

    const lines: string[] = [
      getOfficialHeaderMarkdown(state),
      ``,
      `# ${titleKh}`,
      `## ថ្នាក់ទី ${cls.name} · ឆ្នាំសិក្សា ${formatNumeral(currentTerm, state.useKhmerNumerals)}`,
      ``,
      `- **មុខវិជ្ជា ៖** **${state.schoolInfo.subjectNameKh}** · **គ្រូមុខវិជ្ជា ៖** **${state.schoolInfo.teacherName}** · **សិស្សសរុប ៖** **${formatNumeral(classStudents.length, state.useKhmerNumerals)} នាក់** (ស្រី **${formatNumeral(femaleCount, state.useKhmerNumerals)} នាក់**)`,
      ``,
      `<table class="a4-table a4-semester-score-table" border="1" cellspacing="0" cellpadding="4">`,
      `  <thead>`,
      `    <tr>`,
      `      <th rowspan="2" class="sem-no-col" style="text-align:center;vertical-align:middle;">ល.រ</th>`,
      `      <th rowspan="2" class="sem-name-col" style="text-align:center;vertical-align:middle;">គោត្តនាម និងនាម</th>`,
      `      <th rowspan="2" class="sem-gender-col" style="text-align:center;vertical-align:middle;">ភេទ</th>`,
      periodHeadersRow1,
      `    </tr>`,
      `    <tr>`,
      periodHeadersRow2,
      `    </tr>`,
      `  </thead>`,
      `  <tbody>`,
    ];

    classStudents.forEach((stu, idx) => {
      const stuManual = manualClassData[stu.id] || {};
      const cellPairs = columns
        .map((col) => {
          const entry = stuManual[col.id];
          const scoreTxt = entry?.score ? escapeHtmlText(entry.score.trim()) : '';
          const gradeTxt = entry?.grade ? escapeHtmlText(entry.grade.trim()) : '';
          return `      <td class="sem-cell">${scoreTxt}</td>\n      <td class="sem-cell">${gradeTxt}</td>`;
        })
        .join('\n');

      lines.push(
        `    <tr>`,
        `      <td class="sem-no-col" style="text-align:center;vertical-align:middle;">${formatNumeral(
          idx + 1,
          state.useKhmerNumerals
        )}</td>`,
        `      <td class="sem-name-col" style="text-align:left;vertical-align:middle;">${escapeHtmlText(
          stu.name
        )}</td>`,
        `      <td class="sem-gender-col" style="text-align:center;vertical-align:middle;">${
          stu.gender === 'F' ? 'ស' : 'ប'
        }</td>`,
        cellPairs,
        `    </tr>`
      );
    });

    lines.push(
      `  </tbody>`,
      `</table>`,
      getSignatureBlockMarkdown(
        state,
        true,
        undefined,
        undefined,
        `semester${semester}_scores_${cls.id}`
      )
    );

    return lines.join('\n');
  });

  return classPages.join('\n\n===A4_PAGE_BREAK===\n\n');
}

export function generateFullTeachingDocumentMarkdown(
  state: AppDatabaseState,
  section: MarkdownDocSection,
  selectedClassId: string,
  selectedMonthId: string,
  onlySelectedClass = false
): string {
  switch (section) {
    case 'roster_schedule':
      return generateRosterAndScheduleMarkdown(state, selectedClassId);
    case 'scores':
      return generateScoresMarkdown(state, selectedClassId, selectedMonthId);
    case 'semester1_scores':
      return generateSemesterScoreSheetMarkdown(
        state,
        selectedClassId,
        1,
        onlySelectedClass
      );
    case 'semester2_scores':
      return generateSemesterScoreSheetMarkdown(
        state,
        selectedClassId,
        2,
        onlySelectedClass
      );
    case 'monthly_breakdown':
      return generateMonthlyBreakdownAndPerformanceMarkdown(
        state,
        selectedClassId,
        selectedMonthId
      );
    case 'student_stats':
      return generateStudentStatsMarkdown(state, selectedClassId, selectedMonthId);
    case 'teacher_checklist':
      return generateTeacherChecklistMarkdown(state, selectedClassId, selectedMonthId);
    case 'annual_classroom_plan':
      return generateAnnualClassroomPlanMarkdown(state, selectedClassId);
    case 'attendance':
      return generateAttendanceMarkdown(state, selectedClassId, selectedMonthId);
    case 'homework_lesson':
      return generateHomeworkAndLessonMarkdown(state, selectedClassId);
    case 'curriculum':
      return generateCurriculumMarkdown(state);
    case 'weekly_log':
      return generateWeeklyLogMarkdown(state);
    case 'lesson_plan':
      return generateLessonPlanMarkdown(state);
    case 'performance_reflection':
      return generatePerformanceAndReflectionMarkdown(state);
    case 'model_school_duty':
      return generateModelSchoolDutyMarkdown(state, selectedClassId, selectedMonthId);
    case 'all':
    default:
      return [
        generateRosterAndScheduleMarkdown(state, selectedClassId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateMonthlyBreakdownAndPerformanceMarkdown(state, selectedClassId, selectedMonthId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateScoresMarkdown(state, selectedClassId, selectedMonthId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateSemesterScoreSheetMarkdown(state, selectedClassId, 1, false),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateSemesterScoreSheetMarkdown(state, selectedClassId, 2, false),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateStudentStatsMarkdown(state, selectedClassId, selectedMonthId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateTeacherChecklistMarkdown(state, selectedClassId, selectedMonthId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateAnnualClassroomPlanMarkdown(state, selectedClassId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateAttendanceMarkdown(state, selectedClassId, selectedMonthId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateHomeworkAndLessonMarkdown(state, selectedClassId),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateCurriculumMarkdown(state),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateWeeklyLogMarkdown(state),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateLessonPlanMarkdown(state),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generatePerformanceAndReflectionMarkdown(state),
        `\n\n===A4_PAGE_BREAK===\n\n`,
        generateModelSchoolDutyMarkdown(state, selectedClassId, selectedMonthId),
      ].join('');
  }
}
