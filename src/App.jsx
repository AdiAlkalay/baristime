import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Plus, Trash2, Users, CalendarDays, CalendarPlus, FileBarChart, X, LogIn, LogOut, Pencil, Check, ShieldCheck, UserCircle, ArrowRight, Search, ArrowUpDown, Download, ChevronDown, ChevronUp, FileText, Upload, AlertTriangle, Hourglass, Bell, BellOff, BellRing, Globe, Coffee, GlassWater, Wine, Footprints, MapPin, Star, MessageSquare, Wrench, Clock } from "lucide-react";
import { subscribeToData, saveData, addEmployeeToSharedData, updateEmployeeName, subscribeToRates, setEmployeeRate, fetchEmployeeRate, subscribeToPayrollInfo, subscribeToEmployeeNotes, setEmployeeNote, uploadForm101File, deleteUserAccount, ensureAuthed } from "./firebase";
import { ensureAdminSeed, loginUser, registerUser, changePassword, completeProfile, updateUserProfile, fetchMyPayrollInfo, saveForm101, setFreelancerStatus, fetchUser, fetchUserPublic, scrubLegacyBankFields, SESSION_KEY } from "./auth";
import { LanguageProvider, useLang } from "./i18n";
import drbarLogo from "./assets/drbar.png";
import chaplinLogo from "./assets/chaplin.png";
// logo.png now lives in /public (needed as a stable root-level path for the
// favicon + PWA manifest icons too), so it's referenced by URL, not imported.
const logoImg = "/logo.png";

const COLORS = {
  ink: "#3A2A1C",
  paper: "#F7EFDD",
  paperDeep: "#EDDFC0",
  brass: "#8e7d34",
  brassDark: "#9C6A42",
  green: "#4F6F52",
  rust: "#A8492E",
  text: "#3A2A1C",
  muted: "#9C8867",
  border: "#D8BF96",
  // A distinct, more muted amber for "please read this" banners/badges -
  // kept separate from `brass` so vivid orange stays reserved for primary
  // action buttons only, and the eye can tell CTA from notice at a glance.
  warnBg: "#F1E3C4",
  warnBorder: "#BF9A5C",
};

const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Alef:wght@400;700&family=Heebo:wght@400;700;800&family=Forum&family=JetBrains+Mono:wght@500;700&display=swap');";
// Licensed Futura font file (place it at public/fonts/Futura-Thin.ttf - see the
// chat for exact instructions). Heebo is the fallback for browsers/builds
// where that file isn't present yet, so the app never breaks if it's missing.
const CUSTOM_FONT_FACE = `
  @font-face {
    font-family: 'Futura Thin Hebrew';
    src: url('/fonts/Futura-Thin.ttf') format('truetype');
    font-weight: 100 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: 'Forum Local';
    src: url('/fonts/Forum-Regular.ttf') format('truetype');
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
`;
const BODY_FONT = "'Alef','Segoe UI',sans-serif";
const TITLE_FONT = "'Futura Thin Hebrew','Heebo','Alef','Segoe UI',sans-serif";
// Forum - used specifically for the "BarisTime" brand wordmark itself
// (Latin-only font, never applied to Hebrew text). Prefers the licensed
// local file (place it at public/fonts/Forum-Regular.ttf - see chat), with
// Google's hosted Forum as a fallback if that file isn't present yet.
const BRAND_FONT = "'Forum Local','Forum', serif";
// Forum only ships a single (regular) weight - there is no true "Forum
// Bold" face - so fontWeight 700 here triggers the browser's synthetic/
// faux-bold rendering. Still looks correctly bold, just not from a real
// bold font file.

// Text sitting directly on the login/register background photo (no white
// card behind it anymore) needs to be light with a shadow to stay legible
// against a photo of varying brightness.
const ON_PHOTO_TEXT = "#fff";
const ON_PHOTO_MUTED = "#E7DFC9";
const ON_PHOTO_SHADOW = "0 1px 6px rgba(0,0,0,0.65)";

// Shared by every top-level screen (AuthShell + MainApp) so hover/focus/shadow
// treatment stays identical everywhere instead of drifting between two
// separately-hand-maintained <style> blocks.
const BASE_CSS = `
  ${FONT_IMPORT}
  ${CUSTOM_FONT_FACE}
  * { box-sizing: border-box; }
  .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
  .title-font { font-family: ${TITLE_FONT}; letter-spacing: 0.3px; }
  input, select, textarea { font-family: inherit; }
  input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: ${COLORS.brass} !important;
    box-shadow: 0 0 0 3px ${COLORS.brass}2E;
  }
  ::selection { background: ${COLORS.brass}55; }

  .biz-btn { transition: transform 120ms ease, box-shadow 120ms ease, background-color 120ms ease, border-color 120ms ease; }
  .biz-btn:hover { transform: translateY(-1px); }
  .biz-btn:active { transform: translateY(0); }
  .biz-btn-primary:hover { background: #4a3524; }
  .biz-btn-brass:hover { background: #786a2c; box-shadow: 0 3px 10px rgba(142,125,52,0.35); }
  .biz-btn-green:hover { background: #45604a; }
  .biz-btn-danger:hover { background: rgba(168,73,46,0.08); }
  .biz-btn-ghost:hover { background: ${COLORS.paperDeep}; border-color: ${COLORS.brassDark}; }

  .hoverable { transition: box-shadow 150ms ease, transform 150ms ease; }
  .hoverable:hover { box-shadow: 0 4px 12px rgba(58,42,28,0.14); transform: translateY(-1px); }

  @keyframes skeleton-pulse { 0%,100% { opacity: 0.55; } 50% { opacity: 1; } }
  .skeleton { background: ${COLORS.paperDeep}; border-radius: 8px; animation: skeleton-pulse 1.4s ease-in-out infinite; }
`;

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

// Worker-type definitions for the per-event crew requirements editor. Icons
// are purely decorative visual shorthand (not semantically tied to gender -
// "barman"/"barwoman" are just the role names the bar business uses).
const CREW_TYPE_DEFS = {
  barista: { icon: Coffee, labelKey: "crewTypeBarista" },
  barman: { icon: GlassWater, labelKey: "crewTypeBarman" },
  barwoman: { icon: Wine, labelKey: "crewTypeBarwoman" },
  runner: { icon: Footprints, labelKey: "crewTypeRunner" },
  setup: { icon: Wrench, labelKey: "crewTypeSetup" },
  custom: { icon: Users, labelKey: "crewTypeCustom" },
};
const CREW_TYPE_ORDER = ["barista", "barman", "barwoman", "runner", "setup"];

// Formality 1 = polished/representative look; Formality 2 = no particular
// look required. Admin-only field (never shown to regular workers). Now a
// single event-wide choice (along with dress code) rather than per-role.
const FORMALITY_DEFS = {
  "1": { icon: Star, labelKey: "formality1" },
  "2": { icon: Users, labelKey: "formality2" },
};

// The 4 predefined roles always exist and can't be removed - only their
// counts change. Custom roles are a separate, freely add/removable list.
// Dress code + formality are event-wide (one choice covers the whole crew),
// chosen after the per-role counts.
function newEventCrew() {
  return {
    counts: { barista: 0, barman: 0, barwoman: 0, runner: 0, setup: 0 },
    requirements: { barista: "", barman: "", barwoman: "", runner: "", setup: "" },
    customRoles: [],
    dressCode: "",
    formality: "1",
  };
}

// A totally optional, separate work session attached to an event - e.g. the
// day-before setup/build day, with its own date/time and (optionally) its
// own flat global rate. Unlike the event's own crew, it has no per-role
// breakdown or headcount cap - a worker either joins it as a construction
// worker or doesn't. `event.construction` is null when unused.
function newEventConstruction() {
  return { date: "", time: "", endTime: "", globalRate: null, description: "" };
}

// Computes, for one event, the list of crew roles that were actually
// requested (count > 0) - both fixed types and named custom roles - along
// with how many APPROVED workers have joined as each so far. Pending
// (not-yet-approved) requests don't count against the cap - only approved
// ones do ("5 requested to join and were accepted"). A role is "full" once
// approved >= needed, at which point it's excluded from the join dropdown
// and shown struck-through/red in the crew summary.
function getEventRoleAvailability(event) {
  const crew = event?.crew;
  if (!crew) return [];
  // Only EVENT-context approved records count against the event's own crew
  // caps - a separate construction phase (see newEventConstruction()) is a
  // distinct work session with its own join flow and no role/capacity
  // concept, so its workers must never count against the event's roles.
  const approvedRecords = (event.records || []).filter((r) => r.status !== "pending" && (r.context || "event") === "event");
  const approvedCountFor = (roleKey) => approvedRecords.filter((r) => r.role === roleKey).length;
  const roles = [];
  CREW_TYPE_ORDER.forEach((k) => {
    const needed = Number(crew.counts?.[k]) || 0;
    if (needed > 0) {
      const approved = approvedCountFor(k);
      roles.push({ key: k, isCustom: false, labelKey: CREW_TYPE_DEFS[k].labelKey, icon: CREW_TYPE_DEFS[k].icon, needed, approved, full: approved >= needed, requirement: (crew.requirements?.[k] || "").trim() });
    }
  });
  (crew.customRoles || []).forEach((r) => {
    const needed = Number(r.count) || 0;
    const label = (r.label || "").trim();
    if (needed > 0 && label) {
      const approved = approvedCountFor(r.id);
      roles.push({ key: r.id, isCustom: true, label, icon: CREW_TYPE_DEFS.custom.icon, needed, approved, full: approved >= needed, requirement: (r.requirement || "").trim() });
    }
  });
  return roles;
}

// Groups an event's APPROVED records by their assigned worker-type role, in
// the same order as the crew editor (fixed types, then custom roles), with
// any records that have no role (or a role no longer defined on the event's
// crew - e.g. added directly by an admin, or a custom role since removed)
// collected into a trailing "other" group. Used so the admin's worker list
// reads as short grouped sections instead of one long flat list.
function groupApprovedRecordsByRole(event) {
  const allApproved = (event.records || []).filter((r) => r.status !== "pending");
  const constructionRecords = allApproved.filter((r) => r.context === "construction");
  const records = allApproved.filter((r) => (r.context || "event") === "event");
  const byRole = {};
  records.forEach((rec) => {
    const key = rec.role || "__other__";
    if (!byRole[key]) byRole[key] = [];
    byRole[key].push(rec);
  });

  const groups = [];
  // Construction workers are shown as their own leading group (the
  // construction phase typically happens before the event itself), kept
  // entirely separate from the event's own role groups below.
  if (constructionRecords.length) {
    groups.push({ key: "__construction__", labelKey: "constructionWorkersGroup", label: null, icon: CREW_TYPE_DEFS.setup.icon, records: constructionRecords });
  }
  CREW_TYPE_ORDER.forEach((k) => {
    if (byRole[k]?.length) {
      groups.push({ key: k, labelKey: CREW_TYPE_DEFS[k].labelKey, label: null, icon: CREW_TYPE_DEFS[k].icon, records: byRole[k] });
      delete byRole[k];
    }
  });
  (event.crew?.customRoles || []).forEach((r) => {
    if (byRole[r.id]?.length) {
      groups.push({ key: r.id, labelKey: null, label: r.label, icon: CREW_TYPE_DEFS.custom.icon, records: byRole[r.id] });
      delete byRole[r.id];
    }
  });
  const leftover = Object.keys(byRole).flatMap((k) => byRole[k]);
  if (leftover.length) {
    groups.push({ key: "__other__", labelKey: "otherWorkersGroup", label: null, icon: Users, records: leftover });
  }
  return groups;
}

