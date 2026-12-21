import { pgTable, serial, text, integer, boolean, timestamp, date, numeric, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

export type DisplayConfig = {
  exerciseIds?: number[];
  intervalSeconds?: number;
  recentDays?: number;
  showTotals?: boolean;
  showRecords?: boolean;
  showRecent?: boolean;
  message?: string;
};

export const schools = pgTable("schools", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  mascot: text("mascot").notNull().default(""),
  city: text("city").notNull().default(""),
  primaryColor: text("primary_color").notNull().default("#1f2937"),
  accentColor: text("accent_color").notNull().default("#f59e0b"),
  logoUrl: text("logo_url"),
  displayConfig: jsonb("display_config").$type<DisplayConfig>().notNull().default({}),
  sortOrder: integer("sort_order").notNull().default(100),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Coaches / PE teachers. Same model as the 214 stock sim: generated passwords, kept
// hashed for sign-in and encrypted so sign-in slips can be reprinted.
export const teachers = pgTable("teachers", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  pwHash: text("pw_hash").notNull(),
  pwEnc: text("pw_enc"),
  active: boolean("active").notNull().default(true),
  isDemo: boolean("is_demo").notNull().default(false),
  lastLogin: timestamp("last_login", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A teacher's class period ("P3").
export const sections = pgTable("sections", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id").notNull().references(() => teachers.id, { onDelete: "cascade" }),
  period: text("period").notNull(),
  active: boolean("active").notNull().default(true),
});

// Students. Only a first name and the shortest piece of the last name that keeps
// names apart are stored ("Jack M."). Full last names are never saved.
export const athletes = pgTable(
  "athletes",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    sectionId: integer("section_id").references(() => sections.id, { onDelete: "cascade" }),
    first: text("first").notNull(),
    lastPart: text("last_part").notNull(),
    display: text("display").notNull(),
    gender: text("gender", { enum: ["M", "F"] }).notNull(),
    gradYear: integer("grad_year").notNull(),
    bodyWeight: numeric("body_weight", { mode: "number" }),
    sport: text("sport").notNull().default(""),
    pwHash: text("pw_hash").notNull(),
    pwEnc: text("pw_enc"),
    lastLogin: timestamp("last_login", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("athletes_school_idx").on(t.schoolId), index("athletes_section_idx").on(t.sectionId)],
);

export const exercises = pgTable("exercises", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  category: text("category", { enum: ["strength", "power", "speed", "other"] }).notNull().default("strength"),
  unit: text("unit", { enum: ["lb", "in", "sec", "reps"] }).notNull().default("lb"),
  lowerIsBetter: boolean("lower_is_better").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(100),
});

export const results = pgTable(
  "results",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    athleteId: integer("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id").notNull().references(() => exercises.id, { onDelete: "cascade" }),
    value: numeric("value", { mode: "number" }).notNull(),
    bodyWeight: numeric("body_weight", { mode: "number" }),
    testedOn: date("tested_on").notNull(),
    isPr: boolean("is_pr").notNull().default(false),
    previousBest: numeric("previous_best", { mode: "number" }),
    notes: text("notes").notNull().default(""),
    enteredBy: text("entered_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("results_school_ex_idx").on(t.schoolId, t.exerciseId),
    index("results_athlete_idx").on(t.athleteId, t.exerciseId),
    index("results_tested_idx").on(t.schoolId, t.testedOn),
  ],
);

export const loginFail = pgTable("login_fail", {
  id: serial("id").primaryKey(),
  k: text("k").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_fail_k_idx").on(t.k, t.at)]);

// ---- Training: workouts, class calendar, athlete logs, check-ins, attendance, announcements ----

/** One prescribed set: reps as written ("5", "5+", "8-10") and an optional % of the athlete's max. */
export type PrescribedSet = { reps: string; pct: number | null; mps?: number | null };

// A reusable workout in the school's library.
export const workouts = pgTable("workouts", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  createdBy: text("created_by").notNull().default(""),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("workouts_school_idx").on(t.schoolId)]);

// A line in a workout. exerciseId is the lift whose max drives % loads (optional).
export const workoutItems = pgTable("workout_items", {
  id: serial("id").primaryKey(),
  workoutId: integer("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  name: text("name").notNull(),
  exerciseId: integer("exercise_id").references(() => exercises.id, { onDelete: "set null" }),
  scheme: text("scheme").notNull().default(""),
  sets: jsonb("sets").$type<PrescribedSet[]>().notNull().default([]),
  notes: text("notes").notNull().default(""),
}, (t) => [index("workout_items_workout_idx").on(t.workoutId, t.position)]);

// A workout scheduled for a class on a day.
export const assignments = pgTable("workout_assignments", {
  id: serial("id").primaryKey(),
  workoutId: integer("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  sectionId: integer("section_id").notNull().references(() => sections.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
}, (t) => [uniqueIndex("assignments_unique").on(t.sectionId, t.date, t.workoutId), index("assignments_date_idx").on(t.date)]);

// What an athlete actually did, set by set.
export const setLogs = pgTable("set_logs", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
  athleteId: integer("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
  itemId: integer("item_id").notNull().references(() => workoutItems.id, { onDelete: "cascade" }),
  setIndex: integer("set_index").notNull(),
  weight: numeric("weight", { mode: "number" }),
  reps: integer("reps"),
  velocity: numeric("velocity", { mode: "number" }), // mean concentric bar speed, m/s
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("set_logs_unique").on(t.assignmentId, t.athleteId, t.itemId, t.setIndex), index("set_logs_athlete_idx").on(t.athleteId)]);

// Daily wellness check-in, each 1 (poor) to 5 (great). readiness is 0-100.
export const checkins = pgTable("checkins", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
  athleteId: integer("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  sleep: integer("sleep").notNull(),
  energy: integer("energy").notNull(),
  soreness: integer("soreness").notNull(),
  stress: integer("stress").notNull(),
  readiness: integer("readiness").notNull(),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("checkins_unique").on(t.athleteId, t.date), index("checkins_school_date_idx").on(t.schoolId, t.date)]);

export const attendance = pgTable("attendance", {
  id: serial("id").primaryKey(),
  sectionId: integer("section_id").notNull().references(() => sections.id, { onDelete: "cascade" }),
  athleteId: integer("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  status: text("status", { enum: ["present", "absent", "tardy", "excused"] }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("attendance_unique").on(t.athleteId, t.sectionId, t.date), index("attendance_section_date_idx").on(t.sectionId, t.date)]);

// One-way posts from coaches to a class (sectionId) or to the whole school (null).
export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
  sectionId: integer("section_id").references(() => sections.id, { onDelete: "cascade" }),
  author: text("author").notNull(),
  authorTeacherId: integer("author_teacher_id").references(() => teachers.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("announcements_school_idx").on(t.schoolId, t.createdAt)]);

// Bar-speed sets that come from outside a scheduled workout: typed in by a coach or imported from a sensor's CSV export.
export const vbtSets = pgTable("vbt_sets", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
  athleteId: integer("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
  exerciseId: integer("exercise_id").notNull().references(() => exercises.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  load: numeric("load", { mode: "number" }).notNull(), // lb
  reps: integer("reps"),
  meanVelocity: numeric("mean_velocity", { mode: "number" }).notNull(), // m/s
  peakVelocity: numeric("peak_velocity", { mode: "number" }),
  peakPower: integer("peak_power"), // W
  source: text("source").notNull().default("manual"),
  batch: text("batch").notNull().default(""),
  enteredBy: text("entered_by").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("vbt_sets_athlete_idx").on(t.athleteId, t.exerciseId, t.date), index("vbt_sets_school_idx").on(t.schoolId, t.date)]);

export type School = typeof schools.$inferSelect;
export type Teacher = typeof teachers.$inferSelect;
export type Section = typeof sections.$inferSelect;
export type Athlete = typeof athletes.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type Result = typeof results.$inferSelect;
export type Workout = typeof workouts.$inferSelect;
export type WorkoutItem = typeof workoutItems.$inferSelect;
