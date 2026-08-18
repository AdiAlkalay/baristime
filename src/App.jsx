import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Plus, Trash2, Users, CalendarDays, FileBarChart, X, LogIn, LogOut, Pencil, Check, ShieldCheck, UserCircle, ArrowRight, Search, ArrowUpDown, Download, ChevronDown, ChevronUp, FileText, Upload, AlertTriangle, Hourglass, Bell, BellOff, BellRing, Globe } from "lucide-react";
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

function fmtDate(d) {
  return new Date(d).toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" });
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

function monthLabel(key) {
  if (!key) return "";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("he-IL", { month: "long", year: "numeric" });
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
  const monthEvents = events.filter((e) => monthKey(e.date) === selMonth);
  const map = {};
  for (const ev of monthEvents) {
    for (const rec of ev.records) {
      if (rec.status === "pending") continue;
      const { hours, pay, effRate } = recordPay(rec, rates?.[rec.employeeId]);
      if (!map[rec.employeeId]) map[rec.employeeId] = { hours: 0, pay: 0, byEvent: [], days: new Set() };
      const entry = map[rec.employeeId];
      entry.hours += hours;
      entry.pay += pay;
      entry.byEvent.push({ eventName: ev.name, date: ev.date, hours, pay, effRate });
      entry.days.add(ev.date);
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

  const addEvent = useCallback((name, date) => {
    const id = uid();
    setData((d) => ({ ...d, events: [{ id, name, date, details: "", records: [] }, ...d.events] }));
    setActiveEventId(id);
  }, []);

  const removeEvent = useCallback((id) => {
    setData((d) => ({ ...d, events: d.events.filter((e) => e.id !== id) }));
    setActiveEventId((cur) => (cur === id ? null : cur));
  }, []);

  const updateEvent = useCallback((id, patch) => {
    setData((d) => ({ ...d, events: d.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  }, []);

  const addRecord = useCallback(async (eventId, employeeId, autoCheckIn, status) => {
    // Snapshot the employee's CURRENT default rate onto the new record right
    // now, so a later change to their default rate never retroactively
    // changes pay for this event. Admin already has the live rates map;
    // a regular user self-joining reads only their own rate doc (allowed by
    // the security rules specifically for that one document).
    let hourlyRate = isAdmin ? (rates?.[employeeId] ?? null) : null;
    if (!isAdmin) {
      hourlyRate = await fetchEmployeeRate(employeeId);
    }
    setData((d) => ({
      ...d,
      events: d.events.map((e) =>
        e.id === eventId
          ? { ...e, records: [...e.records, { id: uid(), employeeId, status: status || "approved", checkIn: autoCheckIn ? nowTimeStr() : null, checkOut: null, manualHours: null, payMode: "hourly", globalAmount: null, hourlyRate }] }
          : e
      ),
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
                עצמאי
              </span>
            )}
            {note && (
              <span title="יש הערת מנהל על עובד/ת זה" style={{ display: "flex", alignItems: "center" }}>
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
                placeholder="תעריף לשעה"
                style={{ width: 120, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
              />
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: COLORS.muted, marginRight: 20 }} className="mono">
              {rate ? `₪${rate} לשעה` : "ללא תעריף"}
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
            <Btn small variant="ghost" onClick={() => setEditing(true)} title="עריכת תעריף">
              <Pencil size={13} />
            </Btn>
          )}
          <Btn small variant="ghost" onClick={onEdit} title="עריכת פרטי עובד/ת">
            <Users size={13} />
          </Btn>
          <Btn small variant="danger" onClick={onRemove} title="הסרת עובד מהרשימה">
            <Trash2 size={13} />
          </Btn>
        </div>
      </div>

      {expanded && !editing && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${COLORS.border}` }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13, marginBottom: 10 }}>
            <div><span style={{ color: COLORS.muted }}>טלפון: </span>{payroll?.phone || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>תעריף: </span>{rate ? `₪${rate}` : "—"}</div>
            <div><span style={{ color: COLORS.muted }}>מספר בנק: </span>{payroll?.bankNumber || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>מספר סניף: </span>{payroll?.branchNumber || "—"}</div>
            <div><span style={{ color: COLORS.muted }}>מספר חשבון: </span>{payroll?.accountNumber || "—"}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <FileText size={14} color={payroll?.form101Url ? COLORS.green : COLORS.muted} />
            {payroll?.form101Url ? (
              <a href={payroll.form101Url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.brassDark, fontWeight: 700, textDecoration: "underline" }}>
                {payroll.form101FileName || "צפייה בטופס 101"}
              </a>
            ) : (
              <span style={{ color: COLORS.muted }}>טופס 101 לא הועלה</span>
            )}
          </div>
          {!payroll && <div style={{ color: COLORS.muted, marginTop: 8 }}>העובד/ת טרם השלימ/ה פרטים אישיים.</div>}

          <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: COLORS.muted }}>הערת מנהל (פרטי)</span>
              {!editingNote && (
                <button
                  onClick={() => setEditingNote(true)}
                  style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", color: COLORS.brassDark, fontSize: 12, cursor: "pointer", padding: 0 }}
                >
                  <Pencil size={12} /> {note ? "עריכה" : "הוספת הערה"}
                </button>
              )}
            </div>
            {editingNote ? (
              <div>
                <textarea
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="הערה פרטית על העובד/ת — נראית למנהלים בלבד..."
                  rows={3}
                  autoFocus
                  style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <Btn small variant="green" onClick={saveNote}><Check size={12} /> שמירה</Btn>
                  <Btn small variant="ghost" onClick={() => { setNoteInput(note || ""); setEditingNote(false); }}><X size={12} /> ביטול</Btn>
                </div>
              </div>
            ) : note ? (
              <div style={{ fontWeight: 700, fontSize: 13.5, color: COLORS.text, whiteSpace: "pre-wrap" }}>{note}</div>
            ) : (
              <div style={{ fontSize: 12.5, color: COLORS.muted }}>אין הערות על עובד/ת זה.</div>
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

function EventsTab({ events, employees, activeEvent, setActiveEventId, onAddEvent, onRemoveEvent, onUpdateEvent, onAddRecord, onUpdateRecord, onRemoveRecord, isAdmin, session, rates, isFreelancer }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(todayISO());
  const [editingEvent, setEditingEvent] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const myEmployee = employees.find((e) => e.id === session.employeeId) || null;

  useEffect(() => {
    setEditingEvent(false);
  }, [activeEvent?.id]);

  const startEditEvent = () => {
    setEditName(activeEvent.name);
    setEditDetails(activeEvent.details || "");
    setEditingEvent(true);
  };

  const saveEditEvent = () => {
    if (!editName.trim()) return;
    onUpdateEvent(activeEvent.id, { name: editName.trim(), details: editDetails });
    setEditingEvent(false);
  };

  // Ordering the events pane: the current month AND any future months are
  // shown by default (so upcoming/planned events are never hidden), with
  // only genuinely PAST months tucked under a collapsed "event history"
  // section - so the list doesn't grow unbounded as more events pile up.
  const currentMonth = monthKey(todayISO());
  const scopedEvents = onlyMine && session.employeeId
    ? events.filter((ev) => ev.records.some((r) => r.employeeId === session.employeeId))
    : events;
  const sortByDateDesc = (list) => [...list].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const upcomingEvents = sortByDateDesc(scopedEvents.filter((ev) => monthKey(ev.date) >= currentMonth));
  const historyEvents = sortByDateDesc(scopedEvents.filter((ev) => monthKey(ev.date) < currentMonth));

  return (
    <div>
      {!isAdmin && <TaxReminderBanner />}
      {!isAdmin && isFreelancer && <FreelancerReminderBanner />}
      <div className="events-grid">
      <div>
        {isAdmin && (
          <Card style={{ marginBottom: 14 }}>
            <div className="title-font" style={{ fontSize: 16, marginBottom: 10 }}>אירוע חדש</div>
            <input
              placeholder="שם האירוע"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box" }}
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 10, boxSizing: "border-box" }}
            />
            <Btn
              variant="brass"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => {
                if (!name.trim()) return;
                onAddEvent(name.trim(), date);
                setName("");
              }}
            >
              <Plus size={15} /> צור אירוע
            </Btn>
          </Card>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {!isAdmin && (
            <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: COLORS.muted, cursor: "pointer", userSelect: "none" }}>
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} style={{ cursor: "pointer" }} />
              הצג רק אירועים שהצטרפתי אליהם
            </label>
          )}

          <div style={{ fontWeight: 700, fontSize: 11.5, color: COLORS.muted, marginTop: 4 }}>
            אירועים קרובים
          </div>
          {upcomingEvents.length === 0 ? (
            <div style={{ fontSize: 12.5, color: COLORS.muted, padding: "4px 2px" }}>
              אין אירועים קרובים{onlyMine ? " שהצטרפת אליהם" : ""}.
            </div>
          ) : (
            groupByMonth(upcomingEvents).map(([mKey, evs]) => (
              <div key={mKey}>
                <div className="mono" style={{ fontSize: 10.5, color: COLORS.muted, margin: "8px 2px 4px" }}>
                  {monthLabel(mKey)}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {evs.map((ev) => (
                    <EventListItem key={ev.id} ev={ev} active={activeEvent?.id === ev.id} isAdmin={isAdmin} onClick={() => setActiveEventId(ev.id)} />
                  ))}
                </div>
              </div>
            ))
          )}

          {historyEvents.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button
                onClick={() => setHistoryOpen((o) => !o)}
                style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: "none", border: "none", padding: "6px 2px", cursor: "pointer", color: COLORS.text, fontWeight: 700, fontSize: 12.5 }}
              >
                {historyOpen ? <ChevronUp size={14} color={COLORS.muted} /> : <ChevronDown size={14} color={COLORS.muted} />}
                היסטוריית אירועים ({historyEvents.length})
              </button>
              {historyOpen && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                  {historyEvents.map((ev) => (
                    <EventListItem key={ev.id} ev={ev} active={activeEvent?.id === ev.id} isAdmin={isAdmin} onClick={() => setActiveEventId(ev.id)} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div>
        {!activeEvent ? (
          <EmptyState text="בחרי אירוע מהרשימה." />
        ) : (
          <Card className="punch-card">
            {editingEvent ? (
              <div style={{ marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontWeight: 700 }}
                />
                <textarea
                  value={editDetails}
                  onChange={(e) => setEditDetails(e.target.value)}
                  placeholder="פרטים נוספים על האירוע (מיקום, הערות וכו')"
                  rows={3}
                  style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <Btn small variant="green" onClick={saveEditEvent}><Check size={13} /> שמירה</Btn>
                  <Btn small variant="ghost" onClick={() => setEditingEvent(false)}><X size={13} /> ביטול</Btn>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
                <div>
                  <div className="title-font" style={{ fontSize: 18 }}>{activeEvent.name}</div>
                  <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>{fmtDate(activeEvent.date)}</div>
                  {activeEvent.details && <div style={{ fontSize: 13, color: COLORS.text, marginTop: 6, whiteSpace: "pre-wrap" }}>{activeEvent.details}</div>}
                </div>
                {isAdmin && (
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <Btn small variant="ghost" onClick={startEditEvent}><Pencil size={13} /></Btn>
                    <Btn small variant="danger" onClick={() => onRemoveEvent(activeEvent.id)}>
                      <Trash2 size={13} /> מחק אירוע
                    </Btn>
                  </div>
                )}
              </div>
            )}

            {myEmployee && (
              <QuickClock
                event={activeEvent}
                employee={myEmployee}
                onAddRecord={onAddRecord}
                onUpdateRecord={onUpdateRecord}
                onRemoveRecord={onRemoveRecord}
              />
            )}

            {!isAdmin && <ParticipantsList event={activeEvent} employees={employees} />}

            {isAdmin && (
              <>
                <PendingJoinRequests
                  records={activeEvent.records.filter((r) => r.status === "pending")}
                  employees={employees}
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
                  <EmptyState text="אין עדיין עובדים מאושרים באירוע זה." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {activeEvent.records.filter((r) => r.status !== "pending").map((rec) => (
                      <RecordRow
                        key={rec.id}
                        rec={rec}
                        employee={employees.find((e) => e.id === rec.employeeId)}
                        rate={rates?.[rec.employeeId]}
                        onUpdate={(patch) => onUpdateRecord(activeEvent.id, rec.id, patch)}
                        onRemove={() => onRemoveRecord(activeEvent.id, rec.id)}
                      />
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
            {pendingCount} ממתינים
          </span>
        )}
      </div>
      <div className="mono" style={{ fontSize: 11.5, opacity: 0.75 }}>
        {fmtDate(ev.date)} · {approvedCount} עובדים
      </div>
    </div>
  );
}

// Admin-only panel shown on an event's detail pane: workers who clicked
// "request to join" are held here, pending explicit approval, before they're
// allowed to clock in/out or appear in the normal roster/summary.
function PendingJoinRequests({ records, employees, onApprove, onReject }) {
  if (!records.length) return null;
  return (
    <div style={{ background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 9, padding: "12px 14px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 10, color: COLORS.warnBorder }}>
        <Hourglass size={14} /> בקשות הצטרפות ממתינות לאישור ({records.length})
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {records.map((rec) => {
          const emp = employees.find((e) => e.id === rec.employeeId);
          return (
            <div key={rec.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "8px 12px" }}>
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>{emp?.name || "עובד"}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <Btn small variant="green" onClick={() => onApprove(rec.id)}><Check size={13} /> אישור</Btn>
                <Btn small variant="danger" onClick={() => onReject(rec.id)}><X size={13} /> דחייה</Btn>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaxReminderBanner() {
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
        חשוב! לוודא שמילאתם 101
      </div>
      <div>
        לסמן שאתם עובד יומי ושאין לכם עבודה נוספת או לשלוח את תיאום המס שלכם על מנת להוציא לכם תלוש (עדי 0543466626)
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
        תזכורת לעצמאים
      </div>
      <div>
        נא לשלוח חשבונית/קבלה למייל <b>madgal.spirits@gmail.com</b>
      </div>
    </div>
  );
}

// Searchable combobox for adding a worker to an event: a single text field
// that both filters the list (as the admin types) and, once open, shows the
// matching names to click - replacing the old plain <select> which had no
// way to search a long roster. Workers already on the event are excluded.
function EmployeeSearchAdd({ employees, existingIds, onAdd }) {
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
          placeholder="חיפוש עובד להוספה לאירוע…"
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
              {available.length === 0 ? "כל העובדים כבר באירוע" : "לא נמצאו עובדים תואמים"}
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
  const myRecord = event.records.find((r) => r.employeeId === employee.id) || null;

  if (!myRecord) {
    return (
      <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "14px 16px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>שלום {employee.name} 👋</div>
          <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>עדיין לא הצטרפת לאירוע זה</div>
        </div>
        <Btn variant="green" onClick={() => onAddRecord(event.id, employee.id, false, "pending")}>
          <LogIn size={15} /> בקשת הצטרפות לאירוע
        </Btn>
      </div>
    );
  }

  // A request that hasn't been approved by an admin yet: no clock-in/out
  // controls at all, just a waiting state and a way to cancel the request.
  if (myRecord.status === "pending") {
    return (
      <div style={{ background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 9, padding: "14px 16px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Hourglass size={18} color={COLORS.warnBorder} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>שלום {employee.name} 👋</div>
            <div className="mono" style={{ fontSize: 12, color: COLORS.warnBorder }}>הבקשה שלך להצטרפות ממתינה לאישור מנהל</div>
          </div>
        </div>
        <button
          onClick={() => onRemoveRecord(event.id, myRecord.id)}
          style={{ fontSize: 12, color: COLORS.rust, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
        >
          ביטול הבקשה
        </button>
      </div>
    );
  }

  const checkedIn = !!myRecord.checkIn;
  const checkedOut = !!myRecord.checkOut;

  const statusText = checkedOut
    ? `סיימת: ${recordHours(myRecord).toFixed(2)} שעות`
    : checkedIn
    ? `רשומ/ה בכניסה מ־${myRecord.checkIn}`
    : "הבקשה אושרה — עכשיו צריך לרשום כניסה";
  const statusColor = checkedOut ? COLORS.muted : checkedIn ? COLORS.green : COLORS.muted;

  return (
    <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "14px 16px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>שלום {employee.name} 👋</div>
          <div className="mono" style={{ fontSize: 12, color: statusColor }}>{statusText}</div>
        </div>
        {!checkedIn && (
          <button
            onClick={() => onRemoveRecord(event.id, myRecord.id)}
            style={{ fontSize: 12, color: COLORS.rust, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            עזיבת האירוע
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <TimeButton
          label="שעת כניסה"
          time={myRecord.checkIn}
          enabled={!checkedIn}
          color="green"
          onClick={() => onUpdateRecord(event.id, myRecord.id, { checkIn: nowTimeStr() })}
        />
        <TimeButton
          label="שעת יציאה"
          time={myRecord.checkOut}
          enabled={checkedIn && !checkedOut}
          color="red"
          onClick={() => onUpdateRecord(event.id, myRecord.id, { checkOut: nowTimeStr() })}
        />
      </div>
    </div>
  );
}

function TimeButton({ label, time, enabled, color, onClick }) {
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
        עכשיו
      </button>
    </div>
  );
}

function ParticipantsList({ event, employees }) {
  const joined = event.records.filter((r) => r.status !== "pending");
  if (!joined.length) {
    return <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 16 }}>עדיין אין עובדים שהצטרפו לאירוע זה.</div>;
  }
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.muted, marginBottom: 8 }}>עובדים שהצטרפו לאירוע</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {joined.map((r) => {
          const emp = employees.find((e) => e.id === r.employeeId);
          return (
            <span key={r.id} style={{ background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 20, padding: "6px 14px", fontSize: 13, fontWeight: 600 }}>
              {emp?.name || "עובד שהוסר"}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function RecordRow({ rec, employee, rate, onUpdate, onRemove }) {
  const [manualMode, setManualMode] = useState(rec.manualHours != null);
  const hours = recordHours(rec);
  const isGlobal = rec.payMode === "global";
  const { hours: payHours, pay, effRate } = recordPay(rec, rate);

  return (
    <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "10px 12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{employee?.name || "עובד שהוסר"}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: COLORS.brassDark }}>
            {hours ? `${hours.toFixed(2)} שעות` : "—"}
          </div>
          <Btn small variant="danger" onClick={onRemove}><Trash2 size={12} /></Btn>
        </div>
      </div>

      {!manualMode ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>כניסה</span>
            <input
              type="time"
              value={rec.checkIn || ""}
              onChange={(e) => onUpdate({ checkIn: e.target.value })}
              style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 100 }}
            />
            {!rec.checkIn && (
              <Btn small variant="green" onClick={() => onUpdate({ checkIn: nowTimeStr() })}><LogIn size={11} /> עכשיו</Btn>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>יציאה</span>
            <input
              type="time"
              value={rec.checkOut || ""}
              onChange={(e) => onUpdate({ checkOut: e.target.value })}
              style={{ padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6, width: 100 }}
            />
            {!rec.checkOut && (
              <Btn small variant="ghost" onClick={() => onUpdate({ checkOut: nowTimeStr() })}><LogOut size={11} /> עכשיו</Btn>
            )}
          </div>
          <button
            onClick={() => { setManualMode(true); onUpdate({ manualHours: hours || "" }); }}
            style={{ fontSize: 11.5, color: COLORS.muted, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}
          >
            הזנת שעות ידנית
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11.5, color: COLORS.muted }}>סה"כ שעות</span>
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
            חזרה לשעון כניסה/יציאה
          </button>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: COLORS.muted }}>אופן תשלום:</span>
        <Btn small variant={!isGlobal ? "green" : "ghost"} onClick={() => onUpdate({ payMode: "hourly" })}>לפי שעה</Btn>
        <Btn small variant={isGlobal ? "green" : "ghost"} onClick={() => onUpdate({ payMode: "global" })}>סכום גלובלי</Btn>
        {isGlobal ? (
          <input
            type="number"
            value={rec.globalAmount ?? ""}
            onChange={(e) => onUpdate({ globalAmount: e.target.value })}
            placeholder="סכום ב-₪"
            style={{ width: 90, padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
          />
        ) : (
          <>
            <span style={{ fontSize: 11.5, color: COLORS.muted }}>תעריף לאירוע זה:</span>
            <input
              type="number"
              value={rec.hourlyRate ?? ""}
              onChange={(e) => onUpdate({ hourlyRate: e.target.value === "" ? null : e.target.value })}
              placeholder={rate ? String(rate) : "ללא תעריף"}
              style={{ width: 80, padding: "5px 7px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
            />
            <span style={{ fontSize: 10.5, color: COLORS.muted }}>(עדכון לאירוע זה בלבד, לא משנה את ברירת המחדל לעתיד)</span>
          </>
        )}
        {pay > 0 && (
          <span className="mono" style={{ fontSize: 12, color: COLORS.green, fontWeight: 700 }}>
            לתשלום: ₪{pay.toFixed(0)}{effRate ? ` (₪${effRate.toFixed(1)}/שעה)` : ""}{isGlobal ? ` · ${payHours.toFixed(2)} שעות מחושבות (סכום ÷ תעריף)` : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function SummaryTab({ events, employees, isAdmin, session, rates, payrollByEmployeeId }) {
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
      alert("אין נתוני שעון כניסה/יציאה לעובד/ת זה בחודש זה.");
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
        alert("אין נתונים לשנה זו.");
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
      alert("אין נתונים לשנה זו.");
      return;
    }
    const aoa = buildTitledAOA(`דוח נוכחות שנתי לחישוב שכר - ${selYear}`, headers, allRows);
    exportAoaAsCSV(aoa, `baristime-summary-${selYear}.csv`);
  };

  return (
    <div>
      <Card style={{ marginBottom: 14, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>חודש:</span>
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
                <ArrowUpDown size={13} /> מיון {sortDir === "asc" ? "א-ת" : "ת-א"}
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
          {monthEvents.length} {monthEvents.length === 1 ? "יום אירוע" : "ימי אירועים"} · סה"כ {totalHours.toFixed(2)} שעות{isAdmin && totalPay > 0 ? ` · ₪${totalPay.toFixed(0)}` : ""}
        </div>
      </Card>

      {isAdmin && (
        <Card style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>דוח שנתי:</span>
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
          <span style={{ fontSize: 12, color: COLORS.muted }}>({yearMonthsWithData.length} חודשים עם נתונים)</span>
          <Btn variant="ghost" small onClick={exportYearlyCSV}>
            <Download size={13} /> CSV שנתי
          </Btn>
          <Btn variant="ghost" small onClick={exportYearlyXLSX}>
            <Download size={13} /> Excel שנתי (גיליון לכל חודש)
          </Btn>
        </Card>
      )}

      {visibleEmployees.length === 0 || visibleEmployees.every((emp) => !perEmployee[emp.id]) ? (
        <EmptyState text="אין נתונים לחודש זה עדיין." />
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
  const [open, setOpen] = useState(false);
  const avgPerDay = data.dayCount ? data.hours / data.dayCount : 0;
  const avgHourlyRate = data.hours ? data.pay / data.hours : null;

  return (
    <Card style={{ padding: "14px 18px" }}>
      <div className="hoverable" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", borderRadius: 6 }} onClick={() => setOpen((o) => !o)}>
        <div style={{ fontWeight: 700 }} className="title-font">{employee.name}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div className="mono" style={{ fontSize: 12.5, color: COLORS.muted }}>
            {data.dayCount} {data.dayCount === 1 ? "יום עבודה" : "ימי עבודה"}
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: COLORS.brassDark }}>
            {data.hours.toFixed(2)} שעות
          </div>
          {showPay && data.pay > 0 && <div className="mono" style={{ fontSize: 13, color: COLORS.green, fontWeight: 700 }}>₪{data.pay.toFixed(0)}</div>}
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, display: "flex", flexDirection: "column", gap: 6 }}>
          {data.byEvent.map((ev, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>{ev.eventName} · {fmtDate(ev.date)}</span>
              <span className="mono">
                {ev.hours.toFixed(2)} שעות
                {showPay && ev.effRate ? ` · ₪${ev.effRate.toFixed(1)}/שעה` : ""}
                {showPay && ev.pay > 0 ? ` · ₪${ev.pay.toFixed(0)}` : ""}
              </span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted, marginTop: 4, paddingTop: 6, borderTop: `1px dashed ${COLORS.border}` }}>
            <span>ממוצע ליום</span>
            <span className="mono">{avgPerDay.toFixed(2)} שעות</span>
          </div>
          {showPay && avgHourlyRate != null && (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>תעריף שעתי ממוצע</span>
              <span className="mono">₪{avgHourlyRate.toFixed(1)}/שעה</span>
            </div>
          )}
          {onExportAttendance && (
            <div style={{ marginTop: 4, paddingTop: 8, borderTop: `1px dashed ${COLORS.border}` }} onClick={(e) => e.stopPropagation()}>
              <Btn small variant="ghost" onClick={onExportAttendance}>
                <Download size={12} /> יצוא קובץ נוכחות (מיכפל)
              </Btn>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
