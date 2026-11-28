import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Plus, Trash2, Users, CalendarDays, CalendarPlus, FileBarChart, X, LogIn, LogOut, Pencil, Check, ShieldCheck, UserCircle, ArrowRight, Search, ArrowUpDown, Download, ChevronDown, ChevronUp, FileText, Upload, AlertTriangle, Hourglass, Bell, BellOff, BellRing, Globe, Coffee, GlassWater, Wine, Footprints, MapPin, Star, MessageSquare, Wrench, Clock, ClipboardList, Share2, Car, Mail, Send, Megaphone, Eye, EyeOff } from "lucide-react";
import { subscribeToData, saveData, addEmployeeToSharedData, updateEmployeeName, subscribeToRates, setEmployeeRate, fetchEmployeeRate, subscribeToPayrollInfo, subscribeToEmployeeNotes, setEmployeeNote, uploadForm101File, deleteUserAccount, ensureAuthed, subscribeToNotifications, createNotification, subscribeToMyReadIds, markNotificationRead, registerForPushNotifications, subscribeToSettings, saveOvertimeThreshold, savePayRules } from "./firebase";
import { ensureAdminSeed, loginUser, registerUser, changePassword, completeProfile, updateUserProfile, fetchMyPayrollInfo, saveForm101, setFreelancerStatus, fetchUser, fetchUserPublic, scrubLegacyBankFields, requestPasswordReset, requestUsernameReminder, confirmPasswordReset, friendlyError, SESSION_KEY } from "./auth";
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
  // Slightly deeper than the original #8e7d34 so white button labels clear 4.5:1
  // (4.6:1 now) and the accent stays 3:1+ against the paper ground.
  brass: "#85742E",
  brassDark: "#8A5A33",
  green: "#4F6F52",
  rust: "#A8492E",
  text: "#3A2A1C",
  // Secondary text: 5.3:1 on the paper ground, 6.1:1 on white (was 3.0:1).
  muted: "#6F6048",
  border: "#D8BF96",
  // Hairline for card edges and dividers - quieter than `border`, which stays
  // on form controls where the edge has to be clearly visible.
  line: "#E7DCC4",
  // A distinct, more muted amber for "please read this" banners/badges -
  // kept separate from `brass` so vivid orange stays reserved for primary
  // action buttons only, and the eye can tell CTA from notice at a glance.
  warnBg: "#F1E3C4",
  warnBorder: "#BF9A5C",
};

const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Alef:wght@400;700&family=Heebo:wght@400;500;600;700;800&family=Forum&family=JetBrains+Mono:wght@500;700&display=swap');";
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
const BODY_FONT = "'Heebo','Alef','Segoe UI',sans-serif";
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

// Text on the login/register/reset screens. These used to sit directly on a
// background photo (light text + shadow); the screens are now a clean paper
// panel beside the photo, so the same names carry the panel's ink colours and
// no shadow. The names are kept so every auth screen picks the new look up
// without being edited one by one.
const ON_PHOTO_TEXT = COLORS.text;
const ON_PHOTO_MUTED = COLORS.muted;
const ON_PHOTO_SHADOW = "none";

