import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Clock, Plus, Trash2, Users, CalendarDays, FileBarChart, X, LogIn, LogOut, Pencil, Check, ShieldCheck, UserCircle, ArrowRight, Search, ArrowUpDown, Download, ChevronDown, ChevronUp, FileText, Upload } from "lucide-react";
import { subscribeToData, saveData, addEmployeeToSharedData, updateEmployeeName, subscribeToRates, setEmployeeRate, fetchEmployeeRate, subscribeToPayrollInfo, uploadForm101File, ensureAuthed } from "./firebase";
import { ensureAdminSeed, loginUser, registerUser, changePassword, completeProfile, updateUserProfile, fetchMyPayrollInfo, saveForm101, fetchUser, SESSION_KEY } from "./auth";
import drbarLogo from "./assets/drbar.png";
import chaplinLogo from "./assets/chaplin.png";
import logoImg from "./assets/logo.png";

const COLORS = {
  ink: "#23211D",
  paper: "#F6F1E6",
  paperDeep: "#EDE6D6",
  brass: "#B8902E",
  brassDark: "#8F6E1F",
  green: "#4F6F52",
  rust: "#A34A3C",
  text: "#2B2822",
  muted: "#8A8171",
  border: "#DBD1B9",
};

const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Alef:wght@400;700&family=Suez+One&family=JetBrains+Mono:wght@500;700&display=swap');";
const BODY_FONT = "'Alef','Segoe UI',sans-serif";
const TITLE_FONT = "'Suez One','Alef','Segoe UI',serif";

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

// Shared by SummaryTab and the Workers-tab export: totals per employee for one month.
function computeMonthSummary(events, selMonth, rates) {
  const monthEvents = events.filter((e) => monthKey(e.date) === selMonth);
  const map = {};
  for (const ev of monthEvents) {
    for (const rec of ev.records) {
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
          if (u) setSession(u);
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
        <div className="mono" style={{ color: COLORS.muted }}>טוען…</div>
      </div>
    );
  }

  if (!session) {
    return screen === "login" ? (
      <LoginScreen onLoggedIn={handleLoggedIn} onGoRegister={() => setScreen("register")} />
    ) : (
      <RegisterScreen onRegistered={handleLoggedIn} onGoLogin={() => setScreen("login")} />
    );
  }

  if (session.mustChangePassword) {
    return (
      <ForceChangePasswordScreen
        session={session}
        onDone={(updated) => setSession(updated)}
        onLogout={handleLogout}
      />
    );
  }

  // Strict === false so accounts that predate this field (e.g. the seeded
  // admin, or anyone already fully registered) are never forced through it.
  if (session.profileComplete === false) {
    return (
      <CompleteProfileScreen
        session={session}
        onDone={(updated) => setSession(updated)}
        onLogout={handleLogout}
      />
    );
  }

  return <MainApp session={session} onLogout={handleLogout} onUpdateSession={handleUpdateSession} />;
}