function fmtDate(d, locale = "he-IL") {
  return new Date(d).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeStr() {
  const d = new Date();
  return d.toTimeString().slice(0, 5);
}

function hoursBetween(inTime, outTime) {
  if (!inTime || !outTime) return 0;
  const [ih, im] = inTime.split(":").map(Number);
  const [oh, om] = outTime.split(":").map(Number);
  let mins = (oh * 60 + om) - (ih * 60 + im);
  if (mins < 0) mins += 24 * 60; // overnight shift
  return mins / 60;
}

function recordHours(rec) {
  if (rec.manualHours != null && rec.manualHours !== "") return Number(rec.manualHours);
  return hoursBetween(rec.checkIn, rec.checkOut);
}

// Pay for one record. The worker's hourly rate (rec.hourlyRate) is always
// present - snapshotted onto the record when created, or overridden by an
// admin for that one event - and is NEVER re-derived from the employee's
// live/current default rate. This is what keeps a later default-rate change
// from retroactively changing pay on events someone already worked.
//
// Two payment shapes, per the actual business logic:
// - "hourly" (no global amount): hours come from the clock (or manual entry),
//   and pay = hours × rate.
// - "global" (a fixed amount was assigned for that event): pay = that fixed
//   amount, and "hours" is BACK-CALCULATED as amount ÷ rate - not taken from
//   the clock. This derived hours figure is what the monthly summary and all
//   exports show for that record, since a flat event fee is being expressed
//   in terms of the worker's hourly rate for reporting purposes.
//
// `fallbackRate` (the employee's current default) is only used for records
// that predate this snapshotting and never got a hourlyRate saved.
function recordPay(rec, fallbackRate) {
  const rate = rec.hourlyRate != null ? Number(rec.hourlyRate) : (fallbackRate || 0);
  if (rec.payMode === "global") {
    const amount = rec.globalAmount ? Number(rec.globalAmount) : 0;
    const hours = rate > 0 && amount > 0 ? amount / rate : 0;
    return { hours, pay: amount, effRate: rate || null };
  }
  const hours = recordHours(rec);
  return { hours, pay: rate * hours, effRate: rate || null };
}

function monthKey(dateStr) {
  return dateStr ? dateStr.slice(0, 7) : "";
}

function monthLabel(key, locale = "he-IL") {
  if (!key) return "";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
}

// Groups an already-sorted list of events into [monthKey, events[]] pairs,
// preserving the incoming order (so a descending-sorted list stays
// descending, month by month, latest month first).
function groupByMonth(list) {
  const order = [];
  const groups = {};
  for (const ev of list) {
    const k = monthKey(ev.date);
    if (!groups[k]) {
      groups[k] = [];
      order.push(k);
    }
    groups[k].push(ev);
  }
  return order.map((k) => [k, groups[k]]);
}

// Shared by SummaryTab and the Workers-tab export: totals per employee for one month.
// Pending (not-yet-approved) join requests are excluded entirely - they
// haven't actually worked the event yet, and shouldn't inflate day counts
// or show up as a phantom zero-hour row in anyone's summary.
function computeMonthSummary(events, selMonth, rates) {
  const map = {};
  for (const ev of events) {
    for (const rec of ev.records) {
      if (rec.status === "pending") continue;
      // A construction-phase record is attributed to the CONSTRUCTION's own
      // date (which can fall in a different month than the event itself -
      // e.g. building the day before), not the event's date.
      const effDate = (rec.context === "construction" && ev.construction?.date) ? ev.construction.date : ev.date;
      if (monthKey(effDate) !== selMonth) continue;
      const { hours, pay, effRate } = recordPay(rec, rates?.[rec.employeeId]);
      if (!map[rec.employeeId]) map[rec.employeeId] = { hours: 0, pay: 0, byEvent: [], days: new Set() };
      const entry = map[rec.employeeId];
      entry.hours += hours;
      entry.pay += pay;
      entry.byEvent.push({ eventName: ev.name, date: effDate, hours, pay, effRate });
      entry.days.add(effDate);
    }
  }
  Object.values(map).forEach((v) => { v.dayCount = v.days.size; });
  return map;
}

// Deterministic numeric "card/tag" id derived from the employee's internal
// id. Michpal's attendance-file spec requires every row's card-identifier
// field to be numeric (see "הגדרת מבנה קובץ נתוני נוכחות", section 3) - but
// our employee ids are random alphanumeric strings, not numbers. This hashes
// the id down to a stable 6-digit number so the same worker always gets the
// same card number across exports, with zero extra setup required.
function michpalCardId(employeeId) {
  let hash = 0;
  for (let i = 0; i < employeeId.length; i++) {
    hash = (hash * 31 + employeeId.charCodeAt(i)) % 999999;
  }
  return String(hash).padStart(6, "0");
}

// "yyyy-mm-dd" -> "dd/mm/yyyy", the date format the Michpal spec requires.
function fmtDateForMichpal(dateStr) {
  const [y, m, d] = (dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

// Builds one Michpal-format attendance row per actual clock punch
// (check-in / check-out) for one worker within one month - card id, date
// (dd/mm/yyyy), time (hh:mm:ss), and the standard action code (0 = כניסה,
// 1 = יציאה), sorted by date then time then action code, exactly as section
// 3+5 of the spec describe for a CSV-style file. Manually-entered
// total-hours records have no real clock timestamps to report and are
// skipped - there's no way to reconstruct genuine in/out punches for those.
function buildMichpalAttendanceRows(events, employeeId, selMonth) {
  const cardId = michpalCardId(employeeId);
  const rows = [];
  events
    .filter((ev) => monthKey(ev.date) === selMonth)
    .forEach((ev) => {
      const rec = ev.records.find((r) => r.employeeId === employeeId && r.status !== "pending");
      if (!rec) return;
      const date = fmtDateForMichpal(ev.date);
      if (rec.checkIn) rows.push([cardId, date, `${rec.checkIn}:00`, "0"]);
      if (rec.checkOut) rows.push([cardId, date, `${rec.checkOut}:00`, "1"]);
    });
  rows.sort((a, b) => {
    const sortKey = (row) => {
      const [d, m, y] = row[1].split("/");
      return `${y}${m}${d}${row[2]}${row[3]}`;
    };
    return sortKey(a).localeCompare(sortKey(b));
  });
  return rows;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvEscape(v) {
  const s = v == null ? "" : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

// Builds a title row + header row + data rows, matching the office's
// existing payroll-sheet template (title merged across the top, then a
// single header row, then one row per person). Used for CSV export only -
// XLSX export uses the styled ExcelJS builder below instead.
function buildTitledAOA(title, headers, rows) {
  return [
    [title, ...Array(headers.length - 1).fill("")],
    headers,
    ...rows,
  ];
}

function exportAoaAsCSV(aoa, filename) {
  const lines = aoa.map((row) => row.map(csvEscape).join(","));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, filename);
}

// Colors lifted directly from the office's existing payroll-template file:
// light green title band, paler green header band, thin borders throughout,
// Arial 11, right-to-left sheet.
const XLSX_TITLE_FILL = "FFB3E5A1";
const XLSX_HEADER_FILL = "FFD9F2D0";
const XLSX_THIN = { style: "thin" };
const XLSX_BORDER = { top: XLSX_THIN, bottom: XLSX_THIN, left: XLSX_THIN, right: XLSX_THIN };

function styleXlsxCell(cell, { fill, bold } = {}) {
  cell.font = { name: "Arial", size: 11, bold: !!bold };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  cell.border = XLSX_BORDER;
  if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
}

// columns: [{ label, subLabel?, width? }, ...] - a column with a subLabel
// gets a real two-row header (like סוג שכר/חודשי/יומי/שעתי in the original);
// every other column's single label just spans both header rows.
function addPayrollSheet(workbook, sheetName, titleText, columns, dataRows) {
  const ws = workbook.addWorksheet(String(sheetName).slice(0, 31), { views: [{ rightToLeft: true }] });
  const numCols = columns.length;

  ws.mergeCells(1, 1, 1, numCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = titleText;
  styleXlsxCell(titleCell, { fill: XLSX_TITLE_FILL, bold: true });

  columns.forEach((col, i) => {
    const c = i + 1;
    if (col.subLabel != null) {
      const main = ws.getCell(2, c);
      main.value = col.label;
      styleXlsxCell(main, { fill: XLSX_HEADER_FILL });
      const sub = ws.getCell(3, c);
      sub.value = col.subLabel;
      styleXlsxCell(sub, { fill: XLSX_HEADER_FILL });
    } else {
      ws.mergeCells(2, c, 3, c);
      const main = ws.getCell(2, c);
      main.value = col.label;
      styleXlsxCell(main, { fill: XLSX_HEADER_FILL });
    }
  });

  dataRows.forEach((row, r) => {
    row.forEach((val, c) => {
      const cell = ws.getCell(4 + r, c + 1);
      cell.value = val;
      styleXlsxCell(cell);
    });
  });

  ws.columns = columns.map((col) => ({ width: col.width || 12 }));
  return ws;
}

async function downloadWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/octet-stream" });
  downloadBlob(blob, filename);
}

async function withExcelJS(fn) {
  try {
    const ExcelJS = await import("exceljs");
    const Ctor = ExcelJS.Workbook ? ExcelJS : ExcelJS.default;
    await fn(Ctor);
  } catch (e) {
    console.error(e);
    alert('ייצוא ל-Excel דורש חבילת "exceljs" (npm install exceljs). אפשר בינתיים לייצא כ-CSV.');
  }
}

// Full column spec for the payroll summary sheets (monthly and yearly).
const SUMMARY_COLUMNS = [
  { label: "", width: 6 },
  { label: "שם העובד/ת", width: 20 },
  { label: "סוג שכר", subLabel: "חודשי/יומי/שעתי", width: 14 },
  { label: "סוג תשלום", subLabel: "ברוטו /נטו", width: 12 },
  { label: "שכר לשעה", width: 10 },
  { label: "שעות עבודה", width: 10 },
  { label: "ימי עבודה", width: 10 },
  { label: "בונוס", width: 8 },
  { label: "חופש", width: 8 },
  { label: "מחלה", width: 8 },
  { label: "סכום", width: 10 },
  { label: "בנק", width: 8 },
  { label: "סניף", width: 8 },
  { label: "מספר חשבון", width: 14 },
  { label: "הערות", width: 20 },
];

// Same summary row shape as computeMonthSummary's employee entries -> a
// worksheet-ready array-of-arrays, used by both the monthly and yearly export.
// שכר לשעה shows the employee's actual CONFIGURED default rate (from the
// Workers tab), not an average of pay÷hours - those can differ whenever any
// of the month's events were paid via the "global" (fixed-amount) mode, or
// a per-event rate override was used, which would otherwise silently distort
// the number shown here away from what's actually set for the worker.
function buildSummaryRows(employeeList, perEmployee, payrollByEmployeeId, rates) {
  const list = employeeList
    .filter((emp) => perEmployee[emp.id])
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
  return list.map((emp, i) => {
    const d = perEmployee[emp.id];
    const payroll = payrollByEmployeeId?.[emp.id] || {};
    const configuredRate = rates?.[emp.id];
    return [
      i + 1,
      emp.name,
      "שעתי",
      "",
      configuredRate ? Number(configuredRate).toFixed(2) : "",
      d.hours.toFixed(2),
      d.dayCount,
      "",
      "",
      "",
      d.pay ? Math.round(d.pay) : "",
      payroll.bankNumber || "",
      payroll.branchNumber || "",
      payroll.accountNumber || "",
      "",
    ];
  });
}

export default function App() {
  const [session, setSession] = useState(null); // { username, fullName, role, mustChangePassword, employeeId }
  const [checking, setChecking] = useState(true);
  const [screen, setScreen] = useState("login"); // login | register

  useEffect(() => {
    (async () => {
      try {
        await ensureAuthed();
        await ensureAdminSeed();
        const savedUsername = window.localStorage.getItem(SESSION_KEY);
        if (savedUsername) {
          const u = await fetchUser(savedUsername);
          if (u) {
            setSession(u);
            // Opportunistic one-time cleanup for accounts created before bank
            // details/phone moved to their own restricted collection.
            scrubLegacyBankFields(savedUsername).catch(() => {});
          }
        }
      } catch (e) {
        // ignore, just show login
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  const handleLoggedIn = (user) => {
    window.localStorage.setItem(SESSION_KEY, user.username);
    setSession(user);
    scrubLegacyBankFields(user.username).catch(() => {});
  };

  // Used by the personal page after a successful profile edit, to keep the
  // header + rest of the app showing the up-to-date name.
  const handleUpdateSession = (patch) => {
    setSession((s) => ({ ...s, ...patch }));
  };

  const handleLogout = () => {
    window.localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setScreen("login");
  };

  if (checking) {
    return (
      <div dir="rtl" style={{ minHeight: "100vh", width: "100%", background: COLORS.paper, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: BODY_FONT }}>
        <style>{BASE_CSS}</style>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <div className="skeleton" style={{ width: 72, height: 72, borderRadius: "50%" }} />
          <div className="skeleton" style={{ width: 140, height: 14, borderRadius: 6 }} />
        </div>
      </div>
    );
  }

  let body;
  if (!session) {
    body = screen === "login" ? (
      <LoginScreen onLoggedIn={handleLoggedIn} onGoRegister={() => setScreen("register")} />
    ) : (
      <RegisterScreen onRegistered={handleLoggedIn} onGoLogin={() => setScreen("login")} />
    );
  } else if (session.mustChangePassword) {
    body = (
      <ForceChangePasswordScreen
        session={session}
        onDone={(updated) => setSession(updated)}
        onLogout={handleLogout}
      />
    );
  } else if (session.profileComplete === false) {
    // Strict === false so accounts that predate this field (e.g. the seeded
    // admin, or anyone already fully registered) are never forced through it.
    body = (
      <CompleteProfileScreen
        session={session}
        onDone={(updated) => setSession(updated)}
        onLogout={handleLogout}
      />
    );
  } else {
    body = <MainApp session={session} onLogout={handleLogout} onUpdateSession={handleUpdateSession} />;
  }

  return (
    <LanguageProvider sessionUsername={session?.username} sessionLang={session?.language}>
      {body}
    </LanguageProvider>
  );
}

function LanguageToggle({ style }) {
  const { lang, toggleLang, t } = useLang();
  return (
    <button
      onClick={toggleLang}
      style={{
        background: "none", border: "1px solid rgba(255,255,255,0.45)", borderRadius: 6,
        padding: "5px 10px", cursor: "pointer", color: "#fff", fontSize: 12, fontWeight: 700,
        display: "flex", alignItems: "center", gap: 5,
        ...style,
      }}
    >
      <Globe size={13} />
      {lang === "he" ? t("switchToEnglish") : t("switchToHebrew")}
    </button>
  );
}

function AuthShell({ children }) {
  const { t, dir } = useLang();
  return (
    <div
      dir={dir}
      style={{
        minHeight: "100vh", width: "100%",
        backgroundColor: "#14120f",
        backgroundImage: "linear-gradient(180deg, rgba(20,15,10,0.55) 0%, rgba(20,15,10,0.25) 35%, rgba(20,15,10,0.65) 100%), url('/back.png')",
        backgroundSize: "cover, cover",
        backgroundPosition: "center, center",
        backgroundRepeat: "no-repeat, no-repeat",
        display: "flex", alignItems: "flex-start", justifyContent: "center",
        padding: "56px 20px 48px", fontFamily: BODY_FONT,
        position: "relative",
      }}
    >
      <style>{BASE_CSS}</style>
      <div style={{ position: "fixed", top: 16, insetInlineStart: 16, zIndex: 50 }}>
        <LanguageToggle />
      </div>
      <div style={{ width: "100%", maxWidth: 360 }}>
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div style={{ width: 68, height: 68, borderRadius: 0, border: "2px solid #fff", overflow: "hidden", margin: "0 auto 22px", boxShadow: "0 4px 18px rgba(0,0,0,0.5)" }}>
            <img src={logoImg} alt="BarisTime" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
          <div style={{ fontFamily: BRAND_FONT, fontWeight: 400, fontSize: 30, color: ON_PHOTO_TEXT, textShadow: "0 2px 10px rgba(0,0,0,0.65)", letterSpacing: 1, textTransform: "uppercase" }}>BarisTime</div>
          <div style={{ fontSize: 12.5, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW }}>{t("appTagline")}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

function FieldInput(props) {
  return (
    <input
      {...props}
      style={{ width: "100%", padding: "10px 12px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 10, boxSizing: "border-box", fontSize: 14, ...(props.style || {}) }}
    />
  );
}

function ErrorMsg({ text }) {
  if (!text) return null;
  return <div style={{ color: COLORS.rust, fontSize: 12.5, marginBottom: 10 }}>{text}</div>;
}

function LoginScreen({ onLoggedIn, onGoRegister }) {
  const { t } = useLang();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const user = await loginUser(username, password);
      onLoggedIn(user);
    } catch (e) {
      setError(e.message || "שגיאה בהתחברות");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <ErrorMsg text={error} />
      <FieldInput placeholder={t("username")} value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <FieldInput placeholder={t("password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "50%", margin: "0 auto 10px", justifyContent: "center", display: "flex" }} onClick={submit}>
        {busy ? t("loggingIn") : t("login")}
      </Btn>
      <button
        onClick={onGoRegister}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("newWorkerGoRegister")}
      </button>
    </AuthShell>
  );
}

function RegisterScreen({ onRegistered, onGoLogin }) {
  const { t } = useLang();
  const [inviteCode, setInviteCode] = useState("");
  const [username, setUsername] = useState("");
  const [isFreelancer, setIsFreelancer] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const user = await registerUser(inviteCode, username, isFreelancer);
      // registerUser() already adds the matching employees-list entry itself
      // now, atomically with the rest of registration.
      onRegistered(user);
    } catch (e) {
      setError(e.message || "שגיאה בהרשמה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("register")}</div>
      <div style={{ fontSize: 12.5, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, marginBottom: 14 }}>{t("registerIntro1")} <span className="mono">1234</span>, {t("registerIntro2")}</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder={t("inviteCode")} value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
      <FieldInput placeholder={t("username")} value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW, marginBottom: 14, cursor: "pointer", userSelect: "none" }}>
        <input type="checkbox" checked={isFreelancer} onChange={(e) => setIsFreelancer(e.target.checked)} style={{ cursor: "pointer" }} />
        {t("imFreelancer")}
      </label>
      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? t("registering") : t("register")}
      </Btn>
      <button
        onClick={onGoLogin}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("alreadyHaveAccount")}
      </button>
    </AuthShell>
  );
}

function ForceChangePasswordScreen({ session, onDone, onLogout }) {
  const { t } = useLang();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    if (newPassword !== confirmPassword) {
      setError("הסיסמאות החדשות אינן תואמות");
      return;
    }
    setBusy(true);
    try {
      await changePassword(session.username, oldPassword, newPassword);
      onDone({ ...session, mustChangePassword: false });
    } catch (e) {
      setError(e.message || "שגיאה בשינוי הסיסמה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("passwordChangeRequired")}</div>
      <div style={{ fontSize: 12.5, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, marginBottom: 14 }}>{t("passwordChangeIntro")}</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder={t("currentPasswordDefault")} type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
      <FieldInput placeholder={t("newPassword")} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      <FieldInput placeholder={t("confirmNewPassword")} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? t("updating") : t("updatePassword")}
      </Btn>
      <button
        onClick={onLogout}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("logout")}
      </button>
    </AuthShell>
  );
}

// Shown once, right after the forced first password change, for accounts
// with profileComplete === false. Collects full name, phone, and bank
// details, then marks the profile complete and syncs the shared employee name.
function CompleteProfileScreen({ session, onDone, onLogout }) {
  const { t } = useLang();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [bankNumber, setBankNumber] = useState("");
  const [branchNumber, setBranchNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const updated = await completeProfile(session.username, {
        fullName,
        phone,
        bankDetails: { bankNumber, branchNumber, accountNumber },
      });
      if (session.employeeId) {
        await updateEmployeeName(session.employeeId, updated.fullName);
      }
      onDone(updated);
    } catch (e) {
      setError(e.message || "שגיאה בשמירת הפרטים");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("completeProfileTitle")}</div>
      <div style={{ fontSize: 12.5, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, marginBottom: 14 }}>{t("completeProfileIntro")}</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder={t("fullNameHebrew")} value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <FieldInput
        placeholder={t("phonePlaceholder")}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        inputMode="tel"
      />

      <div style={{ fontWeight: 700, fontSize: 14, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, margin: "10px 0 8px" }}>{t("bankDetails")}</div>
      <FieldInput
        placeholder={t("bankNumberPlaceholder")}
        value={bankNumber}
        onChange={(e) => setBankNumber(e.target.value)}
        inputMode="numeric"
        maxLength={2}
      />
      <FieldInput
        placeholder={t("branchNumberPlaceholder")}
        value={branchNumber}
        onChange={(e) => setBranchNumber(e.target.value)}
        inputMode="numeric"
      />
      <FieldInput
        placeholder={t("accountNumberPlaceholder")}
        value={accountNumber}
        onChange={(e) => setAccountNumber(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        inputMode="numeric"
      />

      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? t("saving") : t("saveAndContinue")}
      </Btn>
      <div style={{ fontSize: 11.5, color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, marginBottom: 10 }}>{t("form101LaterHint")}</div>
      <button
        onClick={onLogout}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("logout")}
      </button>
    </AuthShell>
  );
}

function MainApp({ session, onLogout, onUpdateSession }) {
  const { t, dir } = useLang();
  const [data, setData] = useState({ employees: [], events: [] });
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("events");
  const [activeEventId, setActiveEventId] = useState(null);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved
  const [showProfile, setShowProfile] = useState(false);
  const role = session.role;
  const isAdmin = role === "admin";
  const [rates, setRates] = useState({});
  const [payrollByUsername, setPayrollByUsername] = useState({});
  const [notesByEmployeeId, setNotesByEmployeeId] = useState({});
  const [myFreelancer, setMyFreelancer] = useState(false);
  const [toast, setToast] = useState(null);
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  // Auto-dismiss the in-app "new event" toast after a few seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const requestNotifPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch (e) {
      // ignore
    }
  }, []);

  // Fired whenever a brand-new event shows up in the live data (see the
  // subscribeToData effect below). Always shows the in-app toast (works
  // regardless of permission, as long as the tab is open); additionally
  // fires a real OS-level notification if the person has granted permission
  // - that one also shows while the tab is just in the background.
  const notifyNewEvent = useCallback((ev) => {
    const msg = `${t("newEvent")}: ${ev.name} (${fmtDate(ev.date)})`;
    setToast(msg);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(`BarisTime — ${t("newEvent")}`, { body: msg, icon: "/logo.png", tag: `baristime-event-${ev.id}` });
      } catch (e) {
        // ignore - some browsers (esp. iOS Safari outside an installed PWA) don't support this
      }
    }
  }, [t]);

  // Only relevant for regular users, and only needed for the freelancer
  // reminder banner - a single one-off read of their own payroll doc.
  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    fetchMyPayrollInfo(session.username)
      .then((p) => { if (!cancelled) setMyFreelancer(!!p?.isFreelancer); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAdmin, session.username]);

  // Rates and payroll info are only readable by admins per the security
  // rules - regular users simply never subscribe.
  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeToRates((r) => setRates(r));
    return () => unsub && unsub();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeToPayrollInfo((p) => setPayrollByUsername(p));
    return () => unsub && unsub();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeToEmployeeNotes((n) => setNotesByEmployeeId(n));
    return () => unsub && unsub();
  }, [isAdmin]);

  const updateNote = useCallback(async (employeeId, note) => {
    try {
      await setEmployeeNote(employeeId, note);
    } catch (e) {
      console.error("Failed to set note", e);
    }
  }, []);

  // Re-key payroll info by employeeId (each doc carries its own employeeId)
  // so the Workers tab can join it against the employees list.
  const payrollByEmployeeId = useMemo(() => {
    const map = {};
    Object.values(payrollByUsername).forEach((p) => {
      if (p.employeeId) map[p.employeeId] = p;
    });
    return map;
  }, [payrollByUsername]);

  // Self-heals a real bug: registration used to create a person's login
  // (users/{username}) and their entry in the shared employees list as two
  // separate steps. If the second step ever failed or got skipped (closed
  // tab, flaky network right after registering), the person ended up with a
  // fully working login but stayed invisible in the Workers/Events/Summary
  // tabs, with no visible error anywhere. registerUser() now does both in
  // one step going forward, but this repairs anyone already stuck from
  // before that fix - whenever the admin has both lists loaded, any
  // registered username missing from the employees array gets added back.
  const repairingRef = useRef(false);
  useEffect(() => {
    if (!isAdmin || !loaded || repairingRef.current) return;
    const existingIds = new Set(data.employees.map((e) => e.id));
    const missing = Object.values(payrollByUsername).filter(
      (p) => p.employeeId && !existingIds.has(p.employeeId)
    );
    if (!missing.length) return;
    repairingRef.current = true;
    (async () => {
      for (const p of missing) {
        try {
          // fetchUserPublic (not fetchUser!) - must never re-link the admin's
          // own session to someone else's identity while looking them up.
          const u = await fetchUserPublic(p.username);
          const name = u?.fullName || p.username;
          await addEmployeeToSharedData({ id: p.employeeId, name, username: p.username, rate: null });
          console.warn(`BarisTime: repaired missing employees-list entry for "${p.username}".`);
        } catch (e) {
          console.error("Failed to repair missing employee", p.username, e);
        }
      }
      repairingRef.current = false;
    })();
  }, [isAdmin, loaded, payrollByUsername, data.employees]);

  // Resolves an employee's username for cascading delete: prefer the
  // username stored directly on the employee record (new registrations),
  // falling back to a reverse lookup through payrollInfo (older records
  // that predate storing username on the employee entry).
  const resolveUsername = useCallback((emp) => {
    if (emp.username) return emp.username;
    const found = Object.entries(payrollByUsername).find(([, p]) => p.employeeId === emp.id);
    return found ? found[0] : null;
  }, [payrollByUsername]);

  const updateRate = useCallback(async (employeeId, rate) => {
    try {
      await setEmployeeRate(employeeId, rate);
    } catch (e) {
      console.error("Failed to set rate", e);
    }
  }, []);

  // Load + live-sync from Firestore (updates instantly when any device saves).
  // Also detects brand-new events appearing in the live stream (compared to
  // the previous snapshot) to trigger the "new event" toast/notification
  // below - but only for regular users (the admin who just created it
  // doesn't need to be told), and never on the very first snapshot after
  // login (that would notify about every pre-existing event at once).
  const seenEventIdsRef = useRef(null);
  useEffect(() => {
    const unsubscribe = subscribeToData((remote) => {
      if (remote) {
        const incomingEvents = remote.events || [];
        if (!isAdmin) {
          if (seenEventIdsRef.current) {
            const newlyAdded = incomingEvents.filter((ev) => !seenEventIdsRef.current.has(ev.id));
            newlyAdded.forEach((ev) => notifyNewEvent(ev));
          }
          seenEventIdsRef.current = new Set(incomingEvents.map((ev) => ev.id));
        }
        setData((prev) => ({ employees: remote.employees || [], events: incomingEvents }));
        setActiveEventId((cur) => cur || (remote.events && remote.events[0] ? remote.events[0].id : null));
      }
      setLoaded(true);
    });
    return () => unsubscribe();
  }, [isAdmin, notifyNewEvent]);

  // Save (debounced) to Firestore so every device sees the same data
  useEffect(() => {
    if (!loaded) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        await saveData(data);
        setSaveState("saved");
      } catch (e) {
        setSaveState("idle");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [data, loaded]);

  // Cascading delete: removes the worker from the shared roster/events
  // locally right away (snappy UI), then deletes their login credentials,
  // bank details, hourly rate, and uploaded 101 form from Firestore/Storage.
  const removeEmployee = useCallback((emp) => {
    setData((d) => ({
      ...d,
      employees: d.employees.filter((e) => e.id !== emp.id),
      events: d.events.map((ev) => ({ ...ev, records: ev.records.filter((r) => r.employeeId !== emp.id) })),
    }));
    const username = resolveUsername(emp);
    deleteUserAccount(username, emp.id).catch((e) => console.error("Failed to fully delete user account", e));
  }, [resolveUsername]);

  // Admin editing another worker's details: full name, phone, bank details,
  // and freelancer status. Reuses the same Firestore writes the worker's own
  // profile page uses - the security rules already allow either the owner or
  // an admin to make these writes, so no separate backend path is needed.
  const adminUpdateWorker = useCallback(async (emp, { fullName, phone, bankNumber, branchNumber, accountNumber, isFreelancer }) => {
    const username = resolveUsername(emp);
    if (!username) throw new Error("לא נמצא שם משתמש עבור עובד/ת זה (ייתכן שטרם השלים/ה את ההרשמה)");
    const updated = await updateUserProfile(username, {
      fullName,
      phone,
      bankDetails: { bankNumber, branchNumber, accountNumber },
    });
    await setFreelancerStatus(username, isFreelancer);
    updateEmployee(emp.id, { name: updated.fullName });
    return updated;
  }, [resolveUsername]);

  const updateEmployee = useCallback((id, patch) => {
    setData((d) => ({ ...d, employees: d.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  }, []);

  const addEvent = useCallback((eventData) => {
    const id = uid();
    setData((d) => ({ ...d, events: [{ id, records: [], details: "", location: "", time: "", endTime: null, globalRate: null, adminComments: "", crew: newEventCrew(), construction: null, ...eventData }, ...d.events] }));
    setActiveEventId(id);
    return id;
  }, []);

  const removeEvent = useCallback((id) => {
    setData((d) => ({ ...d, events: d.events.filter((e) => e.id !== id) }));
    setActiveEventId((cur) => (cur === id ? null : cur));
  }, []);

  const updateEvent = useCallback((id, patch) => {
    setData((d) => ({ ...d, events: d.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  }, []);

  const addRecord = useCallback(async (eventId, employeeId, autoCheckIn, status, role, context) => {
    // Snapshot the employee's CURRENT default rate onto the new record right
    // now, so a later change to their default rate never retroactively
    // changes pay for this event. Admin already has the live rates map;
    // a regular user self-joining reads only their own rate doc (allowed by
    // the security rules specifically for that one document).
    let hourlyRate = isAdmin ? (rates?.[employeeId] ?? null) : null;
    if (!isAdmin) {
      hourlyRate = await fetchEmployeeRate(employeeId);
    }
    const ctx = context || "event";
    setData((d) => ({
      ...d,
      events: d.events.map((e) => {
        if (e.id !== eventId) return e;
        // A worker's pay for this event is made up of a global rate (if the
        // admin set one for that specific context - the event itself or its
        // separate construction phase) or their own hourly rate otherwise.
        // This picks the right default automatically at join time; the
        // admin can still override per-record afterward via the existing
        // pay-mode controls.
        const ctxGlobalRate = ctx === "construction" ? e.construction?.globalRate : e.globalRate;
        const hasGlobal = ctxGlobalRate != null && ctxGlobalRate !== "";
        const newRecord = {
          id: uid(), employeeId, status: status || "approved",
          checkIn: autoCheckIn ? nowTimeStr() : null, checkOut: null, manualHours: null,
          payMode: hasGlobal ? "global" : "hourly",
          globalAmount: hasGlobal ? ctxGlobalRate : null,
          hourlyRate, arrivalTime: null, role: role || null, context: ctx,
        };
        return { ...e, records: [...e.records, newRecord] };
      }),
    }));
  }, [rates, isAdmin]);

  const updateRecord = useCallback((eventId, recordId, patch) => {
    setData((d) => ({
      ...d,
      events: d.events.map((e) =>
        e.id === eventId ? { ...e, records: e.records.map((r) => (r.id === recordId ? { ...r, ...patch } : r)) } : e
      ),
    }));
  }, []);

  const removeRecord = useCallback((eventId, recordId) => {
    setData((d) => ({
      ...d,
      events: d.events.map((e) => (e.id === eventId ? { ...e, records: e.records.filter((r) => r.id !== recordId) } : e)),
    }));
  }, []);

  const activeEvent = data.events.find((e) => e.id === activeEventId) || null;

  return (
    <div dir={dir} style={{ fontFamily: BODY_FONT, background: COLORS.paper, minHeight: "100vh", width: "100%", color: COLORS.text }}>
      <style>{`
        ${BASE_CSS}
        .punch-card { position: relative; }
        .punch-card::before {
          content: '';
          position: absolute;
          top: -7px; right: 14px;
          width: 14px; height: 14px;
          border-radius: 50%;
          background: ${COLORS.paper};
          box-shadow: 24px 0 0 ${COLORS.paper};
          border: 2px dashed ${COLORS.border};
        }
        .tabs-inner { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
        .tabs-inner::-webkit-scrollbar { display: none; }

        .events-grid { display: grid; grid-template-columns: 260px 1fr; gap: 20px; }

        @media (max-width: 700px) {
          .events-grid { grid-template-columns: 1fr; }
          .header-logos img { height: 48px !important; }
          .header-inner { justify-content: center; text-align: center; }
          .tabs-inner button { padding: 10px 12px !important; font-size: 13px !important; white-space: nowrap; }
        }
        @media (max-width: 420px) {
          .header-logos img { height: 38px !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ background: COLORS.ink, color: COLORS.paper, padding: "14px 20px" }}>
        <div className="header-inner" style={{ maxWidth: 880, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="header-logos" style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <img src={drbarLogo} alt="Dr. Bar" style={{ height: 64, width: "auto", objectFit: "contain" }} />
              <img src={chaplinLogo} alt="Chaplin" style={{ height: 64, width: "auto", objectFit: "contain" }} />
            </div>
            <div style={{ width: 36, height: 36, borderRadius: "50%", border: `2px solid ${COLORS.brass}`, overflow: "hidden", flexShrink: 0 }}>
              <img src={logoImg} alt="BarisTime" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <div>
              <div style={{ fontFamily: BRAND_FONT, fontWeight: 400, fontSize: 22, letterSpacing: 0.8, textTransform: "uppercase" }}>BarisTime</div>
              <div style={{ fontSize: 12, color: "#C9C2AF" }}>{t("appTagline")}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              {isAdmin && <ShieldCheck size={15} color={COLORS.brass} />}
              <span>{session.fullName}</span>
              {isAdmin && <span className="mono" style={{ fontSize: 10.5, color: "#C9A227" }}>{t("admin")}</span>}
            </div>
            <div style={{ width: 1, height: 22, background: "#4A473E" }} />
            <LanguageToggle style={{ borderColor: "#4A473E", padding: "5px 8px" }} />
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {!isAdmin && notifPermission !== "unsupported" && (
              <button
                onClick={notifPermission === "default" ? requestNotifPermission : undefined}
                title={
                  notifPermission === "granted"
                    ? t("notificationsOn")
                    : notifPermission === "denied"
                    ? t("notificationsBlocked")
                    : t("notificationsEnable")
                }
                style={{
                  background: "none", border: `1px solid #4A473E`, borderRadius: 6, padding: "5px 8px",
                  cursor: notifPermission === "default" ? "pointer" : "default",
                  color: notifPermission === "granted" ? COLORS.brass : COLORS.paper,
                  opacity: notifPermission === "denied" ? 0.5 : 1,
                  display: "flex", alignItems: "center",
                }}
              >
                {notifPermission === "granted" ? <BellRing size={14} /> : notifPermission === "denied" ? <BellOff size={14} /> : <Bell size={14} />}
              </button>
            )}
            <button
              onClick={() => setShowProfile((v) => !v)}
              title={t("personalArea")}
              style={{ background: showProfile ? COLORS.brass : "none", border: `1px solid #4A473E`, borderRadius: 6, padding: "5px 8px", cursor: "pointer", color: COLORS.paper, display: "flex", alignItems: "center" }}
            >
              <UserCircle size={14} />
            </button>
            <button
              onClick={onLogout}
              title={t("logout")}
              style={{ background: "none", border: `1px solid #4A473E`, borderRadius: 6, padding: "5px 8px", cursor: "pointer", color: COLORS.paper, display: "flex", alignItems: "center" }}
            >
              <LogOut size={14} />
            </button>
            </div>
            <div style={{ width: 1, height: 22, background: "#4A473E" }} />
            <div className="mono" style={{ fontSize: 11, color: saveState === "saving" ? "#C9A227" : "#8FA98F" }}>
              {saveState === "saving" ? t("savingStatus") : loaded ? t("savedStatus") : ""}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      {!showProfile && (
        <div style={{ background: COLORS.paperDeep, borderBottom: `1px solid ${COLORS.border}` }}>
          <div className="tabs-inner" style={{ maxWidth: 880, margin: "0 auto", display: "flex" }}>
            {[
              ...(isAdmin ? [{ id: "create", label: t("tabCreateEvent"), icon: CalendarPlus }] : []),
              { id: "events", label: t("tabEvents"), icon: CalendarDays },
              { id: "employees", label: t("tabWorkers"), icon: Users },
              { id: "summary", label: t("tabSummary"), icon: FileBarChart },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "12px 18px", background: "none", border: "none", cursor: "pointer",
                  borderBottom: tab === item.id ? `3px solid ${COLORS.brass}` : "3px solid transparent",
                  color: tab === item.id ? COLORS.text : COLORS.muted,
                  fontWeight: tab === item.id ? 700 : 600, fontSize: 14,
                }}
              >
                <item.icon size={16} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 20px 60px" }}>
        {!loaded ? (
          <SkeletonPane />
        ) : showProfile ? (
          <ProfilePage
            session={session}
            onUpdateSession={onUpdateSession}
            onBack={() => setShowProfile(false)}
            onFreelancerChanged={setMyFreelancer}
            onNameChanged={(newName) => {
              if (session.employeeId) updateEmployee(session.employeeId, { name: newName });
            }}
          />
        ) : (
          <>
            {tab === "create" && isAdmin && (
              <CreateEventTab
                onAddEvent={addEvent}
                onGoToEvent={(id) => {
                  setActiveEventId(id);
                  setTab("events");
                }}
              />
            )}
            {tab === "employees" && (
              <EmployeesTab
                employees={data.employees}
                onRemove={removeEmployee}
                onEditWorker={adminUpdateWorker}
                isAdmin={isAdmin}
                rates={rates}
                onSetRate={updateRate}
                payrollByEmployeeId={payrollByEmployeeId}
                notesByEmployeeId={notesByEmployeeId}
                onSetNote={updateNote}
              />
            )}
            {tab === "events" && (
              <EventsTab
                events={data.events}
                employees={data.employees}
                activeEvent={activeEvent}
                setActiveEventId={setActiveEventId}
                onAddEvent={addEvent}
                onRemoveEvent={removeEvent}
                onUpdateEvent={updateEvent}
                onAddRecord={addRecord}
                onUpdateRecord={updateRecord}
                onRemoveRecord={removeRecord}
                isAdmin={isAdmin}
                session={session}
                rates={rates}
                isFreelancer={myFreelancer}
              />
            )}
            {tab === "summary" && <SummaryTab events={data.events} employees={data.employees} isAdmin={isAdmin} session={session} rates={rates} payrollByEmployeeId={payrollByEmployeeId} />}
          </>
        )}
      </div>

      {toast && <NewEventToast text={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

// A small bottom-of-screen banner for regular users when a new event shows
// up in the live data - shown regardless of Notification permission (unlike
// the OS-level notification, which needs it granted).
function NewEventToast({ text, onClose }) {
  return (
    <div
      style={{
        position: "fixed", bottom: 18, left: "50%", transform: "translateX(-50%)", zIndex: 200,
        maxWidth: "92vw", display: "flex", alignItems: "center", gap: 10,
        background: COLORS.ink, color: COLORS.paper, borderRadius: 10,
        padding: "12px 14px", boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
      }}
    >
      <BellRing size={16} color={COLORS.brass} style={{ flexShrink: 0 }} />
      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{text}</span>
      <button onClick={onClose} style={{ background: "none", border: "none", color: COLORS.paper, cursor: "pointer", opacity: 0.7, flexShrink: 0, display: "flex" }}>
        <X size={15} />
      </button>
    </div>
  );
}

// Personal page: reachable via the header icon once logged in. Lets the
// user change their own password (must re-enter the current one), edit
// their display name + bank details, and upload their signed 101 form.
function ProfilePage({ session, onUpdateSession, onBack, onNameChanged, onFreelancerChanged }) {
  const { t } = useLang();
  const [fullName, setFullName] = useState(session.fullName || "");
  const [phone, setPhone] = useState("");
  const [bankNumber, setBankNumber] = useState("");
  const [branchNumber, setBranchNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [isFreelancer, setIsFreelancer] = useState(false);
  const [loadingPayroll, setLoadingPayroll] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  const [form101Url, setForm101Url] = useState("");
  const [form101FileName, setForm101FileName] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [form101Busy, setForm101Busy] = useState(false);
  const [form101Error, setForm101Error] = useState("");
  const [form101Saved, setForm101Saved] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  // Bank details/phone/101-form live in a separate, restricted collection
  // now (not on the session object), so fetch them fresh whenever this page opens.
  useEffect(() => {
    let cancelled = false;
    setLoadingPayroll(true);
    fetchMyPayrollInfo(session.username)
      .then((p) => {
        if (cancelled || !p) return;
        setPhone(p.phone || "");
        setBankNumber(p.bankNumber || "");
        setBranchNumber(p.branchNumber || "");
        setAccountNumber(p.accountNumber || "");
        setIsFreelancer(!!p.isFreelancer);
        setForm101Url(p.form101Url || "");
        setForm101FileName(p.form101FileName || "");
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoadingPayroll(false));
    return () => { cancelled = true; };
  }, [session.username]);

  const saveProfile = async () => {
    setProfileError("");
    setProfileSaved(false);
    setProfileBusy(true);
    try {
      const updated = await updateUserProfile(session.username, {
        fullName,
        phone,
        bankDetails: { bankNumber, branchNumber, accountNumber },
      });
      await setFreelancerStatus(session.username, isFreelancer);
      onFreelancerChanged && onFreelancerChanged(isFreelancer);
      onUpdateSession(updated);
      onNameChanged(updated.fullName);
      setProfileSaved(true);
    } catch (e) {
      setProfileError(e.message || "שגיאה בשמירת הפרטים");
    } finally {
      setProfileBusy(false);
    }
  };

  const uploadForm101 = async () => {
    if (!selectedFile) return;
    setForm101Error("");
    setForm101Saved(false);
    setForm101Busy(true);
    try {
      const url = await uploadForm101File(session.username, selectedFile);
      await saveForm101(session.username, { url, fileName: selectedFile.name });
      setForm101Url(url);
      setForm101FileName(selectedFile.name);
      setSelectedFile(null);
      setForm101Saved(true);
    } catch (e) {
      setForm101Error(e.message || "שגיאה בהעלאת הקובץ");
    } finally {
      setForm101Busy(false);
    }
  };

  const savePassword = async () => {
    setPwError("");
    setPwSaved(false);
    if (newPassword !== confirmPassword) {
      setPwError("הסיסמאות החדשות אינן תואמות");
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(session.username, oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSaved(true);
    } catch (e) {
      setPwError(e.message || "שגיאה בשינוי הסיסמה");
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 460, margin: "0 auto" }}>
      <button
        onClick={onBack}
        style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: COLORS.muted, fontSize: 13, cursor: "pointer", marginBottom: 16, padding: 0 }}
      >
        <ArrowRight size={15} /> {t("back")}
      </button>

      <div className="title-font" style={{ fontSize: 20, marginBottom: 16 }}>{t("personalArea")}</div>

      <Card style={{ marginBottom: 20 }}>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>{t("personalDetailsAndBank")}</div>
        <ErrorMsg text={profileError} />
        {profileSaved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("detailsSaved")}</div>}
        {loadingPayroll ? (
          <div className="mono" style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 10 }}>{t("loadingDetails")}</div>
        ) : null}
        <FieldInput placeholder={t("fullName")} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <FieldInput
          placeholder={t("phonePlaceholder")}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
        />
        <FieldInput
          placeholder={t("bankNumberPlaceholder")}
          value={bankNumber}
          onChange={(e) => setBankNumber(e.target.value)}
          inputMode="numeric"
          maxLength={2}
        />
        <FieldInput
          placeholder={t("branchNumberPlaceholder")}
          value={branchNumber}
          onChange={(e) => setBranchNumber(e.target.value)}
          inputMode="numeric"
        />
        <FieldInput
          placeholder={t("accountNumberPlaceholder")}
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          inputMode="numeric"
        />
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: COLORS.text, marginBottom: 12, cursor: "pointer", userSelect: "none" }}>
          <input type="checkbox" checked={isFreelancer} onChange={(e) => setIsFreelancer(e.target.checked)} style={{ cursor: "pointer" }} />
          {t("imFreelancer")}
        </label>
        <Btn variant="brass" onClick={saveProfile}>
          {profileBusy ? t("saving") : t("saveDetails")}
        </Btn>
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>{t("form101")}</div>
        <ErrorMsg text={form101Error} />
        {form101Saved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("form101Uploaded")}</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 13 }}>
          <FileText size={16} color={form101Url ? COLORS.green : COLORS.muted} />
          {form101Url ? (
            <a href={form101Url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.brassDark, fontWeight: 700, textDecoration: "underline" }}>
              {form101FileName || t("viewUploadedForm")}
            </a>
          ) : (
            <span style={{ color: COLORS.muted }}>{t("form101NotUploaded")}</span>
          )}
        </div>
        <input
          type="file"
          accept="application/pdf,image/*"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          style={{ marginBottom: 10, fontSize: 13, width: "100%" }}
        />
        <Btn variant="brass" onClick={uploadForm101}>
          {form101Busy ? t("uploading") : <><Upload size={14} /> {t("uploadFile")}</>}
        </Btn>
      </Card>

      <Card>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>{t("changePassword")}</div>
        <ErrorMsg text={pwError} />
        {pwSaved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("passwordUpdated")}</div>}
        <FieldInput placeholder={t("currentPassword")} type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
        <FieldInput placeholder={t("newPassword")} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <FieldInput placeholder={t("confirmNewPassword")} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && savePassword()} />
        <Btn variant="brass" onClick={savePassword}>
          {pwBusy ? t("updating") : t("updatePassword")}
        </Btn>
      </Card>
    </div>
  );
}

