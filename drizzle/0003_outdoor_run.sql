ALTER TABLE "rooms" ADD COLUMN "pipe_m" real;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "height_m" real;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "min_pipe_m" real;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "max_pipe_m" real;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "max_height_out_above_m" real;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "max_height_out_below_m" real;