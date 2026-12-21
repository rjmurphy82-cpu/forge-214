CREATE TABLE "vbt_sets" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"athlete_id" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	"date" date NOT NULL,
	"load" numeric NOT NULL,
	"reps" integer,
	"mean_velocity" numeric NOT NULL,
	"peak_velocity" numeric,
	"peak_power" integer,
	"source" text DEFAULT 'manual' NOT NULL,
	"batch" text DEFAULT '' NOT NULL,
	"entered_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "set_logs" ADD COLUMN "velocity" numeric;--> statement-breakpoint
ALTER TABLE "vbt_sets" ADD CONSTRAINT "vbt_sets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vbt_sets" ADD CONSTRAINT "vbt_sets_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vbt_sets" ADD CONSTRAINT "vbt_sets_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vbt_sets_athlete_idx" ON "vbt_sets" USING btree ("athlete_id","exercise_id","date");--> statement-breakpoint
CREATE INDEX "vbt_sets_school_idx" ON "vbt_sets" USING btree ("school_id","date");