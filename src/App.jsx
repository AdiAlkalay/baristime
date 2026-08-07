import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Clock, Plus, Trash2, Users, CalendarDays, FileBarChart, X, LogIn, LogOut, Pencil, Check, ShieldCheck, UserCircle, ArrowRight } from "lucide-react";
import { subscribeToData, saveData, addEmployeeToSharedData, updateEmployeeName, subscribeToRates, setEmployeeRate, ensureAuthed } from "./firebase";
import { ensureAdminSeed, loginUser, registerUser, changePassword, completeProfile, updateUserProfile, fetchUser, SESSION_KEY } from "./auth";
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

function monthKey(dateStr) {
  return dateStr ? dateStr.slice(0, 7) : "";
}

function monthLabel(key) {
  if (!key) return "";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("he-IL", { month: "long", year: "numeric" });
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
  // header + rest of the app showing the up-to-date name/bank details.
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
      <div dir="rtl" style={{ minHeight: "100vh", width: "100%", background: COLORS.paper, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Assistant','Segoe UI',sans-serif" }}>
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
    <div dir="rtl" style={{ minHeight: "100vh", width: "100%", background: COLORS.paper, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Assistant','Segoe UI',sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Assistant:wght@400;600;700&family=JetBrains+Mono:wght@500;700&display=swap');
        * { box-sizing: border-box; }
        .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
      `}</style>
      <div style={{ width: "100%", maxWidth: 360 }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div style={{ width: 52, height: 52, borderRadius: "50%", border: `2px solid ${COLORS.brass}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 10px" }}>
            <Clock size={24} color={COLORS.brass} />
          </div>
          <div style={{ fontWeight: 700, fontSize: 22, color: COLORS.text }}>BarisTime</div>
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
      <div style={{ fontWeight: 700, marginBottom: 14, fontSize: 15 }}>התחברות</div>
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
      <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 15 }}>הרשמה</div>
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
      <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 15 }}>נדרש שינוי סיסמה</div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>שלום {session.fullName}, זו הכניסה הראשונה שלך — יש להחליף את הסיסמה הראשונית לפני שממשיכים.</div>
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
      <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 15 }}>השלמת פרטים אישיים</div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>שלום {session.username}, נותר להשלים את הפרטים האישיים ופרטי חשבון הבנק לפני שממשיכים.</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder="שם מלא בעברית" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <FieldInput
        placeholder="מספר טלפון (לדוגמה 0501234567)"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        inputMode="tel"
      />

      <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.muted, margin: "10px 0 8px" }}>פרטי חשבון בנק</div>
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

  // Rates are only readable by admins per the security rules - regular
  // users simply never subscribe, so they never see anyone's pay.
  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeToRates((r) => setRates(r));
    return () => unsub && unsub();
  }, [isAdmin]);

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
    setData((d) => ({ ...d, events: [{ id, name, date, records: [] }, ...d.events] }));
    setActiveEventId(id);
  }, []);

  const removeEvent = useCallback((id) => {
    setData((d) => ({ ...d, events: d.events.filter((e) => e.id !== id) }));
    setActiveEventId((cur) => (cur === id ? null : cur));
  }, []);

  const updateEvent = useCallback((id, patch) => {
    setData((d) => ({ ...d, events: d.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  }, []);

  const addRecord = useCallback((eventId, employeeId, autoCheckIn) => {
    setData((d) => ({
      ...d,
      events: d.events.map((e) =>
        e.id === eventId
          ? { ...e, records: [...e.records, { id: uid(), employeeId, checkIn: autoCheckIn ? nowTimeStr() : null, checkOut: null, manualHours: null }] }
          : e
      ),
    }));
  }, []);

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
    <div dir="rtl" style={{ fontFamily: "'Assistant','Segoe UI',sans-serif", background: COLORS.paper, minHeight: "100vh", width: "100%", color: COLORS.text }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Assistant:wght@400;600;700&family=JetBrains+Mono:wght@500;700&display=swap');
        * { box-sizing: border-box; }
        .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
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
              <div style={{ fontWeight: 700, fontSize: 18, letterSpacing: 0.3 }}>BarisTime</div>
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
                onAdd={addEmployee}
                onRemove={removeEmployee}
                onUpdate={updateEmployee}
                isAdmin={isAdmin}
                rates={rates}
                onSetRate={updateRate}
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
              />
            )}
            {tab === "summary" && <SummaryTab events={data.events} employees={data.employees} isAdmin={isAdmin} session={session} rates={rates} />}
          </>
        )}
      </div>
    </div>
  );
}

