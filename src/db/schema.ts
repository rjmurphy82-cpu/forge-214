import { pgTable, serial, text, integer, boolean, timestamp, date, numeric, jsonb, index } from "drizzle-orm/pg-core";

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

export type School = typeof schools.$inferSelect;
export type Teacher = typeof teachers.$inferSelect;
export type Section = typeof sections.$inferSelect;
export type Athlete = typeof athletes.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type Result = typeof results.$inferSelect;