// A pulsing placeholder shown in the main content area while the first
// Firestore snapshot is still loading, so switching tabs never flashes an
// empty/no-data state before the real data arrives.
function SkeletonPane() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="skeleton" style={{ height: 64, borderRadius: 10 }} />
      <div className="skeleton" style={{ height: 64, borderRadius: 10 }} />
      <div className="skeleton" style={{ height: 64, borderRadius: 10 }} />
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div
      style={{
        background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: 22,
        boxShadow: "0 1px 3px rgba(58,42,28,0.08), 0 1px 2px rgba(58,42,28,0.05)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant = "primary", small, style }) {
  const base = {
    display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer",
    border: "none", borderRadius: 7, fontWeight: 700, fontSize: small ? 12.5 : 14,
    padding: small ? "6px 10px" : "9px 16px",
  };
  const variants = {
    primary: { background: COLORS.ink, color: COLORS.paper },
    brass: { background: COLORS.brass, color: "#fff" },
    ghost: { background: "transparent", color: COLORS.muted, border: `1px solid ${COLORS.border}` },
    danger: { background: "transparent", color: COLORS.rust },
    green: { background: COLORS.green, color: "#fff" },
  };
  return (
    <button onClick={onClick} className={`biz-btn biz-btn-${variant}`} style={{ ...base, ...variants[variant], ...style }}>
      {children}
    </button>
  );
}

function EmployeesTab({ employees, onRemove, onEditWorker, isAdmin, rates, onSetRate, payrollByEmployeeId, notesByEmployeeId, onSetNote }) {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState("asc"); // asc | desc
  const [expandedId, setExpandedId] = useState(null);
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState(null);
  const [editingEmp, setEditingEmp] = useState(null);

  const visibleEmployees = useMemo(() => {
    let list = employees;
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((e) => e.name.toLowerCase().includes(q));
    list = [...list].sort((a, b) => a.name.localeCompare(b.name, "he"));
    if (sortDir === "desc") list.reverse();
    return list;
  }, [employees, search, sortDir]);

  // A worker-roster export: just each person's contact/pay/bank details, not
  // any month-specific hours (that belongs to the monthly/yearly summary export).
  const WORKERS_COLUMNS = [
    { label: "", width: 6 },
    { label: "שם העובד/ת", width: 20 },
    { label: "טלפון", width: 14 },
    { label: "שכר לשעה", width: 10 },
    { label: "בנק", width: 8 },
    { label: "סניף", width: 8 },
    { label: "מספר חשבון", width: 14 },
    { label: "טופס 101", width: 12 },
    { label: "הערות", width: 20 },
  ];

  const exportRows = useMemo(() => {
    return visibleEmployees.map((emp, i) => {
      const payroll = payrollByEmployeeId?.[emp.id] || {};
      const rt = rates?.[emp.id] ?? "";
      return [
        i + 1,
        emp.name,
        payroll.phone || "",
        rt,
        payroll.bankNumber || "",
        payroll.branchNumber || "",
        payroll.accountNumber || "",
        payroll.form101Url ? "הועלה" : "לא הועלה",
        "",
      ];
    });
  }, [visibleEmployees, payrollByEmployeeId, rates]);

  const exportCSV = () => {
    if (!exportRows.length) return;
    const headers = WORKERS_COLUMNS.map((c) => c.label);
    const aoa = buildTitledAOA("רשימת עובדים", headers, exportRows);
    exportAoaAsCSV(aoa, `baristime-workers.csv`);
  };

  const exportXLSX = () => {
    if (!exportRows.length) return;
    withExcelJS(async (ExcelJS) => {
      const wb = new ExcelJS.Workbook();
      addPayrollSheet(wb, "עובדים", "רשימת עובדים", WORKERS_COLUMNS, exportRows);
      await downloadWorkbook(wb, `baristime-workers.xlsx`);
    });
  };

  return (
    <div>
      {isAdmin && (
        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative", flex: 2, minWidth: 180 }}>
              <Search size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)" }} />
              <input
                placeholder={t("searchWorkerByName")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: "100%", padding: "8px 32px 8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }}
              />
            </div>
            <Btn variant="ghost" small onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}>
              <ArrowUpDown size={13} /> {t("sortLabel")} {sortDir === "asc" ? t("sortAsc") : t("sortDesc")}
            </Btn>
            <Btn variant="ghost" small onClick={exportCSV}>
              <Download size={13} /> CSV
            </Btn>
            <Btn variant="ghost" small onClick={exportXLSX}>
              <Download size={13} /> Excel
            </Btn>
          </div>
        </Card>
      )}

      {employees.length === 0 ? (
        <EmptyState text={t("noWorkersYet")} />
      ) : isAdmin ? (
        visibleEmployees.length === 0 ? (
          <EmptyState text={t("noWorkersMatchSearch")} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {visibleEmployees.map((emp) => (
              <EmployeeRow
                key={emp.id}
                emp={emp}
                rate={rates[emp.id] ?? null}
                payroll={payrollByEmployeeId?.[emp.id]}
                note={notesByEmployeeId?.[emp.id] || ""}
                onSetNote={(note) => onSetNote(emp.id, note)}
                expanded={expandedId === emp.id}
                onToggleExpand={() => setExpandedId((cur) => (cur === emp.id ? null : emp.id))}
                onRemove={() => setConfirmDeleteEmp(emp)}
                onEdit={() => setEditingEmp(emp)}
                onSetRate={(r) => onSetRate(emp.id, r)}
              />
            ))}
          </div>
        )
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {employees.map((emp) => (
            <Card key={emp.id} style={{ padding: "12px 16px", fontWeight: 700 }}>{emp.name}</Card>
          ))}
        </div>
      )}

      {confirmDeleteEmp && (
        <ConfirmDeleteWorkerDialog
          employee={confirmDeleteEmp}
          onCancel={() => setConfirmDeleteEmp(null)}
          onConfirm={() => {
            onRemove(confirmDeleteEmp);
            setConfirmDeleteEmp(null);
          }}
        />
      )}

      {editingEmp && (
        <EditWorkerDialog
          employee={editingEmp}
          payroll={payrollByEmployeeId?.[editingEmp.id]}
          onCancel={() => setEditingEmp(null)}
          onSave={onEditWorker}
        />
      )}
    </div>
  );
}

