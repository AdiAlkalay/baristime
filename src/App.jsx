import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Clock, Plus, Trash2, Users, CalendarDays, FileBarChart, X, LogIn, LogOut, Pencil, Check } from "lucide-react";
import { subscribeToData, saveData } from "./firebase";
import drbarLogo from "./assets/drbar.png";
import chaplinLogo from "./assets/chaplin.png";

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
  const [data, setData] = useState({ employees: [], events: [] });
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("events");
  const [activeEventId, setActiveEventId] = useState(null);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved
  const [currentUserId, setCurrentUserId] = useState("");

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

  const addEmployee = useCallback((name, rate) => {
    setData((d) => ({ ...d, employees: [...d.employees, { id: uid(), name, rate: rate || null }] }));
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
    <div dir="rtl" style={{ fontFamily: "'Assistant','Segoe UI',sans-serif", background: COLORS.paper, minHeight: "100%", color: COLORS.text }}>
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
          .header-logos img { height: 34px !important; }
          .header-inner { justify-content: center; text-align: center; }
          .tabs-inner button { padding: 10px 12px !important; font-size: 13px !important; white-space: nowrap; }
        }
        @media (max-width: 420px) {
          .header-logos img { height: 28px !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ background: COLORS.ink, color: COLORS.paper, padding: "14px 20px" }}>
        <div className="header-inner" style={{ maxWidth: 880, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="header-logos" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <img src={drbarLogo} alt="Dr. Bar" style={{ height: 44, width: "auto", objectFit: "contain" }} />
              <img src={chaplinLogo} alt="Chaplin" style={{ height: 44, width: "auto", objectFit: "contain" }} />
            </div>
            <div style={{ width: 36, height: 36, borderRadius: "50%", border: `2px solid ${COLORS.brass}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Clock size={18} color={COLORS.brass} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18, letterSpacing: 0.3 }}>BarisTime</div>
              <div style={{ fontSize: 12, color: "#C9C2AF" }}>מעקב שעות עבודה לאירועים</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <select
              value={currentUserId}
              onChange={(e) => setCurrentUserId(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: 7, border: `1px solid ${COLORS.brass}`, background: "#2E2B25", color: COLORS.paper, fontSize: 13 }}
            >
              <option value="">מי אתה?</option>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
            <div className="mono" style={{ fontSize: 11, color: saveState === "saving" ? "#C9A227" : "#8FA98F" }}>
              {saveState === "saving" ? "שומר…" : loaded ? "נשמר" : ""}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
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

      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 20px 60px" }}>
        {tab === "employees" && (
          <EmployeesTab
            employees={data.employees}
            onAdd={addEmployee}
            onRemove={removeEmployee}
            onUpdate={updateEmployee}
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
            currentUserId={currentUserId}
          />
        )}
        {tab === "summary" && <SummaryTab events={data.events} employees={data.employees} />}
      </div>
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

function EmployeesTab({ employees, onAdd, onRemove, onUpdate }) {
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");

  return (
    <div>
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

      {employees.length === 0 ? (
        <EmptyState text="עדיין אין עובדים. הוסיפי את העובד הראשון למעלה." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {employees.map((emp) => (
            <EmployeeRow key={emp.id} emp={emp} onRemove={() => onRemove(emp.id)} onUpdate={(patch) => onUpdate(emp.id, patch)} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmployeeRow({ emp, onRemove, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(emp.name);
  const [rate, setRate] = useState(emp.rate ?? "");

  return (
    <Card style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px" }}>
      {editing ? (
        <div style={{ display: "flex", gap: 8, flex: 1 }}>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
          <input type="number" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="תעריף" style={{ width: 100, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
        </div>
      ) : (
        <div>
          <div style={{ fontWeight: 700 }}>{emp.name}</div>
          <div style={{ fontSize: 12.5, color: COLORS.muted }} className="mono">
            {emp.rate ? `₪${emp.rate} לשעה` : "ללא תעריף"}
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        {editing ? (
          <Btn small variant="green" onClick={() => { onUpdate({ name, rate: rate ? Number(rate) : null }); setEditing(false); }}>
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

function EventsTab({ events, employees, activeEvent, setActiveEventId, onAddEvent, onRemoveEvent, onUpdateEvent, onAddRecord, onUpdateRecord, onRemoveRecord, currentUserId }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(todayISO());
  const [addingEmp, setAddingEmp] = useState("");
  const currentUser = employees.find((e) => e.id === currentUserId) || null;

  return (
    <div className="events-grid">
      <div>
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
              <div className="mono" style={{ fontSize: 11.5, opacity: 0.75 }}>{fmtDate(ev.date)} · {ev.records.length} עובדים</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        {!activeEvent ? (
          <EmptyState text="בחרי אירוע מהרשימה, או צרי אירוע חדש." />
        ) : (
          <Card className="punch-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{activeEvent.name}</div>
                <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>{fmtDate(activeEvent.date)}</div>
              </div>
              <Btn small variant="danger" onClick={() => onRemoveEvent(activeEvent.id)}>
                <Trash2 size={13} /> מחק אירוע
              </Btn>
            </div>

            {currentUser && (
              <QuickClock
                event={activeEvent}
                employee={currentUser}
                onAddRecord={onAddRecord}
                onUpdateRecord={onUpdateRecord}
              />
            )}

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
          </Card>
        )}
      </div>
    </div>
  );
}

function QuickClock({ event, employee, onAddRecord, onUpdateRecord }) {
  // find this employee's open (not-yet-clocked-out) record in this event, else their latest record
  const myRecords = event.records.filter((r) => r.employeeId === employee.id);
  const openRecord = myRecords.find((r) => r.checkIn && !r.checkOut && r.manualHours == null);
  const lastRecord = myRecords[myRecords.length - 1];

  let status, action;
  if (openRecord) {
    status = { text: `רשומ/ה בכניסה מ־${openRecord.checkIn}`, color: COLORS.green };
    action = { label: "סיום עבודה — יציאה", variant: "danger", onClick: () => onUpdateRecord(event.id, openRecord.id, { checkOut: nowTimeStr() }) };
  } else if (lastRecord && lastRecord.checkOut) {
    status = { text: `סיימת היום: ${recordHours(lastRecord).toFixed(2)} שעות`, color: COLORS.muted };
    action = { label: "התחלת עבודה נוספת — כניסה", variant: "green", onClick: () => onAddRecord(event.id, employee.id, true) };
  } else {
    status = { text: "עדיין לא נרשמת לאירוע זה", color: COLORS.muted };
    action = { label: "כניסה עכשיו", variant: "green", onClick: () => onAddRecord(event.id, employee.id, true) };
  }

  return (
    <div style={{ background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "14px 16px", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 14 }}>שלום {employee.name} 👋</div>
        <div className="mono" style={{ fontSize: 12, color: status.color }}>{status.text}</div>
      </div>
      <Btn variant={action.variant} onClick={action.onClick}>
        {action.variant === "danger" ? <LogOut size={15} /> : <LogIn size={15} />} {action.label}
      </Btn>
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

function SummaryTab({ events, employees }) {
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

  const totalHours = Object.values(perEmployee).reduce((s, v) => s + v.hours, 0);
  const totalPay = employees.reduce((s, emp) => {
    const rec = perEmployee[emp.id];
    if (!rec || !emp.rate) return s;
    return s + rec.hours * emp.rate;
  }, 0);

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
          {monthEvents.length} {monthEvents.length === 1 ? "יום אירוע" : "ימי אירועים"} · סה"כ {totalHours.toFixed(2)} שעות{totalPay > 0 ? ` · ₪${totalPay.toFixed(0)}` : ""}
        </div>
      </Card>

      {employees.length === 0 || Object.keys(perEmployee).length === 0 ? (
        <EmptyState text="אין נתונים לחודש זה עדיין." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {employees
            .filter((emp) => perEmployee[emp.id])
            .sort((a, b) => perEmployee[b.id].hours - perEmployee[a.id].hours)
            .map((emp) => (
              <SummaryRow key={emp.id} employee={emp} data={perEmployee[emp.id]} />
            ))}
        </div>
      )}
    </div>
  );
}

function SummaryRow({ employee, data }) {
  const [open, setOpen] = useState(false);
  const pay = employee.rate ? data.hours * employee.rate : null;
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