function AuthShell({ children }) {
  return (
    <div dir="rtl" style={{ minHeight: "100vh", width: "100%", background: COLORS.paper, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: BODY_FONT }}>
      <style>{`
        ${FONT_IMPORT}
        * { box-sizing: border-box; }
        .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
        .title-font { font-family: ${TITLE_FONT}; }
      `}</style>
      <div style={{ width: "100%", maxWidth: 360 }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div style={{ width: 52, height: 52, borderRadius: "50%", border: `2px solid ${COLORS.brass}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 10px" }}>
            <Clock size={24} color={COLORS.brass} />
          </div>
          <div className="title-font" style={{ fontWeight: 400, fontSize: 24, color: COLORS.text }}>BarisTime</div>
          <div style={{ fontSize: 12.5, color: COLORS.muted }}>מעקב שעות עבודה לאירועים</div>
        </div>
        <Card>{children}</Card>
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
      <div className="title-font" style={{ fontSize: 17, marginBottom: 14 }}>התחברות</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder="שם משתמש" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <FieldInput placeholder="סיסמה" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? "מתחבר/ת…" : "התחברות"}
      </Btn>
      <button
        onClick={onGoRegister}
        style={{ width: "100%", background: "none", border: "none", color: COLORS.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        עובד/ת חדש/ה? הרשמה עם קוד הזמנה
      </button>
    </AuthShell>
  );
}

function RegisterScreen({ onRegistered, onGoLogin }) {
  const [inviteCode, setInviteCode] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const user = await registerUser(inviteCode, username);
      // also add this person as a placeholder employee (real name is set once
      // they complete their profile) so they show up in events/summary right away
      await addEmployeeToSharedData({ id: user.employeeId, name: user.fullName, rate: null });
      onRegistered(user);
    } catch (e) {
      setError(e.message || "שגיאה בהרשמה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4 }}>הרשמה</div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>הסיסמה הראשונית תהיה <span className="mono">1234</span>, ותצטרך/י להחליף אותה ולהשלים פרטים אישיים בכניסה הראשונה.</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder="קוד הזמנה" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
      <FieldInput placeholder="שם משתמש" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? "נרשם/ת…" : "הרשמה"}
      </Btn>
      <button
        onClick={onGoLogin}
        style={{ width: "100%", background: "none", border: "none", color: COLORS.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        כבר יש לך משתמש? התחברות
      </button>
    </AuthShell>
  );
}

function ForceChangePasswordScreen({ session, onDone, onLogout }) {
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
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4 }}>נדרש שינוי סיסמה</div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>זו הכניסה הראשונה שלך — יש להחליף את הסיסמה הראשונית לפני שממשיכים.</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder="הסיסמה הנוכחית (1234)" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
      <FieldInput placeholder="סיסמה חדשה" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      <FieldInput placeholder="אימות סיסמה חדשה" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? "מעדכן/ת…" : "עדכון סיסמה"}
      </Btn>
      <button
        onClick={onLogout}
        style={{ width: "100%", background: "none", border: "none", color: COLORS.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        התנתקות
      </button>
    </AuthShell>
  );
}

// Shown once, right after the forced first password change, for accounts
// with profileComplete === false. Collects full name, phone, and bank
// details, then marks the profile complete and syncs the shared employee name.
function CompleteProfileScreen({ session, onDone, onLogout }) {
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
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4 }}>השלמת פרטים אישיים</div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>נותר להשלים את הפרטים האישיים ופרטי חשבון הבנק לפני שממשיכים.</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder="שם מלא בעברית" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <FieldInput
        placeholder="מספר טלפון (לדוגמה 0501234567)"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        inputMode="tel"
      />

      <div className="title-font" style={{ fontSize: 14, color: COLORS.muted, margin: "10px 0 8px" }}>פרטי חשבון בנק</div>
      <FieldInput
        placeholder="מספר בנק (1-2 ספרות)"
        value={bankNumber}
        onChange={(e) => setBankNumber(e.target.value)}
        inputMode="numeric"
        maxLength={2}
      />
      <FieldInput
        placeholder="מספר סניף"
        value={branchNumber}
        onChange={(e) => setBranchNumber(e.target.value)}
        inputMode="numeric"
      />
      <FieldInput
        placeholder="מספר חשבון"
        value={accountNumber}
        onChange={(e) => setAccountNumber(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        inputMode="numeric"
      />

      <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
        {busy ? "שומר/ת…" : "שמירה והמשך"}
      </Btn>
      <div style={{ fontSize: 11.5, color: COLORS.muted, marginBottom: 10 }}>את/ה תוכל/י להעלות את טופס 101 מהאזור האישי מיד לאחר מכן.</div>
      <button
        onClick={onLogout}
        style={{ width: "100%", background: "none", border: "none", color: COLORS.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        התנתקות
      </button>
    </AuthShell>
  );
}

function MainApp({ session, onLogout, onUpdateSession }) {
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

  // Re-key payroll info by employeeId (each doc carries its own employeeId)
  // so the Workers tab can join it against the employees list.
  const payrollByEmployeeId = useMemo(() => {
    const map = {};
    Object.values(payrollByUsername).forEach((p) => {
      if (p.employeeId) map[p.employeeId] = p;
    });
    return map;
  }, [payrollByUsername]);

  const updateRate = useCallback(async (employeeId, rate) => {
    try {
      await setEmployeeRate(employeeId, rate);
    } catch (e) {
      console.error("Failed to set rate", e);
    }
  }, []);

  // Load + live-sync from Firestore (updates instantly when any device saves)
  useEffect(() => {
    const unsubscribe = subscribeToData((remote) => {
      if (remote) {
        setData((prev) => ({ employees: remote.employees || [], events: remote.events || [] }));
        setActiveEventId((cur) => cur || (remote.events && remote.events[0] ? remote.events[0].id : null));
      }
      setLoaded(true);
    });
    return () => unsubscribe();
  }, []);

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

  const addEmployee = useCallback((name, rate, explicitId) => {
    const id = explicitId || uid();
    setData((d) => ({ ...d, employees: [...d.employees, { id, name }] }));
    if (rate) setEmployeeRate(id, rate).catch((e) => console.error(e));
  }, []);

  const removeEmployee = useCallback((id) => {
    setData((d) => ({
      ...d,
      employees: d.employees.filter((e) => e.id !== id),
      events: d.events.map((ev) => ({ ...ev, records: ev.records.filter((r) => r.employeeId !== id) })),
    }));
  }, []);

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

  const addRecord = useCallback(async (eventId, employeeId, autoCheckIn) => {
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
          ? { ...e, records: [...e.records, { id: uid(), employeeId, checkIn: autoCheckIn ? nowTimeStr() : null, checkOut: null, manualHours: null, payMode: "hourly", globalAmount: null, hourlyRate }] }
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
    <div dir="rtl" style={{ fontFamily: BODY_FONT, background: COLORS.paper, minHeight: "100vh", width: "100%", color: COLORS.text }}>
      <style>{`
        ${FONT_IMPORT}
        * { box-sizing: border-box; }
        .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
        .title-font { font-family: ${TITLE_FONT}; }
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
        input, select { font-family: inherit; }
        ::selection { background: ${COLORS.brass}55; }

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
              <div className="title-font" style={{ fontSize: 20, letterSpacing: 0.3 }}>BarisTime</div>
              <div style={{ fontSize: 12, color: "#C9C2AF" }}>מעקב שעות עבודה לאירועים</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              {isAdmin && <ShieldCheck size={15} color={COLORS.brass} />}
              <span>{session.fullName}</span>
              {isAdmin && <span className="mono" style={{ fontSize: 10.5, color: "#C9A227" }}>מנהל</span>}
            </div>
            <button
              onClick={() => setShowProfile((v) => !v)}
              title="האזור האישי"
              style={{ background: showProfile ? COLORS.brass : "none", border: `1px solid #4A473E`, borderRadius: 6, padding: "5px 8px", cursor: "pointer", color: COLORS.paper, display: "flex", alignItems: "center" }}
            >
              <UserCircle size={14} />
            </button>
            <button
              onClick={onLogout}
              title="התנתקות"
              style={{ background: "none", border: `1px solid #4A473E`, borderRadius: 6, padding: "5px 8px", cursor: "pointer", color: COLORS.paper, display: "flex", alignItems: "center" }}
            >
              <LogOut size={14} />
            </button>
            <div className="mono" style={{ fontSize: 11, color: saveState === "saving" ? "#C9A227" : "#8FA98F" }}>
              {saveState === "saving" ? "שומר…" : loaded ? "נשמר" : ""}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      {!showProfile && (
        <div style={{ background: COLORS.paperDeep, borderBottom: `1px solid ${COLORS.border}` }}>
          <div className="tabs-inner" style={{ maxWidth: 880, margin: "0 auto", display: "flex" }}>
            {[
              { id: "events", label: "אירועים", icon: CalendarDays },
              { id: "employees", label: "עובדים", icon: Users },
              { id: "summary", label: "סיכום חודשי", icon: FileBarChart },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "12px 18px", background: "none", border: "none", cursor: "pointer",
                  borderBottom: tab === t.id ? `3px solid ${COLORS.brass}` : "3px solid transparent",
                  color: tab === t.id ? COLORS.text : COLORS.muted,
                  fontWeight: tab === t.id ? 700 : 600, fontSize: 14,
                }}
              >
                <t.icon size={16} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 20px 60px" }}>
        {showProfile ? (
          <ProfilePage
            session={session}
            onUpdateSession={onUpdateSession}
            onBack={() => setShowProfile(false)}
            onNameChanged={(newName) => {
              if (session.employeeId) updateEmployee(session.employeeId, { name: newName });
            }}
          />
        ) : (
          <>
            {tab === "employees" && (
              <EmployeesTab
                employees={data.employees}
                events={data.events}
                onAdd={addEmployee}
                onRemove={removeEmployee}
                onUpdate={updateEmployee}
                isAdmin={isAdmin}
                rates={rates}
                onSetRate={updateRate}
                payrollByEmployeeId={payrollByEmployeeId}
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
              />
            )}
            {tab === "summary" && <SummaryTab events={data.events} employees={data.employees} isAdmin={isAdmin} session={session} rates={rates} payrollByEmployeeId={payrollByEmployeeId} />}
          </>
        )}
      </div>
    </div>
  );
}

// Personal page: reachable via the header icon once logged in. Lets the
// user change their own password (must re-enter the current one), edit
// their display name + bank details, and upload their signed 101 form.
function ProfilePage({ session, onUpdateSession, onBack, onNameChanged }) {
  const [fullName, setFullName] = useState(session.fullName || "");
  const [phone, setPhone] = useState("");
  const [bankNumber, setBankNumber] = useState("");
  const [branchNumber, setBranchNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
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
        <ArrowRight size={15} /> חזרה
      </button>

      <div className="title-font" style={{ fontSize: 20, marginBottom: 16 }}>האזור האישי</div>

      <Card style={{ marginBottom: 20 }}>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>פרטים אישיים ופרטי בנק</div>
        <ErrorMsg text={profileError} />
        {profileSaved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>הפרטים נשמרו בהצלחה</div>}
        {loadingPayroll ? (
          <div className="mono" style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 10 }}>טוען פרטים…</div>
        ) : null}
        <FieldInput placeholder="שם מלא" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <FieldInput
          placeholder="מספר טלפון (לדוגמה 0501234567)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
        />
        <FieldInput
          placeholder="מספר בנק (1-2 ספרות)"
          value={bankNumber}
          onChange={(e) => setBankNumber(e.target.value)}
          inputMode="numeric"
          maxLength={2}
        />
        <FieldInput
          placeholder="מספר סניף"
          value={branchNumber}
          onChange={(e) => setBranchNumber(e.target.value)}
          inputMode="numeric"
        />
        <FieldInput
          placeholder="מספר חשבון"
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          inputMode="numeric"
        />
        <Btn variant="brass" onClick={saveProfile}>
          {profileBusy ? "שומר/ת…" : "שמירת פרטים"}
        </Btn>
      </Card>

      <Card style={{ marginBottom: 20 }}>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>טופס 101</div>
        <ErrorMsg text={form101Error} />
        {form101Saved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>הטופס הועלה בהצלחה</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 13 }}>
          <FileText size={16} color={form101Url ? COLORS.green : COLORS.muted} />
          {form101Url ? (
            <a href={form101Url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.brassDark, fontWeight: 700, textDecoration: "underline" }}>
              {form101FileName || "צפייה בטופס שהועלה"}
            </a>
          ) : (
            <span style={{ color: COLORS.muted }}>טרם הועלה טופס 101</span>
          )}
        </div>
        <input
          type="file"
          accept="application/pdf,image/*"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          style={{ marginBottom: 10, fontSize: 13, width: "100%" }}
        />
        <Btn variant="brass" onClick={uploadForm101}>
          {form101Busy ? "מעלה…" : <><Upload size={14} /> העלאת קובץ</>}
        </Btn>
      </Card>

      <Card>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>שינוי סיסמה</div>
        <ErrorMsg text={pwError} />
        {pwSaved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>הסיסמה עודכנה בהצלחה</div>}
        <FieldInput placeholder="סיסמה נוכחית" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
        <FieldInput placeholder="סיסמה חדשה" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <FieldInput placeholder="אימות סיסמה חדשה" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && savePassword()} />
        <Btn variant="brass" onClick={savePassword}>
          {pwBusy ? "מעדכן/ת…" : "עדכון סיסמה"}
        </Btn>
      </Card>
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: 18, ...style }}>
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
    <button onClick={onClick} style={{ ...base, ...variants[variant], ...style }}>
      {children}
    </button>
  );
}