// Personal page: reachable via the header icon once logged in. Lets the
// user change their own password (must re-enter the current one) and edit
// their display name + bank details. All changes are persisted to Firestore.
function ProfilePage({ session, onUpdateSession, onBack, onNameChanged }) {
  const [fullName, setFullName] = useState(session.fullName || "");
  const [phone, setPhone] = useState(session.phone || "");
  const [bankNumber, setBankNumber] = useState(session.bankDetails?.bankNumber || "");
  const [branchNumber, setBranchNumber] = useState(session.bankDetails?.branchNumber || "");
  const [accountNumber, setAccountNumber] = useState(session.bankDetails?.accountNumber || "");
  const [profileError, setProfileError] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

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

      <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 16 }}>האזור האישי</div>

      <Card style={{ marginBottom: 20 }}>
        <div style={{ fontWeight: 700, marginBottom: 12, fontSize: 15 }}>פרטים אישיים ופרטי בנק</div>
        <ErrorMsg text={profileError} />
        {profileSaved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>הפרטים נשמרו בהצלחה</div>}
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

      <Card>
        <div style={{ fontWeight: 700, marginBottom: 12, fontSize: 15 }}>שינוי סיסמה</div>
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

function EmployeesTab({ employees, onAdd, onRemove, onUpdate, isAdmin, rates, onSetRate }) {
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");

  return (
    <div>
      {isAdmin && (
        <Card style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 700, marginBottom: 12 }}>הוספת עובד</div>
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

      {employees.length === 0 ? (
        <EmptyState text="עדיין אין עובדים." />
      ) : isAdmin ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {employees.map((emp) => (
            <EmployeeRow
              key={emp.id}
              emp={emp}
              rate={rates[emp.id] ?? null}
              onRemove={() => onRemove(emp.id)}
              onUpdate={(patch) => onUpdate(emp.id, patch)}
              onSetRate={(r) => onSetRate(emp.id, r)}
            />
          ))}
        </div>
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

function EmployeeRow({ emp, rate, onRemove, onUpdate, onSetRate }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(emp.name);
  const [rateInput, setRateInput] = useState(rate ?? "");

  return (
    <Card style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px" }}>
      {editing ? (
        <div style={{ display: "flex", gap: 8, flex: 1 }}>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
          <input type="number" value={rateInput} onChange={(e) => setRateInput(e.target.value)} placeholder="תעריף" style={{ width: 100, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
        </div>
      ) : (
        <div>
          <div style={{ fontWeight: 700 }}>{emp.name}</div>
          <div style={{ fontSize: 12.5, color: COLORS.muted }} className="mono">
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

function EventsTab({ events, employees, activeEvent, setActiveEventId, onAddEvent, onRemoveEvent, onUpdateEvent, onAddRecord, onUpdateRecord, onRemoveRecord, isAdmin, session }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(todayISO());
  const [addingEmp, setAddingEmp] = useState("");
  const myEmployee = employees.find((e) => e.id === session.employeeId) || null;

  return (
    <div>
      {!isAdmin && <TaxReminderBanner />}
      <div className="events-grid">
      <div>
        {isAdmin && (
          <Card style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 14 }}>אירוע חדש</div>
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{activeEvent.name}</div>
                <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>{fmtDate(activeEvent.date)}</div>
              </div>
              {isAdmin && (
                <Btn small variant="danger" onClick={() => onRemoveEvent(activeEvent.id)}>
                  <Trash2 size={13} /> מחק אירוע
                </Btn>
              )}
            </div>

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

function RecordRow({ rec, employee, onUpdate, onRemove }) {
  const [manualMode, setManualMode] = useState(rec.manualHours != null);
  const hours = recordHours(rec);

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
    </div>
  );
}

function SummaryTab({ events, employees, isAdmin, session, rates }) {
  const months = useMemo(() => {
    const set = new Set(events.map((e) => monthKey(e.date)));
    return Array.from(set).sort().reverse();
  }, [events]);

  const [selMonth, setSelMonth] = useState(months[0] || monthKey(todayISO()));

  useEffect(() => {
    if (months.length && !months.includes(selMonth)) setSelMonth(months[0]);
  }, [months]); // eslint-disable-line

  const monthEvents = events.filter((e) => monthKey(e.date) === selMonth);

  const perEmployee = useMemo(() => {
    const map = {};
    for (const ev of monthEvents) {
      for (const rec of ev.records) {
        const h = recordHours(rec);
        if (!map[rec.employeeId]) map[rec.employeeId] = { hours: 0, byEvent: [], days: new Set() };
        map[rec.employeeId].hours += h;
        map[rec.employeeId].byEvent.push({ eventName: ev.name, date: ev.date, hours: h });
        map[rec.employeeId].days.add(ev.date);
      }
    }
    // convert Set -> count for easy rendering
    Object.values(map).forEach((v) => { v.dayCount = v.days.size; });
    return map;
  }, [monthEvents]);

  const visibleEmployees = isAdmin ? employees : employees.filter((e) => e.id === session.employeeId);

  const totalHours = visibleEmployees.reduce((s, emp) => s + (perEmployee[emp.id]?.hours || 0), 0);
  const totalPay = isAdmin
    ? employees.reduce((s, emp) => {
        const rec = perEmployee[emp.id];
        const rate = rates?.[emp.id];
        if (!rec || !rate) return s;
        return s + rec.hours * rate;
      }, 0)
    : 0;

  return (
    <div>
      <Card style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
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
        </div>
        <div className="mono" style={{ fontSize: 13, color: COLORS.muted }}>
          {monthEvents.length} {monthEvents.length === 1 ? "יום אירוע" : "ימי אירועים"} · סה"כ {totalHours.toFixed(2)} שעות{isAdmin && totalPay > 0 ? ` · ₪${totalPay.toFixed(0)}` : ""}
        </div>
      </Card>

      {visibleEmployees.length === 0 || visibleEmployees.every((emp) => !perEmployee[emp.id]) ? (
        <EmptyState text="אין נתונים לחודש זה עדיין." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visibleEmployees
            .filter((emp) => perEmployee[emp.id])
            .sort((a, b) => perEmployee[b.id].hours - perEmployee[a.id].hours)
            .map((emp) => (
              <SummaryRow key={emp.id} employee={emp} data={perEmployee[emp.id]} showPay={isAdmin} rate={rates?.[emp.id]} />
            ))}
        </div>
      )}
    </div>
  );
}

function SummaryRow({ employee, data, showPay, rate }) {
  const [open, setOpen] = useState(false);
  const pay = showPay && rate ? data.hours * rate : null;
  const avgPerDay = data.dayCount ? data.hours / data.dayCount : 0;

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
          {pay != null && <div className="mono" style={{ fontSize: 13, color: COLORS.green, fontWeight: 700 }}>₪{pay.toFixed(0)}</div>}
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, display: "flex", flexDirection: "column", gap: 6 }}>
          {data.byEvent.map((ev, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>{ev.eventName} · {fmtDate(ev.date)}</span>
              <span className="mono">{ev.hours.toFixed(2)} שעות</span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted, marginTop: 4, paddingTop: 6, borderTop: `1px dashed ${COLORS.border}` }}>
            <span>ממוצע ליום</span>
            <span className="mono">{avgPerDay.toFixed(2)} שעות</span>
          </div>
        </div>
      )}
    </Card>
  );
}