// A blocking, explicit confirmation before an irreversible cascading delete:
// removing a worker wipes their login, bank details, uploaded 101 form, and
// their entire hours/pay history from every past event. This is not the same
// as "remove from this one event" (which stays instant, no confirmation).
function ConfirmDeleteWorkerDialog({ employee, onCancel, onConfirm }) {
  const { t } = useLang();
  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(35,33,29,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}
      onClick={onCancel}
    >
      <div style={{ maxWidth: 420, width: "100%" }} onClick={(e) => e.stopPropagation()}>
        <Card>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <AlertTriangle size={20} color={COLORS.rust} />
            <div className="title-font" style={{ fontSize: 17 }}>{t("deleteWorkerTitle", { name: employee.name })}</div>
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 1.6, color: COLORS.text, marginBottom: 18 }}>
            {t("confirmDeleteText", { name: employee.name })} <b>{t("irreversibleWarning")}</b>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={onCancel}>{t("cancel")}</Btn>
            <Btn variant="danger" style={{ background: COLORS.rust, color: "#fff" }} onClick={onConfirm}>
              <Trash2 size={14} /> {t("yesDeletePermanently")}
            </Btn>
          </div>
        </Card>
      </div>
    </div>
  );
}

// Admin-only dialog for editing another worker's full name, phone, bank
// details, and freelancer status - the same fields the worker can edit for
// themselves on their own personal page.
function EditWorkerDialog({ employee, payroll, onCancel, onSave }) {
  const { t } = useLang();
  const [fullName, setFullName] = useState(employee.name || "");
  const [phone, setPhone] = useState(payroll?.phone || "");
  const [bankNumber, setBankNumber] = useState(payroll?.bankNumber || "");
  const [branchNumber, setBranchNumber] = useState(payroll?.branchNumber || "");
  const [accountNumber, setAccountNumber] = useState(payroll?.accountNumber || "");
  const [isFreelancer, setIsFreelancer] = useState(!!payroll?.isFreelancer);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      await onSave(employee, { fullName, phone, bankNumber, branchNumber, accountNumber, isFreelancer });
      onCancel();
    } catch (e) {
      setError(e.message || "שגיאה בשמירת הפרטים");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(35,33,29,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 }}
      onClick={onCancel}
    >
      <div style={{ maxWidth: 420, width: "100%" }} onClick={(e) => e.stopPropagation()}>
        <Card>
          <div className="title-font" style={{ fontSize: 17, marginBottom: 12 }}>{t("editWorkerTitleFor", { name: employee.name })}</div>
          <ErrorMsg text={error} />
          <FieldInput placeholder={t("fullName")} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <FieldInput
            placeholder={t("phonePlaceholder")}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
          />
          <FieldInput
            placeholder={t("bankNumberPlaceholder")}
            value={bankNumber}
            onChange={(e) => setBankNumber(e.target.value)}
            inputMode="numeric"
            maxLength={2}
          />
          <FieldInput
            placeholder={t("branchNumberPlaceholder")}
            value={branchNumber}
            onChange={(e) => setBranchNumber(e.target.value)}
            inputMode="numeric"
          />
          <FieldInput
            placeholder={t("accountNumberPlaceholder")}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            inputMode="numeric"
          />
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: COLORS.text, marginBottom: 16, cursor: "pointer", userSelect: "none" }}>
            <input type="checkbox" checked={isFreelancer} onChange={(e) => setIsFreelancer(e.target.checked)} style={{ cursor: "pointer" }} />
            {t("workerAsFreelancer")}
          </label>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={onCancel}>{t("cancel")}</Btn>
            <Btn variant="brass" onClick={submit}>
              {busy ? t("saving") : t("saveChanges")}
            </Btn>
          </div>
        </Card>
      </div>
    </div>
  );
}

