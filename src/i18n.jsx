import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { setUserLanguage } from "./auth";

// Only strings that are actually Hebrew in the UI get an entry here and get
// wrapped in t(...) in App.jsx. Anything that's already English in the app
// (the "BarisTime" wordmark, email addresses, URLs, etc.) is intentionally
// left as plain text everywhere, per the request - it never changes with
// the language switch.
export const translations = {
  he: {
    appTagline: "מעקב שעות עבודה לאירועים",
    switchToEnglish: "English",
    switchToHebrew: "עברית",

    // Login
    username: "שם משתמש",
    password: "סיסמה",
    login: "התחברות",
    loggingIn: "מתחבר/ת…",
    newWorkerGoRegister: "עובד/ת חדש/ה? הרשמה עם קוד הזמנה",

    // Register
    register: "הרשמה",
    registerIntro1: "הסיסמה הראשונית תהיה",
    registerIntro2: "ותצטרך/י להחליף אותה ולהשלים פרטים אישיים בכניסה הראשונה.",
    inviteCode: "קוד הזמנה",
    imFreelancer: "אני עצמאי/ת (עובד/ת כעצמאי ולא כשכיר/ת)",
    registering: "נרשם/ת…",
    alreadyHaveAccount: "כבר יש לך משתמש? התחברות",

    // Force change password
    passwordChangeRequired: "נדרש שינוי סיסמה",
    passwordChangeIntro: "זו הכניסה הראשונה שלך — יש להחליף את הסיסמה הראשונית לפני שממשיכים.",
    currentPasswordDefault: "הסיסמה הנוכחית (1234)",
    newPassword: "סיסמה חדשה",
    confirmNewPassword: "אימות סיסמה חדשה",
    updatePassword: "עדכון סיסמה",
    updating: "מעדכן/ת…",
    logout: "התנתקות",

    // Complete profile
    completeProfileTitle: "השלמת פרטים אישיים",
    completeProfileIntro: "נותר להשלים את הפרטים האישיים ופרטי חשבון הבנק לפני שממשיכים.",
    fullNameHebrew: "שם מלא בעברית",
    fullName: "שם מלא",
    phonePlaceholder: "מספר טלפון (לדוגמה 0501234567)",
    bankDetails: "פרטי חשבון בנק",
    bankNumberPlaceholder: "מספר בנק (1-2 ספרות)",
    branchNumberPlaceholder: "מספר סניף",
    accountNumberPlaceholder: "מספר חשבון",
    saveAndContinue: "שמירה והמשך",
    saving: "שומר/ת…",
    form101LaterHint: "את/ה תוכל/י להעלות את טופס 101 מהאזור האישי מיד לאחר מכן.",

    // Header / nav
    admin: "מנהל",
    personalArea: "האזור האישי",
    notificationsOn: "התראות על אירועים חדשים מופעלות",
    notificationsBlocked: "התראות חסומות בהגדרות הדפדפן",
    notificationsEnable: "הפעלת התראות על אירועים חדשים",
    savingStatus: "שומר…",
    savedStatus: "נשמר",
    tabEvents: "אירועים",
    tabWorkers: "עובדים",
    tabSummary: "סיכום חודשי",

    // Profile page
    back: "חזרה",
    personalDetailsAndBank: "פרטים אישיים ופרטי בנק",
    detailsSaved: "הפרטים נשמרו בהצלחה",
    loadingDetails: "טוען פרטים…",
    saveDetails: "שמירת פרטים",
    form101: "טופס 101",
    form101Uploaded: "הטופס הועלה בהצלחה",
    viewUploadedForm: "צפייה בטופס שהועלה",
    form101NotUploaded: "טרם הועלה טופס 101",
    uploadFile: "העלאת קובץ",
    uploading: "מעלה…",
    changePassword: "שינוי סיסמה",
    passwordUpdated: "הסיסמה עודכנה בהצלחה",
    currentPassword: "סיסמה נוכחית",

    // Workers tab
    searchWorkerByName: "חיפוש עובד לפי שם…",
    sortLabel: "מיון",
    sortAsc: "א-ת",
    sortDesc: "ת-א",
    noWorkersYet: "עדיין אין עובדים.",
    noWorkersMatchSearch: "לא נמצאו עובדים התואמים לחיפוש.",
    editRate: "עריכת תעריף",
    editWorkerDetails: "עריכת פרטי עובד/ת",
    removeFromList: "הסרת עובד מהרשימה",
    hourlyRatePlaceholder: "תעריף לשעה",
    perHour: "לשעה",
    noRate: "ללא תעריף",
    freelancerBadge: "עצמאי",
    hasManagerNote: "יש הערת מנהל על עובד/ת זה",
    phoneLabel: "טלפון",
    rateLabel: "תעריף",
    bankNumberLabel: "מספר בנק",
    branchNumberLabel: "מספר סניף",
    accountNumberLabel: "מספר חשבון",
    profileNotCompleted: "העובד/ת טרם השלימ/ה פרטים אישיים.",
    managerNotePrivate: "הערת מנהל (פרטי)",
    editNote: "עריכה",
    addNote: "הוספת הערה",
    notePlaceholder: "הערה פרטית על העובד/ת — נראית למנהלים בלבד...",
    save: "שמירה",
    cancel: "ביטול",
    noNotesYet: "אין הערות על עובד/ת זה.",

    // Delete worker dialog
    deleteWorkerTitle: "הסרת {name} לצמיתות",
    confirmDeleteText: "פעולה זו תמחק את {name} לגמרי מהמערכת — כולל פרטי ההתחברות, פרטי חשבון הבנק, טופס 101 שהועלה, וכל היסטוריית השעות והתשלומים שלו/ה מכל האירועים שהשתתף/ה בהם אי פעם.",
    irreversibleWarning: "לא ניתן לבטל את הפעולה לאחר מכן.",
    yesDeletePermanently: "כן, מחיקה לצמיתות",

    // Edit worker dialog
    editWorkerTitleFor: "עריכת פרטי {name}",
    workerAsFreelancer: "עובד/ת כעצמאי/ת (לא כשכיר/ת)",
    saveChanges: "שמירת שינויים",

    // Events tab
    newEvent: "אירוע חדש",
    eventNamePlaceholder: "שם האירוע",
    createEvent: "צור אירוע",
    showOnlyMyEvents: "הצג רק אירועים שהצטרפתי אליהם",
    upcomingEvents: "אירועים קרובים",
    noUpcomingEvents: "אין אירועים קרובים",
    joinedSuffix: " שהצטרפת אליהם",
    eventHistory: "היסטוריית אירועים",
    selectEventFromList: "בחרי אירוע מהרשימה.",
    deleteEvent: "מחק אירוע",
    eventDetailsPlaceholder: "פרטים נוספים על האירוע (מיקום, הערות וכו')",
    workersJoined: "עובדים שהצטרפו לאירוע",
    noWorkersJoinedYet: "עדיין אין עובדים שהצטרפו לאירוע זה.",
    pendingCountSuffix: " ממתינים",
    workersCountSuffix: " עובדים",
    noApprovedWorkersYet: "אין עדיין עובדים מאושרים באירוע זה.",
    searchWorkerToAdd: "חיפוש עובד להוספה לאירוע…",
    allWorkersAlready: "כל העובדים כבר באירוע",
    noMatchingWorkers: "לא נמצאו עובדים תואמים",
    pendingApprovalTitle: "בקשות הצטרפות ממתינות לאישור",
    approve: "אישור",
    reject: "דחייה",

    // Quick clock
    helloWave: "שלום {name} 👋",
    notJoinedYet: "עדיין לא הצטרפת לאירוע זה",
    requestToJoin: "בקשת הצטרפות לאירוע",
    pendingApprovalStatus: "הבקשה שלך להצטרפות ממתינה לאישור מנהל",
    cancelRequest: "ביטול הבקשה",
    finishedHoursPrefix: "סיימת:",
    hoursSuffix: "שעות",
    checkedInFromPrefix: "רשומ/ה בכניסה מ־",
    approvedNeedCheckIn: "הבקשה אושרה — עכשיו צריך לרשום כניסה",
    leaveEvent: "עזיבת האירוע",
    checkInLabel: "שעת כניסה",
    checkOutLabel: "שעת יציאה",
    now: "עכשיו",

    // Record row
    removedWorker: "עובד שהוסר",
    checkInLabelShort: "כניסה",
    checkOutLabelShort: "יציאה",
    manualHoursEntry: "הזנת שעות ידנית",
    totalHoursLabel: "סה\"כ שעות",
    backToClock: "חזרה לשעון כניסה/יציאה",
    payModeLabel: "אופן תשלום:",
    payHourly: "לפי שעה",
    payGlobal: "סכום גלובלי",
    amountPlaceholder: "סכום ב-₪",
    rateForThisEvent: "תעריף לאירוע זה:",
    rateOverrideHint: "(עדכון לאירוע זה בלבד, לא משנה את ברירת המחדל לעתיד)",
    toPayLabel: "לתשלום:",
    calculatedHoursSuffix: "שעות מחושבות (סכום ÷ תעריף)",

    // Summary tab
    monthLabel: "חודש:",
    yearlyReportLabel: "דוח שנתי:",
    monthsWithDataSuffix: " חודשים עם נתונים",
    eventDaySingular: "יום אירוע",
    eventDayPlural: "ימי אירועים",
    noDataThisMonth: "אין נתונים לחודש זה עדיין.",
    workDaySingular: "יום עבודה",
    workDayPlural: "ימי עבודה",
    averagePerDay: "ממוצע ליום",
    averageHourlyRate: "תעריף שעתי ממוצע",
    exportAttendanceFile: "יצוא קובץ נוכחות (מיכפל)",
    noAttendanceDataAlert: "אין נתוני שעון כניסה/יציאה לעובד/ת זה בחודש זה.",
    noDataForYearAlert: "אין נתונים לשנה זו.",
    arrivalTimeLabel: "שעת הגעה",
    arrivalTimeReset: "איפוס לברירת מחדל",
    arrivalTimeDefaultHint: "(ברירת מחדל - שעת התחלת האירוע)",
    selectRolePlaceholder: "בחר/י תפקיד",
    confirmJoinRequest: "שליחת בקשה",
    allRolesFullMessage: "כל סוגי העובדים הנדרשים כבר מלאים.",
    roleRequirementPlaceholder: "דרישות/תנאי סף לתפקיד זה (לא חובה)",
    otherWorkersGroup: "עובדים נוספים",
    constructionWorkersGroup: "עובדי הקמה",
    constructionSectionTitle: "הקמת האירוע",
    constructionEnableLabel: "לאירוע זה יש שלב הקמה נפרד",
    constructionDateLabel: "תאריך ההקמה",
    constructionStartTimeLabel: "שעת התחלה להקמה",
    constructionEndTimeLabel: "שעת סיום משוערת להקמה",
    constructionEndTimeRequired: "יש להזין שעת סיום משוערת להקמה",
    constructionGlobalRateLabel: "תעריף גלובלי להקמה (לא חובה)",
    constructionDescriptionPlaceholder: "תיאור ההקמה (לא חובה)",
    joinAsConstructionOption: "עובד/ת הקמה (הקמת האירוע)",
    selectRolesMultiHint: "ניתן לבחור יותר מאפשרות אחת",
    alsoJoinConstructionPrompt: "ניתן גם להצטרף כעובד/ת הקמה לאירוע זה",
    alsoJoinEventPrompt: "ניתן גם להצטרף לאירוע עצמו",
    joinConstructionButton: "הצטרפות כעובד/ת הקמה",
    constructionLabel: "הקמה",
    eventLabel: "אירוע",

    // Create/Edit event (admin)
    tabCreateEvent: "יצירת אירוע",
    createEventTitle: "יצירת אירוע חדש",
    editEventTitle: "עריכת אירוע",
    eventNameLabel: "שם האירוע",
    locationLabel: "מיקום",
    locationPlaceholder: "חיפוש מיקום או הקלדה ידנית...",
    descriptionLabel: "תיאור",
    descriptionPlaceholder: "פרטים נוספים על האירוע (גלוי לכול)",
    dateLabel: "תאריך",
    startTimeLabel: "שעת התחלה",
    endTimeLabel: "שעת סיום משוערת",
    endTimeRequired: "יש להזין שעת סיום משוערת",
    globalRateLabel: "תעריף גלובלי לאירוע (לא חובה)",
    crewSectionTitle: "הרכב נדרש",
    crewTypeBarista: "בריסטות",
    crewTypeBarman: "ברמנים",
    crewTypeBarwoman: "ברמניות",
    crewTypeRunner: "ראנרים",
    crewTypeSetup: "עובד הקמה",
    crewTypeCustom: "מותאם אישית",
    customTypeLabelPlaceholder: "שם התפקיד (לדוגמה: מאבטח)",
    countLabel: "כמות עובדים",
    dressCodeLabel: "קוד לבוש",
    dressCodePlaceholder: "קוד לבוש",
    formalityLabel: "רמת ייצוגיות",
    formality1: "ייצוגיות 1",
    formality2: "ייצוגיות 2",
    addWorkerType: "הוספת סוג עובד",
    removeWorkerType: "הסרת סוג",
    adminCommentsLabel: "הערות מנהל (גלוי למנהלים בלבד)",
    adminCommentsPlaceholder: "הערות פנימיות על האירוע...",
    createEventButton: "צור אירוע",
    saveEventChanges: "שמירת שינויים",
    eventCreatedSuccess: "האירוע נוצר בהצלחה",
    goToEvent: "מעבר לאירוע",
    crewNeededLabel: "עובדים נדרשים",
    eventNameRequired: "יש להזין שם לאירוע",
    editEventDetails: "עריכת פרטי האירוע",
    locationApiKeyMissing: "הקלדה אוטומטית למיקום לא מופעלת (אין מפתח Google Maps) — אפשר להקליד את המיקום ידנית.",

    // Banners
    form101ReminderTitle: "חשוב! לוודא שמילאתם 101",
    form101ReminderBody: "לסמן שאתם עובד יומי ושאין לכם עבודה נוספת או לשלוח את תיאום המס שלכם על מנת להוציא לכם תלוש (עדי 0543466626)",
    freelancerReminderTitle: "תזכורת לעצמאים",
    freelancerReminderBody: "נא לשלוח חשבונית/קבלה למייל",
  },
  en: {
    appTagline: "Event staff time tracking",
    switchToEnglish: "English",
    switchToHebrew: "עברית",

    username: "Username",
    password: "Password",
    login: "Log In",
    loggingIn: "Logging in…",
    newWorkerGoRegister: "New worker? Register with an invite code",

    register: "Register",
    registerIntro1: "Your initial password will be",
    registerIntro2: "you'll need to change it and complete your personal details on first login.",
    inviteCode: "Invite code",
    imFreelancer: "I'm a freelancer (not a salaried employee)",
    registering: "Registering…",
    alreadyHaveAccount: "Already have an account? Log in",

    passwordChangeRequired: "Password Change Required",
    passwordChangeIntro: "This is your first login — you must change the initial password before continuing.",
    currentPasswordDefault: "Current password (1234)",
    newPassword: "New password",
    confirmNewPassword: "Confirm new password",
    updatePassword: "Update Password",
    updating: "Updating…",
    logout: "Log Out",

    completeProfileTitle: "Complete Your Profile",
    completeProfileIntro: "Please complete your personal details and bank account info before continuing.",
    fullNameHebrew: "Full name",
    fullName: "Full name",
    phonePlaceholder: "Phone number (e.g. 0501234567)",
    bankDetails: "Bank Details",
    bankNumberPlaceholder: "Bank number (1-2 digits)",
    branchNumberPlaceholder: "Branch number",
    accountNumberPlaceholder: "Account number",
    saveAndContinue: "Save & Continue",
    saving: "Saving…",
    form101LaterHint: "You can upload your signed tax form (101) from the personal area right after this.",

    admin: "Admin",
    personalArea: "Personal Area",
    notificationsOn: "New-event notifications are on",
    notificationsBlocked: "Notifications are blocked in browser settings",
    notificationsEnable: "Enable new-event notifications",
    savingStatus: "Saving…",
    savedStatus: "Saved",
    tabEvents: "Events",
    tabWorkers: "Workers",
    tabSummary: "Monthly Summary",

    back: "Back",
    personalDetailsAndBank: "Personal & Bank Details",
    detailsSaved: "Details saved successfully",
    loadingDetails: "Loading details…",
    saveDetails: "Save Details",
    form101: "Tax Form (101)",
    form101Uploaded: "Form uploaded successfully",
    viewUploadedForm: "View uploaded form",
    form101NotUploaded: "No form uploaded yet",
    uploadFile: "Upload File",
    uploading: "Uploading…",
    changePassword: "Change Password",
    passwordUpdated: "Password updated successfully",
    currentPassword: "Current password",

    searchWorkerByName: "Search worker by name…",
    sortLabel: "Sort",
    sortAsc: "A-Z",
    sortDesc: "Z-A",
    noWorkersYet: "No workers yet.",
    noWorkersMatchSearch: "No workers match your search.",
    editRate: "Edit rate",
    editWorkerDetails: "Edit worker details",
    removeFromList: "Remove worker from list",
    hourlyRatePlaceholder: "Hourly rate",
    perHour: "/hour",
    noRate: "No rate set",
    freelancerBadge: "Freelancer",
    hasManagerNote: "This worker has a manager note",
    phoneLabel: "Phone",
    rateLabel: "Rate",
    bankNumberLabel: "Bank number",
    branchNumberLabel: "Branch number",
    accountNumberLabel: "Account number",
    profileNotCompleted: "This worker hasn't completed their profile yet.",
    managerNotePrivate: "Manager note (private)",
    editNote: "Edit",
    addNote: "Add note",
    notePlaceholder: "A private note about this worker — visible to managers only...",
    save: "Save",
    cancel: "Cancel",
    noNotesYet: "No notes about this worker.",

    deleteWorkerTitle: "Permanently Remove {name}",
    confirmDeleteText: "This will permanently delete {name} from the system — including their login, bank details, uploaded 101 form, and their entire hours/pay history from every event they've ever worked.",
    irreversibleWarning: "This cannot be undone.",
    yesDeletePermanently: "Yes, delete permanently",

    editWorkerTitleFor: "Edit {name}'s Details",
    workerAsFreelancer: "Works as a freelancer (not salaried)",
    saveChanges: "Save Changes",

    newEvent: "New Event",
    eventNamePlaceholder: "Event name",
    createEvent: "Create Event",
    showOnlyMyEvents: "Show only events I've joined",
    upcomingEvents: "Upcoming Events",
    noUpcomingEvents: "No upcoming events",
    joinedSuffix: " you've joined",
    eventHistory: "Event History",
    selectEventFromList: "Select an event from the list.",
    deleteEvent: "Delete Event",
    eventDetailsPlaceholder: "Additional event details (location, notes, etc.)",
    workersJoined: "Workers who joined",
    noWorkersJoinedYet: "No workers have joined this event yet.",
    pendingCountSuffix: " pending",
    workersCountSuffix: " workers",
    noApprovedWorkersYet: "No approved workers on this event yet.",
    searchWorkerToAdd: "Search worker to add to event…",
    allWorkersAlready: "All workers are already on this event",
    noMatchingWorkers: "No matching workers found",
    pendingApprovalTitle: "Join requests awaiting approval",
    approve: "Approve",
    reject: "Reject",

    helloWave: "Hello {name} 👋",
    notJoinedYet: "You haven't joined this event yet",
    requestToJoin: "Request to Join Event",
    pendingApprovalStatus: "Your join request is awaiting manager approval",
    cancelRequest: "Cancel request",
    finishedHoursPrefix: "Finished:",
    hoursSuffix: "hours",
    checkedInFromPrefix: "Checked in at ",
    approvedNeedCheckIn: "Request approved — now check in",
    leaveEvent: "Leave Event",
    checkInLabel: "Check-in time",
    checkOutLabel: "Check-out time",
    now: "Now",

    removedWorker: "Removed worker",
    checkInLabelShort: "Check in",
    checkOutLabelShort: "Check out",
    manualHoursEntry: "Enter hours manually",
    totalHoursLabel: "Total hours",
    backToClock: "Back to clock in/out",
    payModeLabel: "Pay mode:",
    payHourly: "Hourly",
    payGlobal: "Flat amount",
    amountPlaceholder: "Amount (₪)",
    rateForThisEvent: "Rate for this event:",
    rateOverrideHint: "(applies to this event only, doesn't change the future default)",
    toPayLabel: "To pay:",
    calculatedHoursSuffix: "calculated hours (amount ÷ rate)",

    monthLabel: "Month:",
    yearlyReportLabel: "Yearly report:",
    monthsWithDataSuffix: " months with data",
    eventDaySingular: "event day",
    eventDayPlural: "event days",
    noDataThisMonth: "No data for this month yet.",
    workDaySingular: "work day",
    workDayPlural: "work days",
    averagePerDay: "Average per day",
    averageHourlyRate: "Average hourly rate",
    exportAttendanceFile: "Export attendance file (Michpal)",
    noAttendanceDataAlert: "No clock-in/out data for this worker this month.",
    noDataForYearAlert: "No data for this year.",
    arrivalTimeLabel: "Arrival time",
    arrivalTimeReset: "Reset to default",
    arrivalTimeDefaultHint: "(default - event start time)",
    selectRolePlaceholder: "Select a role",
    confirmJoinRequest: "Send request",
    allRolesFullMessage: "All needed worker types are already full.",
    roleRequirementPlaceholder: "Requirements/prerequisites for this role (optional)",
    otherWorkersGroup: "Other workers",
    constructionWorkersGroup: "Construction workers",
    constructionSectionTitle: "Event Construction",
    constructionEnableLabel: "This event has a separate construction phase",
    constructionDateLabel: "Construction date",
    constructionStartTimeLabel: "Construction start time",
    constructionEndTimeLabel: "Estimated construction end time",
    constructionEndTimeRequired: "Please enter an estimated construction end time",
    constructionGlobalRateLabel: "Global rate for construction (optional)",
    constructionDescriptionPlaceholder: "Construction description (optional)",
    joinAsConstructionOption: "Construction worker (event construction)",
    selectRolesMultiHint: "You can select more than one option",
    alsoJoinConstructionPrompt: "You can also join this event's construction as a worker",
    alsoJoinEventPrompt: "You can also join the event itself",
    joinConstructionButton: "Join as construction worker",
    constructionLabel: "Construction",
    eventLabel: "Event",

    tabCreateEvent: "Create Event",
    createEventTitle: "Create New Event",
    editEventTitle: "Edit Event",
    eventNameLabel: "Event name",
    locationLabel: "Location",
    locationPlaceholder: "Search a location or type manually...",
    descriptionLabel: "Description",
    descriptionPlaceholder: "Additional details about the event (visible to everyone)",
    dateLabel: "Date",
    startTimeLabel: "Start time",
    endTimeLabel: "Estimated end time",
    endTimeRequired: "Please enter an estimated end time",
    globalRateLabel: "Global rate for this event (optional)",
    crewSectionTitle: "Crew needed",
    crewTypeBarista: "Baristas",
    crewTypeBarman: "Barmen",
    crewTypeBarwoman: "Barwomen",
    crewTypeRunner: "Runners",
    crewTypeSetup: "Setup worker",
    crewTypeCustom: "Custom role",
    customTypeLabelPlaceholder: "Role name (e.g. bouncer)",
    countLabel: "Number of workers",
    dressCodeLabel: "Dress code",
    dressCodePlaceholder: "Dress code",
    formalityLabel: "Formality",
    formality1: "Formality 1",
    formality2: "Formality 2",
    addWorkerType: "Add worker type",
    removeWorkerType: "Remove type",
    adminCommentsLabel: "Manager comments (managers only)",
    adminCommentsPlaceholder: "Internal notes about the event...",
    createEventButton: "Create Event",
    saveEventChanges: "Save Changes",
    eventCreatedSuccess: "Event created successfully",
    goToEvent: "Go to event",
    crewNeededLabel: "Crew needed",
    eventNameRequired: "Please enter an event name",
    editEventDetails: "Edit event details",
    locationApiKeyMissing: "Location autocomplete isn't configured (no Google Maps key) - you can still type the location manually.",

    form101ReminderTitle: "Important! Make sure you've filled out form 101",
    form101ReminderBody: "Mark that you're a daily worker with no additional job, or send your tax coordination form, so your pay slip can be issued (Adi 0543466626)",
    freelancerReminderTitle: "Reminder for freelancers",
    freelancerReminderBody: "Please send an invoice/receipt to",
  },
};