// Shared by every top-level screen (AuthShell + MainApp) so hover/focus/shadow
// treatment stays identical everywhere instead of drifting between two
// separately-hand-maintained <style> blocks.
const BASE_CSS = `
  ${FONT_IMPORT}
  ${CUSTOM_FONT_FACE}
  html, body { overflow-x: hidden; margin: 0; padding: 0; max-width: 100%; }
  * { box-sizing: border-box; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; overflow-wrap: break-word; }
  img, input, select, textarea { max-width: 100%; }
  .mono { font-family: 'JetBrains Mono', 'Courier New', monospace; }
  .title-font { font-family: ${TITLE_FONT}; letter-spacing: 0.3px; }
  input, select, textarea { font-family: inherit; }
  input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: ${COLORS.brass} !important;
    box-shadow: 0 0 0 3px ${COLORS.brass}2E;
  }
  ::selection { background: ${COLORS.brass}55; }

  /* Google's PlaceAutocompleteElement (the location search widget) exposes
     these as official CSS "parts" - this works even though its internal
     shadow DOM is closed, unlike normal descendant selectors which can't
     reach inside it at all. Matches the look of every other input on the
     site (border color, radius, font) instead of Google's default styling. */
  gmp-place-autocomplete {
    width: 100%;
    --gmp-place-autocomplete-height: 38px;
  }
  gmp-place-autocomplete::part(input) {
    font-family: ${BODY_FONT};
    font-size: 14px;
    color: ${COLORS.text};
  }
  gmp-place-autocomplete::part(input-container) {
    border: 1px solid ${COLORS.border} !important;
    border-radius: 8px !important;
    background-color: #fff !important;
    box-shadow: none !important;
  }

  /* ---- Design tokens: one spacing scale, one radius family, one ease. ---- */
  :root {
    --s-1: 4px; --s-2: 8px; --s-3: 12px; --s-4: 16px; --s-5: 24px; --s-6: 32px; --s-7: 48px; --s-8: 64px;
    --r-sm: 8px; --r-md: 12px; --r-lg: 20px;
    --ease: cubic-bezier(.2,.8,.2,1);
    --m-in: 150ms; --m-out: 120ms; --m-press: 90ms;
  }
  body { background: ${COLORS.paper}; color: ${COLORS.text}; -webkit-font-smoothing: antialiased; }

  /* ---- Buttons: one shape. Colours live in these classes (not inline) so a
     hover can really change them. Hover steps the fill 14% toward the ink and
     lifts 1px; press sinks 1px and scales .985. Hover only for a fine pointer. */
  .biz-btn {
    border: 1px solid transparent; font-family: inherit; line-height: 1.2; cursor: pointer;
    transition: transform var(--m-out) var(--ease), background-color var(--m-out) var(--ease), border-color var(--m-out) var(--ease), color var(--m-out) var(--ease);
  }
  .biz-btn-primary { background: ${COLORS.ink}; color: ${COLORS.paper}; }
  .biz-btn-brass { background: ${COLORS.brass}; color: #fff; }
  .biz-btn-green { background: ${COLORS.green}; color: #fff; }
  .biz-btn-ghost { background: transparent; color: ${COLORS.text}; border-color: ${COLORS.border}; }
  .biz-btn-danger { background: transparent; color: ${COLORS.rust}; }
  .biz-btn:active { transform: translateY(1px) scale(.985); transition-duration: var(--m-press); }
  @media (hover: hover) and (pointer: fine) {
    .biz-btn:hover { transform: translateY(-1px); transition-duration: var(--m-in); }
    .biz-btn-primary:hover { background: #4a3524; }
    .biz-btn-brass:hover { background: color-mix(in srgb, ${COLORS.brass} 86%, ${COLORS.ink} 14%); }
    .biz-btn-green:hover { background: color-mix(in srgb, ${COLORS.green} 86%, ${COLORS.ink} 14%); }
    .biz-btn-ghost:hover { background: color-mix(in srgb, ${COLORS.ink} 5%, transparent); border-color: color-mix(in srgb, ${COLORS.ink} 40%, transparent); }
    .biz-btn-danger:hover { background: color-mix(in srgb, ${COLORS.rust} 9%, transparent); }
    .biz-btn:active { transform: translateY(1px) scale(.985); transition-duration: var(--m-press); }
  }

  /* Keyboard focus shows at once: a 2px ring, 2px off the control. */
  a:focus-visible, button:focus-visible, summary:focus-visible, [role="button"]:focus-visible {
    outline: 2px solid ${COLORS.brass}; outline-offset: 2px;
  }

  /* ---- Header controls (language, bell, profile, logout): one 36px square
     family; 44px on touch screens. ---- */
  .hdr-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-width: 36px; height: 36px; padding: 0 10px; cursor: pointer;
    border-radius: var(--r-sm); border: 1px solid rgba(255,255,255,0.22);
    background: transparent; color: ${COLORS.paper};
    font-family: inherit; font-size: 13px; font-weight: 600;
    transition: transform var(--m-out) var(--ease), background-color var(--m-out) var(--ease), border-color var(--m-out) var(--ease);
  }
  .hdr-btn[aria-pressed="true"] { background: ${COLORS.brass}; border-color: ${COLORS.brass}; }
  .hdr-btn--light { background: #fff; color: ${COLORS.text}; border-color: ${COLORS.border}; }
  .hdr-btn:active { transform: translateY(1px) scale(.985); transition-duration: var(--m-press); }
  @media (hover: hover) and (pointer: fine) {
    .hdr-btn:hover { background: rgba(255,255,255,0.10); border-color: rgba(255,255,255,0.45); transform: translateY(-1px); transition-duration: var(--m-in); }
    .hdr-btn--light:hover { background: ${COLORS.paperDeep}; border-color: ${COLORS.brassDark}; }
    .hdr-btn[aria-pressed="true"]:hover { background: ${COLORS.brass}; }
  }
  @media (pointer: coarse) { .hdr-btn { min-width: 44px; height: 44px; } }

  /* ---- Tabs: quiet words, a 2px bar under the current one. ---- */
  .tab-btn {
    display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 18px;
    background: none; border: none; border-bottom: 2px solid transparent; cursor: pointer;
    font-family: inherit; font-size: 15px; font-weight: 600; color: ${COLORS.muted}; white-space: nowrap;
    transition: color var(--m-in) var(--ease), border-color var(--m-in) var(--ease);
  }
  .tab-btn[aria-current="page"] { color: ${COLORS.text}; font-weight: 700; border-bottom-color: ${COLORS.brass}; }
  @media (hover: hover) and (pointer: fine) {
    .tab-btn:hover { color: ${COLORS.text}; border-bottom-color: ${COLORS.border}; }
    .tab-btn[aria-current="page"]:hover { border-bottom-color: ${COLORS.brass}; }
  }

  /* Text-style link buttons (underlined) answer the pointer too. */
  button[style*="text-decoration: underline"] { transition: color var(--m-in) var(--ease); }
  @media (hover: hover) and (pointer: fine) {
    button[style*="text-decoration: underline"]:hover { color: ${COLORS.ink} !important; }
  }

  /* Nothing under 13px: the many small inline sizes are lifted to a 13px floor
     here, in one place. Remove this rule to go back to the per-element sizes. */
  [style*="font-size: 10px"], [style*="font-size: 10.5px"], [style*="font-size: 11px"],
  [style*="font-size: 11.5px"], [style*="font-size: 12px"], [style*="font-size: 12.5px"] { font-size: 13px !important; }

  /* 16px text in fields on touch screens, so iOS never zooms the page on focus. */
  @media (pointer: coarse) {
    input:not([type="checkbox"]):not([type="radio"]), select, textarea { font-size: 16px !important; }
  }

  /* ---- Sign-in screens: a paper form panel beside a clean photograph. ---- */
  .auth-split {
    min-height: 100vh; min-height: 100dvh; width: 100%;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    background: ${COLORS.paper};
  }
  .auth-panel { position: relative; display: flex; flex-direction: column; justify-content: center; padding: 64px clamp(24px, 6vw, 96px); }
  .auth-stack { width: 100%; max-width: 400px; margin: 0 auto; }
  .auth-photo { position: relative; overflow: hidden; background: #14120f; min-height: 100%; }
  .auth-photo img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: cover; object-position: 55% 60%; }
  @media (max-width: 860px) {
    .auth-split { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .auth-photo { order: -1; min-height: 0; height: 176px; }
    .auth-panel { justify-content: flex-start; padding: 72px 24px 48px; }
  }

  /* The sign-in entrance plays once per visit: the content rises 12px and
     fades in (520ms, 60ms apart); the photograph settles from 1.05 to 1. */
  @keyframes enter-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @keyframes enter-settle { from { transform: scale(1.05); } to { transform: scale(1); } }
  .auth-enter .auth-stack > * { animation: enter-rise 520ms var(--ease) both; }
  .auth-enter .auth-stack > *:nth-child(2) { animation-delay: 60ms; }
  .auth-enter .auth-stack > *:nth-child(3) { animation-delay: 120ms; }
  .auth-enter .auth-stack > *:nth-child(4) { animation-delay: 180ms; }
  .auth-enter .auth-stack > *:nth-child(5) { animation-delay: 240ms; }
  .auth-enter .auth-stack > *:nth-child(6) { animation-delay: 300ms; }
  .auth-enter .auth-stack > *:nth-child(n+7) { animation-delay: 360ms; }
  .auth-enter .auth-photo img { animation: enter-settle 1100ms var(--ease) both; }

  /* Headings and text-link buttons on the sign-in panel. */
  .auth-stack .title-font { font-family: ${BODY_FONT}; font-size: 24px !important; font-weight: 700; line-height: 1.2; letter-spacing: 0; color: ${COLORS.ink}; margin-bottom: 8px !important; }
  .auth-stack button[style*="text-decoration: underline"] { font-size: 14px !important; padding-top: 10px; padding-bottom: 10px; }

  /* A linked card lifts 2px with a soft shadow that only appears on hover. */
  .hoverable { transition: box-shadow var(--m-out) var(--ease), transform var(--m-out) var(--ease); }
  @media (hover: hover) and (pointer: fine) {
    .hoverable:hover { box-shadow: 0 8px 24px rgba(58,42,28,0.10); transform: translateY(-2px); transition-duration: 180ms; }
  }

  /* Rows inside the notification panel: a quiet tint on hover, no lift. */
  .notif-item { transition: filter var(--m-out) var(--ease); }
  @media (hover: hover) and (pointer: fine) {
    .notif-item:hover { filter: brightness(.97); }
  }

  /* Reduced motion: everything rests; colours still change. */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: 0.01ms !important; animation-delay: 0ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
    .biz-btn:hover, .biz-btn:active, .hdr-btn:hover, .hdr-btn:active, .hoverable:hover { transform: none !important; }
  }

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
  custom: { icon: Users, labelKey: "crewTypeCustom" },
};
// "setup" (עובד הקמה) is intentionally NOT a fixed crew role here - that concept
// now lives exclusively behind the event's optional Construction phase
// (event.construction), so it only ever appears when an admin has actually
// ticked "enable construction" for that event, instead of always being one
// of the generic main-event role checkboxes.
const CREW_TYPE_ORDER = ["barista", "barman", "barwoman", "runner"];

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
    counts: { barista: 0, barman: 0, barwoman: 0, runner: 0 },
    requirements: { barista: "", barman: "", barwoman: "", runner: "" },
    customRoles: [],
    dressCode: "",
    formality: "1",
  };
}

// A totally optional, separate work session attached to an event - e.g. the
// day-before setup/build day, with its own date/time and (optionally) its
// own flat global rate. Construction workers are a single undifferentiated
// role (no per-type breakdown like the main event's crew), but DO support
// the same "amount needed" + "requirements/description" fields a crew type
// gets - `count` (0 = no cap) and `requirement` (free text shown to workers).
function newEventConstruction() {
  return { date: "", time: "", endTime: "", globalRate: null, description: "", count: 0, requirement: "" };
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

// Event visibility. An admin can mark an event `hidden`; a hidden event is
// then shown only to admins and to workers who are already connected to it -
// i.e. that have ANY record on the event, whether they requested to join
// before it was hidden (a pending request counts) or an admin added them by
// hand. Everyone sees a non-hidden event.
//
// NOTE: this is a display filter only. All events live in one shared
// Firestore document that every signed-in client reads AND writes back in
// full, so the complete list must stay in `data.events` (filtering it in
// state would make a worker's next save delete every hidden event). Always
// filter where events are shown, never in state.
function isEventVisibleTo(event, isAdmin, employeeId) {
  if (!event) return false;
  if (isAdmin || !event.hidden) return true;
  if (!employeeId) return false;
  return (event.records || []).some((r) => r.employeeId === employeeId);
}

// Whether an event has hit its full crew capacity - every defined role
// (fixed + custom) AND, if configured, the separate construction headcount
// are all at/over capacity. An event with no caps defined anywhere (no crew
// requirements, no construction count) is never considered "full", since
// there's no ceiling to compare against.
function isEventCrewFull(event) {
  const roles = getEventRoleAvailability(event);
  const hasRoleCap = roles.length > 0;
  const rolesFull = hasRoleCap ? roles.every((r) => r.full) : true;

  const constructionNeeded = Number(event?.construction?.count) || 0;
  const hasConstructionCap = !!event?.construction && constructionNeeded > 0;
  const constructionApproved = hasConstructionCap
    ? (event.records || []).filter((r) => r.context === "construction" && r.status !== "pending").length
    : 0;
  const constructionFull = hasConstructionCap ? constructionApproved >= constructionNeeded : true;

  if (!hasRoleCap && !hasConstructionCap) return false;
  return rolesFull && constructionFull;
}

// Groups an event's APPROVED records by their assigned worker-type role, in
// the same order as the crew editor (fixed types, then custom roles), with
// any records that have no role (or a role no longer defined on the event's
// crew - e.g. added directly by an admin, or a custom role since removed)
// collected into a trailing "other" group. Used so the admin's worker list
// reads as short grouped sections instead of one long flat list.
// Resolves a role key (a fixed CREW_TYPE_ORDER key, or a custom role's id)
// to its current human-readable label, or null if that definition doesn't
// exist (anymore). Used both to snapshot a label onto a record the moment a
// role is assigned, and to re-resolve live where possible.
function resolveCrewRoleLabel(roleKey, event, t) {
  if (!roleKey) return null;
  if (CREW_TYPE_ORDER.includes(roleKey) && CREW_TYPE_DEFS[roleKey]) {
    return t(CREW_TYPE_DEFS[roleKey].labelKey);
  }
  const custom = event?.crew?.customRoles?.find((r) => r.id === roleKey);
  return custom ? custom.label : null;
}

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
    groups.push({ key: "__construction__", labelKey: "constructionWorkersGroup", label: null, icon: Wrench, records: constructionRecords });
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
  const remaining = Object.keys(byRole).flatMap((k) => byRole[k]);
  // Anything left has a role key that no longer matches any CURRENT crew
  // definition - most commonly because an admin edited/removed a custom
  // role after people were already approved under it. Rather than dumping
  // everyone into one generic, unlabeled bucket, group them by the label
  // that was SNAPSHOTTED at the moment their role was assigned (see
  // addRecord/the approval handler) - only records with no snapshot at all
  // (e.g. predating this fix, or a genuinely roleless admin-add) fall back
  // to the fully generic "other workers" group.
  const byLabel = {};
  const trulyUnlabeled = [];
  remaining.forEach((rec) => {
    if (rec.roleLabel) {
      if (!byLabel[rec.roleLabel]) byLabel[rec.roleLabel] = [];
      byLabel[rec.roleLabel].push(rec);
    } else {
      trulyUnlabeled.push(rec);
    }
  });
  Object.entries(byLabel).forEach(([label, recs]) => {
    groups.push({ key: `label:${label}`, labelKey: null, label, icon: CREW_TYPE_DEFS.custom.icon, records: recs });
  });
  if (trulyUnlabeled.length) {
    groups.push({ key: "__other__", labelKey: "otherWorkersGroup", label: null, icon: Users, records: trulyUnlabeled });
  }
  return groups;
}

function fmtDate(d, locale = "he-IL") {
  return new Date(d).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Renders plain text with any bare http(s) URLs turned into clickable links,
// while leaving everything else as-is (still wrapped by the caller's
// `whiteSpace: "pre-wrap"` for line breaks). Used for free-text fields an
// admin might paste a link into, like the accepted-workers instructions.
function linkifyText(text) {
  if (!text) return null;
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.brassDark, textDecoration: "underline", fontWeight: 600 }}>
        {part}
      </a>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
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
// Sum of an record's ad-hoc extra payments (parking, tips, transport,
// etc.) - a flat list of {id, description, amount}, admin-managed per
// record, always added on top of whatever the base pay works out to.
function extraPaymentsTotal(rec) {
  return (rec.extraPayments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

function recordPay(rec, fallbackRate, opts = {}) {
  const rate = rec.hourlyRate != null ? Number(rec.hourlyRate) : (fallbackRate || 0);
  const extra = extraPaymentsTotal(rec);
  let hours, basePay;
  // Hours paid at the pay-rule percents (hours x percent / 100, summed over
  // the shift's segments). Equals `hours` when no rule applies.
  let weightedHours = 0;
  let segments = [];
  if (rec.payMode === "global") {
    const amount = rec.globalAmount ? Number(rec.globalAmount) : 0;
    hours = rate > 0 && amount > 0 ? amount / rate : 0;
    basePay = amount;
    // A fixed amount is never scaled by pay rules.
    weightedHours = hours;
  } else {
    hours = recordHours(rec);
    // opts.dateStr / opts.payRules are supplied by the caller (it knows which
    // date this record belongs to - the event's, or the construction
    // session's - and which rules are currently in force).
    segments = computePaySegments(hours, opts.dateStr, opts.payRules || []);
    weightedHours = segments.reduce((sum, s) => sum + (s.hours * s.percent) / 100, 0);
    basePay = rate * weightedHours;
  }
  // The part of the pay that comes purely from pay rules (can be negative
  // for a rule below 100%).
  const premiumPay = rec.payMode === "global" ? 0 : rate * (weightedHours - hours);
  const pay = basePay + extra;
  // The "effective rate" now reflects extra payments too - e.g. 4 hours at
  // ₪50/hour (₪200) plus a ₪40 parking payment totals ₪240, which reads as
  // an effective ₪60/hour rather than the base ₪50/hour. Falls back to the
  // plain rate when there are no hours to divide by (avoids NaN/Infinity).
  const effRate = hours > 0 ? pay / hours : (rate || null);
  return { hours, pay, effRate, basePay, extra, weightedHours, premiumPay, segments };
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

// ---------------------------------------------------------------------------
// Pay rules (admin-configurable, global - saved in settings/global.payRules)
//
// A rule says: "on these days / dates, for these hours of the shift, pay
// <percent>% of the worker's normal hourly rate" (100 = normal, 150 = +50%,
// 80 = -20%). Shape:
//   { id, name, enabled, days: [0-6, 0 = Sunday] (empty = every day),
//     dateFrom, dateTo ("YYYY-MM-DD", "" = unbounded),
//     fromHour, toHour (1-based, inclusive: fromHour 10 + toHour 11 = the 10th
//     and 11th hour of the shift; null fromHour = from the start, null toHour
//     = until the end of the shift),
//     percent }
//
// For every hour of a shift the FIRST enabled rule (in list order) that
// matches that day + hour decides the percent, so a specific rule (e.g. "Saturday,
// hour 12 onward") must sit above a general one ("Saturday"). Hours that no
// rule matches are paid at 100%. Rules apply per record (one shift) and only
// to HOURLY-mode records - a fixed "global" amount is the agreed figure for
// the event and is never scaled. Pay is calculated live from the current rules.
// ---------------------------------------------------------------------------
const DEFAULT_PAY_RULES = [
  { id: "sat-12", name: "שבת - שעה 12 ואילך", enabled: true, days: [6], dateFrom: "", dateTo: "", fromHour: 12, toHour: null, percent: 200 },
  { id: "sat-10", name: "שבת - שעות 10-11", enabled: true, days: [6], dateFrom: "", dateTo: "", fromHour: 10, toHour: 11, percent: 175 },
  { id: "sat-base", name: "שבת", enabled: true, days: [6], dateFrom: "", dateTo: "", fromHour: null, toHour: null, percent: 150 },
  { id: "wd-12", name: "ימי חול - שעה 12 ואילך", enabled: true, days: [0, 1, 2, 3, 4, 5], dateFrom: "", dateTo: "", fromHour: 12, toHour: null, percent: 150 },
  { id: "wd-10", name: "ימי חול - שעות 10-11", enabled: true, days: [0, 1, 2, 3, 4, 5], dateFrom: "", dateTo: "", fromHour: 10, toHour: 11, percent: 125 },
];

function sanitizePayRule(r) {
  if (!r || typeof r !== "object") return null;
  const percent = Number(r.percent);
  if (!Number.isFinite(percent) || percent <= 0) return null;
  const hourOrNull = (v) => {
    if (v === "" || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  return {
    id: String(r.id || uid()),
    name: String(r.name || ""),
    enabled: r.enabled !== false,
    days: Array.isArray(r.days) ? Array.from(new Set(r.days.map(Number).filter((d) => d >= 0 && d <= 6))).sort() : [],
    dateFrom: typeof r.dateFrom === "string" ? r.dateFrom : "",
    dateTo: typeof r.dateTo === "string" ? r.dateTo : "",
    fromHour: hourOrNull(r.fromHour),
    toHour: hourOrNull(r.toHour),
    percent,
  };
}

// Nothing saved yet (field missing) -> the built-in defaults. A saved empty
// list is respected as "no rules at all".
function normalizePayRules(raw) {
  if (!Array.isArray(raw)) return DEFAULT_PAY_RULES;
  return raw.map(sanitizePayRule).filter(Boolean);
}

// Parsed at local noon so a timezone offset can never push a date onto the
// neighbouring day.
function ruleMatchesDate(rule, dateStr) {
  if (!dateStr) return false;
  if (rule.dateFrom && dateStr < rule.dateFrom) return false;
  if (rule.dateTo && dateStr > rule.dateTo) return false;
  if (Array.isArray(rule.days) && rule.days.length) {
    const d = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(d.getTime()) || !rule.days.includes(d.getDay())) return false;
  }
  return true;
}

// Splits one shift of `hours` hours on `dateStr` into consecutive segments
// [{ from, to, hours, percent }] (from/to = elapsed hours since the shift
// started), each paid at one percent. Adjacent segments with the same percent
// are merged. Returns [] for a zero-length shift.
function computePaySegments(hours, dateStr, rules) {
  if (!(hours > 0)) return [];
  const active = (rules || [])
    .filter((r) => r && r.enabled !== false && ruleMatchesDate(r, dateStr))
    .map((r) => ({
      start: r.fromHour != null ? Math.max(0, Number(r.fromHour) - 1) : 0,
      end: r.toHour != null ? Number(r.toHour) : Infinity,
      percent: Number(r.percent),
    }))
    .filter((r) => Number.isFinite(r.percent) && r.percent > 0 && r.end > r.start);
  const points = new Set([0, hours]);
  active.forEach((r) => {
    if (r.start > 0 && r.start < hours) points.add(r.start);
    if (r.end > 0 && r.end < hours) points.add(r.end);
  });
  const sorted = Array.from(points).sort((a, b) => a - b);
  const segments = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const mid = (a + b) / 2;
    const rule = active.find((r) => mid >= r.start && mid < r.end);
    const percent = rule ? rule.percent : 100;
    const last = segments[segments.length - 1];
    if (last && last.percent === percent) {
      last.to = b;
      last.hours += b - a;
    } else {
      segments.push({ from: a, to: b, hours: b - a, percent });
    }
  }
  return segments;
}

// Rules reach deep components (RecordRow etc.) through context so they don't
// have to be threaded through every intermediate component's props.
const PayRulesContext = React.createContext(DEFAULT_PAY_RULES);
function usePayRules() {
  return React.useContext(PayRulesContext);
}

// Compact number for display: 9 -> "9", 9.5 -> "9.5", 1.333 -> "1.33".
function fmtNum(n) {
  return String(Number(Number(n).toFixed(2)));
}

// "9 h x100% + 2 h x175% + 1 h x200%" - only built when at least one segment
// is not at the normal 100%, otherwise "" (nothing worth explaining).
function describePaySegments(segments, hoursLabel) {
  if (!segments || !segments.some((s) => s.percent !== 100)) return "";
  return segments.map((s) => `${fmtNum(s.hours)} ${hoursLabel} ×${fmtNum(s.percent)}%`).join(" + ");
}

// True if a "YYYY-MM-DD" date falls on a Saturday. Parsed at local noon so a
// timezone offset can never push it onto the neighbouring day.
function isSaturdayDate(dateStr) {
  if (!dateStr) return false;
  const d = new Date(`${dateStr}T12:00:00`);
  return !Number.isNaN(d.getTime()) && d.getDay() === 6;
}

// Default for the global "overtime" threshold - the number of hours in a
// single shift (one record on one event) after which the remaining hours
// count as "extra hours" instead of regular ones. Admin-configurable (saved
// in settings/global, edited from the admin's Personal Area page); this is
// only the fallback for when nothing has been saved yet, or the setting
// can't be read for any reason.
const DEFAULT_OVERTIME_THRESHOLD = 9;

function normalizeOvertimeThreshold(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 24 ? n : DEFAULT_OVERTIME_THRESHOLD;
}

// Shared by SummaryTab and the Workers-tab export: totals per employee for one month.
// Pending (not-yet-approved) join requests are excluded entirely - they
// haven't actually worked the event yet, and shouldn't inflate day counts
// or show up as a phantom zero-hour row in anyone's summary.
function computeMonthSummary(events, selMonth, rates, overtimeThreshold = DEFAULT_OVERTIME_THRESHOLD, payRules = []) {
  const map = {};
  for (const ev of events) {
    for (const rec of ev.records) {
      if (rec.status === "pending") continue;
      // A construction-phase record is attributed to the CONSTRUCTION's own
      // date (which can fall in a different month than the event itself -
      // e.g. building the day before), not the event's date.
      const effDate = (rec.context === "construction" && ev.construction?.date) ? ev.construction.date : ev.date;
      if (monthKey(effDate) !== selMonth) continue;
      const isSaturday = isSaturdayDate(effDate);
      const { hours, pay, effRate, weightedHours, premiumPay, segments } = recordPay(rec, rates?.[rec.employeeId], { dateStr: effDate, payRules });
      // Overtime is split per record (one shift on one event/construction
      // phase): hours up to the threshold are regular, anything beyond it is
      // extra - so 12 hours with a threshold of 9 gives 9 regular + 3 extra.
      // regular + extra always add back up to `hours`, which is left untouched.
      const extraHours = Math.max(0, hours - overtimeThreshold);
      const normalHours = hours - extraHours;
      if (!map[rec.employeeId]) map[rec.employeeId] = { hours: 0, normalHours: 0, extraHours: 0, weightedHours: 0, premiumPay: 0, saturdayHours: 0, saturdayDays: new Set(), pay: 0, byEvent: [], days: new Set() };
      const entry = map[rec.employeeId];
      entry.hours += hours;
      entry.weightedHours += weightedHours;
      entry.premiumPay += premiumPay;
      entry.normalHours += normalHours;
      entry.extraHours += extraHours;
      // Saturday work is counted both as hours and as distinct Saturday dates
      // (two records on the same Saturday still count as ONE Saturday).
      if (isSaturday) {
        entry.saturdayHours += hours;
        entry.saturdayDays.add(effDate);
      }
      entry.pay += pay;
      entry.byEvent.push({ eventName: ev.name, date: effDate, hours, normalHours, extraHours, weightedHours, premiumPay, segments, pay, effRate, isSaturday });
      entry.days.add(effDate);
    }
  }
  Object.values(map).forEach((v) => {
    v.dayCount = v.days.size;
    v.saturdayDayCount = v.saturdayDays.size;
  });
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
const XLSX_HIGHLIGHT_FILL = "FFFFFF00"; // classic "highlighter" yellow
const XLSX_THIN = { style: "thin" };
const XLSX_BORDER = { top: XLSX_THIN, bottom: XLSX_THIN, left: XLSX_THIN, right: XLSX_THIN };

// Written into the comments column of the monthly/yearly summary export for
// any worker flagged as a freelancer, so payroll staff don't accidentally
// issue them a salaried pay slip - highlighted yellow + bold in the actual
// spreadsheet (see addPayrollSheet below); CSV has no styling capability, so
// the CSV export gets the plain text only.
const FREELANCER_NOTE_TEXT = "עצמאי (לא להוציא תלוש)";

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
      if (val === FREELANCER_NOTE_TEXT) {
        styleXlsxCell(cell, { fill: XLSX_HIGHLIGHT_FILL, bold: true });
      } else {
        styleXlsxCell(cell);
      }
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
  { label: "שעות רגילות", width: 10 },
  { label: "שעות נוספות", width: 10 },
  { label: "ימי עבודה", width: 10 },
  { label: "ימי שבת", width: 10 },
  { label: "שעות שבת", width: 10 },
  { label: "שעות משוקללות", subLabel: "לפי כללי שכר", width: 12 },
  { label: "תוספת כללי שכר", subLabel: "₪", width: 12 },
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
      (d.normalHours ?? d.hours).toFixed(2),
      (d.extraHours ?? 0).toFixed(2),
      d.dayCount,
      d.saturdayDayCount || 0,
      (d.saturdayHours || 0).toFixed(2),
      // Hours after pay rules (hours x percent), and the shekel amount the
      // rules added to (or, for a rule under 100%, took off) the pay.
      (d.weightedHours ?? d.hours).toFixed(2),
      d.premiumPay ? Math.round(d.premiumPay) : 0,
      "",
      "",
      "",
      d.pay ? Math.round(d.pay) : "",
      payroll.bankNumber || "",
      payroll.branchNumber || "",
      payroll.accountNumber || "",
      payroll.isFreelancer ? FREELANCER_NOTE_TEXT : "",
    ];
  });
}

export default function App() {
  const [session, setSession] = useState(null); // { username, fullName, role, mustChangePassword, employeeId }
  const [checking, setChecking] = useState(true);
  const [screen, setScreen] = useState("login"); // login | register | forgot
  const [resetToken, setResetToken] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("resetToken");
    } catch (e) {
      return null;
    }
  });

  const clearResetToken = () => {
    setResetToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("resetToken");
      window.history.replaceState({}, "", url.toString());
    } catch (e) {
      // ignore
    }
  };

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

  // Password-reset links must work regardless of auth state (that's the
  // whole point) - checked before both the "still checking session" and
  // "logged in or not" branches below, and takes priority over everything.
  if (resetToken) {
    return (
      <LanguageProvider sessionUsername={session?.username} sessionLang={session?.language}>
        <ResetPasswordScreen token={resetToken} onDone={clearResetToken} />
      </LanguageProvider>
    );
  }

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
      <LoginScreen onLoggedIn={handleLoggedIn} onGoRegister={() => setScreen("register")} onGoForgotPassword={() => setScreen("forgot")} onGoForgotUsername={() => setScreen("forgotUsername")} />
    ) : screen === "register" ? (
      <RegisterScreen onRegistered={handleLoggedIn} onGoLogin={() => setScreen("login")} />
    ) : screen === "forgotUsername" ? (
      <ForgotUsernameScreen onGoLogin={() => setScreen("login")} />
    ) : (
      <ForgotPasswordScreen onGoLogin={() => setScreen("login")} />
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

// `light` = sits on a light (paper) ground instead of the dark header bar.
function LanguageToggle({ style, light }) {
  const { lang, toggleLang, t } = useLang();
  return (
    <button type="button" onClick={toggleLang} className={`hdr-btn${light ? " hdr-btn--light" : ""}`} style={style}>
      <Globe size={14} aria-hidden="true" />
      {lang === "he" ? t("switchToEnglish") : t("switchToHebrew")}
    </button>
  );
}

// The sign-in entrance (content rising, photograph settling) plays once per
// visit: moving between login, register and reset doesn't replay it.
let authEntrancePlayed = false;

// Inside AuthShell, FieldInput shows its placeholder text as a visible label
// above the field instead of only as a placeholder.
const AuthFormContext = React.createContext(false);

// Every sign-in style screen: a paper form panel on the reading-start side,
// a clean photograph (no overlay, no text on it) on the other. On a phone the
// photograph becomes a band above the form.
function AuthShell({ children }) {
  const { t, dir } = useLang();
  const [playEntrance] = useState(() => !authEntrancePlayed);
  useEffect(() => {
    authEntrancePlayed = true;
  }, []);
  return (
    <AuthFormContext.Provider value={true}>
      <div dir={dir} className={`auth-split${playEntrance ? " auth-enter" : ""}`} style={{ fontFamily: BODY_FONT, color: COLORS.text }}>
        <style>{BASE_CSS}</style>
        <div className="auth-panel">
          <div style={{ position: "absolute", top: 16, insetInlineEnd: 16, zIndex: 2 }}>
            <LanguageToggle light />
          </div>
          <div className="auth-stack">
            <div style={{ marginBottom: 32 }}>
              <img src={logoImg} alt="" width={56} height={56} style={{ width: 56, height: 56, borderRadius: "var(--r-md)", objectFit: "cover", display: "block", marginBottom: 20 }} />
              <div style={{ fontFamily: BRAND_FONT, fontWeight: 400, fontSize: 32, lineHeight: 1.1, letterSpacing: 1, textTransform: "uppercase", color: COLORS.ink }}>BarisTime</div>
              <div style={{ fontSize: 14, color: COLORS.muted, marginTop: 6 }}>{t("appTagline")}</div>
            </div>
            {children}
          </div>
        </div>
        <div className="auth-photo" aria-hidden="true">
          <img src="/back.png" alt="" />
        </div>
      </div>
    </AuthFormContext.Provider>
  );
}

// Best-effort: turns a placeholder string into a stable, valid HTML
// name/id - doesn't need to be pretty, just present and reasonably unique,
// so browsers stop flagging "form field has no id or name" and can offer
// sensible autofill.
function slugifyForName(str) {
  if (!str) return "";
  return str
    .toString()
    .trim()
    .replace(/[^\w\u0590-\u05FF]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

let fieldInputAutoCounter = 0;

function FieldInput(props) {
  const { name, id, placeholder, style, ...rest } = props;
  const inAuthForm = React.useContext(AuthFormContext);
  const autoNameRef = useRef(null);
  if (autoNameRef.current === null) {
    autoNameRef.current = slugifyForName(placeholder) || `field-${++fieldInputAutoCounter}`;
  }
  const finalName = name || autoNameRef.current;
  const finalId = id || finalName;
  // On the sign-in screens a field is 48px tall with 16px text and a visible
  // label above it (a placeholder is never the label). Elsewhere it keeps the
  // compact form-row size.
  const baseStyle = inAuthForm
    ? { width: "100%", height: 48, padding: "0 14px", border: `1px solid ${COLORS.border}`, borderRadius: "var(--r-sm)", boxSizing: "border-box", fontSize: 16, background: "#fff", color: COLORS.text }
    : { width: "100%", padding: "10px 12px", border: `1px solid ${COLORS.border}`, borderRadius: "var(--r-sm)", marginBottom: 10, boxSizing: "border-box", fontSize: 14, background: "#fff", color: COLORS.text };
  const input = (
    <input
      placeholder={inAuthForm ? undefined : placeholder}
      name={finalName}
      id={finalId}
      {...rest}
      style={{ ...baseStyle, ...(style || {}) }}
    />
  );
  if (!inAuthForm) return input;
  return (
    <div style={{ marginBottom: 16 }}>
      {placeholder && <label htmlFor={finalId} style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: COLORS.text }}>{placeholder}</label>}
      {input}
    </div>
  );
}

function ErrorMsg({ text }) {
  if (!text) return null;
  return (
    <div role="alert" style={{ color: COLORS.rust, background: "rgba(168,73,46,0.08)", border: "1px solid rgba(168,73,46,0.25)", borderRadius: "var(--r-sm)", padding: "8px 12px", fontSize: 13.5, lineHeight: 1.45, marginBottom: 12 }}>
      {text}
    </div>
  );
}

function LoginScreen({ onLoggedIn, onGoRegister, onGoForgotPassword, onGoForgotUsername }) {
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
      <FieldInput name="username" autoComplete="username" placeholder={t("username")} value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <FieldInput name="password" autoComplete="current-password" placeholder={t("password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <Btn variant="brass" style={{ width: "100%", minHeight: 48, marginTop: 8 }} onClick={submit}>
        {busy ? t("loggingIn") : t("login")}
      </Btn>
      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "4px 24px", margin: "20px 0 24px" }}>
        <button
          onClick={onGoForgotPassword}
          style={{ background: "none", border: "none", color: ON_PHOTO_MUTED, fontSize: 14, textDecoration: "underline", cursor: "pointer", padding: "6px 0" }}
        >
          {t("forgotPassword")}
        </button>
        <button
          onClick={onGoForgotUsername}
          style={{ background: "none", border: "none", color: ON_PHOTO_MUTED, fontSize: 14, textDecoration: "underline", cursor: "pointer", padding: "6px 0" }}
        >
          {t("forgotUsername")}
        </button>
      </div>
      <Btn variant="ghost" style={{ width: "100%" }} onClick={onGoRegister}>
        {t("newWorkerGoRegister")}
      </Btn>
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
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("register")}</div>
      <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("registerIntro1")} <span className="mono">1234</span>, {t("registerIntro2")}</div>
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

// Step 1 of the reset flow: collect a username and trigger the email (if the
// account has one on file). Always shows the same generic "check your
// email" message regardless of whether the username existed or had an
// email saved - see functions/index.js for why.
function ForgotPasswordScreen({ onGoLogin }) {
  const { t } = useLang();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!username.trim()) return;
    setError("");
    setBusy(true);
    try {
      await requestPasswordReset(username);
      setSent(true);
    } catch (e) {
      setError(e.message || "אירעה שגיאה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("forgotPasswordTitle")}</div>
      <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("forgotPasswordIntro")}</div>
      <ErrorMsg text={error} />
      {sent ? (
        <div style={{ fontSize: 15, color: ON_PHOTO_TEXT, lineHeight: 1.6, marginBottom: 16 }}>
          {t("resetLinkSentGeneric")}
        </div>
      ) : (
        <>
          <FieldInput placeholder={t("username")} value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
          <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
            {busy ? t("sendingResetLink") : t("sendResetLink")}
          </Btn>
        </>
      )}
      <button
        onClick={onGoLogin}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("backToLoginLink")}
      </button>
    </AuthShell>
  );
}

// "Forgot your username" - same pattern as the forgot-password screen: the
// person enters the email address saved on their profile, and if any
// account(s) use it, an email listing the username(s) is sent there. Always
// shows the same generic confirmation either way (see functions/index.js),
// so this can never be used to check whether an email address is registered.
function ForgotUsernameScreen({ onGoLogin }) {
  const { t } = useLang();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (busy || !email.trim()) return;
    setError("");
    setBusy(true);
    try {
      await requestUsernameReminder(email);
      setSent(true);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("forgotUsernameTitle")}</div>
      <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("forgotUsernameIntro")}</div>
      <ErrorMsg text={error} />
      {sent ? (
        <div style={{ fontSize: 15, color: ON_PHOTO_TEXT, lineHeight: 1.6, marginBottom: 16 }}>
          {t("usernameReminderSentGeneric")}
        </div>
      ) : (
        <>
          <FieldInput name="email" autoComplete="email" inputMode="email" placeholder={t("emailLookupPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
          <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
            {busy ? t("sendingResetLink") : t("sendUsernameReminder")}
          </Btn>
        </>
      )}
      <button
        onClick={onGoLogin}
        style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
      >
        {t("backToLoginLink")}
      </button>
    </AuthShell>
  );
}

// Step 2 of the reset flow: reached via the emailed ?resetToken=... link,
// shown regardless of current login state (see App()). Computes the new
// salt+hash client-side (same scheme as every other password operation in
// this app) and sends only that to confirmPasswordReset - never a plaintext
// password.
function ResetPasswordScreen({ token, onDone }) {
  const { t } = useLang();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    setError("");
    if (newPassword !== confirmPassword) {
      setError(t("passwordsDontMatch"));
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(token, newPassword);
      setSuccess(true);
    } catch (e) {
      setError(e.message || "אירעה שגיאה באיפוס הסיסמה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("resetPasswordTitle")}</div>
      {success ? (
        <>
          <div role="status" style={{ fontSize: 15, color: COLORS.green, fontWeight: 600, lineHeight: 1.55, marginBottom: 16 }}>{t("resetPasswordSuccess")}</div>
          <Btn variant="brass" style={{ width: "100%", justifyContent: "center" }} onClick={onDone}>
            {t("backToLoginLink")}
          </Btn>
        </>
      ) : (
        <>
          <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("resetPasswordIntro")}</div>
          <ErrorMsg text={error} />
          <FieldInput name="new-password" autoComplete="new-password" placeholder={t("newPassword")} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <FieldInput name="confirm-new-password" autoComplete="new-password" placeholder={t("confirmNewPassword")} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
          <Btn variant="brass" style={{ width: "100%", justifyContent: "center", marginBottom: 10 }} onClick={submit}>
            {busy ? t("resettingPassword") : t("resetPasswordButton")}
          </Btn>
          <button
            onClick={onDone}
            style={{ width: "100%", background: "none", border: "none", color: ON_PHOTO_MUTED, textShadow: ON_PHOTO_SHADOW, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}
          >
            {t("backToLoginLink")}
          </button>
        </>
      )}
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
      <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("passwordChangeIntro")}</div>
      <ErrorMsg text={error} />
      <FieldInput name="current-password" autoComplete="current-password" placeholder={t("currentPasswordDefault")} type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
      <FieldInput name="new-password" autoComplete="new-password" placeholder={t("newPassword")} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      <FieldInput name="confirm-new-password" autoComplete="new-password" placeholder={t("confirmNewPassword")} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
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
  const [email, setEmail] = useState("");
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
        email,
        bankDetails: { bankNumber, branchNumber, accountNumber },
      });
      if (session.employeeId) {
        await updateEmployeeName(session.employeeId, updated.fullName);
      }
      onDone(updated);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="title-font" style={{ fontSize: 17, marginBottom: 4, color: ON_PHOTO_TEXT, textShadow: ON_PHOTO_SHADOW }}>{t("completeProfileTitle")}</div>
      <div style={{ fontSize: 14, lineHeight: 1.55, color: ON_PHOTO_MUTED, marginBottom: 24 }}>{t("completeProfileIntro")}</div>
      <ErrorMsg text={error} />
      <FieldInput placeholder={t("fullNameHebrew")} value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <FieldInput
        placeholder={t("phonePlaceholder")}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        inputMode="tel"
      />
      <FieldInput
        placeholder={t("emailPlaceholder")}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        inputMode="email"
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
  const [sharedEventModalId, setSharedEventModalId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [myReadIds, setMyReadIds] = useState([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [myProfileIncomplete, setMyProfileIncomplete] = useState(false);
  const [overtimeThreshold, setOvertimeThreshold] = useState(DEFAULT_OVERTIME_THRESHOLD);
  const [payRules, setPayRules] = useState(DEFAULT_PAY_RULES);

  // The admin-set overtime threshold (settings/global) - everyone subscribes,
  // since each person's own monthly summary needs it to split regular vs.
  // extra hours. Falls back to the default if nothing's saved yet or the
  // setting can't be read.
  useEffect(() => {
    const unsub = subscribeToSettings((s) => {
      setOvertimeThreshold(normalizeOvertimeThreshold(s?.overtimeThreshold));
      // Pay rules ride on the same settings document. A missing field means
      // "never configured" -> built-in defaults; a saved list is used as-is.
      setPayRules(normalizePayRules(s?.payRules));
    });
    return () => unsub && unsub();
  }, []);

  // Consumes a shared-event deep link (?eventId=...) - pops up that event's
  // details in a closeable overlay centered on the page, rather than
  // navigating the person's current tab/view away from wherever they were.
  // The query param persists through the login/auth screens untouched (since
  // those don't rewrite the URL), so this works whether the link recipient
  // was already logged in or had to log in first. Runs once on mount, then
  // cleans the param out of the URL so it doesn't linger or re-trigger.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedEventId = params.get("eventId");
      if (sharedEventId) {
        setSharedEventModalId(sharedEventId);
        const url = new URL(window.location.href);
        url.searchParams.delete("eventId");
        window.history.replaceState({}, "", url.toString());
      }
    } catch (e) {
      // malformed URL - ignore
    }
  }, []);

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
      if (perm === "granted") registerForPushNotifications(session.username).catch(() => {});
    } catch (e) {
      // ignore
    }
  }, [session.username]);

  // If permission was already granted in a PAST session (before push
  // support existed, or on a browser/device that hasn't registered a token
  // yet), register for push now too - idempotent either way (arrayUnion
  // never adds a duplicate token).
  useEffect(() => {
    if (notifPermission === "granted") {
      registerForPushNotifications(session.username).catch(() => {});
    }
  }, [notifPermission, session.username]);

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

  // Only relevant for regular users: a single one-off read of their own
  // payroll doc, used both for the freelancer reminder banner AND to detect
  // an incomplete profile (missing phone/bank details) for the automatic
  // "please complete your profile" notification below.
  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    fetchMyPayrollInfo(session.username)
      .then((p) => {
        if (cancelled) return;
        setMyFreelancer(!!p?.isFreelancer);
        setMyProfileIncomplete(!p || !p.phone || !p.bankNumber || !p.branchNumber || !p.accountNumber);
      })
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

  // Notifications: everyone (admin + regular) subscribes to the full list
  // and their own read-state, then filters client-side down to whichever
  // ones actually apply to them (see notificationAppliesToMe below) - the
  // security rules allow broad read but admin-only write, same trade-off
  // already accepted for app-data.
  useEffect(() => {
    const unsub = subscribeToNotifications((list) => setNotifications(list));
    return () => unsub && unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToMyReadIds(session.username, (ids) => setMyReadIds(ids));
    return () => unsub && unsub();
  }, [session.username]);

  const notificationAppliesToMe = useCallback((n) => {
    const a = n.audience || {};
    if (a.type === "all") return true;
    if (a.type === "workers") return !isAdmin;
    if (a.type === "event") {
      const ev = data.events.find((e) => e.id === a.eventId);
      if (!ev) return false;
      return ev.records.some((r) => r.employeeId === session.employeeId && r.status !== "pending");
    }
    if (a.type === "users") return Array.isArray(a.userIds) && a.userIds.includes(session.username);
    return false;
  }, [isAdmin, data.events, session.employeeId, session.username]);

  const myNotifications = useMemo(() => notifications.filter(notificationAppliesToMe), [notifications, notificationAppliesToMe]);
  // Regular users with an incomplete profile get a synthetic (not a real
  // Firestore doc) notification prompting them to finish it - always shown
  // until they actually complete their profile, no read-state to track.
  const displayedNotifications = useMemo(() => {
    if (!myProfileIncomplete || isAdmin) return myNotifications;
    return [
      { id: "__complete_profile__", message: t("completeProfileNotification"), automatic: true, synthetic: true, createdAt: null },
      ...myNotifications,
    ];
  }, [myNotifications, myProfileIncomplete, isAdmin, t]);
  const unreadNotifCount = useMemo(
    () => displayedNotifications.filter((n) => n.synthetic || !myReadIds.includes(n.id)).length,
    [displayedNotifications, myReadIds]
  );

  // Fires a toast + real OS notification (same mechanism already used for
  // "new event" below) whenever a notification that applies to ME shows up
  // for the first time this session - not on the very first load (that
  // would re-fire for the entire backlog every time someone opens the app).
  const seenNotifIdsRef = useRef(null);
  useEffect(() => {
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const newOnes = notifications.filter((n) => !seenNotifIdsRef.current.has(n.id) && notificationAppliesToMe(n));
    newOnes.forEach((n) => {
      setToast(n.message);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(`BarisTime — ${t("tabNotifications")}`, { body: n.message, icon: "/logo.png", tag: `baristime-notif-${n.id}` });
        } catch (e) {
          // ignore - unsupported in this browser context
        }
      }
    });
    seenNotifIdsRef.current = new Set(notifications.map((n) => n.id));
  }, [notifications, notificationAppliesToMe, t]);

  const handleMarkNotifRead = useCallback((notificationId) => {
    markNotificationRead(session.username, notificationId).catch(() => {});
  }, [session.username]);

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
          // Only PUBLIC (non-hidden) events are announced, and an event counts
          // as "new" the moment it becomes public - created visible, or an admin
          // un-hiding it later. A hidden event is never announced.
          const publicEvents = incomingEvents.filter((ev) => !ev.hidden);
          if (seenEventIdsRef.current) {
            const newlyAdded = publicEvents.filter((ev) => !seenEventIdsRef.current.has(ev.id));
            newlyAdded.forEach((ev) => notifyNewEvent(ev));
          }
          seenEventIdsRef.current = new Set(publicEvents.map((ev) => ev.id));
        }
        setData((prev) => ({ employees: remote.employees || [], events: incomingEvents }));
        // Auto-select the first event THIS person may see (never a hidden one).
        const firstVisible = incomingEvents.find((ev) => isEventVisibleTo(ev, isAdmin, session.employeeId));
        setActiveEventId((cur) => cur || (firstVisible ? firstVisible.id : null));
      }
      setLoaded(true);
    });
    return () => unsubscribe();
  }, [isAdmin, notifyNewEvent, session.employeeId]);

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
  const adminUpdateWorker = useCallback(async (emp, { fullName, phone, email, bankNumber, branchNumber, accountNumber, isFreelancer }) => {
    const username = resolveUsername(emp);
    if (!username) throw new Error("לא נמצא שם משתמש עבור עובד/ת זה (ייתכן שטרם השלים/ה את ההרשמה)");
    const updated = await updateUserProfile(username, {
      fullName,
      phone,
      email,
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
    setData((d) => ({ ...d, events: [{ id, records: [], details: "", instructions: "", parkingArranged: false, hidden: false, location: "", time: "", endTime: null, globalRate: null, adminComments: "", crew: newEventCrew(), construction: null, ...eventData }, ...d.events] }));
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

  const addRecord = useCallback(async (eventId, employeeId, autoCheckIn, status, roleOrRoles, context) => {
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
    // A worker can now apply for more than one role at once (e.g. barista AND
    // runner) - roleOrRoles may be a single role key/null (admin-add,
    // construction, or a single-role join) or an array of candidate roles.
    // While more than one candidate remains, `role` itself stays null and
    // the admin picks exactly one at approval time; `appliedRoles` keeps the
    // full candidate list for display either way.
    const appliedRoles = Array.isArray(roleOrRoles) ? roleOrRoles.filter(Boolean) : (roleOrRoles ? [roleOrRoles] : []);
    const singleRole = appliedRoles.length === 1 ? appliedRoles[0] : null;
    setData((d) => ({
      ...d,
      events: d.events.map((e) => {
        if (e.id !== eventId) return e;
        // Guard against duplicate join requests for the same person + context
        // (e.g. a rapid double-click, or clicking again before the live data
        // has refreshed) - if one already exists, merge the newly-requested
        // roles into it instead of creating a second, duplicate row. If an
        // approved record already exists for this context, there's nothing
        // to do at all.
        const existing = e.records.find((r) => r.employeeId === employeeId && (r.context || "event") === ctx);
        if (existing) {
          if (existing.status !== "pending" || !appliedRoles.length) return e;
          const priorRoles = existing.appliedRoles?.length ? existing.appliedRoles : (existing.role ? [existing.role] : []);
          const priorLabels = existing.appliedRoleLabels?.length ? existing.appliedRoleLabels : priorRoles.map((rk) => resolveCrewRoleLabel(rk, e, t));
          const mergedRoles = [];
          const mergedLabels = [];
          [...priorRoles, ...appliedRoles].forEach((rk) => {
            if (!mergedRoles.includes(rk)) {
              const priorIdx = priorRoles.indexOf(rk);
              mergedRoles.push(rk);
              mergedLabels.push(priorIdx !== -1 ? priorLabels[priorIdx] : resolveCrewRoleLabel(rk, e, t));
            }
          });
          return {
            ...e,
            records: e.records.map((r) =>
              r.id === existing.id
                ? { ...r, appliedRoles: mergedRoles, appliedRoleLabels: mergedLabels, role: mergedRoles.length === 1 ? mergedRoles[0] : null, roleLabel: mergedRoles.length === 1 ? mergedLabels[0] : null }
                : r
            ),
          };
        }
        // A worker's pay for this event is made up of a global rate (if the
        // admin set one for that specific context - the event itself or its
        // separate construction phase) or their own hourly rate otherwise.
        // This picks the right default automatically at join time; the
        // admin can still override per-record afterward via the existing
        // pay-mode controls.
        const ctxGlobalRate = ctx === "construction" ? e.construction?.globalRate : e.globalRate;
        const hasGlobal = ctxGlobalRate != null && ctxGlobalRate !== "";
        // Snapshot each applied role's current label right now - if an admin
        // later edits/removes the crew definition it points to, this record
        // still remembers what it actually was, instead of becoming
        // impossible to display/group correctly (see resolveCrewRoleLabel).
        const appliedRoleLabels = appliedRoles.map((rk) => resolveCrewRoleLabel(rk, e, t));
        const singleRoleLabel = singleRole ? resolveCrewRoleLabel(singleRole, e, t) : null;
        const newRecord = {
          id: uid(), employeeId, status: status || "approved",
          checkIn: autoCheckIn ? nowTimeStr() : null, checkOut: null, manualHours: null,
          payMode: hasGlobal ? "global" : "hourly",
          globalAmount: hasGlobal ? ctxGlobalRate : null,
          hourlyRate, arrivalTime: null, role: singleRole, roleLabel: singleRoleLabel, appliedRoles, appliedRoleLabels, context: ctx, extraPayments: [],
        };
        return { ...e, records: [...e.records, newRecord] };
      }),
    }));
  }, [rates, isAdmin, t]);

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

  // What this person is allowed to see. `data.events` itself always stays the
  // full list (see isEventVisibleTo) - every screen that SHOWS events gets this.
  const visibleEvents = useMemo(
    () => data.events.filter((ev) => isEventVisibleTo(ev, isAdmin, session.employeeId)),
    [data.events, isAdmin, session.employeeId]
  );
  const activeEvent = visibleEvents.find((e) => e.id === activeEventId) || null;

  // A shared-event popup only makes sense while this person can see that
  // event. Once the data has loaded, drop it as soon as the event isn't
  // visible to them (hidden from them, deleted, or they just lost access by
  // leaving / cancelling / being rejected) - otherwise it would pop back up by
  // itself the moment access was ever granted again.
  useEffect(() => {
    if (!loaded || !sharedEventModalId) return;
    if (!visibleEvents.some((e) => e.id === sharedEventModalId)) setSharedEventModalId(null);
  }, [loaded, sharedEventModalId, visibleEvents]);

  return (
    <PayRulesContext.Provider value={payRules}>
    <div dir={dir} style={{ fontFamily: BODY_FONT, background: COLORS.paper, minHeight: "100vh", width: "100%", maxWidth: "100vw", overflowX: "hidden", color: COLORS.text }}>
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
        .events-grid > * { min-width: 0; }

        /* The construction-details box hugs its text and avoids awkward mid-
           sentence line breaks - but ONLY when there's actually room to do
           so (desktop/tablet). On narrow phones, forcing that would make the
           box (and its grid column) wider than the screen, so it falls back
           to plain wrapping there instead. */
        @media (min-width: 700px) {
          .construction-info-box { width: fit-content; }
          .construction-info-line { flex-wrap: nowrap !important; white-space: nowrap; }
        }

        @media (max-width: 700px) {
          .events-grid { grid-template-columns: 1fr; }
          #event-detail-panel { order: -1; }
          .header-logos img { height: 48px !important; }
          .header-inner { justify-content: center; text-align: center; }
          .header-controls { justify-content: center; gap: 8px 12px !important; }
          .hdr-divider { display: none; }
          .tabs-inner .tab-btn { padding: 0 14px !important; font-size: 14px !important; }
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
              <a href="https://www.instagram.com/dr_bar_service/" target="_blank" rel="noopener noreferrer" style={{ display: "flex" }}>
                <img src={drbarLogo} alt="Dr. Bar" style={{ height: 64, width: "auto", objectFit: "contain" }} />
              </a>
              <a href="https://www.instagram.com/chaplin1bar/" target="_blank" rel="noopener noreferrer" style={{ display: "flex" }}>
                <img src={chaplinLogo} alt="Chaplin" style={{ height: 64, width: "auto", objectFit: "contain" }} />
              </a>
            </div>
            <div style={{ width: 36, height: 36, borderRadius: "50%", border: `2px solid ${COLORS.brass}`, overflow: "hidden", flexShrink: 0 }}>
              <img src={logoImg} alt="BarisTime" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <div>
              <div style={{ fontFamily: BRAND_FONT, fontWeight: 400, fontSize: 22, letterSpacing: 0.8, textTransform: "uppercase" }}>BarisTime</div>
              <div style={{ fontSize: 12, color: "#C9C2AF" }}>{t("appTagline")}</div>
            </div>
          </div>
          <div className="header-controls" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, whiteSpace: "nowrap" }}>
              {isAdmin && <ShieldCheck size={15} color={COLORS.brass} />}
              <span>{session.fullName}</span>
              {isAdmin && <span className="mono" style={{ fontSize: 10.5, color: "#C9A227" }}>{t("admin")}</span>}
            </div>
            <div className="hdr-divider" style={{ width: 1, height: 22, background: "#4A473E" }} />
            <LanguageToggle />
            <NotificationBell
              notifications={displayedNotifications}
              readIds={myReadIds}
              unreadCount={unreadNotifCount}
              open={showNotifPanel}
              onToggle={() => setShowNotifPanel((v) => !v)}
              onClose={() => setShowNotifPanel(false)}
              onItemClick={(n) => {
                if (n.synthetic) {
                  setShowProfile(true);
                  setShowNotifPanel(false);
                } else if (!myReadIds.includes(n.id)) {
                  handleMarkNotifRead(n.id);
                }
              }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {notifPermission !== "unsupported" && (
              <button
                type="button"
                className="hdr-btn"
                onClick={notifPermission === "default" ? requestNotifPermission : undefined}
                title={
                  notifPermission === "granted"
                    ? t("notificationsOn")
                    : notifPermission === "denied"
                    ? t("notificationsBlocked")
                    : t("notificationsEnable")
                }
                aria-label={
                  notifPermission === "granted"
                    ? t("notificationsOn")
                    : notifPermission === "denied"
                    ? t("notificationsBlocked")
                    : t("notificationsEnable")
                }
                style={{
                  cursor: notifPermission === "default" ? "pointer" : "default",
                  color: notifPermission === "granted" ? "#C9A227" : COLORS.paper,
                  opacity: notifPermission === "denied" ? 0.5 : 1,
                }}
              >
                {notifPermission === "granted" ? <BellRing size={16} aria-hidden="true" /> : notifPermission === "denied" ? <BellOff size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              className="hdr-btn"
              onClick={() => setShowProfile((v) => !v)}
              title={t("personalArea")}
              aria-label={t("personalArea")}
              aria-pressed={showProfile}
            >
              <UserCircle size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="hdr-btn"
              onClick={onLogout}
              title={t("logout")}
              aria-label={t("logout")}
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
            </div>
            <div className="hdr-divider" style={{ width: 1, height: 22, background: "#4A473E" }} />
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
              ...(isAdmin ? [{ id: "notifications", label: t("tabNotifications"), icon: Megaphone }] : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className="tab-btn"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => setTab(item.id)}
              >
                <item.icon size={16} aria-hidden="true" />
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
            overtimeThreshold={overtimeThreshold}
            onSaveOvertimeThreshold={saveOvertimeThreshold}
            payRules={payRules}
            onSavePayRules={savePayRules}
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
            {tab === "notifications" && isAdmin && (
              <NotificationsAdminTab
                events={data.events}
                employees={data.employees}
                resolveUsername={resolveUsername}
                notifications={notifications}
                createdByUsername={session.username}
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
                events={visibleEvents}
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
            {tab === "summary" && <SummaryTab overtimeThreshold={overtimeThreshold} payRules={payRules} events={visibleEvents} employees={data.employees} isAdmin={isAdmin} session={session} rates={rates} payrollByEmployeeId={payrollByEmployeeId} />}
          </>
        )}
      </div>

      {toast && <NewEventToast text={toast} onClose={() => setToast(null)} />}
      {sharedEventModalId && (
        <SharedEventModal
          event={visibleEvents.find((e) => e.id === sharedEventModalId) || null}
          employees={data.employees}
          isAdmin={isAdmin}
          session={session}
          onClose={() => setSharedEventModalId(null)}
        />
      )}
    </div>
    </PayRulesContext.Provider>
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

// The header's notification center - a bell with an unread badge, opening a
// dropdown of everything addressed to the current person (manual admin
// announcements, automatic event reminders, and the synthetic "complete
// your profile" nudge). Shared by admins and regular users alike; the list
// itself is already pre-filtered to "applies to me" by the caller.
function NotificationBell({ notifications, readIds, unreadCount, open, onToggle, onClose, onItemClick }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) onClose();
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, onClose]);

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="hdr-btn"
        onClick={onToggle}
        title={t("notificationCenterTitle")}
        aria-label={t("notificationCenterTitle")}
        aria-expanded={open}
        aria-pressed={open}
        style={{ position: "relative" }}
      >
        <Bell size={16} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            className="mono"
            style={{
              position: "absolute", top: -6, insetInlineEnd: -6, background: COLORS.rust, color: "#fff",
              borderRadius: 10, fontSize: 12, fontWeight: 700, minWidth: 20, height: 20, lineHeight: "20px",
              textAlign: "center", padding: "0 2px",
            }}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div
          style={{
            position: "absolute", top: "calc(100% + 8px)", insetInlineEnd: 0, width: 320, maxWidth: "90vw",
            maxHeight: 420, overflowY: "auto", background: "#fff", border: `1px solid ${COLORS.line}`,
            borderRadius: "var(--r-md)", boxShadow: "0 12px 32px rgba(58,42,28,0.16)", zIndex: 150, color: COLORS.text,
          }}
        >
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${COLORS.line}`, fontWeight: 700, fontSize: 14 }}>
            {t("notificationCenterTitle")}
          </div>
          {notifications.length === 0 ? (
            <div style={{ padding: "24px 16px", fontSize: 14, color: COLORS.muted, textAlign: "center" }}>{t("noNotifications")}</div>
          ) : (
            notifications.map((n) => {
              const isUnread = n.synthetic || !readIds.includes(n.id);
              return (
                <div
                  key={n.id}
                  onClick={() => onItemClick(n)}
                  className="notif-item"
                  style={{
                    padding: "12px 16px", borderBottom: `1px solid ${COLORS.line}`,
                    background: isUnread ? COLORS.warnBg : "#fff", cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 4 }}>{n.message}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <span className="mono" style={{ fontSize: 10.5, color: COLORS.muted }}>
                      {n.createdAt ? new Date(n.createdAt).toLocaleString(locale) : ""}
                    </span>
                    {n.automatic && (
                      <span style={{ fontSize: 12, fontWeight: 700, color: COLORS.brassDark, background: COLORS.paperDeep, borderRadius: 20, padding: "2px 8px" }}>
                        {t("notifyAutomaticTag")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// Admin-only composer + history, in its own dedicated tab (not squeezed
// into an existing one) so it reads as a proper, professional feature
// rather than an afterthought bolted onto another page.
function NotificationsAdminTab({ events, employees, resolveUsername, notifications, createdByUsername }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";
  const [message, setMessage] = useState("");
  const [audienceType, setAudienceType] = useState("all");
  const [eventId, setEventId] = useState("");
  const [selectedUsernames, setSelectedUsernames] = useState([]);
  const [sendEmail, setSendEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const workerOptions = employees
    .map((e) => ({ id: e.id, name: e.name, username: resolveUsername(e) }))
    .filter((w) => w.username);

  const toggleUsername = (username) => {
    setSelectedUsernames((prev) => (prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]));
  };

  const submit = async () => {
    setError("");
    if (!message.trim()) { setError(t("notifyMessageRequired")); return; }
    if (audienceType === "event" && !eventId) { setError(t("notifySelectEventRequired")); return; }
    if (audienceType === "users" && selectedUsernames.length === 0) { setError(t("notifySelectUsersRequired")); return; }

    let audience;
    if (audienceType === "all") audience = { type: "all" };
    else if (audienceType === "workers") audience = { type: "workers" };
    else if (audienceType === "event") audience = { type: "event", eventId };
    else audience = { type: "users", userIds: selectedUsernames };

    setBusy(true);
    try {
      await createNotification({ message: message.trim(), audience, sendEmail, automatic: false, createdBy: createdByUsername });
      setMessage("");
      setSelectedUsernames([]);
      setSendEmail(false);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    } catch (e) {
      setError(t("notifySendFailed"));
    } finally {
      setBusy(false);
    }
  };

  const describeAudience = (n) => {
    const a = n.audience || {};
    if (a.type === "all") return t("notifyAudienceAll");
    if (a.type === "workers") return t("notifyAudienceWorkers");
    if (a.type === "event") {
      const ev = events.find((e) => e.id === a.eventId);
      return `${t("notifyAudienceEvent")}: ${ev ? ev.name : "?"}`;
    }
    if (a.type === "users") return `${t("notifyAudienceUsers")} (${(a.userIds || []).length})`;
    return "";
  };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div className="title-font" style={{ fontSize: 20, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
        <Megaphone size={20} color={COLORS.brassDark} /> {t("tabNotifications")}
      </div>

      <Card style={{ marginBottom: 24 }}>
        <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>{t("notifyComposerTitle")}</div>
        <ErrorMsg text={error} />
        {success && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("notifySentSuccess")}</div>}

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t("notifyMessagePlaceholder")}
          rows={3}
          style={{ width: "100%", padding: "9px 11px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 16, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
        />

        <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 8, fontWeight: 700 }}>{t("notifyAudienceLabel")}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
          {[
            { key: "all", label: t("notifyAudienceAll") },
            { key: "workers", label: t("notifyAudienceWorkers") },
            { key: "event", label: t("notifyAudienceEvent") },
            { key: "users", label: t("notifyAudienceUsers") },
          ].map((opt) => (
            <label key={opt.key} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13.5, cursor: "pointer" }}>
              <input type="radio" name="notif-audience" checked={audienceType === opt.key} onChange={() => setAudienceType(opt.key)} style={{ cursor: "pointer" }} />
              {opt.label}
            </label>
          ))}
        </div>

        {audienceType === "event" && (
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 16, boxSizing: "border-box" }}
          >
            <option value="">{t("notifySelectEvent")}</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>{ev.name} · {fmtDate(ev.date, locale)}</option>
            ))}
          </select>
        )}

        {audienceType === "users" && (
          <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: 10, marginBottom: 16, maxHeight: 190, overflowY: "auto" }}>
            {workerOptions.length === 0 ? (
              <div style={{ fontSize: 12.5, color: COLORS.muted }}>{t("noWorkersYet")}</div>
            ) : (
              workerOptions.map((w) => (
                <label key={w.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "5px 2px", cursor: "pointer" }}>
                  <input type="checkbox" checked={selectedUsernames.includes(w.username)} onChange={() => toggleUsername(w.username)} style={{ cursor: "pointer" }} />
                  {w.name}
                </label>
              ))
            )}
          </div>
        )}

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: COLORS.text, marginBottom: 16, cursor: "pointer", userSelect: "none" }}>
          <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} style={{ cursor: "pointer" }} />
          <Mail size={14} color={COLORS.brassDark} /> {t("notifySendViaEmail")}
        </label>

        <Btn variant="brass" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>
          {busy ? t("notifySending") : <><Send size={14} /> {t("notifySendButton")}</>}
        </Btn>
      </Card>

      <div className="title-font" style={{ fontSize: 16, marginBottom: 12 }}>{t("notifyHistoryTitle")}</div>
      {notifications.length === 0 ? (
        <EmptyState text={t("notifyNoHistoryYet")} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {notifications.map((n) => (
            <Card key={n.id} style={{ padding: "12px 16px" }}>
              <div style={{ fontSize: 13.5, color: COLORS.text, marginBottom: 8, lineHeight: 1.5 }}>{n.message}</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span className="mono" style={{ fontSize: 11, color: COLORS.muted }}>
                  {n.createdAt ? new Date(n.createdAt).toLocaleString(locale) : ""}
                </span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10.5, background: COLORS.paperDeep, color: COLORS.brassDark, borderRadius: 20, padding: "2px 9px", fontWeight: 700 }}>
                    {describeAudience(n)}
                  </span>
                  {n.sendEmail && (
                    <span style={{ fontSize: 10.5, background: "#EAF1EC", color: COLORS.green, borderRadius: 20, padding: "2px 9px", fontWeight: 700 }}>
                      {t("notifyEmailSentTag")}
                    </span>
                  )}
                  {n.automatic && (
                    <span style={{ fontSize: 10.5, background: COLORS.warnBg, color: COLORS.warnBorder, borderRadius: 20, padding: "2px 9px", fontWeight: 700 }}>
                      {t("notifyAutomaticTag")}
                    </span>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// Popped up when someone opens a shared event link (?eventId=...) - a
// closeable overlay centered on the page showing that event's public
// details, rather than silently navigating their current tab/view away.
// Deliberately read-only (no clock-in/out, no join button) - it's a quick
// preview, not a replacement for the full Events tab.
function SharedEventModal({ event, employees, isAdmin, session, onClose }) {
  const { t, lang } = useLang();
  const locale = lang === "en" ? "en-US" : "he-IL";

  if (!event) return null;

  const myEmployee = employees.find((e) => e.id === session.employeeId) || null;
  const hasApprovedRecord = event.records.some((r) => r.employeeId === myEmployee?.id && r.status !== "pending");

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(35,33,29,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 300 }}
      onClick={onClose}
    >
      <div style={{ maxWidth: 480, width: "100%", maxHeight: "100%", overflowY: "auto", WebkitOverflowScrolling: "touch" }} onClick={(e) => e.stopPropagation()}>
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
            <div className="title-font" style={{ fontSize: 18 }}>{event.name}</div>
            <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: COLORS.muted, flexShrink: 0, display: "flex" }}>
              <X size={18} />
            </button>
          </div>
          <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>
            {fmtDate(event.date, locale)}{event.time ? ` · ${event.time}` : ""}{event.endTime ? `–${event.endTime}` : ""}
          </div>
          {event.location && (
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
              <MapPin size={13} /> {event.location}
            </div>
          )}
          {event.parkingArranged && (
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
              <Car size={13} /> {t("parkingYes")}
            </div>
          )}
          {event.details && <div style={{ fontSize: 13, color: COLORS.text, marginTop: 6, whiteSpace: "pre-wrap" }}>{event.details}</div>}
          {(isAdmin || hasApprovedRecord) && event.instructions && (
            <div style={{ marginTop: 8, background: "#EAF1EC", border: `1px solid ${COLORS.green}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: COLORS.green, marginBottom: 3 }}>
                <ClipboardList size={13} /> {t("instructionsLabel")}
              </div>
              <div style={{ whiteSpace: "pre-wrap", color: COLORS.text }}>{linkifyText(event.instructions)}</div>
            </div>
          )}
          <CrewSummary event={event} isAdmin={isAdmin} />
          <Btn variant="ghost" style={{ width: "100%", justifyContent: "center", marginTop: 16 }} onClick={onClose}>
            <X size={13} /> {t("cancel")}
          </Btn>
        </Card>
      </div>
    </div>
  );
}

// Admin-only global setting, shown on the Personal Area page: after how many
// hours in a single shift the remaining hours count as overtime ("extra
// hours") in the monthly summary and every export. Saved to settings/global
// (see saveOvertimeThreshold in firebase.js), so it applies to the whole
// system - and to every worker's own summary view - not just this browser.
function OvertimeSettingsCard({ overtimeThreshold, onSave }) {
  const { t } = useLang();
  const [value, setValue] = useState(String(overtimeThreshold));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Keep the box in sync if the saved value changes from elsewhere (another
  // admin/device, or the initial load finishing after this first rendered).
  useEffect(() => {
    setValue(String(overtimeThreshold));
  }, [overtimeThreshold]);

  const save = async () => {
    setError("");
    setSaved(false);
    const n = Number(value);
    if (!Number.isFinite(n) || n < 1 || n > 24) {
      setError(t("overtimeThresholdInvalid"));
      return;
    }
    setBusy(true);
    try {
      await onSave(n);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setError(t("overtimeThresholdSaveFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="title-font" style={{ fontSize: 16, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
        <Clock size={16} color={COLORS.brassDark} /> {t("overtimeSettingsTitle")}
      </div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 12, lineHeight: 1.5 }}>{t("overtimeSettingsHint")}</div>
      <ErrorMsg text={error} />
      {saved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("overtimeThresholdSaved")}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13 }}>{t("overtimeThresholdLabel")}</span>
        <input
          type="number"
          name="overtime-threshold"
          id="overtime-threshold"
          min="1"
          max="24"
          step="0.25"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          style={{ width: 90, padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, fontSize: 14 }}
        />
        <span style={{ fontSize: 13 }}>{t("hoursSuffix")}</span>
        <Btn variant="brass" onClick={save}>
          {busy ? t("saving") : t("save")}
        </Btn>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Admin-only pay-rules editor (Personal Area page). It works on a local draft:
// nothing reaches Firestore until "Save", so the admin can add, reorder and
// try rules freely and still discard everything. What a rule means is
// documented with the pay-rule engine near the top of this file.
// ---------------------------------------------------------------------------
const PAY_RULE_INPUT_STYLE = { padding: "7px 9px", border: `1px solid ${COLORS.border}`, borderRadius: 7, fontSize: 13.5, background: "#fff", color: COLORS.text, fontFamily: "inherit" };

function weekdayShort(day, lang) {
  // 2024-01-07 was a Sunday, so day 0 = Sunday.
  return new Date(2024, 0, 7 + day).toLocaleDateString(lang === "en" ? "en-US" : "he-IL", { weekday: "short" });
}

// "Sat · hours 10–11" - the "when" half of a rule's one-line summary.
function describePayRuleWhen(rule, t, lang) {
  const parts = [];
  const days = rule.days || [];
  if (days.length === 0 || days.length === 7) parts.push(t("payRuleEveryDay"));
  else if (days.length === 6 && !days.includes(6)) parts.push(t("payRuleSunToFri"));
  else parts.push(days.map((d) => weekdayShort(d, lang)).join(", "));
  if (rule.dateFrom || rule.dateTo) parts.push(`${rule.dateFrom || "…"} → ${rule.dateTo || "…"}`);
  if (rule.fromHour == null && rule.toHour == null) parts.push(t("payRuleAllHours"));
  else if (rule.toHour == null) parts.push(t("payRuleHoursFrom", { from: fmtNum(rule.fromHour) }));
  else parts.push(t("payRuleHoursRange", { from: fmtNum(rule.fromHour ?? 1), to: fmtNum(rule.toHour) }));
  return parts.join(" · ");
}

function RuleIconBtn({ onClick, label, danger, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="biz-btn biz-btn-ghost"
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, borderRadius: 7, cursor: "pointer", background: "transparent", border: `1px solid ${COLORS.border}`, color: danger ? COLORS.rust : COLORS.muted }}
    >
      {children}
    </button>
  );
}

// Edits ONE rule on its own local copy; "Apply" validates and hands the clean
// rule back, "Cancel" throws the changes away.
function PayRuleEditor({ rule, onApply, onCancel }) {
  const { t, lang } = useLang();
  const [draft, setDraft] = useState(() => ({
    ...rule,
    days: Array.isArray(rule.days) ? rule.days : [],
    fromHour: rule.fromHour == null ? "" : String(rule.fromHour),
    toHour: rule.toHour == null ? "" : String(rule.toHour),
    percent: String(rule.percent),
  }));
  const [error, setError] = useState("");
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const toggleDay = (d) => set({ days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() });

  const apply = () => {
    const percent = Number(draft.percent);
    if (!Number.isFinite(percent) || percent <= 0) {
      setError(t("payRulePercentInvalid"));
      return;
    }
    const fromRaw = String(draft.fromHour).trim();
    const toRaw = String(draft.toHour).trim();
    const from = fromRaw === "" ? null : Number(fromRaw);
    const to = toRaw === "" ? null : Number(toRaw);
    if ((from != null && !(from > 0)) || (to != null && !(to > 0)) || (from != null && to != null && from > to)) {
      setError(t("payRuleHoursInvalid"));
      return;
    }
    if (draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo) {
      setError(t("payRuleDatesInvalid"));
      return;
    }
    onApply({ ...draft, name: draft.name.trim(), percent, fromHour: from, toHour: to });
  };

  const labelStyle = { fontSize: 12, color: COLORS.muted, marginBottom: 4, fontWeight: 700 };
  const hintStyle = { fontSize: 11.5, color: COLORS.muted, marginTop: 4, lineHeight: 1.45 };
  const idp = `pay-rule-${rule.id}`;

  return (
    <div style={{ border: `1px solid ${COLORS.brass}`, borderRadius: 9, padding: 12, background: COLORS.paper, display: "flex", flexDirection: "column", gap: 14 }}>
      <ErrorMsg text={error} />

      <div>
        <div style={labelStyle}>{t("payRuleName")}</div>
        <input type="text" id={`${idp}-name`} name={`${idp}-name`} value={draft.name} onChange={(e) => set({ name: e.target.value })} style={{ ...PAY_RULE_INPUT_STYLE, width: "100%" }} />
      </div>

      <div>
        <div style={labelStyle}>{t("payRuleDays")}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => {
            const on = draft.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                aria-pressed={on}
                style={{ minWidth: 46, padding: "7px 8px", borderRadius: 7, cursor: "pointer", fontSize: 13, fontWeight: 700, border: `1px solid ${on ? COLORS.brass : COLORS.border}`, background: on ? COLORS.brass : "#fff", color: on ? "#fff" : COLORS.text }}
              >
                {weekdayShort(d, lang)}
              </button>
            );
          })}
        </div>
        <div style={hintStyle}>{t("payRuleDaysHint")}</div>
      </div>

      <div>
        <div style={labelStyle}>{t("payRuleDateRange")}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label htmlFor={`${idp}-from`} style={{ fontSize: 12.5 }}>{t("payRuleDateFrom")}</label>
          <input type="date" id={`${idp}-from`} name={`${idp}-from`} value={draft.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} style={PAY_RULE_INPUT_STYLE} />
          <label htmlFor={`${idp}-to`} style={{ fontSize: 12.5 }}>{t("payRuleDateTo")}</label>
          <input type="date" id={`${idp}-to`} name={`${idp}-to`} value={draft.dateTo} onChange={(e) => set({ dateTo: e.target.value })} style={PAY_RULE_INPUT_STYLE} />
        </div>
      </div>

      <div>
        <div style={labelStyle}>{t("payRuleHoursLabel")}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label htmlFor={`${idp}-fromh`} style={{ fontSize: 12.5 }}>{t("payRuleFromHour")}</label>
          <input type="number" min="1" step="1" id={`${idp}-fromh`} name={`${idp}-fromh`} value={draft.fromHour} onChange={(e) => set({ fromHour: e.target.value })} style={{ ...PAY_RULE_INPUT_STYLE, width: 80 }} />
          <label htmlFor={`${idp}-toh`} style={{ fontSize: 12.5 }}>{t("payRuleToHour")}</label>
          <input type="number" min="1" step="1" id={`${idp}-toh`} name={`${idp}-toh`} value={draft.toHour} onChange={(e) => set({ toHour: e.target.value })} style={{ ...PAY_RULE_INPUT_STYLE, width: 80 }} />
        </div>
        <div style={hintStyle}>{t("payRuleHoursHint")}</div>
      </div>

      <div>
        <div style={labelStyle}>{t("payRulePercent")}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="number" min="1" step="1" id={`${idp}-percent`} name={`${idp}-percent`} value={draft.percent} onChange={(e) => set({ percent: e.target.value })} onKeyDown={(e) => e.key === "Enter" && apply()} style={{ ...PAY_RULE_INPUT_STYLE, width: 100 }} />
          <span style={{ fontSize: 14, fontWeight: 700 }}>%</span>
        </div>
        <div style={hintStyle}>{t("payRulePercentHint")}</div>
      </div>

      <label htmlFor={`${idp}-enabled`} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
        <input type="checkbox" id={`${idp}-enabled`} name={`${idp}-enabled`} checked={draft.enabled !== false} onChange={(e) => set({ enabled: e.target.checked })} />
        {t("payRuleEnabled")}
      </label>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Btn variant="green" onClick={apply}><Check size={14} /> {t("payRuleApply")}</Btn>
        <Btn variant="ghost" onClick={onCancel}><X size={14} /> {t("cancel")}</Btn>
      </div>
    </div>
  );
}

// A scratch calculator on the DRAFT rules: pick a date and a shift length and
// see which hours land on which percent, before anything is saved.
function PayRulesTester({ rules }) {
  const { t, lang } = useLang();
  const [date, setDate] = useState(todayISO());
  const [hours, setHours] = useState("12");
  const [rate, setRate] = useState("50");
  const h = Number(hours);
  const r = Number(rate) || 0;
  const segments = h > 0 && date ? computePaySegments(h, date, rules) : [];
  const weighted = segments.reduce((s, x) => s + (x.hours * x.percent) / 100, 0);
  const dayName = date ? weekdayShort(new Date(`${date}T12:00:00`).getDay(), lang) : "";
  const small = { ...PAY_RULE_INPUT_STYLE, width: 96 };

  return (
    <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px dashed ${COLORS.border}` }}>
      <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>{t("payRulesTesterTitle")}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <label htmlFor="pay-tester-date" style={{ fontSize: 12.5 }}>{t("payRulesTesterDate")}</label>
        <input type="date" id="pay-tester-date" name="pay-tester-date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...PAY_RULE_INPUT_STYLE, width: 150 }} />
        {dayName && <span style={{ fontSize: 12.5, color: COLORS.muted, fontWeight: 700 }}>{dayName}</span>}
        <label htmlFor="pay-tester-hours" style={{ fontSize: 12.5 }}>{t("payRulesTesterHours")}</label>
        <input type="number" min="0" step="0.25" id="pay-tester-hours" name="pay-tester-hours" value={hours} onChange={(e) => setHours(e.target.value)} style={small} />
        <label htmlFor="pay-tester-rate" style={{ fontSize: 12.5 }}>{t("payRulesTesterRate")}</label>
        <input type="number" min="0" step="1" id="pay-tester-rate" name="pay-tester-rate" value={rate} onChange={(e) => setRate(e.target.value)} style={small} />
      </div>
      {segments.length === 0 ? (
        <div style={{ fontSize: 12.5, color: COLORS.muted }}>{t("payRulesTesterNoHours")}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {segments.map((seg, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
              <span>{t("payRuleHoursRange", { from: fmtNum(seg.from + 1), to: fmtNum(seg.to) })}</span>
              <span className="mono" style={{ fontWeight: 700, color: seg.percent > 100 ? COLORS.green : seg.percent < 100 ? COLORS.rust : COLORS.muted }}>
                ×{fmtNum(seg.percent)}%
              </span>
            </div>
          ))}
          <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: COLORS.brassDark, marginTop: 4 }}>
            {t("payRulesTesterResult", { weighted: fmtNum(weighted), pay: Math.round(weighted * r) })}
          </div>
        </div>
      )}
    </div>
  );
}

function PayRulesCard({ payRules, onSave }) {
  const { t, lang } = useLang();
  const keyOf = (arr) => JSON.stringify(normalizePayRules(arr));
  const savedKey = keyOf(payRules);
  const [rules, setRules] = useState(() => payRules.map((r) => ({ ...r })));
  const [editingId, setEditingId] = useState(null);
  const [newId, setNewId] = useState(null); // a rule just added and not yet applied
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Re-sync the draft when the SAVED rules change (another admin/device, or
  // the first load finishing after this rendered). Keyed on the content, not
  // the array identity, so an unrelated settings change (e.g. the overtime
  // threshold) never wipes a draft in progress.
  useEffect(() => {
    setRules(payRules.map((r) => ({ ...r })));
    setEditingId(null);
    setNewId(null);
  }, [savedKey]); // eslint-disable-line

  const dirty = keyOf(rules) !== savedKey;
  const editing = editingId != null;

  const move = (i, dir) =>
    setRules((rs) => {
      const j = i + dir;
      if (j < 0 || j >= rs.length) return rs;
      const copy = rs.slice();
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const addRule = () => {
    const id = uid();
    // New rules go on TOP: the first matching rule wins, so a fresh, specific
    // rule must outrank the general ones already there.
    setRules((rs) => [{ id, name: "", enabled: true, days: [], dateFrom: "", dateTo: "", fromHour: null, toHour: null, percent: 150 }, ...rs]);
    setEditingId(id);
    setNewId(id);
  };
  const applyRule = (id, next) => {
    setRules((rs) => rs.map((r) => (r.id === id ? sanitizePayRule(next) || r : r)));
    setEditingId(null);
    setNewId(null);
  };
  const cancelEdit = () => {
    if (editingId && editingId === newId) setRules((rs) => rs.filter((r) => r.id !== editingId));
    setEditingId(null);
    setNewId(null);
  };
  const removeRule = (id) => setRules((rs) => rs.filter((r) => r.id !== id));
  const toggleRule = (id) => setRules((rs) => rs.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  const resetDefaults = () => {
    if (!window.confirm(t("payRulesResetConfirm"))) return;
    setRules(DEFAULT_PAY_RULES.map((r) => ({ ...r })));
    setEditingId(null);
    setNewId(null);
  };
  const discard = () => {
    setRules(payRules.map((r) => ({ ...r })));
    setEditingId(null);
    setNewId(null);
    setError("");
  };

  const save = async () => {
    setError("");
    setSaved(false);
    if (editing) {
      setError(t("payRuleFinishEditing"));
      return;
    }
    // Firestore rejects `undefined`, so the list goes through the same cleaner
    // the readers use - every optional field becomes a real null/""/[].
    const clean = rules.map(sanitizePayRule).filter(Boolean);
    if (clean.length !== rules.length) {
      setError(t("payRulePercentInvalid"));
      return;
    }
    setBusy(true);
    try {
      await onSave(clean);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setError(t("payRulesSaveFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="title-font" style={{ fontSize: 16, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
        <ClipboardList size={16} color={COLORS.brassDark} /> {t("payRulesTitle")}
      </div>
      <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 12, lineHeight: 1.55 }}>{t("payRulesHint")}</div>
      <ErrorMsg text={error} />
      {saved && <div style={{ color: COLORS.green, fontSize: 12.5, marginBottom: 10 }}>{t("payRulesSaved")}</div>}
      {dirty && !saved && <div style={{ color: COLORS.rust, fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>{t("payRulesUnsaved")}</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
        {rules.length === 0 && <div style={{ fontSize: 13, color: COLORS.muted }}>{t("payRulesEmpty")}</div>}
        {rules.map((rule, i) =>
          editingId === rule.id ? (
            <PayRuleEditor key={rule.id} rule={rule} onApply={(next) => applyRule(rule.id, next)} onCancel={cancelEdit} />
          ) : (
            <div
              key={rule.id}
              style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "9px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 8, background: rule.enabled ? "#fff" : COLORS.paperDeep, opacity: rule.enabled ? 1 : 0.75 }}
            >
              <input
                type="checkbox"
                id={`pay-rule-on-${rule.id}`}
                name={`pay-rule-on-${rule.id}`}
                checked={rule.enabled}
                onChange={() => toggleRule(rule.id)}
                title={t("payRuleEnabled")}
                aria-label={t("payRuleEnabled")}
              />
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                  {rule.name || t("payRuleUntitled")}
                  {!rule.enabled && <span style={{ color: COLORS.muted, fontWeight: 600 }}> ({t("payRuleDisabledTag")})</span>}
                </div>
                <div style={{ fontSize: 12, color: COLORS.muted }}>{describePayRuleWhen(rule, t, lang)}</div>
              </div>
              <div className="mono" style={{ fontWeight: 800, fontSize: 15, color: rule.percent > 100 ? COLORS.green : rule.percent < 100 ? COLORS.rust : COLORS.muted }}>
                {fmtNum(rule.percent)}%
              </div>
              {!editing && (
                <div style={{ display: "flex", gap: 4 }}>
                  <RuleIconBtn label={t("payRuleMoveUp")} onClick={() => move(i, -1)}><ChevronUp size={14} /></RuleIconBtn>
                  <RuleIconBtn label={t("payRuleMoveDown")} onClick={() => move(i, 1)}><ChevronDown size={14} /></RuleIconBtn>
                  <RuleIconBtn label={t("payRuleEdit")} onClick={() => setEditingId(rule.id)}><Pencil size={14} /></RuleIconBtn>
                  <RuleIconBtn label={t("payRuleDelete")} danger onClick={() => removeRule(rule.id)}><Trash2 size={14} /></RuleIconBtn>
                </div>
              )}
            </div>
          )
        )}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {!editing && (
          <Btn variant="ghost" onClick={addRule}><Plus size={14} /> {t("payRuleAdd")}</Btn>
        )}
        {!editing && (
          <Btn variant="ghost" onClick={resetDefaults}>{t("payRulesResetDefaults")}</Btn>
        )}
        {dirty && <Btn variant="ghost" onClick={discard}>{t("payRulesDiscard")}</Btn>}
        <Btn variant="brass" onClick={save}>{busy ? t("saving") : t("save")}</Btn>
      </div>

      <PayRulesTester rules={rules} />
    </Card>
  );
}

// Personal page: reachable via the header icon once logged in. Lets the
// user change their own password (must re-enter the current one), edit
// their display name + bank details, and upload their signed 101 form.
function ProfilePage({ session, onUpdateSession, onBack, onNameChanged, onFreelancerChanged, overtimeThreshold = DEFAULT_OVERTIME_THRESHOLD, onSaveOvertimeThreshold, payRules = DEFAULT_PAY_RULES, onSavePayRules }) {
  const { t } = useLang();
  const [fullName, setFullName] = useState(session.fullName || "");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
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
        setEmail(p.email || "");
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
        email,
        bankDetails: { bankNumber, branchNumber, accountNumber },
        isSelfEdit: true,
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
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          inputMode="email"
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

      {session.role === "admin" && (
        <div style={{ marginTop: 20 }}>
          <OvertimeSettingsCard overtimeThreshold={overtimeThreshold} onSave={onSaveOvertimeThreshold} />
          <div style={{ marginTop: 20 }}>
            <PayRulesCard payRules={payRules} onSave={onSavePayRules} />
          </div>
        </div>
      )}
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
        background: "#fff", border: `1px solid ${COLORS.line}`, borderRadius: "var(--r-md)", padding: 24,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant = "primary", small, style }) {
  // Shape and size only. The colours (and the hover / press states) live in
  // the .biz-btn-* classes in BASE_CSS, so a hover can really change them.
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
    borderRadius: "var(--r-sm)", fontWeight: 600, fontSize: small ? 13 : 15,
    minHeight: small ? 34 : 44, padding: small ? "6px 12px" : "10px 20px",
  };
  return (
    <button onClick={onClick} className={`biz-btn biz-btn-${variant}`} style={{ ...base, ...style }}>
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
  const [email, setEmail] = useState(payroll?.email || "");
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
      await onSave(employee, { fullName, phone, email, bankNumber, branchNumber, accountNumber, isFreelancer });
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
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            inputMode="email"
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
            <div><span style={{ color: COLORS.muted }}>{t("emailLabel")}: </span>{payroll?.email || "—"}</div>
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

// Google Places location search for the event location field. Only
// activates if VITE_GOOGLE_MAPS_API_KEY is configured - otherwise this is
// just a normal manual-entry text input.
//
// PlaceAutocompleteElement (Google's current API - see chat for why the old
// widget can't be used) is a self-contained custom element, not a plain
// controlled input. There's no officially documented way to read text as
// it's typed from outside it, so rather than ever stacking a Google box and
// a manual box on screen at once (confusing, and what this used to do),
// exactly ONE box is shown at a time: Google's search by default, with a
// small link to switch to typing manually instead (and back), matching how
// the field actually behaves rather than pretending it's more merged than
// it technically can be.
function LocationInput({ value, onChange, placeholder }) {
  const { t } = useLang();
  const containerRef = useRef(null);
  const elementRef = useRef(null);
  const [apiReady, setApiReady] = useState(false);
  const [apiError, setApiError] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const apiKey = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_GOOGLE_MAPS_API_KEY) || null;

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;

    async function attemptLoad(retriesLeft) {
      try {
        if (!window.google?.maps) {
          await new Promise((resolve, reject) => {
            const existing = document.getElementById("google-maps-script");
            if (existing) {
              existing.addEventListener("load", resolve);
              existing.addEventListener("error", reject);
              return;
            }
            const script = document.createElement("script");
            script.id = "google-maps-script";
            script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&loading=async`;
            script.async = true;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
          });
        }
        await google.maps.importLibrary("places");
        if (!cancelled) setApiReady(true);
      } catch (e) {
        if (cancelled) return;
        if (retriesLeft > 0) {
          // The very first load on a fresh page can occasionally race with
          // Google's own script initialization (the script's "load" event can
          // fire slightly before importLibrary is actually ready to use) - a
          // short retry clears this up automatically, instead of permanently
          // falling back to manual entry until the person navigates away and
          // back (which just happens to force a fresh, now-successful retry).
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (!cancelled) await attemptLoad(retriesLeft - 1);
        } else {
          setApiError(true);
        }
      }
    }

    attemptLoad(2);
    return () => { cancelled = true; };
  }, [apiKey]);

  useEffect(() => {
    if (!apiReady || apiError || manualMode || !containerRef.current || elementRef.current) return;
    let el;
    try {
      el = new google.maps.places.PlaceAutocompleteElement();
    } catch (e) {
      setApiError(true);
      return;
    }
    el.setAttribute("placeholder", placeholder || t("locationPlaceholder"));
    el.style.width = "100%";
    // Officially-supported direct style properties (Google added these in
    // mid-2025) - belt-and-suspenders alongside the ::part() rules in
    // BASE_CSS, and importantly forces light mode so the widget doesn't
    // auto-switch to a dark appearance on a device with dark mode enabled,
    // which would look inconsistent with the rest of this site's fixed
    // light theme.
    el.style.setProperty("color-scheme", "light");
    el.style.setProperty("background-color", "#fff");
    el.style.setProperty("border", `1px solid ${COLORS.border}`);
    el.style.setProperty("border-radius", "7px");
    containerRef.current.appendChild(el);
    elementRef.current = el;

    const handleSelect = async (event) => {
      try {
        const place = event.placePrediction.toPlace();
        await place.fetchFields({ fields: ["formattedAddress"] });
        if (place.formattedAddress) onChange(place.formattedAddress);
      } catch (e) {
        // ignore
      }
    };
    const handleError = () => setApiError(true);
    el.addEventListener("gmp-select", handleSelect);
    el.addEventListener("gmp-requesterror", handleError);

    // Best-effort: if the internal <input> happens to be reachable, seed it
    // with any existing value and mirror live typing back to our state too -
    // pure upside when it works, and harmless (silently skipped) when it
    // doesn't, since gmp-select above already covers the main flow either way.
    let innerInput = null;
    let inputHandler = null;
    Promise.resolve().then(() => {
      innerInput = el.shadowRoot?.querySelector("input") || null;
      if (innerInput) {
        if (value) innerInput.value = value;
        inputHandler = (e) => onChange(e.target.value);
        innerInput.addEventListener("input", inputHandler);
      }
    });

    return () => {
      el.removeEventListener("gmp-select", handleSelect);
      el.removeEventListener("gmp-requesterror", handleError);
      if (innerInput && inputHandler) innerInput.removeEventListener("input", inputHandler);
      if (containerRef.current && el.parentNode === containerRef.current) {
        containerRef.current.removeChild(el);
      }
      elementRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady, apiError, manualMode]);

  // No key configured, Google's widget failed entirely, or the person
  // explicitly chose to type manually - exactly one plain input, with a
  // toggle back to search if Google is actually available.
  if (!apiKey || apiError || manualMode) {
    return (
      <div>
        <div style={{ position: "relative" }}>
          <MapPin size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            style={{ width: "100%", padding: "8px 32px 8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, boxSizing: "border-box" }}
          />
        </div>
        {apiReady && !apiError && manualMode && (
          <button
            type="button"
            onClick={() => setManualMode(false)}
            style={{ background: "none", border: "none", color: COLORS.brassDark, fontSize: 11, textDecoration: "underline", cursor: "pointer", padding: "3px 0 0" }}
          >
            {t("locationSearchToggleBack")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <div style={{ position: "relative" }}>
        <MapPin size={14} color={COLORS.muted} style={{ position: "absolute", top: "50%", right: 10, transform: "translateY(-50%)", pointerEvents: "none", zIndex: 1 }} />
        <div ref={containerRef} style={{ paddingRight: 24 }} />
      </div>
      <button
        type="button"
        onClick={() => setManualMode(true)}
        style={{ background: "none", border: "none", color: COLORS.brassDark, fontSize: 11, textDecoration: "underline", cursor: "pointer", padding: "3px 0 0" }}
      >
        {t("locationManualToggle")}
      </button>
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
  const [instructions, setInstructions] = useState(initialEvent?.instructions || "");
  const [parkingArranged, setParkingArranged] = useState(!!initialEvent?.parkingArranged);
  const [hidden, setHidden] = useState(!!initialEvent?.hidden);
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
    if (constructionEnabled && !construction.endTime) {
      setError(t("constructionEndTimeRequired"));
      return;
    }
    setError("");
    onSubmit({
      name: name.trim(),
      location,
      details: description,
      instructions,
      parkingArranged,
      hidden,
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
            count: Number(construction.count) || 0,
            requirement: (construction.requirement || "").trim(),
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
      <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, color: COLORS.muted, marginBottom: 4 }}>
        <ClipboardList size={12} /> {t("instructionsLabel")}
      </div>
      <textarea
        value={instructions}
        onChange={(e) => setInstructions(e.target.value)}
        placeholder={t("instructionsPlaceholder")}
        rows={3}
        style={{ width: "100%", padding: "8px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit", resize: "vertical" }}
      />
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: COLORS.text, marginBottom: 12, cursor: "pointer", userSelect: "none" }}>
        <input type="checkbox" checked={parkingArranged} onChange={(e) => setParkingArranged(e.target.checked)} style={{ cursor: "pointer" }} />
        <Car size={14} color={COLORS.brassDark} /> {t("parkingCheckboxLabel")}
      </label>
      <div style={{ border: `1px solid ${hidden ? COLORS.warnBorder : COLORS.border}`, background: hidden ? COLORS.warnBg : "transparent", borderRadius: 8, padding: "8px 10px", marginBottom: 12 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: COLORS.text, cursor: "pointer", userSelect: "none" }}>
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} style={{ cursor: "pointer" }} />
          <EyeOff size={14} color={COLORS.brassDark} /> {t("eventHiddenLabel")}
        </label>
        <div style={{ fontSize: 12.5, color: COLORS.muted, marginTop: 4, lineHeight: 1.5 }}>{t("eventHiddenHint")}</div>
      </div>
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
            <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                <Wrench size={16} color={COLORS.brassDark} />
                <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600 }}>{t("constructionWorkersNeededLabel")}</span>
                <input
                  type="number"
                  min={0}
                  value={construction.count ?? 0}
                  onChange={(e) => setConstruction({ ...construction, count: e.target.value })}
                  title={t("countLabel")}
                  style={{ width: 70, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6 }}
                />
              </div>
              <input
                value={construction.requirement || ""}
                onChange={(e) => setConstruction({ ...construction, requirement: e.target.value })}
                placeholder={t("constructionWorkerRequirementPlaceholder")}
                style={{ width: "100%", padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, boxSizing: "border-box", fontSize: 12.5 }}
              />
            </div>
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

// A small button that copies a direct link to this event to the clipboard -
// clicking that link (once logged in) jumps straight to this event on the
// Events tab, as if the person had clicked it themselves. Visible to admins
// and regular workers alike, since anyone might want to share/bookmark it.
function ShareEventButton({ eventId }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);

  const share = async () => {
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set("eventId", eventId);
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      // Clipboard API unavailable (e.g. non-secure context) - fail silently.
    }
  };

  return (
    <Btn small variant="ghost" onClick={share} title={t("shareEventLink")}>
      {copied ? <Check size={13} /> : <Share2 size={13} />} {copied ? t("linkCopied") : t("shareEventLink")}
    </Btn>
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
                        <EventListItem
                          key={ev.id}
                          ev={ev}
                          active={activeEvent?.id === ev.id}
                          isAdmin={isAdmin}
                          onClick={() => {
                            setActiveEventId(ev.id);
                            // Scroll/focus the detail panel itself (not just the
                            // page top) - on mobile the list sits ABOVE the
                            // detail card in the stacked single-column layout,
                            // so scrolling to the page top would just leave the
                            // person looking at the list they already clicked.
                            requestAnimationFrame(() => {
                              document.getElementById("event-detail-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
                            });
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div id="event-detail-panel">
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 14, borderBottom: `1px dashed ${COLORS.border}`, paddingBottom: 12 }}>
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <div className="title-font" style={{ fontSize: 18 }}>{activeEvent.name}</div>
                  {isAdmin && activeEvent.hidden && (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginTop: 6, marginBottom: 2, background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 7, padding: "6px 10px", fontSize: 12.5, lineHeight: 1.5 }}>
                      <EyeOff size={14} color={COLORS.warnBorder} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span><b>{t("eventHiddenTag")}</b> · {t("eventHiddenNote")}</span>
                    </div>
                  )}
                  <div className="mono" style={{ fontSize: 12, color: COLORS.muted }}>
                    {fmtDate(activeEvent.date, locale)}{activeEvent.time ? ` · ${activeEvent.time}` : ""}{activeEvent.endTime ? `–${activeEvent.endTime}` : ""}
                  </div>
                  {activeEvent.location && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
                      <MapPin size={13} /> {activeEvent.location}
                    </div>
                  )}
                  {activeEvent.parkingArranged && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
                      <Car size={13} /> {t("parkingYes")}
                    </div>
                  )}
                  {activeEvent.details && <div style={{ fontSize: 13, color: COLORS.text, marginTop: 6, whiteSpace: "pre-wrap" }}>{activeEvent.details}</div>}
                  {activeEvent.construction && (() => {
                    const constructionNeeded = Number(activeEvent.construction.count) || 0;
                    const constructionApproved = activeEvent.records.filter((r) => r.context === "construction" && r.status !== "pending").length;
                    const constructionFull = constructionNeeded > 0 && constructionApproved >= constructionNeeded;
                    return (
                    <div className="construction-info-box" style={{ marginTop: 8, background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5, maxWidth: "100%" }}>
                      <div className="construction-info-line" style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: constructionFull ? COLORS.rust : COLORS.brassDark, marginBottom: 3, flexWrap: "wrap" }}>
                        <Wrench size={13} color={constructionFull ? COLORS.rust : COLORS.brassDark} style={{ flexShrink: 0 }} />
                        <span style={{ textDecoration: constructionFull ? "line-through" : "none" }}>{t("constructionSectionTitle")}</span>
                        {isAdmin && constructionNeeded > 0 && (
                          <span className="mono" style={{ color: COLORS.muted, fontWeight: 700 }}>
                            {constructionApproved}/{constructionNeeded}
                          </span>
                        )}
                      </div>
                      <div className="mono construction-info-line" style={{ fontSize: 11.5, color: COLORS.muted }}>
                        {fmtDate(activeEvent.construction.date, locale)}{activeEvent.construction.time ? ` · ${activeEvent.construction.time}` : ""}{activeEvent.construction.endTime ? `–${activeEvent.construction.endTime}` : ""}
                      </div>
                      {activeEvent.construction.requirement && (
                        <div style={{ color: COLORS.muted, marginTop: 4, whiteSpace: "pre-wrap" }}>{activeEvent.construction.requirement}</div>
                      )}
                      {activeEvent.construction.description && (
                        <div style={{ color: COLORS.text, marginTop: 4, whiteSpace: "pre-wrap" }}>{activeEvent.construction.description}</div>
                      )}
                    </div>
                    );
                  })()}
                  {isAdmin && activeEvent.adminComments && (
                    <div style={{ marginTop: 8, background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5, maxWidth: "100%" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: COLORS.warnBorder, marginBottom: 3 }}>
                        <MessageSquare size={13} /> {t("adminCommentsLabel")}
                      </div>
                      <div style={{ whiteSpace: "pre-wrap", color: COLORS.text }}>{activeEvent.adminComments}</div>
                    </div>
                  )}
                  {(isAdmin || activeEvent.records.some((r) => r.employeeId === myEmployee?.id && r.status !== "pending")) && activeEvent.instructions && (
                    <div style={{ marginTop: 8, background: "#EAF1EC", border: `1px solid ${COLORS.green}`, borderRadius: 7, padding: "8px 10px", fontSize: 12.5, maxWidth: "100%" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700, color: COLORS.green, marginBottom: 3 }}>
                        <ClipboardList size={13} /> {t("instructionsLabel")}
                      </div>
                      <div style={{ whiteSpace: "pre-wrap", color: COLORS.text }}>{linkifyText(activeEvent.instructions)}</div>
                    </div>
                  )}
                  <CrewSummary event={activeEvent} isAdmin={isAdmin} />
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flexShrink: 0 }}>
                  <ShareEventButton eventId={activeEvent.id} />
                  {isAdmin && (
                    <>
                      <Btn small variant="ghost" onClick={() => onUpdateEvent(activeEvent.id, { hidden: !activeEvent.hidden })}>
                        {activeEvent.hidden ? <Eye size={13} /> : <EyeOff size={13} />} {activeEvent.hidden ? t("showEvent") : t("hideEvent")}
                      </Btn>
                      <Btn small variant="ghost" onClick={() => setEditingEvent(true)} title={t("editEventDetails")}><Pencil size={13} /></Btn>
                      <Btn small variant="danger" onClick={() => onRemoveEvent(activeEvent.id)}>
                        <Trash2 size={13} /> {t("deleteEvent")}
                      </Btn>
                    </>
                  )}
                </div>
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
                  onApprove={(ids, chosenRole) => {
                    const [firstId, ...duplicateIds] = ids;
                    let patch = { status: "approved" };
                    if (chosenRole) {
                      // Prefer a live-resolved label (the crew definition still
                      // exists); fall back to whatever was snapshotted when
                      // the request was originally made, so approving never
                      // loses the worker's role label even if it was edited/
                      // removed in the meantime.
                      const firstRec = activeEvent.records.find((r) => r.id === firstId);
                      const roleIdx = firstRec?.appliedRoles?.indexOf(chosenRole);
                      const snapshotted = roleIdx != null && roleIdx !== -1 ? firstRec?.appliedRoleLabels?.[roleIdx] : null;
                      const roleLabel = resolveCrewRoleLabel(chosenRole, activeEvent, t) || snapshotted || null;
                      patch = { ...patch, role: chosenRole, roleLabel };
                    }
                    onUpdateRecord(activeEvent.id, firstId, patch);
                    duplicateIds.forEach((id) => onRemoveRecord(activeEvent.id, id));
                  }}
                  onReject={(ids) => ids.forEach((id) => onRemoveRecord(activeEvent.id, id))}
                />

                <div style={{ marginBottom: 16 }}>
                  <EmployeeSearchAdd
                    employees={employees}
                    existingIds={activeEvent.records.map((r) => r.employeeId)}
                    event={activeEvent}
                    onAdd={(employeeId, role) => onAddRecord(activeEvent.id, employeeId, false, "approved", role)}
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
                              event={activeEvent}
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
  const isFull = isEventCrewFull(ev);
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
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
          {ev.name}
          {isAdmin && ev.hidden && (
            <span title={t("eventHiddenTag")} aria-label={t("eventHiddenTag")} style={{ display: "inline-flex", flexShrink: 0, opacity: 0.8 }}>
              <EyeOff size={13} />
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {isAdmin && pendingCount > 0 && (
            <span className="mono" style={{ fontSize: 10, background: COLORS.brass, color: "#fff", borderRadius: 20, padding: "2px 7px" }}>
              {pendingCount}{t("pendingCountSuffix")}
            </span>
          )}
          {isFull && (
            <span
              title={t("eventFullTitle")}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: "50%", background: COLORS.rust, color: "#fff", flexShrink: 0 }}
            >
              <Check size={12} strokeWidth={3} />
            </span>
          )}
        </div>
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
// Resolves the full list of roles a pending record applied for, so an admin
// can see all of them (a worker may have applied for more than one, e.g.
// barista AND runner) before approving. Construction requests have no
// sub-roles - just a single "Construction" badge.
function resolveAppliedRoleInfos(appliedRoles, appliedRoleLabels, isConstruction, event, t) {
  if (isConstruction) {
    return [{ key: "construction", icon: Wrench, label: t("constructionLabel") }];
  }
  return (appliedRoles || [])
    .map((roleKey, i) => {
      if (CREW_TYPE_ORDER.includes(roleKey) && CREW_TYPE_DEFS[roleKey]) {
        return { key: roleKey, icon: CREW_TYPE_DEFS[roleKey].icon, label: t(CREW_TYPE_DEFS[roleKey].labelKey) };
      }
      const custom = event?.crew?.customRoles?.find((r) => r.id === roleKey);
      if (custom) return { key: roleKey, icon: CREW_TYPE_DEFS.custom.icon, label: custom.label };
      // The definition this role pointed to no longer exists (edited/removed
      // since the request was made) - fall back to the label snapshotted at
      // request time instead of silently dropping this role from display.
      const snapshotted = appliedRoleLabels?.[i];
      return snapshotted ? { key: roleKey, icon: CREW_TYPE_DEFS.custom.icon, label: snapshotted } : null;
    })
    .filter(Boolean);
}

function PendingJoinRequests({ records, employees, event, onApprove, onReject }) {
  const { t } = useLang();
  if (!records.length) return null;

  // Defensively collapse any accidental duplicate pending records for the
  // same person + context (e.g. from a rapid double-click before the guard
  // in addRecord existed, or any other stray duplicate) into a single row -
  // the admin sees and resolves ONE request, which quietly cleans up every
  // underlying duplicate document at once via onApprove/onReject below.
  const groups = [];
  const byKey = new Map();
  records.forEach((rec) => {
    const context = rec.context || "event";
    const key = `${rec.employeeId}::${context}`;
    const roles = rec.appliedRoles && rec.appliedRoles.length ? rec.appliedRoles : (rec.role ? [rec.role] : []);
    const roleLabels = rec.appliedRoleLabels && rec.appliedRoleLabels.length ? rec.appliedRoleLabels : (rec.roleLabel ? [rec.roleLabel] : []);
    if (byKey.has(key)) {
      const g = byKey.get(key);
      g.ids.push(rec.id);
      roles.forEach((rk, i) => {
        if (!g.appliedRoles.includes(rk)) {
          g.appliedRoles.push(rk);
          g.appliedRoleLabels.push(roleLabels[i] || null);
        }
      });
    } else {
      const g = { ids: [rec.id], employeeId: rec.employeeId, context, appliedRoles: [...roles], appliedRoleLabels: [...roleLabels] };
      byKey.set(key, g);
      groups.push(g);
    }
  });

  return (
    <div style={{ background: COLORS.warnBg, border: `1px solid ${COLORS.warnBorder}`, borderRadius: 9, padding: "12px 14px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 10, color: COLORS.warnBorder }}>
        <Hourglass size={14} /> {t("pendingApprovalTitle")} ({groups.length})
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {groups.map((g) => {
          const emp = employees.find((e) => e.id === g.employeeId);
          return (
            <PendingRequestRow
              key={g.ids[0]}
              group={g}
              emp={emp}
              event={event}
              onApprove={onApprove}
              onReject={onReject}
            />
          );
        })}
      </div>
    </div>
  );
}

// One pending request's row (already deduplicated - `group.ids` may contain
// more than one underlying record id if there were accidental duplicates).
// When it has multiple applied roles, the badges double as a picker - the
// admin clicks whichever role they want to approve the worker for, before
// hitting Approve. Approving/rejecting resolves every id in the group at once.
function PendingRequestRow({ group, emp, event, onApprove, onReject }) {
  const { t } = useLang();
  const isConstruction = group.context === "construction";
  const roleInfos = resolveAppliedRoleInfos(group.appliedRoles, group.appliedRoleLabels, isConstruction, event, t);
  const needsChoice = !isConstruction && roleInfos.length > 1;
  const [chosenRole, setChosenRole] = useState(roleInfos[0]?.key || "");

  const handleApprove = () => {
    if (isConstruction) {
      onApprove(group.ids, null);
      return;
    }
    onApprove(group.ids, needsChoice ? chosenRole : (roleInfos[0]?.key || null));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "10px 12px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 13.5 }}>{emp?.name || t("removedWorker")}</span>
        <div style={{ display: "flex", gap: 6 }}>
          <Btn small variant="green" onClick={handleApprove}><Check size={13} /> {t("approve")}</Btn>
          <Btn small variant="danger" onClick={() => onReject(group.ids)}><X size={13} /> {t("reject")}</Btn>
        </div>
      </div>
      {roleInfos.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {roleInfos.map((r) => {
            const isChosen = needsChoice && chosenRole === r.key;
            return (
              <span
                key={r.key}
                onClick={needsChoice ? () => setChosenRole(r.key) : undefined}
                className="mono"
                style={{
                  display: "flex", alignItems: "center", gap: 4, fontSize: 11, borderRadius: 20, padding: "3px 9px", fontWeight: 700,
                  cursor: needsChoice ? "pointer" : "default",
                  background: isChosen ? COLORS.brass : COLORS.paperDeep,
                  color: isChosen ? "#fff" : COLORS.brassDark,
                  border: `1px solid ${isChosen ? COLORS.brass : COLORS.border}`,
                }}
              >
                <r.icon size={11} /> {r.label}
              </span>
            );
          })}
        </div>
      )}
      {needsChoice && <div style={{ fontSize: 10.5, color: COLORS.muted }}>{t("chooseRoleToApproveHint")}</div>}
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
// Lets an admin add an already-known worker directly to an event. Picking
// someone from search now leads into a role-picker step (instead of adding
// them with no role at all, which was the actual root cause of workers
// showing up under the generic "other workers" group) - admin can also
// pick a role marked full, since they're deliberately overriding capacity,
// unlike a regular worker's own self-service join.
function EmployeeSearchAdd({ employees, existingIds, event, onAdd }) {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [pickedEmployee, setPickedEmployee] = useState(null);
  const [chosenRole, setChosenRole] = useState("");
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
  const roles = getEventRoleAvailability(event);

  const pick = (employee) => {
    setPickedEmployee(employee);
    setChosenRole("");
    setQuery("");
    setOpen(false);
    setHighlight(0);
  };

  const confirmAdd = () => {
    onAdd(pickedEmployee.id, chosenRole || null);
    setPickedEmployee(null);
    setChosenRole("");
  };

  // Step 2: a role has to be picked (or explicitly "no specific role")
  // before actually adding the person to the event.
  if (pickedEmployee) {
    return (
      <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "10px 12px", background: COLORS.paperDeep }}>
        <div style={{ fontSize: 12.5, color: COLORS.muted, marginBottom: 6 }}>
          {t("addWorkerChooseRolePrompt")} <b style={{ color: COLORS.text }}>{pickedEmployee.name}</b>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <select
            value={chosenRole}
            onChange={(e) => setChosenRole(e.target.value)}
            style={{ padding: "7px 10px", border: `1px solid ${COLORS.border}`, borderRadius: 7, flex: "1 1 160px", minWidth: 0 }}
          >
            <option value="">{t("noRoleOption")}</option>
            {roles.map((r) => (
              <option key={r.key} value={r.key}>
                {(r.isCustom ? r.label : t(r.labelKey))}{r.full ? ` (${t("roleFullTag")})` : ""}
              </option>
            ))}
          </select>
          <Btn small variant="green" onClick={confirmAdd}><Check size={13} /> {t("addWorkerConfirm")}</Btn>
          <Btn small variant="ghost" onClick={() => setPickedEmployee(null)}><X size={13} /> {t("cancel")}</Btn>
        </div>
      </div>
    );
  }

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
            else if (e.key === "Enter") { e.preventDefault(); if (filtered[highlight]) pick(filtered[highlight]); }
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
                onClick={() => pick(e)}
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

  // A worker who's joined BOTH the event (as some role) and its construction
  // phase shouldn't have to clock in/out twice for what is, physically, the
  // same act of arriving/leaving. So when they punch in or out on EITHER of
  // their own records here, mirror that same time onto the other one too -
  // only if they've actually joined both (nothing to sync otherwise). Only
  // checkIn/checkOut are mirrored; pay mode, rate, etc. stay independent per
  // context, since those can legitimately differ between the two.
  const syncedUpdateRecord = useCallback((evId, recordId, patch) => {
    onUpdateRecord(evId, recordId, patch);
    if (("checkIn" in patch || "checkOut" in patch) && myEventRecord && myConstructionRecord) {
      const siblingId =
        recordId === myEventRecord.id ? myConstructionRecord.id
        : recordId === myConstructionRecord.id ? myEventRecord.id
        : null;
      if (siblingId) onUpdateRecord(evId, siblingId, patch);
    }
  }, [onUpdateRecord, myEventRecord, myConstructionRecord]);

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
        onUpdateRecord={syncedUpdateRecord}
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
            onUpdateRecord={syncedUpdateRecord}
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
  const [selectedRoles, setSelectedRoles] = useState([]);

  const toggleRole = (key) => {
    setSelectedRoles((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  if (!record) {
    const roles = isConstruction ? [] : getEventRoleAvailability(event);
    const availableRoles = roles.filter((r) => !r.full);
    const allFull = roles.length > 0 && availableRoles.length === 0;

    // Construction has no sub-roles, but can still carry its own headcount
    // cap (event.construction.count) - same full/blocked behavior as any
    // other crew type once enough workers are already approved.
    const constructionNeeded = isConstruction ? Number(event.construction?.count) || 0 : 0;
    const constructionApproved = isConstruction
      ? (event.records || []).filter((r) => r.context === "construction" && r.status !== "pending").length
      : 0;
    const constructionFull = isConstruction && constructionNeeded > 0 && constructionApproved >= constructionNeeded;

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
      if (!selectedRoles.length) return;
      // Multiple roles can be applied for at once (e.g. barista AND runner) -
      // the admin then picks exactly one to actually approve them for.
      onAddRecord(event.id, employee.id, false, "pending", selectedRoles, contextKey);
      setChoosingRole(false);
      setSelectedRoles([]);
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
          <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {availableRoles.map((r) => (
                <label
                  key={r.key}
                  style={{
                    display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, cursor: "pointer", userSelect: "none",
                    background: selectedRoles.includes(r.key) ? COLORS.brass : "#fff",
                    color: selectedRoles.includes(r.key) ? "#fff" : COLORS.text,
                    border: `1px solid ${selectedRoles.includes(r.key) ? COLORS.brass : COLORS.border}`,
                    borderRadius: 20, padding: "5px 10px", fontWeight: 600,
                  }}
                >
                  <input type="checkbox" checked={selectedRoles.includes(r.key)} onChange={() => toggleRole(r.key)} style={{ cursor: "pointer" }} />
                  {r.isCustom ? r.label : t(r.labelKey)}
                </label>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Btn small variant="green" onClick={confirmJoin} style={{ opacity: selectedRoles.length ? 1 : 0.5 }}>
                <Check size={13} /> {t("confirmJoinRequest")}
              </Btn>
              <Btn small variant="ghost" onClick={() => { setChoosingRole(false); setSelectedRoles([]); }}><X size={13} /> {t("cancel")}</Btn>
            </div>
            <div style={{ fontSize: 10.5, color: COLORS.muted }}>{t("multiRoleJoinHint")}</div>
          </div>
        ) : allFull || constructionFull ? (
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

// A small, always-visible role indicator next to a worker's name in the
// admin's grouped list - click it to change their role right there, no
// need to remove and re-add them. Only shown for main-event records (not
// construction, which has no sub-roles to choose between). Admin can pick
// ANY role including full ones, since this is a deliberate override.
function RecordRoleBadge({ rec, event, onUpdate }) {
  const { t } = useLang();
  const [editing, setEditing] = useState(false);
  const [roleInput, setRoleInput] = useState(rec.role || "");
  const roles = getEventRoleAvailability(event);
  const currentLabel = resolveCrewRoleLabel(rec.role, event, t) || rec.roleLabel;

  if (editing) {
    return (
      <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <select
          value={roleInput}
          onChange={(e) => setRoleInput(e.target.value)}
          autoFocus
          style={{ fontSize: 11, padding: "3px 5px", border: `1px solid ${COLORS.border}`, borderRadius: 6, maxWidth: 140 }}
        >
          <option value="">{t("noRoleOption")}</option>
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {(r.isCustom ? r.label : t(r.labelKey))}{r.full ? ` (${t("roleFullTag")})` : ""}
            </option>
          ))}
        </select>
        <Btn
          small
          variant="green"
          onClick={() => {
            onUpdate({ role: roleInput || null, roleLabel: roleInput ? resolveCrewRoleLabel(roleInput, event, t) : null });
            setEditing(false);
          }}
        >
          <Check size={11} />
        </Btn>
        <Btn small variant="ghost" onClick={() => { setEditing(false); setRoleInput(rec.role || ""); }}><X size={11} /></Btn>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
      title={t("changeRole")}
      style={{
        display: "flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 700,
        color: currentLabel ? COLORS.brassDark : COLORS.muted,
        background: COLORS.paperDeep, border: `1px solid ${COLORS.border}`, borderRadius: 20,
        padding: "2px 8px", cursor: "pointer",
      }}
    >
      <Pencil size={9} />
      {currentLabel || t("noRoleAssigned")}
    </button>
  );
}

// Small inline form for adding one ad-hoc extra payment (parking, tips,
// transport, etc.) to a worker's record - resets itself after each add so
// several can be logged one after another without extra clicks.
function ExtraPaymentAdder({ onAdd }) {
  const { t } = useLang();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const submit = () => {
    const amt = Number(amount);
    if (!description.trim() || !amt) return;
    onAdd(description.trim(), amt);
    setDescription("");
    setAmount("");
  };

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder={t("extraPaymentDescriptionPlaceholder")}
        style={{ flex: "1 1 140px", minWidth: 0, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, fontSize: 12.5 }}
      />
      <input
        type="number"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder={t("extraPaymentAmountPlaceholder")}
        style={{ width: 90, padding: "6px 8px", border: `1px solid ${COLORS.border}`, borderRadius: 6, fontSize: 12.5 }}
      />
      <Btn small variant="ghost" onClick={submit}><Plus size={12} /> {t("addExtraPayment")}</Btn>
    </div>
  );
}

function RecordRow({ rec, employee, rate, event, eventStartTime, onUpdate, onRemove }) {
  const { t } = useLang();
  const payRules = usePayRules();
  const [expanded, setExpanded] = useState(false);
  const [manualMode, setManualMode] = useState(rec.manualHours != null);
  const hours = recordHours(rec);
  const isGlobal = rec.payMode === "global";
  // Which date this record belongs to: the construction session's own date
  // for a construction record, otherwise the event's - it decides whether
  // the pay rules (day-of-week / date range) are matched against.
  const recordDate = (rec.context === "construction" && event?.construction?.date) ? event.construction.date : event?.date;
  const { hours: payHours, pay, effRate, extra, segments: paySegments } = recordPay(rec, rate, { dateStr: recordDate, payRules });
  const payRulesNote = describePaySegments(paySegments, t("hoursSuffix"));
  const arrivalValue = rec.arrivalTime ?? eventStartTime ?? "";
  const isOverridden = rec.arrivalTime != null && rec.arrivalTime !== "";

  return (
    <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "10px 12px" }}>
      <div
        className="hoverable"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, cursor: "pointer", borderRadius: 6 }}
        onClick={() => setExpanded((e) => !e)}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flexWrap: "wrap" }}>
          {expanded ? <ChevronUp size={14} color={COLORS.muted} /> : <ChevronDown size={14} color={COLORS.muted} />}
          <div style={{ fontWeight: 700, fontSize: 14 }}>{employee?.name || t("removedWorker")}</div>
          {(rec.context || "event") === "event" && (
            <RecordRoleBadge rec={rec} event={event} onUpdate={onUpdate} />
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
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
            {t("toPayLabel")} ₪{pay.toFixed(0)}{effRate ? ` (₪${effRate.toFixed(1)}/${t("hoursSuffix")})` : ""}{isGlobal ? ` · ${payHours.toFixed(2)} ${t("calculatedHoursSuffix")}` : ""}{extra > 0 ? ` · ${t("extraPaymentsIncludedHint", { amount: extra.toFixed(0) })}` : ""}{payRulesNote ? ` · ${payRulesNote}` : ""}
          </span>
        )}
      </div>

      <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}` }}>
        <div style={{ fontSize: 11.5, color: COLORS.muted, marginBottom: 6, fontWeight: 700 }}>{t("extraPaymentsLabel")}</div>
        {(rec.extraPayments || []).length === 0 ? (
          <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 8 }}>{t("noExtraPaymentsYet")}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
            {rec.extraPayments.map((p) => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ flex: 1, fontSize: 12.5, minWidth: 0 }}>{p.description}</span>
                <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.green, flexShrink: 0 }}>₪{Number(p.amount).toFixed(0)}</span>
                <Btn
                  small
                  variant="danger"
                  onClick={() => onUpdate({ extraPayments: rec.extraPayments.filter((x) => x.id !== p.id) })}
                >
                  <Trash2 size={11} />
                </Btn>
              </div>
            ))}
          </div>
        )}
        <ExtraPaymentAdder
          onAdd={(description, amount) => onUpdate({ extraPayments: [...(rec.extraPayments || []), { id: uid(), description, amount }] })}
        />
      </div>
      </div>
      )}
    </div>
  );
}

function SummaryTab({ events, employees, isAdmin, session, rates, payrollByEmployeeId, overtimeThreshold = DEFAULT_OVERTIME_THRESHOLD, payRules = [] }) {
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
  const perEmployee = useMemo(() => computeMonthSummary(events, selMonth, rates, overtimeThreshold, payRules), [events, selMonth, rates, overtimeThreshold, payRules]);

  const visibleEmployees = isAdmin ? employees : employees.filter((e) => e.id === session.employeeId);

  const totalHours = visibleEmployees.reduce((s, emp) => s + (perEmployee[emp.id]?.hours || 0), 0);
  const totalExtraHours = visibleEmployees.reduce((s, emp) => s + (perEmployee[emp.id]?.extraHours || 0), 0);
  const totalSaturdayHours = visibleEmployees.reduce((s, emp) => s + (perEmployee[emp.id]?.saturdayHours || 0), 0);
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
          const monthPerEmployee = computeMonthSummary(events, mKey, rates, overtimeThreshold, payRules);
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
        const monthPerEmployee = computeMonthSummary(events, mKey, rates, overtimeThreshold, payRules);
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
          {monthEvents.length} {monthEvents.length === 1 ? t("eventDaySingular") : t("eventDayPlural")} · סה"כ {totalHours.toFixed(2)} {t("hoursSuffix")}{totalExtraHours > 0 ? ` · ${totalExtraHours.toFixed(2)} ${t("extraHoursSuffix")}` : ""}{totalSaturdayHours > 0 ? ` · ${totalSaturdayHours.toFixed(2)} ${t("saturdayHoursLabel")}` : ""}{isAdmin && totalPay > 0 ? ` · ₪${totalPay.toFixed(0)}` : ""}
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
      <div className="hoverable" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, cursor: "pointer", borderRadius: 6 }} onClick={() => setOpen((o) => !o)}>
        <div style={{ fontWeight: 700 }} className="title-font">{employee.name}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="mono" style={{ fontSize: 12.5, color: COLORS.muted }}>
            {data.dayCount} {data.dayCount === 1 ? t("workDaySingular") : t("workDayPlural")}
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: COLORS.brassDark }}>
            {data.hours.toFixed(2)} {t("hoursSuffix")}
          </div>
          <div className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: (data.extraHours || 0) > 0 ? COLORS.rust : COLORS.muted }}>
            {(data.extraHours || 0).toFixed(2)} {t("extraHoursSuffix")}
          </div>
          {(data.saturdayDayCount || 0) > 0 && (
            <div className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.brassDark }}>
              {t("saturdayShort")}: {data.saturdayDayCount} · {(data.saturdayHours || 0).toFixed(2)} {t("hoursSuffix")}
            </div>
          )}
          {showPay && data.pay > 0 && <div className="mono" style={{ fontSize: 13, color: COLORS.green, fontWeight: 700 }}>₪{data.pay.toFixed(0)}</div>}
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${COLORS.border}`, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.text, fontWeight: 700 }}>
            <span>{t("normalHoursLabel")}</span>
            <span className="mono">{(data.normalHours ?? data.hours).toFixed(2)} {t("hoursSuffix")}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: (data.extraHours || 0) > 0 ? COLORS.rust : COLORS.muted, fontWeight: 700 }}>
            <span>{t("extraHoursLabel")}</span>
            <span className="mono">{(data.extraHours || 0).toFixed(2)} {t("hoursSuffix")}</span>
          </div>
          {showPay && Math.abs(data.premiumPay || 0) >= 0.5 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.brassDark, fontWeight: 700 }}>
                <span>{t("weightedHoursLabel")}</span>
                <span className="mono">{(data.weightedHours || 0).toFixed(2)} {t("hoursSuffix")}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.brassDark, fontWeight: 700 }}>
                <span>{t("payRulesPremiumLabel")}</span>
                <span className="mono">{data.premiumPay > 0 ? "+" : "-"}₪{Math.abs(data.premiumPay).toFixed(0)}</span>
              </div>
            </>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: (data.saturdayDayCount || 0) > 0 ? COLORS.brassDark : COLORS.muted, fontWeight: 700 }}>
            <span>{t("saturdayDaysLabel")}</span>
            <span className="mono">{data.saturdayDayCount || 0}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: (data.saturdayDayCount || 0) > 0 ? COLORS.brassDark : COLORS.muted, fontWeight: 700, paddingBottom: 6, marginBottom: 2, borderBottom: `1px dashed ${COLORS.border}` }}>
            <span>{t("saturdayHoursLabel")}</span>
            <span className="mono">{(data.saturdayHours || 0).toFixed(2)} {t("hoursSuffix")}</span>
          </div>
          {data.byEvent.map((ev, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: COLORS.muted }}>
              <span>{ev.eventName} · {fmtDate(ev.date, locale)}</span>
              <span className="mono">
                {ev.hours.toFixed(2)} {t("hoursSuffix")}{ev.extraHours > 0 ? ` (+${ev.extraHours.toFixed(2)} ${t("extraHoursSuffix")})` : ""}{ev.isSaturday ? ` · ${t("saturdayShort")}` : ""}
                {showPay && describePaySegments(ev.segments, t("hoursSuffix")) ? ` · ${describePaySegments(ev.segments, t("hoursSuffix"))}` : ""}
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