function EmployeeRow({ emp, rate, payroll, note, onSetNote, expanded, onToggleExpand, onRemove, onEdit, onSetRate }) {
  const { t } = useLang();
  const [editing, setEditing] = useState(false);
  const [rateInput, setRateInput] = useState(rate ?? "");
  const [editingNote, setEditingNote] = useState(false);
  const [noteInput, setNoteInput] = useState(note || "");

  useEffect(() => {
    setNoteInput(note || "");
  }, [note]);

  const saveNote = () => {
    onSetNote(noteInput);
    setEditingNote(false);
  };

  return (
    <Card style={{ padding: "12px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className={editing ? "" : "hoverable"} style={{ cursor: editing ? "default" : "pointer", flex: 1, borderRadius: 6 }} onClick={editing ? undefined : onToggleExpand}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }} className="title-font">
            {!editing && (expanded ? <ChevronUp size={14} color={COLORS.muted} /> : <ChevronDown size={14} color={COLORS.muted} />)}
            {emp.name}
            {payroll?.isFreelancer && (
              <span className="mono" style={{ fontSize: 10, fontWeight: 700, color: COLORS.brassDark, background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 20, padding: "1px 8px" }}>
                {t("freelancerBadge")}
              </span>
            )}
            {note && (
              <span title={t("hasManagerNote")} style={{ display: "flex", alignItems: "center" }}>
                <Pencil size={11} color={COLORS.warnBorder} />
              </span>
            )}
          </div>
          {editing ? (
            <div style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
              <input
                type="number"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder={t("hourlyRatePlaceholder")}
                style={{ width: 120, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
              />
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: COLORS.muted, marginRight: 20 }} className="mono">
              {rate ? `₪${rate} ${t("perHour")}` : t("noRate")}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {editing ? (
            <Btn
              small
              variant="green"
              onClick={() => {
                onSetRate(rateInput ? Number(rateInput) : null);
                setEditing(false);
              }}
            >
              <Check size={13} />
            </Btn>
          ) : (
            <Btn small variant="ghost" onClick={() => setEditing(true)} title={t("editRate")}>
              <Pencil size={13} />
            </Btn>
          )}
          <Btn small variant="ghost" onClick={onEdit} title={t("editWorkerDetails")}>
            <Users size={13} />
          </Btn>
          <Btn small variant="danger" onClick={onRemove} title={t("removeFromList")}>
            <Trash2 size={13} />
          </Btn>
        </div>
      </div>

      {expanded && !editing && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${COLORS.border}` }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13, marginBottom: 10 }}>
            <div><span style={{ color: COLORS.muted }}>{t("phoneLabel")}: </span>{payroll?.phone || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>{t("rateLabel")}: </span>{rate ? `₪${rate}` : "—"}</div>
            <div><span style={{ color: COLORS.muted }}>{t("bankNumberLabel")}: </span>{payroll?.bankNumber || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>{t("branchNumberLabel")}: </span>{payroll?.branchNumber || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>{t("accountNumberLabel")}: </span>{payroll?.accountNumber || "—"}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <FileText size={14} color={payroll?.form101Url ? COLORS.green : COLORS.muted} />
            {payroll?.form101Url ? (
              <a href={payroll.form101Url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.brassDark, fontWeight: 700, textDecoration: "underline" }}>
                {payroll.form101FileName || t("viewUploadedForm")}
              </a>
            ) : (
              <span style={{ color: COLORS.muted }}>{t("form101NotUploaded")}</span>
            )}
          </div>
          {!payroll && <div style={{ color: COLORS.muted, marginTop: 8 }}>{t("profileNotCompleted")}</div>}

          <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: COLORS.muted }}>{t("managerNotePrivate")}</span>
              {!editingNote && (
                <button
                  onClick={() => setEditingNote(true)}
                  style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", color: COLORS.brassDark, fontSize: 12, cursor: "pointer", padding: 0 }}
                >
                  <Pencil size={12} /> {note ? t("editNote") : t("addNote")}
                </button>
              )}
            </div>
            {editingNote ? (
              <div>
                <textarea
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={t("notePlaceholder")}
                  rows={3}
                  autoFocus
                  style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <Btn small variant="green" onClick={saveNote}><Check size={12} /> {t("save")}</Btn>
                  <Btn small variant="ghost" onClick={() => { setNoteInput(note || ""); setEditingNote(false); }}><X size={12} /> {t("cancel")}</Btn>
                </div>
              </div>
            ) : note ? (
              <div style={{ fontWeight: 700, fontSize: 13.5, color: COLORS.text, whiteSpace: "pre-wrap" }}>{note}</div>
            ) : (
              <div style={{ fontSize: 12.5, color: COLORS.muted }}>{t("noNotesYet")}</div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function EmptyState({ text }) {
  return (
    <div style={{ textAlign: "center", padding: "40px 20px", color: COLORS.muted, border: `1px dashed ${COLORS.border}`, borderRadius: 10 }}>
      {text}
    </div>
  );
}

// Best-effort Google Places autocomplete for the event location field. Only
// activates if a VITE_GOOGLE_MAPS_API_KEY is configured (see chat for setup
// instructions) - otherwise this is just a normal manual-entry text input,
// which also always stays available as a fallback even when the key IS
// configured (the field never stops accepting free text).
function LocationInput({ value, onChange, placeholder }) {
  const inputRef = useRef(null);
  const autocompleteRef = useRef(null);
  const [apiReady, setApiReady] = useState(false);
  const apiKey = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_GOOGLE_MAPS_API_KEY) || null;

  useEffect(() => {
    if (!apiKey) return;
    if (window.google?.maps?.places) {
      setApiReady(true);
      return;
    }
    const existing = document.getElementById("google-maps-script");
    if (existing) {
      existing.addEventListener("load", () => setApiReady(true));
      return;
    }
    const script = document.createElement("script");
    script.id = "google-maps-script";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.onload = () => setApiReady(true);
    document.head.appendChild(script);
  }, [apiKey]);

  useEffect(() => {
    if (!apiReady || !inputRef.current || autocompleteRef.current) return;
    try {
      autocompleteRef.current = new window.google.maps.places.Autocomplete(inputRef.current, {
        fields: ["formatted_address", "name"],
      });
      autocompleteRef.current.addListener("place_changed", () => {
        const place = autocompleteRef.current.getPlace();
        const address = place?.formatted_address || place?.name;
        if (address) onChange(address);
      });
    } catch (e) {
      // ignore - just stays a plain manual input
    }
  }, [apiReady]); // eslint-disable-line

  return (
    <div>
      <div style={{ position: "relative" }}>
        <MapPin size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)", pointerEvents: "none" }} />
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={{ width: "100%", padding: "8px 32px 8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }}
        />
      </div>
    </div>
  );
}

// Editable crew requirements for an event: the 4 predefined roles always
// appear with a count field (can't be removed - a count of 0 just means
// "not needed"), plus a separate freely add/removable list of custom roles.
// Dress code and formality are a single event-wide choice, shown after the
// per-role counts (not per-role) - admin-only field, never shown to workers.
function CrewRequirementsEditor({ crew, onChange }) {
  const { t } = useLang();
  const counts = crew?.counts || {};
  const requirements = crew?.requirements || {};
  const customRoles = crew?.customRoles || [];

  const setCount = (type, value) => onChange({ ...crew, counts: { ...counts, [type]: value } });
  const setRequirement = (type, value) => onChange({ ...crew, requirements: { ...requirements, [type]: value } });
  const updateCustomRole = (id, patch) => onChange({ ...crew, customRoles: customRoles.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const removeCustomRole = (id) => onChange({ ...crew, customRoles: customRoles.filter((r) => r.id !== id) });
  const addCustomRole = () => onChange({ ...crew, customRoles: [...customRoles, { id: uid(), label: "", count: 1, requirement: "" }] });

  return (
    <div>
      <div className="title-font" style={{ fontSize: 14, marginBottom: 8 }}>{t("crewSectionTitle")}</div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
        {CREW_TYPE_ORDER.map((typeKey) => {
          const TypeIcon = CREW_TYPE_DEFS[typeKey].icon;
          return (
            <div key={typeKey} style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                <TypeIcon size={16} color={COLORS.brassDark} />
                <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600 }}>{t(CREW_TYPE_DEFS[typeKey].labelKey)}</span>
                <input
                  type="number"
                  min={0}
                  value={counts[typeKey] ?? 0}
                  onChange={(e) => setCount(typeKey, e.target.value)}
                  title={t("countLabel")}
                  style={{ width: 70, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
                />
              </div>
              <input
                value={requirements[typeKey] || ""}
                onChange={(e) => setRequirement(typeKey, e.target.value)}
                placeholder={t("roleRequirementPlaceholder")}
                style={{ width: "100%", padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, boxSizing: "border-box", fontSize: 12.5 }}
              />
            </div>
          );
        })}
      </div>

      {customRoles.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
          {customRoles.map((role) => {
            const TypeIcon = CREW_TYPE_DEFS.custom.icon;
            return (
              <div key={role.id} style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "8px 10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <TypeIcon size={16} color={COLORS.brassDark} />
                  <input
                    value={role.label}
                    onChange={(e) => updateCustomRole(role.id, { label: e.target.value })}
                    placeholder={t("customTypeLabelPlaceholder")}
                    style={{ flex: 1, minWidth: 100, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={role.count}
                    onChange={(e) => updateCustomRole(role.id, { count: e.target.value })}
                    title={t("countLabel")}
                    style={{ width: 70, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
                  />
                  <Btn small variant="danger" onClick={() => removeCustomRole(role.id)} title={t("removeWorkerType")}><Trash2 size={12} /></Btn>
                </div>
                <input
                  value={role.requirement || ""}
                  onChange={(e) => updateCustomRole(role.id, { requirement: e.target.value })}
                  placeholder={t("roleRequirementPlaceholder")}
                  style={{ width: "100%", padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, boxSizing: "border-box", fontSize: 12.5 }}
                />
              </div>
            );
          })}
        </div>
      )}

      <Btn variant="ghost" small onClick={addCustomRole} style={{ marginBottom: 18 }}><Plus size={13} /> {t("addWorkerType")}</Btn>

      <div style={{ borderTop: `1px dashed ${COLORS.border}`, paddingTop: 12 }}>
        <input
          value={crew?.dressCode || ""}
          onChange={(e) => onChange({ ...crew, dressCode: e.target.value })}
          placeholder={t("dressCodePlaceholder")}
          style={{ width: "100%", padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, marginBottom: 10, boxSizing: "border-box" }}
        />
        <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: COLORS.muted }}>{t("formalityLabel")}:</span>
          {["1", "2"].map((f) => {
            const FIcon = FORMALITY_DEFS[f].icon;
            return (
              <label key={f} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, cursor: "pointer" }}>
                <input type="radio" name="formality-global" checked={crew?.formality === f} onChange={() => onChange({ ...crew, formality: f })} />
                <FIcon size={13} color={COLORS.brassDark} /> {t(FORMALITY_DEFS[f].labelKey)}
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Shared by both event creation (CreateEventTab) and event editing (inside
// EventsTab) - identical field set and capability in both modes, per spec.
function EventForm({ initialEvent, onSubmit, submitLabel }) {
  const { t } = useLang();
  const [name, setName] = useState(initialEvent?.name || "");
  const [location, setLocation] = useState(initialEvent?.location || "");
  const [description, setDescription] = useState(initialEvent?.details || "");
  const [date, setDate] = useState(initialEvent?.date || todayISO());
  const [startTime, setStartTime] = useState(initialEvent?.time || "");
  const [endTime, setEndTime] = useState(initialEvent?.endTime || "");
  const [globalRate, setGlobalRate] = useState(initialEvent?.globalRate ?? "");
  const [adminComments, setAdminComments] = useState(initialEvent?.adminComments || "");
  const [crew, setCrew] = useState(initialEvent?.crew || newEventCrew());
  const [constructionEnabled, setConstructionEnabled] = useState(!!initialEvent?.construction);
  const [construction, setConstruction] = useState(initialEvent?.construction || newEventConstruction());
  const [error, setError] = useState("");

  const submit = () => {
    if (!name.trim()) {
      setError(t("eventNameRequired"));
      return;
    }
    if (!endTime) {
      setError(t("endTimeRequired"));
      return;
    }
    if (constructionEnabled && !construction.endTime) {
      setError(t("constructionEndTimeRequired"));
      return;
    }
    setError("");
    onSubmit({
      name: name.trim(),
      location,
      details: description,
      date,
      time: startTime,
      endTime,
      globalRate: globalRate === "" ? null : Number(globalRate),
      adminComments,
      crew: {
        counts: Object.fromEntries(CREW_TYPE_ORDER.map((k) => [k, Number(crew.counts?.[k]) || 0])),
        requirements: Object.fromEntries(CREW_TYPE_ORDER.map((k) => [k, (crew.requirements?.[k] || "").trim()])),
        customRoles: (crew.customRoles || [])
          .map((r) => ({ ...r, count: Number(r.count) || 0, requirement: (r.requirement || "").trim() }))
          .filter((r) => r.label.trim() !== "" || r.count > 0),
        dressCode: crew.dressCode || "",
        formality: crew.formality || "1",
      },
      construction: constructionEnabled
        ? {
            date: construction.date || date,
            time: construction.time || "",
            endTime: construction.endTime,
            globalRate: construction.globalRate === "" || construction.globalRate == null ? null : Number(construction.globalRate),
            description: construction.description || "",
          }
        : null,
    });
  };

  return (
    <div>
      <ErrorMsg text={error} />
      <input
        placeholder={t("eventNameLabel")}
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontWeight: 700 }}
      />
      <div style={{ marginBottom: 8 }}>
        <LocationInput value={location} onChange={setLocation} placeholder={t("locationPlaceholder")} />
      </div>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={t("descriptionPlaceholder")}
        rows={3}
        style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
      />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("dateLabel")}</div>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
        </div>
        <div style={{ flex: 1, minWidth: 110 }}>
          <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("startTimeLabel")}</div>
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
        </div>
        <div style={{ flex: 1, minWidth: 110 }}>
          <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("endTimeLabel")}</div>
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
        </div>
      </div>
      <input
        type="number"
        value={globalRate}
        onChange={(e) => setGlobalRate(e.target.value)}
        placeholder={t("globalRateLabel")}
        style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 16, boxSizing: "border-box" }}
      />

      <CrewRequirementsEditor crew={crew} onChange={setCrew} />

      <div style={{ marginTop: 16, borderTop: `1px dashed ${COLORS.border}`, paddingTop: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, cursor: "pointer", userSelect: "none", marginBottom: constructionEnabled ? 10 : 0 }}>
          <input type="checkbox" checked={constructionEnabled} onChange={(e) => setConstructionEnabled(e.target.checked)} style={{ cursor: "pointer" }} />
          <Wrench size={15} color={COLORS.brassDark} /> {t("constructionEnableLabel")}
        </label>
        {constructionEnabled && (
          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 130 }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("constructionDateLabel")}</div>
                <input type="date" value={construction.date || date} onChange={(e) => setConstruction({ ...construction, date: e.target.value })} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
              </div>
              <div style={{ flex: 1, minWidth: 110 }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("constructionStartTimeLabel")}</div>
                <input type="time" value={construction.time} onChange={(e) => setConstruction({ ...construction, time: e.target.value })} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
              </div>
              <div style={{ flex: 1, minWidth: 110 }}>
                <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 3 }}>{t("constructionEndTimeLabel")}</div>
                <input type="time" value={construction.endTime} onChange={(e) => setConstruction({ ...construction, endTime: e.target.value })} style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }} />
              </div>
            </div>
            <input
              type="number"
              value={construction.globalRate ?? ""}
              onChange={(e) => setConstruction({ ...construction, globalRate: e.target.value })}
              placeholder={t("constructionGlobalRateLabel")}
              style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box" }}
            />
            <textarea
              value={construction.description}
              onChange={(e) => setConstruction({ ...construction, description: e.target.value })}
              placeholder={t("constructionDescriptionPlaceholder")}
              rows={2}
              style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
            />
          </div>
        )}
      </div>

      <div style={{ marginTop: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: COLORS.warnBorder, marginBottom: 4, fontWeight: 700 }}>
          <MessageSquare size={13} /> {t("adminCommentsLabel")}
        </div>
        <textarea
          value={adminComments}
          onChange={(e) => setAdminComments(e.target.value)}
          placeholder={t("adminCommentsPlaceholder")}
          rows={2}
          style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.warnBorder}`, borderRadius: 7, marginBottom: 16, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical", background: COLORS.warnBg }}
        />
      </div>

      <Btn variant="brass" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>
        {submitLabel}
      </Btn>
    </div>
  );
}

// Admin-only first tab: dedicated event-creation page (replaces the old
// inline "new event" mini-form that used to live at the top of the events list).
function CreateEventTab({ onAddEvent, onGoToEvent }) {
  const { t } = useLang();
  const [success, setSuccess] = useState(false);
  const [lastEventId, setLastEventId] = useState(null);

  const handleSubmit = (eventData) => {
    const id = onAddEvent(eventData);
    setLastEventId(id);
    setSuccess(true);
  };

  return (
    <Card>
      <div className="title-font" style={{ fontSize: 18, marginBottom: 14 }}>{t("createEventTitle")}</div>
      {success && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", background: "#E8F0E9", border: `1px solid ${COLORS.green}`, borderRadius: 8, padding: "10px 14px", marginBottom: 14 }}>
          <span style={{ color: COLORS.green, fontWeight: 700, fontSize: 13 }}>{t("eventCreatedSuccess")}</span>
          <Btn small variant="green" onClick={() => onGoToEvent(lastEventId)}>{t("goToEvent")}</Btn>
        </div>
      )}
      <EventForm key={lastEventId || "new"} onSubmit={handleSubmit} submitLabel={t("createEventButton")} />
    </Card>
  );
}

// Shows the crew requirements for an event's detail pane. Regular workers
// only ever see role names (and the shared dress code) - never headcounts or
// formality, which are admin-only fields. A role that has reached its
// approved-worker cap is shown struck-through in red for everyone, so
// regular workers understand at a glance why it's no longer selectable when
// requesting to join.
function CrewSummary({ event, isAdmin }) {
  const { t } = useLang();
  const crew = event?.crew;
  if (!crew) return null;
  const roles = getEventRoleAvailability(event);
  if (!roles.length) return null;
  const FIcon = FORMALITY_DEFS[crew.formality]?.icon;

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.muted, marginBottom: 6 }}>{t("crewNeededLabel")}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 6 }}>
        {roles.map((r) => {
          const TypeIcon = r.icon;
          const label = r.isCustom ? r.label : t(r.labelKey);
          return (
            <div key={r.key}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <TypeIcon size={15} color={r.full ? COLORS.rust : COLORS.brassDark} />
                {isAdmin && <span className="mono" style={{ color: COLORS.muted, fontWeight: 700 }}>{r.approved}/{r.needed}</span>}
                <span style={{ fontWeight: 600, color: r.full ? COLORS.rust : COLORS.text, textDecoration: r.full ? "line-through" : "none" }}>
                  {label}
                </span>
              </div>
              {r.requirement && (
                <div style={{ fontSize: 11.5, color: COLORS.muted, marginTop: 1, marginRight: 23 }}>{r.requirement}</div>
              )}
            </div>
          );
        })}
      </div>
      {crew.dressCode && (
        <div style={{ fontSize: 12.5, color: COLORS.muted }}>{t("dressCodeLabel")}: {crew.dressCode}</div>
      )}
      {isAdmin && FIcon && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: COLORS.brassDark, marginTop: 4 }}>
          <FIcon size={12} /> {t(FORMALITY_DEFS[crew.formality].labelKey)}
        </div>
      )}
    </div>
  );
}

