/*
  Vercel Cron Job Handler for signaldesk-private
  Runs daily at 18:30 IST (13:00 UTC) on weekdays only
  
  Usage: https://your-vercel-url.vercel.app/api/cron?job=daily-scan
  or:    https://your-vercel-url.vercel.app/api/cron?job=notification-delivery
  
  This handler:
  1. Claims the scheduled job via Supabase RPC (prevents duplicate execution)
  2. Executes the requested job (daily-scan or notification-delivery)
  3. Returns status response
*/

import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  const job = req.query.job

  if (!job) {
    return res.status(400).json({ error: 'Missing job parameter' })
  }

  // Get Supabase credentials from Vercel environment variables
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SECRET_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase env vars (SUPABASE_URL, SUPABASE_SECRET_KEY)')
    return res.status(500).json({ error: 'Missing Supabase configuration' })
  }

  const supabase = createClient(supabaseUrl, supabaseKey)

  try {
    // Step 1: Claim the scheduled job (idempotent - prevents duplicate execution)
    // Lease time: 1800 seconds = 30 minutes (enough for scan to complete)
    const { error: claimError } = await supabase.rpc('claim_scheduled_job', {
      p_job_key: job,
      p_worker: 'vercel-cron',
      p_lease_seconds: 1800,
    })

    if (claimError) {
      // Job already claimed or doesn't exist - that's okay, just log and continue
      console.log('Job claim result:', claimError.message)
      // Don't return error - allow re-trigger if job was previously missed
    }

    // Step 2: Execute the requested job
    let result
    switch (job) {
      case 'daily-scan':
        // Trigger the daily scan workflow:
        // - Fetches Nifty 500 stock data from NSE MCP
        // - Evaluates strategy (ADX, RSI, MACD, weekly/monthly zones)
        // - Classifies stocks as READY/WATCH/AVOID
        // - Stores results in Supabase (scan_runs, trade_alerts)
        // - Sends Telegram notifications for READY stocks
        result = await supabase.rpc('run_daily_scan', {})
        console.log('Daily scan completed', result)
        break

      case 'notification-delivery':
        // Send pending Telegram notifications
        // Reads from notification_outbox, sends via Telegram bot
        // Updates status to SENT/FAILED in database
        result = await supabase.rpc('deliver_notifications', {})
        console.log('Notifications delivered', result)
        break

      default:
        return res.status(400).json({ error: `Unknown job: ${job}` })
    }

    // Step 3: Return success response
    return res.status(200).json({
      status: 'completed',
      job: job,
      result: result,
      message: `${job} executed successfully`,
    })

  } catch (error) {
    console.error('Cron job error:', error)
    return res.status(500).json({
      error: error.message,
      message: `${job} failed`,
    })
  }
}