begin;

-- GitHub's CLOUD_JOBS_ENABLED variable remains the global kill switch. Once it
-- permits a run, each correctly provisioned database job can acquire its lease.
update public.scheduled_jobs set enabled = true, updated_at = now()
where job_key in (
  'market-cycle', 'eod-cycle', 'daily-scan', 'paper-observation',
  'portfolio-review', 'notification-delivery', 'retention'
);

-- A scan is a monthly history item, not a permanent foreign-key anchor. Preserve
-- its alerts/positions but detach them when its parent run is pruned.
alter table public.trade_alerts drop constraint if exists trade_alerts_scan_run_id_fkey;
alter table public.trade_alerts add constraint trade_alerts_scan_run_id_fkey
  foreign key (scan_run_id) references public.scan_runs(id) on delete set null;

commit;