function EventsTab({ events, employees, activeEvent, setActiveEventId, onAddEvent, onRemoveEvent, onUpdateEvent, onAddRecord, onUpdateRecord, onRemoveRecord, isAdmin, session, rates, isFreelancer }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";
  const [editingEvent, setEditingEvent] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  // Tracks months whose collapse state has been explicitly flipped by the
  // user, away from the default (current/future months start expanded,
  // past months start collapsed) - so newly-appearing months always get the
  // right default without needing any upfront initialization.
  const [toggledMonths, setToggledMonths] = useState(() => new Set());
  const myEmployee = employees.find((e) => e.id === session.employeeId) || null;

  useEffect(() => {
    setEditingEvent(false);
  }, [activeEvent?.id]);

  const currentMonth = monthKey(todayISO());
  const isMonthExpandedByDefault = (mKey) => mKey >= currentMonth;
  const isMonthExpanded = (mKey) => {
    const byDefault = isMonthExpandedByDefault(mKey);
    return toggledMonths.has(mKey) ? !byDefault : byDefault;
  };
  const toggleMonth = (mKey) => {
    setToggledMonths((prev) => {
      const next = new Set(prev);
      if (next.has(mKey)) next.delete(mKey);
      else next.add(mKey);
      return next;
    });
  };

  const scopedEvents = onlyMine && session.employeeId
    ? events.filter((ev) => ev.records.some((r) => r.employeeId === session.employeeId))
    : events;
  const sortedEvents = [...scopedEvents].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const groupedEvents = groupByMonth(sortedEvents);

  return (
    <div>
      {!isAdmin && <TaxReminderBanner />}
      {!isAdmin && isFreelancer && <FreelancerReminderBanner />}
      <div className="events-grid">
      <div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {!isAdmin && (
            <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: COLORS.muted, cursor: "pointer", userSelect: "none" }}>
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} style={{ cursor: "pointer" }} />
              {t("showOnlyMyEvents")}
            </label>
          )}

          {groupedEvents.length === 0 ? (
            <div style={{ fontSize: 12.5, color: COLORS.muted, padding: "4px 2px" }}>
              {t("noUpcomingEvents")}{onlyMine ? t("joinedSuffix") : ""}.
            </div>
          ) : (
            groupedEvents.map(([mKey, evs]) => {
              const expanded = isMonthExpanded(mKey);
              return (
                <div key={mKey}>
                  <button
                    onClick={() => toggleMonth(mKey)}
                    style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: "none", border: "none", padding: "6px 2px", cursor: "pointer", color: COLORS.text, fontWeight: 700, fontSize: 12 }}
                  >
                    {expanded ? <ChevronUp size={13} color={COLORS.muted} /> : <ChevronDown size={13} color={COLORS.muted} />}
                    <span className="mono" style={{ fontSize: 11 }}>{monthLabel(mKey, locale)}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: COLORS.muted }}>({evs.length})</span>
                  </button>
                  {expanded && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4, marginBottom: 6 }}>
                      {evs.map((ev) => (
                        <EventListItem key={ev.id} ev={ev} active={activeEvent?.id === ev.id} isAdmin={isAdmin} onClick={() => setActiveEventId(ev.id)} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div>
        {!activeEvent ? (
          <EmptyState text={t("selectEventFromList")} />
        ) : (
          <Card className="punch-card">
            {editingEvent ? (
              <div style={{ marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
                <div className="title-font" style={{ fontSize: 16, marginBottom: 10 }}>{t("editEventTitle")}</div>
                <EventForm
                  initialEvent={activeEvent}
                  submitLabel={t("saveEventChanges")}
                  onSubmit={(patch) => {
                    onUpdateEvent(activeEvent.id, patch);
                    setEditingEvent(false);
                  }}
                />
                <Btn variant="ghost" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} onClick={() => setEditingEvent(false)}>
                  <X size={13} /> {t("cancel")}
                </Btn>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
                <div>
                  <div className="title-font" style={{ fontSize: 18 }}>{activeEvent.name}</div>
                  <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>
                    {fmtDate(activeEvent.date, locale)}{activeEvent.time ? ` · ${activeEvent.time}` : ""}{activeEvent.endTime ? `–${activeEvent.endTime}` : ""}
                  </div>
                  {activeEvent.location && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
                      <MapPin size={13} /> {activeEvent.location}
                    </div>
                  )}
                  {activeEvent.details && <div style={{ fontSize: 13, color: COLORS.text, marginTop: 6, whiteSpace: "pre-wrap" }}>{activeEvent.details}</div>}
                  {activeEvent.construction && (
                    <div style={{ marginTop: 8, background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5, maxWidth: 420 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: COLORS.brassDark, marginBottom: 3 }}>
                        <Wrench size={13} /> {t("constructionSectionTitle")}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: COLORS.muted }}>
                        {fmtDate(activeEvent.construction.date, locale)}{activeEvent.construction.time ? ` · ${activeEvent.construction.time}` : ""}{activeEvent.construction.endTime ? `–${activeEvent.construction.endTime}` : ""}
                      </div>
                      {activeEvent.construction.description && (
                        <div style={{ color: COLORS.text, marginTop: 4, whiteSpace: "pre-wrap" }}>{activeEvent.construction.description}</div>
                      )}
                    </div>
                  )}
                  {isAdmin && activeEvent.adminComments && (
                    <div style={{ marginTop: 8, background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5, maxWidth: 420 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: COLORS.warnBorder, marginBottom: 3 }}>
                        <MessageSquare size={13} /> {t("adminCommentsLabel")}
                      </div>
                      <div style={{ whiteSpace: "pre-wrap", color: COLORS.text }}>{activeEvent.adminComments}</div>
                    </div>
                  )}
                  <CrewSummary event={activeEvent} isAdmin={isAdmin} />
                </div>
                {isAdmin && (
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <Btn small variant="ghost" onClick={() => setEditingEvent(true)} title={t("editEventDetails")}><Pencil size={13} /></Btn>
                    <Btn small variant="danger" onClick={() => onRemoveEvent(activeEvent.id)}>
                      <Trash2 size={13} /> {t("deleteEvent")}
                    </Btn>
                  </div>
                )}
              </div>
            )}

            {!editingEvent && myEmployee && (
              <QuickClock
                event={activeEvent}
                employee={myEmployee}
                onAddRecord={onAddRecord}
                onUpdateRecord={onUpdateRecord}
                onRemoveRecord={onRemoveRecord}
              />
            )}

            {!editingEvent && !isAdmin && <ParticipantsList event={activeEvent} employees={employees} />}

            {!editingEvent && isAdmin && (
              <>
                <PendingJoinRequests
                  records={activeEvent.records.filter((r) => r.status === "pending")}
                  employees={employees}
                  event={activeEvent}
                  onApprove={(recId) => onUpdateRecord(activeEvent.id, recId, { status: "approved" })}
                  onReject={(recId) => onRemoveRecord(activeEvent.id, recId)}
                />

                <div style={{ marginBottom: 16 }}>
                  <EmployeeSearchAdd
                    employees={employees}
                    existingIds={activeEvent.records.map((r) => r.employeeId)}
                    onAdd={(employeeId) => onAddRecord(activeEvent.id, employeeId, false, "approved")}
                  />
                </div>

                {activeEvent.records.filter((r) => r.status !== "pending").length === 0 ? (
                  <EmptyState text={t("noApprovedWorkersYet")} />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                    {groupApprovedRecordsByRole(activeEvent).map((group) => (
                      <div key={group.key}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                          <group.icon size={15} color={COLORS.brassDark} />
                          <span className="title-font" style={{ fontWeight: 700, fontSize: 13.5 }}>
                            {group.labelKey ? t(group.labelKey) : group.label}
                          </span>
                          <span className="mono" style={{ fontSize: 11, color: COLORS.muted }}>({group.records.length})</span>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {group.records.map((rec) => (
                            <RecordRow
                              key={rec.id}
                              rec={rec}
                              employee={employees.find((e) => e.id === rec.employeeId)}
                              rate={rates?.[rec.employeeId]}
                              eventStartTime={rec.context === "construction" ? activeEvent.construction?.time : activeEvent.time}
                              onUpdate={(patch) => onUpdateRecord(activeEvent.id, rec.id, patch)}
                              onRemove={() => onRemoveRecord(activeEvent.id, rec.id)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        )}
      </div>
      </div>
    </div>
  );
}

// One row in the events list (used for both the current-month list and the
// collapsible history list below it). Shows a small badge with the pending
// join-request count so an admin notices without opening the event.
function EventListItem({ ev, active, onClick, isAdmin }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";
  const pendingCount = ev.records.filter((r) => r.status === "pending").length;
  const approvedCount = ev.records.filter((r) => r.status !== "pending").length;
  return (
    <div
      className="hoverable"
      onClick={onClick}
      style={{
        cursor: "pointer", padding: "10px 12px", borderRadius: 8,
        background: active ? COLORS.ink : "#fff",
        color: active ? COLORS.paper : COLORS.text,
        border: `1px solid ${active ? COLORS.ink : COLORS.border}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ev.name}</div>
        {isAdmin && pendingCount > 0 && (
          <span className="mono" style={{ fontSize: 10, background: COLORS.brass, color: "#fff", borderRadius: 20, padding: "2px 7px", flexShrink: 0 }}>
            {pendingCount}{t("pendingCountSuffix")}
          </span>
        )}
      </div>
      <div className="mono" style={{ fontSize: 11.5, opacity: 0.75 }}>
        {fmtDate(ev.date, locale)} · {approvedCount}{t("workersCountSuffix")}
      </div>
    </div>
  );
}

// Admin-only panel shown on an event's detail pane: workers who clicked
// "request to join" are held here, pending explicit approval, before they're
// allowed to clock in/out or appear in the normal roster/summary.
// Resolves what a pending record is actually requesting to join as, so an
// admin can see it before approving: the construction phase, one of the
// event's fixed crew roles, or a named custom role. Returns null if there's
// nothing to show (e.g. the event has no crew configured at all).
function resolveRecordRoleInfo(rec, event, t) {
  if (rec.context === "construction") {
    return { icon: Wrench, label: t("constructionLabel") };
  }
  if (rec.role) {
    if (CREW_TYPE_ORDER.includes(rec.role) && CREW_TYPE_DEFS[rec.role]) {
      return { icon: CREW_TYPE_DEFS[rec.role].icon, label: t(CREW_TYPE_DEFS[rec.role].labelKey) };
    }
    const custom = event?.crew?.customRoles?.find((r) => r.id === rec.role);
    if (custom) {
      return { icon: CREW_TYPE_DEFS.custom.icon, label: custom.label };
    }
  }
  return null;
}

function PendingJoinRequests({ records, employees, event, onApprove, onReject }) {
  const { t } = useLang();
  if (!records.length) return null;
  return (
    <div style={{ background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 9, padding: "12px 14px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 10, color: COLORS.warnBorder }}>
        <Hourglass size={14} /> {t("pendingApprovalTitle")} ({records.length})
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {records.map((rec) => {
          const emp = employees.find((e) => e.id === rec.employeeId);
          const roleInfo = resolveRecordRoleInfo(rec, event, t);
          return (
            <div key={rec.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "8px 12px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>{emp?.name || t("removedWorker")}</span>
                {roleInfo && (
                  <span className="mono" style={{ fontSize: 11, color: COLORS.brassDark, display: "flex", alignItems: "center", gap: 4 }}>
                    <roleInfo.icon size={11} /> {roleInfo.label}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <Btn small variant="green" onClick={() => onApprove(rec.id)}><Check size={13} /> {t("approve")}</Btn>
                <Btn small variant="danger" onClick={() => onReject(rec.id)}><X size={13} /> {t("reject")}</Btn>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaxReminderBanner() {
  const { t } = useLang();
  return (
    <div
      style={{
        background: COLORS.warnBg,
        border: `1px solid ${COLORS.warnBorder}`,
        borderRight: `4px solid ${COLORS.warnBorder}`,
        borderRadius: 8,
        padding: "12px 14px",
        marginBottom: 16,
        fontSize: 13.5,
        lineHeight: 1.6,
        color: COLORS.text,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 4 }}>
        {t("form101ReminderTitle")}
      </div>
      <div>
        {t("form101ReminderBody")}
      </div>
      <a
        href="https://tpz.link/zy46h"
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: COLORS.brassDark, fontWeight: 700, textDecoration: "underline", display: "inline-block", marginTop: 6 }}
      >
        https://tpz.link/zy46h
      </a>
    </div>
  );
}

// Shown only to freelancers (checked עצמאי at registration, or set later by an
// admin) - a separate reminder from the 101 banner above, since freelancers
// submit invoices/receipts instead of a 101 form.
function FreelancerReminderBanner() {
  const { t } = useLang();
  return (
    <div
      style={{
        background: "#E8F0E9",
        border: `1px solid ${COLORS.green}`,
        borderRight: `4px solid ${COLORS.green}`,
        borderRadius: 8,
        padding: "12px 14px",
        marginBottom: 16,
        fontSize: 13.5,
        lineHeight: 1.6,
        color: COLORS.text,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 4, color: COLORS.green }}>
        {t("freelancerReminderTitle")}
      </div>
      <div>
        {t("freelancerReminderBody")} <b>madgal.spirits@gmail.com</b>
      </div>
    </div>
  );
}

// Searchable combobox for adding a worker to an event: a single text field
// that both filters the list (as the admin types) and, once open, shows the
// matching names to click - replacing the old plain <select> which had no
// way to search a long roster. Workers already on the event are excluded.
function EmployeeSearchAdd({ employees, existingIds, onAdd }) {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const available = employees.filter((e) => !existingIds.includes(e.id));
  const q = query.trim().toLowerCase();
  const filtered = q ? available.filter((e) => e.name.toLowerCase().includes(q)) : available;

  const pick = (employeeId) => {
    onAdd(employeeId);
    setQuery("");
    setOpen(false);
    setHighlight(0);
  };

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <div style={{ position: "relative" }}>
        <Search size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)", pointerEvents: "none" }} />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setHighlight(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, filtered.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); if (filtered[highlight]) pick(filtered[highlight].id); }
            else if (e.key === "Escape") { setOpen(false); }
          }}
          placeholder={t("searchWorkerToAdd")}
          style={{ width: "100%", padding: "8px 32px 8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }}
        />
      </div>
      {open && (
        <div
          style={{
            position: "absolute", top: "100%", right: 0, left: 0, marginTop: 4, zIndex: 30,
            background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 8,
            maxHeight: 220, overflowY: "auto", boxShadow: "0 6px 16px rgba(0,0,0,0.12)",
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: "10px 12px", fontSize: 13, color: COLORS.muted }}>
              {available.length === 0 ? t("allWorkersAlready") : t("noMatchingWorkers")}
            </div>
          ) : (
            filtered.map((e, i) => (
              <div
                key={e.id}
                onMouseDown={(ev) => ev.preventDefault()}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => pick(e.id)}
                style={{
                  padding: "9px 12px", fontSize: 13.5, cursor: "pointer",
                  background: highlight === i ? COLORS.paperDeep : "#fff",
                  borderBottom: i < filtered.length - 1 ? `1px solid ${COLORS.border}` : "none",
                }}
              >
                {e.name}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function QuickClock({ event, employee, onAddRecord, onUpdateRecord, onRemoveRecord }) {
  const { t } = useLang();
  const myEventRecord = event.records.find((r) => r.employeeId === employee.id && (r.context || "event") === "event") || null;
  const hasConstruction = !!event.construction;
  const myConstructionRecord = hasConstruction
    ? event.records.find((r) => r.employeeId === employee.id && r.context === "construction") || null
    : null;

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{t("helloWave", { name: employee.name })}</div>
      <PartClockSection
        label={t("eventLabel")}
        icon={CalendarDays}
        event={event}
        employee={employee}
        contextKey="event"
        record={myEventRecord}
        onAddRecord={onAddRecord}
        onUpdateRecord={onUpdateRecord}
        onRemoveRecord={onRemoveRecord}
      />
      {hasConstruction && (
        <div style={{ marginTop: 10 }}>
          <PartClockSection
            label={t("constructionLabel")}
            icon={Wrench}
            event={event}
            employee={employee}
            contextKey="construction"
            record={myConstructionRecord}
            onAddRecord={onAddRecord}
            onUpdateRecord={onUpdateRecord}
            onRemoveRecord={onRemoveRecord}
          />
        </div>
      )}
    </div>
  );
}

function PartClockSection({ label, icon: SectionIcon, event, employee, contextKey, record, onAddRecord, onUpdateRecord, onRemoveRecord }) {
  const { t } = useLang();
  const isConstruction = contextKey === "construction";
  const [choosingRole, setChoosingRole] = useState(false);
  const [selectedRole, setSelectedRole] = useState("");

  if (!record) {
    const roles = isConstruction ? [] : getEventRoleAvailability(event);
    const availableRoles = roles.filter((r) => !r.full);
    const allFull = roles.length > 0 && availableRoles.length === 0;

    const startJoin = () => {
      if (isConstruction || roles.length === 0) {
        // Construction has no roles to pick from; an event with no crew
        // configured at all falls back to a direct join too.
        onAddRecord(event.id, employee.id, false, "pending", null, contextKey);
        return;
      }
      setChoosingRole(true);
    };

    const confirmJoin = () => {
      if (!selectedRole) return;
      onAddRecord(event.id, employee.id, false, "pending", selectedRole, contextKey);
      setChoosingRole(false);
      setSelectedRole("");
    };

    return (
      <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <SectionIcon size={15} color={COLORS.brassDark} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
            <div className="mono" style={{ fontSize: 11.5, color: COLORS.muted }}>{t("notJoinedYet")}</div>
          </div>
        </div>
        {choosingRole ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              style={{ padding: "7px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
            >
              <option value="">{t("selectRolePlaceholder")}</option>
              {availableRoles.map((r) => (
                <option key={r.key} value={r.key}>{r.isCustom ? r.label : t(r.labelKey)}</option>
              ))}
            </select>
            <Btn small variant="green" onClick={confirmJoin}><Check size={13} /> {t("confirmJoinRequest")}</Btn>
            <Btn small variant="ghost" onClick={() => { setChoosingRole(false); setSelectedRole(""); }}><X size={13} /> {t("cancel")}</Btn>
          </div>
        ) : allFull ? (
          <span style={{ fontSize: 12, color: COLORS.rust, fontWeight: 700 }}>{t("allRolesFullMessage")}</span>
        ) : (
          <Btn small variant="green" onClick={startJoin}>
            <LogIn size={13} /> {isConstruction ? t("joinConstructionButton") : t("requestToJoin")}
          </Btn>
        )}
      </div>
    );
  }

  // A request that hasn't been approved by an admin yet: no clock-in/out
  // controls at all, just a waiting state and a way to cancel the request.
  if (record.status === "pending") {
    return (
      <div style={{ background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 9, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Hourglass size={16} color={COLORS.warnBorder} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
            <div className="mono" style={{ fontSize: 11.5, color: COLORS.warnBorder }}>{t("pendingApprovalStatus")}</div>
          </div>
        </div>
        <button
          onClick={() => onRemoveRecord(event.id, record.id)}
          style={{ fontSize: 11.5, color: COLORS.rust, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
        >
          {t("cancelRequest")}
        </button>
      </div>
    );
  }

  const checkedIn = !!record.checkIn;
  const checkedOut = !!record.checkOut;

  const statusText = checkedOut
    ? `${t("finishedHoursPrefix")} ${recordHours(record).toFixed(2)} ${t("hoursSuffix")}`
    : checkedIn
    ? `${t("checkedInFromPrefix")}${record.checkIn}`
    : t("approvedNeedCheckIn");
  const statusColor = checkedOut ? COLORS.muted : checkedIn ? COLORS.green : COLORS.muted;

  return (
    <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "12px 14px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <SectionIcon size={15} color={COLORS.brassDark} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
            <div className="mono" style={{ fontSize: 11.5, color: statusColor }}>{statusText}</div>
          </div>
        </div>
        {!checkedIn && (
          <button
            onClick={() => onRemoveRecord(event.id, record.id)}
            style={{ fontSize: 11.5, color: COLORS.rust, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            {t("leaveEvent")}
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <TimeButton
          label={t("checkInLabel")}
          time={record.checkIn}
          enabled={!checkedIn}
          color="green"
          onClick={() => onUpdateRecord(event.id, record.id, { checkIn: nowTimeStr() })}
        />
        <TimeButton
          label={t("checkOutLabel")}
          time={record.checkOut}
          enabled={checkedIn && !checkedOut}
          color="red"
          onClick={() => onUpdateRecord(event.id, record.id, { checkOut: nowTimeStr() })}
        />
      </div>
    </div>
  );
}

function TimeButton({ label, time, enabled, color, onClick }) {
  const { t } = useLang();
  const activeStyle = color === "green"
    ? { background: COLORS.green, color: "#fff" }
    : { background: COLORS.rust, color: "#fff" };
  const disabledStyle = { background: "#DCD5C4", color: "#A39C8C" };

  return (
    <div style={{ flex: 1, minWidth: 160, display: "flex", alignItems: "center", gap: 8, background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: COLORS.muted }}>{label}</div>
        <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>{time || "—"}</div>
      </div>
      <button
        onClick={enabled ? onClick : undefined}
        disabled={!enabled}
        style={{
          border: "none", borderRadius: 7, fontWeight: 700, fontSize: 12.5,
          padding: "9px 14px", cursor: enabled ? "pointer" : "default", flexShrink: 0,
          ...(enabled ? activeStyle : disabledStyle),
        }}
      >
        {t("now")}
      </button>
    </div>
  );
}

function ParticipantsList({ event, employees }) {
  const { t } = useLang();
  const allJoined = event.records.filter((r) => r.status !== "pending");
  const eventJoined = allJoined.filter((r) => (r.context || "event") === "event");
  const constructionJoined = allJoined.filter((r) => r.context === "construction");

  if (!allJoined.length) {
    return <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 16 }}>{t("noWorkersJoinedYet")}</div>;
  }

  const renderChips = (records, defaultTime) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {records.map((r) => {
        const emp = employees.find((e) => e.id === r.employeeId);
        const arrival = r.arrivalTime || defaultTime;
        return (
          <span key={r.id} style={{ background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 20, padding: "6px 14px", fontSize: 13, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6 }}>
            {emp?.name || t("removedWorker")}
            {arrival && (
              <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: COLORS.brassDark, display: "inline-flex", alignItems: "center", gap: 3 }}>
                <Clock size={11} /> {arrival}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );

  return (
    <div style={{ marginBottom: 16 }}>
      {eventJoined.length > 0 && (
        <div style={{ marginBottom: constructionJoined.length ? 14 : 0 }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.muted, marginBottom: 8 }}>{t("workersJoined")}</div>
          {renderChips(eventJoined, event.time)}
        </div>
      )}
      {constructionJoined.length > 0 && (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, fontSize: 12.5, color: COLORS.muted, marginBottom: 8 }}>
            <Wrench size={13} /> {t("constructionWorkersGroup")}
          </div>
          {renderChips(constructionJoined, event.construction?.time)}
        </div>
      )}
    </div>
  );
}

function RecordRow({ rec, employee, rate, eventStartTime, onUpdate, onRemove }) {
  const { t } = useLang();
  const [expanded, setExpanded] = useState(false);
  const [manualMode, setManualMode] = useState(rec.manualHours != null);
  const hours = recordHours(rec);
  const isGlobal = rec.payMode === "global";
  const { hours: payHours, pay, effRate } = recordPay(rec, rate);
  const arrivalValue = rec.arrivalTime ?? eventStartTime ?? "";
  const isOverridden = rec.arrivalTime != null && rec.arrivalTime !== "";

  return (
    <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "10px 12px" }}>
      <div
        className="hoverable"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", borderRadius: 6 }}
        onClick={() => setExpanded((e) => !e)}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {expanded ? <ChevronUp size={14} color={COLORS.muted} /> : <ChevronDown size={14} color={COLORS.muted} />}
          <div style={{ fontWeight: 700, fontSize: 14 }}>{employee?.name || t("removedWorker")}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: COLORS.brassDark }}>
            {hours ? `${hours.toFixed(2)} ${t("hoursSuffix")}` : "—"}
          </div>
          {pay > 0 && (
            <div className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.green }}>₪{pay.toFixed(0)}</div>
          )}
          <Btn small variant="danger" onClick={(e) => { e.stopPropagation(); onRemove(); }}><Trash2 size={12} /></Btn>
        </div>
      </div>

      {expanded && (
      <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: COLORS.muted, display: "flex", alignItems: "center", gap: 3 }}><Clock size={12} /> {t("arrivalTimeLabel")}</span>
        <input
          type="time"
          value={arrivalValue}
          onChange={(e) => onUpdate({ arrivalTime: e.target.value })}
          style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 100 }}
        />
        {isOverridden ? (
          <button
            onClick={() => onUpdate({ arrivalTime: null })}
            style={{ fontSize: 11, color: COLORS.muted, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            {t("arrivalTimeReset")}
          </button>
        ) : (
          <span style={{ fontSize: 10.5, color: COLORS.muted }}>{t("arrivalTimeDefaultHint")}</span>
        )}
      </div>

      {!manualMode ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>{t("checkInLabelShort")}</span>
            <input
              type="time"
              value={rec.checkIn || ""}
              onChange={(e) => onUpdate({ checkIn: e.target.value })}
              style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 100 }}
            />
            {!rec.checkIn && (
              <Btn small variant="green" onClick={() => onUpdate({ checkIn: nowTimeStr() })}><LogIn size={11} /> {t("now")}</Btn>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>{t("checkOutLabelShort")}</span>
            <input
              type="time"
              value={rec.checkOut || ""}
              onChange={(e) => onUpdate({ checkOut: e.target.value })}
              style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 100 }}
            />
            {!rec.checkOut && (
              <Btn small variant="ghost" onClick={() => onUpdate({ checkOut: nowTimeStr() })}><LogOut size={11} /> {t("now")}</Btn>
            )}
          </div>
          <button
            onClick={() => { setManualMode(true); onUpdate({ manualHours: hours || "" }); }}
            style={{ fontSize: 11.5, color: COLORS.muted, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            {t("manualHoursEntry")}
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11.5, color: COLORS.muted }}>{t("totalHoursLabel")}</span>
          <input
            type="number"
            step="0.25"
            value={rec.manualHours ?? ""}
            onChange={(e) => onUpdate({ manualHours: e.target.value })}
            style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 90 }}
          />
          <button
            onClick={() => { setManualMode(false); onUpdate({ manualHours: null }); }}
            style={{ fontSize: 11.5, color: COLORS.muted, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            {t("backToClock")}
          </button>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: COLORS.muted }}>{t("payModeLabel")}</span>
        <Btn small variant={!isGlobal ? "green" : "ghost"} onClick={() => onUpdate({ payMode: "hourly" })}>{t("payHourly")}</Btn>
        <Btn small variant={isGlobal ? "green" : "ghost"} onClick={() => onUpdate({ payMode: "global" })}>{t("payGlobal")}</Btn>
        {isGlobal ? (
          <input
            type="number"
            value={rec.globalAmount ?? ""}
            onChange={(e) => onUpdate({ globalAmount: e.target.value })}
            placeholder={t("amountPlaceholder")}
            style={{ width: 90, padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
          />
        ) : (
          <>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>{t("rateForThisEvent")}</span>
            <input
              type="number"
              value={rec.hourlyRate ?? ""}
              onChange={(e) => onUpdate({ hourlyRate: e.target.value === "" ? null : e.target.value })}
              placeholder={rate ? String(rate) : t("noRate")}
              style={{ width: 80, padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
            />
            <span style={{ fontSize: 10.5, color: COLORS.muted }}>{t("rateOverrideHint")}</span>
          </>
        )}
        {pay > 0 && (
          <span className="mono" style={{ fontSize: 12, color: COLORS.green, fontWeight: 700 }}>
            {t("toPayLabel")} ₪{pay.toFixed(0)}{effRate ? ` (₪${effRate.toFixed(1)}/${t("hoursSuffix")})` : ""}{isGlobal ? ` · ${payHours.toFixed(2)} ${t("calculatedHoursSuffix")}` : ""}
          </span>
        )}
      </div>
      </div>
      )}
    </div>
  );
}

function SummaryTab({ events, employees, isAdmin, session, rates, payrollByEmployeeId }) {
  const { t } = useLang();
  const [sortDir, setSortDir] = useState("asc"); // asc | desc - alphabetical by name, same as the Workers tab
  const months = useMemo(() => {
    const set = new Set(events.map((e) => monthKey(e.date)));
    return Array.from(set).sort().reverse();
  }, [events]);

  const [selMonth, setSelMonth] = useState(months[0] || monthKey(todayISO()));

  useEffect(() => {
    if (months.length && !months.includes(selMonth)) setSelMonth(months[0]);
  }, [months]); // eslint-disable-line

  const monthEvents = events.filter((e) => monthKey(e.date) === selMonth);
  const perEmployee = useMemo(() => computeMonthSummary(events, selMonth, rates), [events, selMonth, rates]);

  const visibleEmployees = isAdmin ? employees : employees.filter((e) => e.id === session.employeeId);

  const totalHours = visibleEmployees.reduce((s, emp) => s + (perEmployee[emp.id]?.hours || 0), 0);
  const totalPay = isAdmin
    ? employees.reduce((s, emp) => s + (perEmployee[emp.id]?.pay || 0), 0)
    : 0;

  // Years available for the yearly export, derived from event dates.
  const years = useMemo(() => {
    const set = new Set(events.map((e) => (e.date || "").slice(0, 4)).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [events]);
  const [selYear, setSelYear] = useState(years[0] || String(new Date().getFullYear()));
  useEffect(() => {
    if (years.length && !years.includes(selYear)) setSelYear(years[0]);
  }, [years]); // eslint-disable-line

  const exportRows = useMemo(
    () => buildSummaryRows(visibleEmployees, perEmployee, payrollByEmployeeId, rates),
    [visibleEmployees, perEmployee, payrollByEmployeeId, rates]
  );

  const exportTitle = `דוח נוכחות מסכם לחישוב שכר - ${monthLabel(selMonth)}`;

  // Per-worker attendance-punch export in Michpal's standard file format
  // (see the spec shared in chat) - a raw CSV, no title/header rows, since
  // this file is meant to be imported into Michpal, not read by a person.
  const exportAttendanceForEmployee = (employeeId, employeeName) => {
    const rows = buildMichpalAttendanceRows(events, employeeId, selMonth);
    if (!rows.length) {
      alert(t("noAttendanceDataAlert"));
      return;
    }
    const safeName = (employeeName || "עובד").replace(/\s+/g, "_");
    exportAoaAsCSV(rows, `attendance-${safeName}-${selMonth}.csv`);
  };

  const exportCSV = () => {
    if (!exportRows.length) return;
    const headers = SUMMARY_COLUMNS.map((c) => (c.subLabel ? `${c.label} (${c.subLabel})` : c.label));
    exportAoaAsCSV(buildTitledAOA(exportTitle, headers, exportRows), `baristime-summary-${selMonth}.csv`);
  };

  const exportXLSX = () => {
    if (!exportRows.length) return;
    withExcelJS(async (ExcelJS) => {
      const wb = new ExcelJS.Workbook();
      addPayrollSheet(wb, monthLabel(selMonth) || "סיכום", exportTitle, SUMMARY_COLUMNS, exportRows);
      await downloadWorkbook(wb, `baristime-summary-${selMonth}.xlsx`);
    });
  };

  // Yearly export: every month of the selected year that has data gets its
  // own sheet (Excel) or its own block (CSV), each styled/laid out exactly
  // like the monthly export above.
  const yearMonthsWithData = useMemo(() => {
    return months.filter((m) => m.startsWith(selYear));
  }, [months, selYear]);

  const exportYearlyXLSX = () => {
    if (!yearMonthsWithData.length) return;
    withExcelJS(async (ExcelJS) => {
      const wb = new ExcelJS.Workbook();
      yearMonthsWithData
        .slice()
        .sort()
        .forEach((mKey) => {
          const monthPerEmployee = computeMonthSummary(events, mKey, rates);
          const empList = isAdmin ? employees : employees.filter((e) => e.id === session.employeeId);
          const rows = buildSummaryRows(empList, monthPerEmployee, payrollByEmployeeId, rates);
          if (!rows.length) return;
          const label = monthLabel(mKey);
          const sheetTitle = label.split(" ")[0] || mKey;
          addPayrollSheet(wb, sheetTitle, `דוח נוכחות מסכם לחישוב שכר - ${label}`, SUMMARY_COLUMNS, rows);
        });
      if (!wb.worksheets.length) {
        alert(t("noDataForYearAlert"));
        return;
      }
      await downloadWorkbook(wb, `baristime-summary-${selYear}.xlsx`);
    });
  };

  const exportYearlyCSV = () => {
    if (!yearMonthsWithData.length) return;
    const headers = ["חודש", ...SUMMARY_COLUMNS.map((c) => (c.subLabel ? `${c.label} (${c.subLabel})` : c.label))];
    const allRows = [];
    yearMonthsWithData
      .slice()
      .sort()
      .forEach((mKey) => {
        const monthPerEmployee = computeMonthSummary(events, mKey, rates);
        const empList = isAdmin ? employees : employees.filter((e) => e.id === session.employeeId);
        const rows = buildSummaryRows(empList, monthPerEmployee, payrollByEmployeeId, rates);
        rows.forEach((row) => allRows.push([monthLabel(mKey), ...row]));
      });
    if (!allRows.length) {
      alert(t("noDataForYearAlert"));
      return;
    }
    const aoa = buildTitledAOA(`דוח נוכחות שנתי לחישוב שכר - ${selYear}`, headers, allRows);
    exportAoaAsCSV(aoa, `baristime-summary-${selYear}.csv`);
  };

  return (
    <div>
      <Card style={{ marginBottom: 14, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{t("monthLabel")}</span>
          <select
            value={selMonth}
            onChange={(e) => setSelMonth(e.target.value)}
            style={{ padding: "7px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
          >
            {months.length === 0 && <option value={selMonth}>{monthLabel(selMonth)}</option>}
            {months.map((m) => (
              <option key={m} value={m}>{monthLabel(m)}</option>
            ))}
          </select>
          {isAdmin && (
            <>
              <Btn variant="ghost" small onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}>
                <ArrowUpDown size={13} /> {t("sortLabel")} {sortDir === "asc" ? t("sortAsc") : t("sortDesc")}
              </Btn>
              <Btn variant="ghost" small onClick={exportCSV}>
                <Download size={13} /> CSV
              </Btn>
              <Btn variant="ghost" small onClick={exportXLSX}>
                <Download size={13} /> Excel
              </Btn>
            </>
          )}
        </div>
        <div className="mono" style={{ fontSize: 13, color: COLORS.muted }}>
          {monthEvents.length} {monthEvents.length === 1 ? t("eventDaySingular") : t("eventDayPlural")} · סה"כ {totalHours.toFixed(2)} {t("hoursSuffix")}{isAdmin && totalPay > 0 ? ` · ₪${totalPay.toFixed(0)}` : ""}
        </div>
      </Card>

      {isAdmin && (
        <Card style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{t("yearlyReportLabel")}</span>
          <select
            value={selYear}
            onChange={(e) => setSelYear(e.target.value)}
            style={{ padding: "7px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
          >
            {years.length === 0 && <option value={selYear}>{selYear}</option>}
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <span style={{ fontSize: 12, color: COLORS.muted }}>({yearMonthsWithData.length}{t("monthsWithDataSuffix")})</span>
          <Btn variant="ghost" small onClick={exportYearlyCSV}>
            <Download size={13} /> CSV שנתי
          </Btn>
          <Btn variant="ghost" small onClick={exportYearlyXLSX}>
            <Download size={13} /> Excel שנתי (גיליון לכל חודש)
          </Btn>
        </Card>
      )}

      {visibleEmployees.length === 0 || visibleEmployees.every((emp) => !perEmployee[emp.id]) ? (
        <EmptyState text={t("noDataThisMonth")} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visibleEmployees
            .filter((emp) => perEmployee[emp.id])
            .sort((a, b) => (sortDir === "asc" ? a.name.localeCompare(b.name, "he") : b.name.localeCompare(a.name, "he")))
            .map((emp) => (
              <SummaryRow
                key={emp.id}
                employee={emp}
                data={perEmployee[emp.id]}
                showPay={isAdmin}
                onExportAttendance={isAdmin ? () => exportAttendanceForEmployee(emp.id, emp.name) : null}
              />
            ))}
        </div>
      )}
    </div>
  );
}

function SummaryRow({ employee, data, showPay, onExportAttendance }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";
  const [open, setOpen] = useState(false);
  const avgPerDay = data.dayCount ? data.hours / data.dayCount : 0;
  const avgHourlyRate = data.hours ? data.pay / data.hours : null;

  return (
    <Card style={{ padding: "14px 18px" }}>
      <div className="hoverable" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", borderRadius: 6 }} onClick={() => setOpen((o) => !o)}>
        <div style={{ fontWeight: 700 }} className="title-font">{employee.name}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div className="mono" style={{ fontSize: 12.5, color: COLORS.muted }}>
            {data.dayCount} {data.dayCount === 1 ? t("workDaySingular") : t("workDayPlural")}
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: COLORS.brassDark }}>
            {data.hours.toFixed(2)} {t("hoursSuffix")}
          </div>
          {showPay && data.pay > 0 && <div className="mono" style={{ fontSize: 13, color: COLORS.green, fontWeight: 700 }}>₪{data.pay.toFixed(0)}</div>}
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, display: "flex", flexDirection: "column", gap: 6 }}>
          {data.byEvent.map((ev, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>{ev.eventName} · {fmtDate(ev.date, locale)}</span>
              <span className="mono">
                {ev.hours.toFixed(2)} {t("hoursSuffix")}
                {showPay && ev.effRate ? ` · ₪${ev.effRate.toFixed(1)}/${t("perHour")}` : ""}
                {showPay && ev.pay > 0 ? ` · ₪${ev.pay.toFixed(0)}` : ""}
              </span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted, marginTop: 4, paddingTop: 6, borderTop: `1px dashed ${COLORS.border}` }}>
            <span>{t("averagePerDay")}</span>
            <span className="mono">{avgPerDay.toFixed(2)} {t("hoursSuffix")}</span>
          </div>
          {showPay && avgHourlyRate != null && (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>{t("averageHourlyRate")}</span>
              <span className="mono">₪{avgHourlyRate.toFixed(1)}/{t("perHour")}</span>
            </div>
          )}
          {onExportAttendance && (
            <div style={{ marginTop: 4, paddingTop: 8, borderTop: `1px dashed ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
              <Btn small variant="ghost" onClick={onExportAttendance}>
                <Download size={12} /> {t("exportAttendanceFile")}
              </Btn>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
