CREATE TABLE "athletes" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"section_id" integer,
	"first" text NOT NULL,
	"last_part" text NOT NULL,
	"display" text NOT NULL,
	"gender" text NOT NULL,
	"grad_year" integer NOT NULL,
	"body_weight" numeric,
	"sport" text DEFAULT '' NOT NULL,
	"pw_hash" text NOT NULL,
	"pw_enc" text,
	"last_login" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exercises" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"category" text DEFAULT 'strength' NOT NULL,
	"unit" text DEFAULT 'lb' NOT NULL,
	"lower_is_better" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	CONSTRAINT "exercises_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "login_fail" (
	"id" serial PRIMARY KEY NOT NULL,
	"k" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "results" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"athlete_id" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	"value" numeric NOT NULL,
	"body_weight" numeric,
	"tested_on" date NOT NULL,
	"is_pr" boolean DEFAULT false NOT NULL,
	"previous_best" numeric,
	"notes" text DEFAULT '' NOT NULL,
	"entered_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"mascot" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"primary_color" text DEFAULT '#1f2937' NOT NULL,
	"accent_color" text DEFAULT '#f59e0b' NOT NULL,
	"logo_url" text,
	"display_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schools_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" serial PRIMARY KEY NOT NULL,
	"teacher_id" integer NOT NULL,
	"period" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teachers" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"pw_hash" text NOT NULL,
	"pw_enc" text,
	"active" boolean DEFAULT true NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"last_login" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "athletes" ADD CONSTRAINT "athletes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athletes" ADD CONSTRAINT "athletes_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_teacher_id_teachers_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."teachers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "athletes_school_idx" ON "athletes" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "athletes_section_idx" ON "athletes" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "login_fail_k_idx" ON "login_fail" USING btree ("k","at");--> statement-breakpoint
CREATE INDEX "results_school_ex_idx" ON "results" USING btree ("school_id","exercise_id");--> statement-breakpoint
CREATE INDEX "results_athlete_idx" ON "results" USING btree ("athlete_id","exercise_id");--> statement-breakpoint
CREATE INDEX "results_tested_idx" ON "results" USING btree ("school_id","tested_on");