function EmployeesTab({ employees, events, onAdd, onRemove, onUpdate, isAdmin, rates, onSetRate, payrollByEmployeeId }) {
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const [search, setSearch] = useState("");
  const [sortDir, setSortDir] = useState("asc"); // asc | desc
  const [expandedId, setExpandedId] = useState(null);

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
        <Card style={{ marginBottom: 20 }}>
          <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>הוספת עובד</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              placeholder="שם העובד"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ flex: 2, minWidth: 160, padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
            />
            <input
              placeholder="תעריף לשעה (לא חובה)"
              type="number"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              style={{ flex: 1, minWidth: 140, padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
            />
            <Btn
              variant="brass"
              onClick={() => {
                if (!name.trim()) return;
                onAdd(name.trim(), rate ? Number(rate) : null);
                setName("");
                setRate("");
              }}
            >
              <Plus size={15} /> הוסף
            </Btn>
          </div>
        </Card>
      )}

      {isAdmin && (
        <Card style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative", flex: 2, minWidth: 180 }}>
              <Search size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)" }} />
              <input
                placeholder="חיפוש עובד לפי שם…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: "100%", padding: "8px 32px 8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }}
              />
            </div>
            <Btn variant="ghost" small onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}>
              <ArrowUpDown size={13} /> מיון {sortDir === "asc" ? "א-ת" : "ת-א"}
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
        <EmptyState text="עדיין אין עובדים." />
      ) : isAdmin ? (
        visibleEmployees.length === 0 ? (
          <EmptyState text="לא נמצאו עובדים התואמים לחיפוש." />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {visibleEmployees.map((emp) => (
              <EmployeeRow
                key={emp.id}
                emp={emp}
                rate={rates[emp.id] ?? null}
                payroll={payrollByEmployeeId?.[emp.id]}
                expanded={expandedId === emp.id}
                onToggleExpand={() => setExpandedId((cur) => (cur === emp.id ? null : emp.id))}
                onRemove={() => onRemove(emp.id)}
                onUpdate={(patch) => onUpdate(emp.id, patch)}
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
    </div>
  );
}

function EmployeeRow({ emp, rate, payroll, expanded, onToggleExpand, onRemove, onUpdate, onSetRate }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(emp.name);
  const [rateInput, setRateInput] = useState(rate ?? "");

  return (
    <Card style={{ padding: "12px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {editing ? (
          <div style={{ display: "flex", gap: 8, flex: 1 }}>
            <input value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
            <input type="number" value={rateInput} onChange={(e) => setRateInput(e.target.value)} placeholder="תעריף" style={{ width: 100, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
          </div>
        ) : (
          <div style={{ cursor: "pointer", flex: 1 }} onClick={onToggleExpand}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
              {expanded ? <ChevronUp size={14} color={COLORS.muted} /> : <ChevronDown size={14} color={COLORS.muted} />}
              {emp.name}
            </div>
            <div style={{ fontSize: 12.5, color: COLORS.muted, marginRight: 20 }} className="mono">
              {rate ? `₪${rate} לשעה` : "ללא תעריף"}
            </div>
          </div>
        )}
        <div style={{ display: "flex", gap: 6 }}>
          {editing ? (
            <Btn
              small
              variant="green"
              onClick={() => {
                onUpdate({ name });
                onSetRate(rateInput ? Number(rateInput) : null);
                setEditing(false);
              }}
            >
              <Check size={13} />
            </Btn>
          ) : (
            <Btn small variant="ghost" onClick={() => setEditing(true)}>
              <Pencil size={13} />
            </Btn>
          )}
          <Btn small variant="danger" onClick={onRemove}>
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

function EventsTab({ events, employees, activeEvent, setActiveEventId, onAddEvent, onRemoveEvent, onUpdateEvent, onAddRecord, onUpdateRecord, onRemoveRecord, isAdmin, session, rates }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(todayISO());
  const [addingEmp, setAddingEmp] = useState("");
  const [editingEvent, setEditingEvent] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDetails, setEditDetails] = useState("");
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

  return (
    <div>
      {!isAdmin && <TaxReminderBanner />}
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
          {events.map((ev) => (
            <div
              key={ev.id}
              onClick={() => setActiveEventId(ev.id)}
              style={{
                cursor: "pointer", padding: "10px 12px", borderRadius: 8,
                background: activeEvent?.id === ev.id ? COLORS.ink : "#fff",
                color: activeEvent?.id === ev.id ? COLORS.paper : COLORS.text,
                border: `1px solid ${activeEvent?.id === ev.id ? COLORS.ink : COLORS.border}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ev.name}</div>
              <div className="mono" style={{ fontSize: 11.5, opacity: 0.75 }}>
                {fmtDate(ev.date)} · {ev.records.length} עובדים
              </div>
            </div>
          ))}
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
                <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                  <select
                    value={addingEmp}
                    onChange={(e) => setAddingEmp(e.target.value)}
                    style={{ flex: 1, padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7 }}
                  >
                    <option value="">הוסף עובד לאירוע…</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                  <Btn
                    variant="green"
                    onClick={() => {
                      if (!addingEmp) return;
                      onAddRecord(activeEvent.id, addingEmp);
                      setAddingEmp("");
                    }}
                  >
                    <Plus size={15} />
                  </Btn>
                </div>

                {activeEvent.records.length === 0 ? (
                  <EmptyState text="אין עדיין עובדים באירוע זה." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {activeEvent.records.map((rec) => (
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

function TaxReminderBanner() {
  return (
    <div
      style={{
        background: "#FBEFD4",
        border: `1px solid ${COLORS.brass}`,
        borderRight: `4px solid ${COLORS.brass}`,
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

function QuickClock({ event, employee, onAddRecord, onUpdateRecord, onRemoveRecord }) {
  const myRecord = event.records.find((r) => r.employeeId === employee.id) || null;

  if (!myRecord) {
    return (
      <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "14px 16px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>שלום {employee.name} 👋</div>
          <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>עדיין לא הצטרפת לאירוע זה</div>
        </div>
        <Btn variant="green" onClick={() => onAddRecord(event.id, employee.id)}>
          <LogIn size={15} /> הצטרפות לאירוע
        </Btn>
      </div>
    );
  }

  const checkedIn = !!myRecord.checkIn;
  const checkedOut = !!myRecord.checkOut;

  const statusText = checkedOut
    ? `סיימת: ${recordHours(myRecord).toFixed(2)} שעות`
    : checkedIn
    ? `רשומ/ה בכניסה מ־${myRecord.checkIn}`
    : "הצטרפת לאירוע — עכשיו צריך לרשום כניסה";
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
  if (!event.records.length) {
    return <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 16 }}>עדיין אין עובדים שהצטרפו לאירוע זה.</div>;
  }
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.muted, marginBottom: 8 }}>עובדים שהצטרפו לאירוע</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {event.records.map((r) => {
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
            .sort((a, b) => perEmployee[b.id].hours - perEmployee[a.id].hours)
            .map((emp) => (
              <SummaryRow key={emp.id} employee={emp} data={perEmployee[emp.id]} showPay={isAdmin} />
            ))}
        </div>
      )}
    </div>
  );
}

function SummaryRow({ employee, data, showPay }) {
  const [open, setOpen] = useState(false);
  const avgPerDay = data.dayCount ? data.hours / data.dayCount : 0;
  const avgHourlyRate = data.hours ? data.pay / data.hours : null;

  return (
    <Card style={{ padding: "14px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setOpen((o) => !o)}>
        <div style={{ fontWeight: 700 }}>{employee.name}</div>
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
        </div>
      )}
    </Card>
  );
}