const LOCAL_KEY = "baristime_lang";

function readLocalLang() {
  try {
    return window.localStorage.getItem(LOCAL_KEY) || "he";
  } catch (e) {
    return "he";
  }
}

const LanguageContext = createContext(null);

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used within a LanguageProvider");
  return ctx;
}

// Per-user persisted language preference, defaulting to Hebrew.
//
// Precedence: once a session is present, the account's SAVED preference
// (users/{username}.language) becomes the source of truth and is mirrored
// into localStorage (so the next guest visit on this browser starts from
// whatever this account last used). If the account has no saved preference
// yet (new/never toggled), whatever is currently showing - e.g. a guest's
// pre-login choice, or the "he" default - is adopted and saved to their
// account automatically, so it "sticks" from then on without them having to
// re-toggle it.
export function LanguageProvider({ sessionUsername, sessionLang, children }) {
  const [lang, setLangState] = useState(readLocalLang);

  useEffect(() => {
    if (!sessionUsername) return;
    if (sessionLang) {
      if (sessionLang !== lang) {
        setLangState(sessionLang);
        try {
          window.localStorage.setItem(LOCAL_KEY, sessionLang);
        } catch (e) {
          // ignore
        }
      }
    } else {
      setUserLanguage(sessionUsername, lang).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUsername, sessionLang]);

  const setLang = useCallback(
    (next) => {
      setLangState(next);
      try {
        window.localStorage.setItem(LOCAL_KEY, next);
      } catch (e) {
        // ignore
      }
      if (sessionUsername) setUserLanguage(sessionUsername, next).catch(() => {});
    },
    [sessionUsername]
  );

  const toggleLang = useCallback(() => setLang(lang === "he" ? "en" : "he"), [lang, setLang]);

  // t(key, vars?) - vars lets a translation contain {placeholders}, e.g.
  // t("helloWave", { name: employee.name }).
  const t = useCallback(
    (key, vars) => {
      let str = translations[lang]?.[key] ?? translations.he[key] ?? key;
      if (vars) {
        Object.entries(vars).forEach(([k, v]) => {
          str = str.replace(`{${k}}`, v);
        });
      }
      return str;
    },
    [lang]
  );

  const dir = lang === "he" ? "rtl" : "ltr";

  return (
    <LanguageContext.Provider value={{ lang, dir, t, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}
